import { Parser } from 'htmlparser2';
import { z } from 'zod';
import { createRecipeCallScope, RecipeUpstreamError, type RecipeCallScope } from '../core/monid-recipes.js';
import { normalizePublicDomain, safePublicFetch } from '../core/safe-http.js';
import { isValidIsoDate } from '../core/temporal-rules.js';
import { normalizeEntityName } from '../tools/china-supplier-audit/sanctions-store.js';
import { boardUrl, parseBoard, type Provider } from '../tools/job-board-verify/boards.js';
import { asArray, asRecord, defineRecipe, pickString, RecipeMetaSchema, RecipeSourceReceiptSchema, truncateStr } from './types.js';

const cap = 0.005;
const maxPayloadBytes = 4096;
const day = 86_400_000;
const inputSchema = z.strictObject({
  domain: z.string().trim().min(3).max(180).regex(/^[a-z0-9.-]+$/i)
    .refine(v => !!normalizePublicDomain(v), 'Supply a public domain without a path or port.')
    .describe('Company website domain only, e.g. cloudflare.com. Used to verify the LinkedIn employer and locate its careers page.'),
  linkedin_slug: z.string().regex(/^[a-z0-9][a-z0-9-]{0,99}$/i).optional()
    .describe('Optional public LinkedIn company slug if it differs from the first domain label. The website must match.'),
});
const outputSchema = z.object({
  verdict: z.enum(['ACCELERATING', 'SLOWING', 'LEVEL', 'INSUFFICIENT_HISTORY']),
  domain: z.string(), company: z.string(), employee_count: z.number().int().nullable(),
  linkedin_job_sample: z.number().int().nullable(),
  official_board: z.object({
    provider: z.string(), token: z.string(), open_postings: z.number().int(), complete: z.boolean(),
  }).nullable(),
  posting_velocity: z.object({
    recent_30d: z.number().int(), prior_30d: z.number().int(), change_pct: z.number(),
  }).nullable(),
  form_d: z.object({
    issuer: z.string(), cik: z.string(), accession: z.string(), filed_on: z.string(),
    first_sale_on: z.string().nullable(), amount_sold_usd: z.number().nullable(), source_url: z.string(),
  }).nullable(),
  data_freshness: z.string(), limitations: z.array(z.string()).max(7),
  sources: z.array(RecipeSourceReceiptSchema).max(6), meta: RecipeMetaSchema,
});

function companyKey(name: string) {
  return normalizeEntityName(name).replace(/ (?:inc|incorporated|llc|corp|corporation|plc|limited|ltd)$/, '');
}

// A bare trade name may match its legal form. Never equate two different
// explicit legal forms, even if the rest of the name is identical.
function sameEmployer(a: string, b: string) {
  const key = companyKey(a);
  if (!key || key !== companyKey(b)) return false;
  const first = normalizeEntityName(a), second = normalizeEntityName(b);
  return first === second || first === key || second === key;
}

function dateOnly(value: unknown): string | null {
  return typeof value === 'string' && isValidIsoDate(value) ? value : null;
}

function linkedInData(raw: unknown) {
  const root = asRecord(raw);
  const data = asRecord(root?.data) ?? root;
  if ([root, data].some(row => !row || row.found === false || row.success === false || row.error)) return null;
  return data;
}

const boards = new Map<string, Provider>([
  ['boards.greenhouse.io', 'greenhouse'], ['job-boards.greenhouse.io', 'greenhouse'],
  ['jobs.lever.co', 'lever'], ['jobs.ashbyhq.com', 'ashby'], ['jobs.smartrecruiters.com', 'smartrecruiters'],
]);

function boardRef(url: URL) {
  const provider = boards.get(url.hostname);
  if (!provider || url.protocol !== 'https:' || url.port || url.username || url.password) return;
  const token = provider === 'greenhouse' && url.pathname.startsWith('/embed/')
    ? url.searchParams.get('for') : url.pathname.split('/')[1];
  if (token && /^[a-z0-9][a-z0-9_-]{0,80}$/i.test(token)) return { provider, token };
}

function normalizeRolePart(value: unknown): string {
  return typeof value === 'string'
    ? value.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()
    : '';
}

function openingIdentity(row: Record<string, unknown>) {
  const request = [row.requisition_id, row.requisitionId, row.internal_job_id, row.internalJobId,
    row.refNumber, row.original_job_id, row.repost_of]
    .find(v => typeof v === 'string' ? v.trim().length > 0 : Number.isSafeInteger(v));
  const categories = asRecord(row.categories);
  const units = [row.department, row.team, row.department_name, row.team_name, row.department_id, row.team_id,
    categories?.department, categories?.team, ...asArray(row.departments).slice(0, 10)]
    .map(v => normalizeRolePart(typeof v === 'number' ? String(v) : typeof v === 'string' ? v : pickString(asRecord(v), ['name', 'title'])))
    .filter(Boolean);
  return { reqId: request == null ? null : String(request).trim().toLowerCase(), unit: [...new Set(units)].sort().join('|') };
}

function parseTimestampMs(ts: string | undefined): number {
  if (!ts) return Number.POSITIVE_INFINITY;
  const parsed = Date.parse(ts);
  return Number.isFinite(parsed) ? parsed : Number.POSITIVE_INFINITY;
}

function rawBoardRows(provider: Provider, payload: unknown): Record<string, unknown>[] {
  const root = asRecord(payload);
  const rows = provider === 'lever' ? payload : provider === 'smartrecruiters' ? root?.content : root?.jobs;
  return asArray(rows).map(asRecord).filter((r): r is Record<string, unknown> => r !== null);
}

// Never guess an ATS account from the domain. Follow an employer's own careers link
// to one public board, then rebuild the API URL from the provider and token.
async function officialBoard(fetcher: typeof safePublicFetch, domain: string, employer: string, slug: string, scope: RecipeCallScope) {
  const receipt = { source: 'Official careers / ATS', kind: 'official_live', cost_usd: 0 } as const;
  try {
    const onSite = (url: URL) => url.protocol === 'https:' && !url.port && !url.username && !url.password &&
      (url.hostname === domain || url.hostname === 'www.' + domain || url.hostname === 'careers.' + domain);
    const boardKey = (name: string) => companyKey(name).replaceAll(' ', '');
    const aliases = new Set([boardKey(domain.split('.')[0]!), boardKey(employer), boardKey(slug)]);
    const linkedBoard = (url: URL) => {
      const ref = boardRef(url);
      if (ref && aliases.has(boardKey(ref.token))) return ref;
    };
    const page = await fetcher('https://' + domain + '/careers', {
      timeoutMs: 4000, maxBytes: 384 * 1024, maxRedirects: 2,
      allowRedirect: (from, to) => onSite(from) && (onSite(to) || !!linkedBoard(to)),
    });
    const final = new URL(page.finalUrl);
    if (!page.ok || page.truncated || (!onSite(final) && !linkedBoard(final))) throw Error('Missing careers page');
    const options = new Map<string, { provider: Provider; token: string }>();
    const remember = (url: URL) => {
      const ref = linkedBoard(url);
      if (ref && options.size < 2) options.set(ref.provider + '/' + ref.token, ref);
    };
    if (onSite(final)) {
      const parser = new Parser({ onopentag(tag, attrs) {
        const link = tag === 'a' ? attrs.href : tag === 'iframe' ? attrs.src : undefined;
        if (!link || link.length > 512 || options.size > 1 || !URL.canParse(link, final.href)) return;
        remember(new URL(link, final));
      } });
      parser.end(page.bodyText);
    } else remember(final);
    const ref = options.values().next().value;
    if (!ref || options.size !== 1) throw Error('No unique linked board');
    const target = boardUrl(ref.provider, ref.token);
    const res = await fetcher(target, { timeoutMs: 4500, maxBytes: 1024 * 1024, maxRedirects: 0 });
    if (!res.ok || res.truncated || res.finalUrl !== target) throw Error('Incomplete ATS response');
    const parsedJson = JSON.parse(res.bodyText) as unknown;
    const { jobs, boardComplete } = parseBoard(ref.provider, parsedJson);
    if ((!jobs.length && !boardComplete) || jobs.some(j => j.employer_name && !sameEmployer(j.employer_name, employer)))
      throw Error('Unconfirmed employer or board');
    const rawMetaById = new Map<string, ReturnType<typeof openingIdentity> & { isRepost: boolean }>();
    for (const rawRow of rawBoardRows(ref.provider, parsedJson)) {
      const rawId = rawRow.id != null ? String(rawRow.id).trim() : '';
      if (!rawId) continue;
      const isRepost = rawRow.reposted === true || rawRow.is_repost === true || rawRow.isRepost === true;
      rawMetaById.set(rawId, { ...openingIdentity(rawRow), isRepost });
    }
    const byId = new Map(jobs.filter(j => j.job_id || j.apply_url).map(j => [j.job_id ?? j.apply_url!, j]));
    if (jobs.length && !byId.size) throw Error('Missing posting identities');
    // Collapse reposted openings (shared requisition ID, explicit repost flag, same title+location, or same title+description)
    // while retaining the earliest timestamp so reposts never inflate net new hiring.
    const deduped = new Map<string, typeof jobs[number]>();
    let repostedExcluded = 0, uncertain = 0;
    for (const job of byId.values()) {
      const meta = job.job_id ? rawMetaById.get(job.job_id) : undefined;
      if (meta?.isRepost) {
        repostedExcluded += 1;
        continue;
      }
      const normTitle = normalizeRolePart(job.title);
      const normLoc = normalizeRolePart(job.location);
      const normDesc = normalizeRolePart(job.description_text?.slice(0, 160));
      const key = meta?.reqId
        ? `req:${meta.reqId}`
        : normTitle && normLoc
          ? `tl:${normTitle}|${normLoc}|${meta?.unit ?? ''}`
          : normTitle && normDesc
            ? `td:${normTitle}|${normDesc}|${meta?.unit ?? ''}`
            : `id:${job.job_id ?? job.apply_url}`;
      const existing = deduped.get(key);
      if (!existing) {
        deduped.set(key, job);
      } else {
        repostedExcluded += 1;
        if (!meta?.reqId) uncertain++;
        if (parseTimestampMs(job.updated_at) < parseTimestampMs(existing.updated_at)) {
          deduped.set(key, job);
        }
      }
    }
    scope.recordSource({ ...receipt, status: 'OK', fetched_at: new Date().toISOString() });
    return { ...ref, complete: boardComplete, postings: [...deduped.values()], repostedExcluded, uncertain };
  } catch {
    scope.recordSource({ ...receipt, status: 'UNAVAILABLE', note: 'No unique, readable employer-linked board.' });
    return null;
  }
}

function velocity(board: Awaited<ReturnType<typeof officialBoard>>, now: number) {
  // Greenhouse updated_at can be an edit. Only these providers map publication
  // or creation dates into the shared parser's updated_at field.
  if (!board?.complete || board.provider === 'greenhouse') return null;
  let recent = 0, prior = 0;
  for (const row of board.postings) {
    const timestamp = row.updated_at;
    if (!timestamp || !dateOnly(timestamp.slice(0, 10)) ||
        !/^\d{4}-\d\d-\d\d(?:T\d\d:\d\d:\d\d(?:\.\d+)?(?:Z|[+-]\d\d:\d\d))?$/.test(timestamp)) return null;
    const age = now - Date.parse(timestamp);
    if (!Number.isFinite(age) || age < 0) return null;
    if (age < day * 30) recent++;
    else if (age < day * 60) prior++;
  }
  if (!prior || !recent) return null;
  return { recent_30d: recent, prior_30d: prior, change_pct: Math.round((recent - prior) * 1000 / prior) / 10 };
}

// Read only the primary issuer and sale fields. Related persons, amendment
// references, proposed offering size and remaining balance are not proceeds.
function readFormD(xml: string) {
  const paths = new Set([
    'submissionType', 'testOrLive', 'primaryIssuer/cik', 'primaryIssuer/entityName',
    'offeringData/typeOfFiling/dateOfFirstSale/value', 'offeringData/offeringSalesAmounts/totalAmountSold',
  ]);
  const values = new Map<string, string>();
  const stack: string[] = [];
  let key = '';
  const parser = new Parser({
    onopentag(name) {
      if (stack.length > 24 || (!stack.length && name !== 'edgarSubmission')) throw Error('Invalid SEC XML');
      stack.push(name);
      key = stack.slice(1).join('/');
      if (paths.has(key)) {
        if (values.has(key)) throw Error('Ambiguous Form D');
        values.set(key, '');
      }
    },
    ontext(text) { if (paths.has(key)) values.set(key, values.get(key)! + text); },
    onclosetag() { stack.pop(); key = ''; },
  }, { xmlMode: true });
  parser.end(xml);
  const get = (path: string) => values.get(path)?.trim() ?? '';
  if (get('submissionType') !== 'D' || get('testOrLive') !== 'LIVE') throw Error('Wrong filing type');
  return {
    cik: get('primaryIssuer/cik'), issuer: get('primaryIssuer/entityName'),
    sold: get('offeringData/offeringSalesAmounts/totalAmountSold'),
    first: dateOnly(get('offeringData/typeOfFiling/dateOfFirstSale/value')),
  };
}

async function formD(fetcher: typeof safePublicFetch, company: string, now: number, scope: RecipeCallScope) {
  const receipt = { source: 'SEC EDGAR Form D', kind: 'official_live', cost_usd: 0 } as const;
  const secGet = async (url: string) => {
    const res = await fetcher(url, { maxRedirects: 0, timeoutMs: 4500, maxBytes: 384 * 1024,
      headers: { 'User-Agent': 'UnitCostLab support@unitcostlab.com' } });
    if (!res.ok || res.truncated || res.finalUrl !== url) throw Error('Unusable SEC document');
    return res.bodyText;
  };
  try {
    const startdt = new Date(now - 365 * day).toISOString().slice(0, 10);
    const enddt = new Date(now).toISOString().slice(0, 10);
    const query = new URLSearchParams({ forms: 'D', entityName: company, dateRange: 'custom', startdt, enddt });
    const result = asRecord(JSON.parse(await secGet('https://efts.sec.gov/LATEST/search-index?' + query)));
    const hits = asRecord(result?.hits);
    const total = asRecord(hits?.total);
    const rows = asArray(hits?.hits);
    if (result?.timed_out || asRecord(result?._shards)?.failed || total?.relation !== 'eq' ||
        total.value !== rows.length || rows.length > 100) throw Error('Incomplete SEC index');
    const candidates = rows.flatMap(row => {
      const filing = asRecord(asRecord(row)?._source);
      const filed = dateOnly(filing?.file_date);
      const accession = pickString(filing, ['adsh']);
      const ciks = asArray(filing?.ciks), names = asArray(filing?.display_names);
      if (filing?.form !== 'D' || !filed || filed < startdt || filed > enddt ||
          !accession || !/^\d{10}-\d\d-\d{6}$/.test(accession) || ciks.length !== 1 || names.length !== 1) return [];
      const cik = ciks[0], name = names[0];
      if (typeof cik !== 'string' || !/^\d{10}$/.test(cik) || typeof name !== 'string' ||
          !name.endsWith('(CIK ' + cik + ')')) return [];
      const issuer = name.split('(CIK ')[0]!.trim();
      if (!sameEmployer(company, issuer)) return [];
      return [{ cik, issuer, accession, filed }];
    }).sort((a, b) => b.filed.localeCompare(a.filed));
    const latest = candidates[0];
    if (!latest || new Set(candidates.map(x => x.cik)).size !== 1) throw Error('Unconfirmed SEC identity');
    const { cik, accession, filed } = latest;
    const url = 'https://www.sec.gov/Archives/edgar/data/' + Number(cik) + '/' + accession.replaceAll('-', '') + '/primary_doc.xml';
    const detail = readFormD(await secGet(url));
    if (detail.cik !== cik || normalizeEntityName(detail.issuer) !== normalizeEntityName(latest.issuer))
      throw Error('SEC issuer mismatch');
    const first = detail.first && detail.first <= filed ? detail.first : null;
    const amount = /^\d{1,15}$/.test(detail.sold) && first ? Number(detail.sold) : null;
    scope.recordSource({ ...receipt, status: 'OK', fetched_at: new Date().toISOString() });
    return { issuer: truncateStr(detail.issuer, 100), cik, accession, filed_on: filed,
      first_sale_on: first, amount_sold_usd: amount, source_url: url };
  } catch {
    scope.recordSource({ ...receipt, status: 'UNAVAILABLE', note: 'No verified original Form D in the 365-day search.' });
    return null;
  }
}

export const r12 = defineRecipe({
  id: 'R12', slug: 'hiring-funding-velocity', mcpName: 'hiring_funding_velocity',
  shortLabel: 'R12 Hiring & Funding', title: 'Hiring Velocity and SEC Form D Funding Signals',
  domain: 'B2B account research', audience: 'Sales, recruiting and investment research teams',
  matrixGroup: 'trade-sourcing', creditsPerCall: 20, upstreamCostCapUsd: cap, maxPayloadBytes,
  latencyTarget: '3–15s live multi-source', tags: ['hiring', 'funding', 'linkedin', 'ats', 'form-d', 'monid-recipe'],
  requiredIngredients: ['linkedin_company'], optionalIngredients: ['linkedin_jobs'],
  freeSources: ['Employer-linked Greenhouse, Lever, Ashby or SmartRecruiters', 'SEC EDGAR Form D index and filing XML'],
  description: 'Verify employer identity, compare dated open job postings and check SEC Form D reported sales before prioritizing a company.',
  inputExample: { domain: 'cloudflare.com' }, inputSchema, outputSchema,
  discoverability: {
    slug: 'hiring-funding-velocity', mcpName: 'hiring_funding_velocity',
    useWhen: 'Use when qualifying B2B leads by hiring velocity, job openings or recent US funding disclosures.',
    minimumInput: 'Supply the company domain.',
    valueAndOutput: 'Matches LinkedIn to the employer, compares two 30-day ATS posting windows and checks SEC Form D sales.',
    scopeBoundary: 'Open jobs cannot prove hires. Form D cannot prove a closed round.',
    studioRouting: 'For SaaS churn or renewal leverage use saas_renewal_churn_intel.',
    llmsRoutingTask: 'Screen hiring acceleration and recent SEC Form D sales by employer domain',
    registryTitle: 'Hiring Velocity & SEC Form D Funding Signals | UnitCostLab',
    registryDescription: 'Check LinkedIn jobs, official hiring boards and SEC Form D sales by domain ($0.20/call).',
  },
  async execute(runtime, input) {
    if (!runtime.recipeRunner) throw new RecipeUpstreamError('Live Monid hiring ingredients are unavailable. Zero credits charged.');
    const started = performance.now();
    const now = Date.now();
    const domain = normalizePublicDomain(input.domain)!;
    const slug = input.linkedin_slug ?? domain.split('.')[0]!;
    const scope = createRecipeCallScope({ runner: runtime.recipeRunner, cache: runtime.recipeCache, maxUpstreamCostUsd: cap });
    const [profile, jobs] = await Promise.all([
      scope.callMonid('linkedin_company', { company: slug }),
      scope.callMonid('linkedin_jobs', { q: slug.replaceAll('-', ' '), page: 1 }),
    ]);
    const data = linkedInData(profile?.value);
    const company = asRecord(data?.company) ? linkedInData(data?.company) : data;
    const name = pickString(company, ['name', 'company_name']);
    const site = pickString(company, ['website', 'website_url', 'websiteUrl', 'domain']);
    if (!name || name.length > 160 || !site || normalizePublicDomain(site) !== domain || !companyKey(name))
      throw new RecipeUpstreamError('No live LinkedIn company matched the supplied domain. Zero credits charged.');
    const staff = company?.employee_count ?? company?.employeeCount ?? company?.employees;
    const count = typeof staff === 'string' && /^\d{1,9}$/.test(staff) ? Number(staff) : staff;
    const page = linkedInData(jobs?.value);
    const matches = new Set<string>();
    const seenLinkedinRoles = new Set<string>();
    let linkedinRepostsCollapsed = 0, uncertainLinkedin = 0;
    for (const raw of asArray(page?.jobs).slice(0, 10)) {
      const job = asRecord(raw);
      const label = pickString(job, ['company', 'company_name']);
      const title = pickString(job, ['title']);
      const id = job?.job_id;
      if (!label || !sameEmployer(label, name) || !title ||
          !(typeof id === 'string' && /^[\w-]{1,80}$/.test(id) || typeof id === 'number' && Number.isSafeInteger(id) && id > 0)) continue;
      const jobSite = pickString(job, ['company_website', 'company_domain']);
      if (jobSite && normalizePublicDomain(jobSite) !== domain) continue;
      if (job?.reposted === true || job?.is_repost === true || job?.isRepost === true) {
        linkedinRepostsCollapsed += 1;
        continue;
      }
      const { reqId, unit } = openingIdentity(job!);
      const loc = normalizeRolePart(pickString(job, ['location', 'city']));
      const roleKey = reqId ? `req:${reqId}` : loc ? `tl:${normalizeRolePart(title)}|${loc}|${unit}` : null;
      if (roleKey) {
        if (seenLinkedinRoles.has(roleKey)) {
          linkedinRepostsCollapsed += 1;
          if (!reqId && !matches.has(String(id))) uncertainLinkedin++;
          continue;
        }
        seenLinkedinRoles.add(roleKey);
      }
      matches.add(String(id));
    }
    const fetcher = runtime.recipePublicFetcher ?? safePublicFetch;
    const [board, filing] = await Promise.all([
      officialBoard(fetcher, domain, name, slug, scope), formD(fetcher, name, now, scope),
    ]);
    if (!matches.size && !board && !filing)
      throw new RecipeUpstreamError('No matched live hiring or SEC Form D evidence. Zero credits charged.');
    const change = velocity(board, now);
    const totalRepostsCollapsed = (board?.repostedExcluded ?? 0) + linkedinRepostsCollapsed;
    const limitations = ['Active postings can expire or repeat across cities. LinkedIn is a one-page sample, excluded from ATS totals.'];
    if (!matches.size) limitations.push('No attributable LinkedIn job rows. Total jobs unknown.');
    if (!board) limitations.push('No verified public ATS board.');
    else if (!board.complete) limitations.push('ATS count is a deduplicated lower bound on the visible page.');
    if (totalRepostsCollapsed > 0) {
      limitations.push(`Collapsed ${totalRepostsCollapsed} confirmed or possibly reposted opening(s). Counts and trend use the lower bound.` +
        (board?.uncertain ? ` ATS visible range: ${board.postings.length}–${board.postings.length + board.uncertain}.` : '') +
        (uncertainLinkedin ? ` LinkedIn sample range: ${matches.size}–${matches.size + uncertainLinkedin}.` : ''));
    }
    if (!change) limitations.push('Reporting current open stock only: trend requires a prior-period snapshot or dated postings in both 30-day windows.');
    if (!filing) limitations.push('Form D unavailable or no unambiguous match. Funding unknown.');
    else {
      limitations.push('Latest original Form D matched by issuer name and CIK. Confirm corporate identity and amendments before reliance.');
      if (filing.amount_sold_usd === null) limitations.push('No verified first sale and amount sold. Financing amount unknown.');
    }
    const output = outputSchema.parse({
      verdict: !change ? 'INSUFFICIENT_HISTORY' : change.change_pct > 0 ? 'ACCELERATING' : change.change_pct < 0 ? 'SLOWING' : 'LEVEL',
      domain, company: truncateStr(name, 90), employee_count: typeof count === 'number' && Number.isSafeInteger(count) && count >= 0 ? count : null,
      linkedin_job_sample: matches.size || null,
      official_board: board && { provider: board.provider, token: board.token, open_postings: board.postings.length, complete: board.complete },
      posting_velocity: change, form_d: filing,
      data_freshness: 'See source timestamps. ATS compares currently open postings by creation/publication in the last 60 days. SEC covers 365 days.',
      limitations: limitations.slice(0, 7), sources: scope.receipts,
      meta: { recipe_id: 'R12', schema_version: '1.0', generated_at: new Date().toISOString(),
        latency_ms: Math.max(1, Math.round(performance.now() - started)), upstream_cost_usd: scope.upstreamCostUsd,
        upstream_cost_cap_usd: cap, cache_hits: scope.cacheHits, sources_total: scope.receipts.length,
        sources_succeeded: scope.receipts.filter(r => r.status === 'OK' || r.status === 'CACHED').length },
    });
    const responseBytes = Buffer.byteLength(JSON.stringify(output));
    if (responseBytes > maxPayloadBytes) throw new RecipeUpstreamError('Live evidence exceeded the response limit.');
    return { output, responseBytes, upstreamCostUsd: scope.upstreamCostUsd };
  },
});
