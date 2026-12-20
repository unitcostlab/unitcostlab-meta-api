import { Parser } from 'htmlparser2';
import { z } from 'zod';
import { createRecipeCallScope, RecipeUpstreamError, type RecipeCallScope } from '../core/monid-recipes.js';
import type { AppRuntime } from '../core/runtime.js';
import { normalizePublicDomain, safePublicFetch } from '../core/safe-http.js';
import { isValidIsoDate } from '../core/temporal-rules.js';
import { normalizeEntityName } from '../tools/china-supplier-audit/sanctions-store.js';
import { OssPackageHealthInputSchema } from '../tools/oss-package-health-audit/schema.js';
import { extractPlansFromPageText } from '../tools/saas-pricing-diff/plans.js';
import { asArray, asRecord, defineRecipe, pickString, RecipeMetaSchema, RecipeSourceReceiptSchema, round2, truncateStr } from './types.js';

const cap = 0.015;
const maxPayloadBytes = 4096;
const inputSchema = z.strictObject({
  domain: z.string().trim().min(3).max(180).regex(/^[a-z0-9.-]+$/i)
    .refine(v => !!normalizePublicDomain(v), 'Supply a public domain without a path or port.')
    .describe('Public SaaS vendor domain only, e.g. slack.com. Used for pricing, traffic and vendor identity checks.'),
  g2_slug: z.string().regex(/^[a-z0-9][a-z0-9-]{0,99}$/i).optional()
    .describe('Optional G2 product slug if it differs from the domain brand. The vendor must still match.'),
});
const outputSchema = z.object({
  verdict: z.enum(['REVIEW_BEFORE_RENEWAL', 'NEGOTIATE_TERMS', 'LIMITED_EVIDENCE']),
  domain: z.string(), summary: z.string(),
  g2: z.object({ product: z.string(), slug: z.string(), rating_5: z.number(), reviews: z.number().int() }),
  traffic: z.object({ monthly_visits: z.number().int(), month: z.string().nullable(), change_pct: z.number().nullable() }).nullable(),
  team: z.object({ employees: z.number().int().nullable(), change_pct: z.number().nullable(),
    linkedin_job_sample: z.number().int().nullable() }).nullable(),
  reddit: z.object({ matched_posts: z.number().int(), switching_mentions: z.number().int() }).nullable(),
  public_pricing: z.array(z.object({ plan: z.string(), unit: z.string(),
    monthly_usd: z.number().nullable(), annual_usd: z.number().nullable() })).max(3),
  status_indicator: z.string().nullable(),
  pricing_page_osv: z.object({ npm_release: z.string(), advisories: z.number().int() }).nullable(),
  renewal_leverage: z.array(z.string()).max(6),
  data_freshness: z.object({ oldest_fetch: z.string().nullable(), window: z.string() }),
  limitations: z.array(z.string()).max(9),
  sources: z.array(RecipeSourceReceiptSchema).max(8), meta: RecipeMetaSchema,
});

function record(value: unknown) {
  const root = asRecord(value);
  const data = asRecord(root?.data) ?? root;
  if ([root, data].some(r => !r || r.error || r.found === false || r.success === false)) return null;
  return data;
}

function numeric(value: unknown) {
  if (typeof value === 'string' && /^\d{1,12}(?:\.\d{1,5})?$/.test(value)) return Number(value);
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 && value < 1e13 ? value : null;
}

function count(value: unknown) {
  const n = numeric(value);
  return n !== null && Number.isSafeInteger(n) ? n : null;
}

function identity(name: string) {
  return normalizeEntityName(name).replace(/ (?:inc|llc|corp|corporation|ltd|limited)$/, '').replaceAll(' ', '');
}

function g2Path(raw: string | null) {
  if (!raw || !URL.canParse(raw)) return null;
  const url = new URL(raw);
  if (url.protocol !== 'https:' || url.username || url.password || url.port ||
      !['g2.com', 'www.g2.com'].includes(url.hostname)) return null;
  return url.pathname.replace(/\/$/, '');
}

function rating(raw: unknown, domain: string, slug: string, linkedinName?: string) {
  const envelope = record(raw);
  const obj = envelope && 'results' in envelope ? record(envelope.results) : envelope;
  if (!obj) return null;
  const product = pickString(obj, ['name']);
  const vendor = pickString(obj, ['vendor_name']);
  const site = pickString(obj, ['website', 'product_website', 'vendor_website', 'domain']);
  const brand = identity(domain.split('.')[0]!);
  if (!product || !brand || pickString(obj, ['slug'])?.toLowerCase() !== slug ||
      (site && normalizePublicDomain(site) !== domain)) return null;
  const url = pickString(obj, ['url']);
  const path = g2Path(url);
  const productPath = '/products/' + slug;
  if (url && path !== productPath && path !== productPath + '/reviews') return null;
  if (!site && identity(vendor ?? product) !== brand) {
    // G2 may list a parent company as the seller. A shared keyword or a
    // traffic result cannot establish product identity in this case.
    const seller = g2Path(pickString(obj, ['vendor_url']))?.match(/^\/sellers\/([a-z0-9-]+)$/)?.[1];
    const alternatives = pickString(obj, ['alternatives_url']);
    if (!vendor || !seller || identity(seller) !== identity(vendor) ||
        !linkedinName || normalizeEntityName(linkedinName) !== normalizeEntityName(product) ||
        identity(product) !== brand || slug !== domain.split('.')[0] ||
        (alternatives && g2Path(alternatives) !== productPath + '/competitors/alternatives') ||
        path !== productPath || g2Path(pickString(obj, ['reviews_url'])) !== productPath + '/reviews') return null;
  }
  const reviews = count(obj.review_count);
  const scale = numeric(obj.rating_scale ?? 5);
  const stars = numeric(obj.rating);
  if (!reviews || !stars || (scale !== 5 && scale !== 10) || stars > scale) return null;
  return { domainMatched: !!site, product: truncateStr(product, 55), slug, rating_5: round2(stars * 5 / scale), reviews };
}

// Similarweb uses Unix seconds for monthUtc and snapshotUtc. Never infer a
// monthly change from array position, missing months or conflicting snapshots.
function month(value: unknown, now: number) {
  const seconds = count(value);
  if (!seconds || seconds * 1000 > now) return null;
  const date = new Date(seconds * 1000);
  if (date.getUTCDate() !== 1) return null;
  return date.getUTCFullYear() * 12 + date.getUTCMonth();
}

function change(rows: unknown, key: 'visits' | 'employee_count', now: number, current: number | null, snapshot?: number | null) {
  const history = new Map<number, number>();
  for (const raw of asArray(rows).slice(0, 12)) {
    const row = asRecord(raw);
    const m = month(row?.monthUtc, now);
    const value = count(row?.[key]);
    if (!m || value === null || (history.has(m) && history.get(m) !== value)) return null;
    history.set(m, value);
  }
  const latest = Math.max(...history.keys());
  const latestValue = history.get(latest), prior = history.get(latest - 1);
  if (!prior || current === null || latestValue !== current || (snapshot != null && snapshot !== latest)) return null;
  return { latest, percent: round2((current - prior) * 100 / prior) };
}

const SUNSET_NOTICE_RE =
  /\b(?:end[\s-]*of[\s-]*life|end[\s-]*of[\s-]*support|service\s+sunset|product\s+sunset|sunsetting|officially\s+deprecated|will\s+be\s+discontinued|being\s+discontinued|permanently\s+shutting\s+down|shutting\s+down\s+(?:this\s+)?(?:service|product|platform)|sunset\s+date)\b/i;

function confirmsSunset(text: string, domain: string): boolean {
  const product = domain.split('.')[0]!.replace(/[^a-z0-9]/gi, '').toLowerCase();
  return text.split(/[.!?;\n]+/).some(sentence => {
    if (!SUNSET_NOTICE_RE.test(sentence) && !/\bwill\s+(?:sunset|be discontinued)\b/i.test(sentence)) return false;
    if (/\b(?:no|never|not|won['’]t|isn['’]t|without|if|unless|may(?!\s+\d)|might|could|would|policy|policies|terms|hypothetical|possible|cancelled|canceled|rescinded|rumou?rs?)\b/i.test(sentence)) return false;
    const numeric = /\b(20\d{2})[-/](\d{1,2})[-/](\d{1,2})\b/.exec(sentence);
    const named = /\b(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(20\d{2})\b/i.exec(sentence);
    const months = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
    const year = numeric?.[1] ?? named?.[3];
    const month = numeric?.[2] ?? String(months.indexOf(named?.[1]?.slice(0, 3).toLowerCase() ?? '') + 1);
    const day = numeric?.[3] ?? named?.[2];
    if (!year || !day || !isValidIsoDate(year + '-' + month.padStart(2, '0') + '-' + day.padStart(2, '0'))) return false;
    return /\b(?:this|our|the)\s+(?:product|service|platform)\b/i.test(sentence) ||
      sentence.toLowerCase().split(/[^a-z0-9-]+/).some(token => token.replaceAll('-', '') === product);
  });
}

const MATERIAL_DECLINE_PCT = -5;
const RECENT_HISTORY_MONTHS = 12;

function utcMonthIndex(ms: number) {
  const d = new Date(ms);
  return d.getUTCFullYear() * 12 + d.getUTCMonth();
}

function stripNonVisibleHtml(html: string) {
  return html
    .slice(0, 128 * 1024)
    .replace(/<(script|style|noscript|template)\b[^>]*>[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ');
}

function traffic(raw: unknown, domain: string, now: number) {
  const obj = record(raw);
  const visits = count(obj?.monthlyVisits);
  if (!obj || visits === null || normalizePublicDomain(pickString(obj, ['domain']) ?? '') !== domain) return null;
  const snapshot = month(obj.snapshotUtc, now);
  const delta = obj.snapshotUtc != null && !snapshot ? null : change(obj.visitsHistory, 'visits', now, visits, snapshot);
  const m = snapshot ?? delta?.latest;
  const recentChange = delta !== null && utcMonthIndex(now) - delta.latest <= RECENT_HISTORY_MONTHS;
  return {
    monthly_visits: visits,
    month: m ? new Date(Date.UTC(Math.floor(m / 12), m % 12)).toISOString().slice(0, 7) : null,
    change_pct: delta?.percent ?? null,
    change_recent: recentChange,
  };
}

function verifiedCompany(raw: unknown, domain: string) {
  const obj = record(raw);
  const company = asRecord(obj?.company) ? record(obj?.company) : obj;
  const name = pickString(company, ['name', 'company_name']);
  const site = pickString(company, ['website', 'domain', 'website_url', 'websiteUrl']);
  if (!company || !site || normalizePublicDomain(site) !== domain || !name || !identity(name)) return null;
  return { company, name };
}

function team(profile: ReturnType<typeof verifiedCompany>, jobs: unknown, domain: string, now: number) {
  if (!profile) return null;
  const { company, name } = profile;
  const employees = count(company.employee_count ?? company.employeeCount ?? company.employees);
  const ids = new Set<string>();
  for (const rawJob of asArray(record(jobs)?.jobs).slice(0, 10)) {
    const job = asRecord(rawJob);
    const employer = pickString(job, ['company', 'company_name']);
    const jobDomain = pickString(job, ['company_website', 'company_domain']);
    const id = job?.job_id;
    if (!employer || identity(employer) !== identity(name) || !pickString(job, ['title']) ||
        (jobDomain && normalizePublicDomain(jobDomain) !== domain)) continue;
    if ((typeof id === 'string' && /^[\w-]{1,80}$/.test(id)) || (typeof id === 'number' && Number.isSafeInteger(id) && id > 0))
      ids.add(String(id));
  }
  const headcountDelta = change(company.employee_history, 'employee_count', now, employees);
  const recentChange = headcountDelta !== null && utcMonthIndex(now) - headcountDelta.latest <= RECENT_HISTORY_MONTHS;
  return {
    employees,
    change_pct: headcountDelta?.percent ?? null,
    change_recent: recentChange,
    linkedin_job_sample: ids.size || null,
  };
}

function discussion(raw: unknown, domain: string, now: number) {
  const posts = record(raw)?.posts;
  if (!Array.isArray(posts)) return null;
  const ids = new Set<string>(), texts = new Set<string>();
  let mentions = 0;
  for (const rawPost of posts.slice(0, 25)) {
    const post = asRecord(rawPost);
    const id = pickString(post, ['id']);
    const created = count(post?.createdUtc);
    if (!created || created * 1000 > now || now - created * 1000 > 30 * 86_400_000 || !id || ids.has(id)) continue;
    const text = [post?.title, post?.selftext].map(v => typeof v === 'string' ? v.slice(0, 1800) : '').join(' ')
      .toLowerCase().replace(/\s+/g, ' ').trim();
    if (texts.has(text) || !text.split(/[^a-z0-9.-]+/).some(token => token.replace(/^www\.|\.$/g, '') === domain)) continue;
    texts.add(text);
    ids.add(id);
    if (/\b(?:cancel(?:led|ing|lation)?|switch(?:ing|ed)?|migrat(?:e|ed|ing)|non-renewal|alternatives?)\b/.test(text)) mentions++;
  }
  return ids.size ? { matched_posts: ids.size, switching_mentions: mentions } : null;
}

async function statusPage(fetcher: typeof safePublicFetch, domain: string, scope: RecipeCallScope) {
  const source = { source: 'Vendor Statuspage', kind: 'official_live', cost_usd: 0 } as const;
  try {
    const target = 'https://status.' + domain + '/api/v2/status.json';
    const res = await fetcher(target, { timeoutMs: 3500, maxBytes: 32 * 1024, maxRedirects: 0 });
    if (!res.ok || res.truncated || res.finalUrl !== target) throw Error('Status unavailable');
    const value = record(JSON.parse(res.bodyText));
    const statusObj = asRecord(value?.status);
    const indicator = pickString(statusObj, ['indicator']);
    const description = pickString(statusObj, ['description']) ?? '';
    const incidentsText = asArray(value?.incidents)
      .slice(0, 8)
      .map(i => pickString(asRecord(i), ['name', 'title', 'body']) ?? '')
      .join('\n');
    const site = pickString(asRecord(value?.page), ['url']);
    if (!indicator || !['none', 'minor', 'major', 'critical', 'maintenance'].includes(indicator) ||
        (site && normalizePublicDomain(site) !== 'status.' + domain)) throw Error('Unconfirmed status');
    const sunsetNotice = confirmsSunset(description + '\n' + incidentsText, domain);
    scope.recordSource({ ...source, status: 'OK', fetched_at: new Date().toISOString() });
    return { indicator, sunsetNotice };
  } catch {
    scope.recordSource({ ...source, status: 'UNAVAILABLE' });
    return { indicator: null, sunsetNotice: false };
  }
}

// Only a pinned npm script actually referenced on the pricing page qualifies.
// Never turn the hostname into a package guess or fetch an arbitrary script.
async function osv(runtime: AppRuntime, html: string, scope: RecipeCallScope) {
  const source = { source: 'Pricing script npm / OSV', kind: 'official_live', cost_usd: 0 } as const;
  const pins: { name: string; version: string }[] = [];
  const parser = new Parser({ onopentag(tag, attrs) {
    if (pins.length || tag !== 'script' || !attrs.src || attrs.src.length > 320) return;
    const match = /^https:\/\/(?:cdn\.jsdelivr\.net\/npm\/|unpkg\.com\/)((?:@[a-z0-9_-]+\/)?[a-z0-9][a-z0-9._-]{0,60})@(\d+\.\d+\.\d+)(?:\/|$)/.exec(attrs.src);
    if (match && match[1]!.length + match[2]!.length <= 90) pins.push({ name: match[1]!, version: match[2]! });
  } });
  parser.end(html);
  const pin = pins[0];
  if (!pin) {
    scope.recordSource({ ...source, status: 'SKIPPED', note: 'No pinned npm script.' });
    return null;
  }
  try {
    const { output } = await runtime.ossPackageHealthAuditService.audit(OssPackageHealthInputSchema.parse({
      packages: [{ ecosystem: 'npm', ...pin }], min_openssf_score: 0, include_live_lookup: true,
    }));
    const pkg = output.packages[0];
    if (!pkg || pkg.name !== pin.name || pkg.resolved_version !== pin.version || pkg.security.osv_status !== 'CHECKED')
      throw Error('Unverified npm release');
    scope.recordSource({ ...source, status: 'OK', fetched_at: new Date().toISOString() });
    return { npm_release: pin.name + '@' + pin.version, advisories: pkg.security.vuln_count };
  } catch {
    scope.recordSource({ ...source, status: 'UNAVAILABLE' });
    return null;
  }
}

async function pricing(runtime: AppRuntime, domain: string, scope: RecipeCallScope) {
  const source = { source: 'Vendor /pricing', kind: 'official_live', cost_usd: 0 } as const;
  const sameSite = (url: URL) => url.protocol === 'https:' && !url.username && !url.password && !url.port &&
    (url.hostname === domain || url.hostname === 'www.' + domain);
  let html = '';
  let sunsetNotice = false;
  let plans: z.output<typeof outputSchema>['public_pricing'] = [];
  try {
    const res = await (runtime.recipePublicFetcher ?? safePublicFetch)('https://' + domain + '/pricing', {
      maxBytes: 512 * 1024, timeoutMs: 4500, maxRedirects: 2,
      allowRedirect: (_, next) => sameSite(next),
    });
    if (!res.ok || res.truncated || !sameSite(new URL(res.finalUrl))) throw Error('Pricing unavailable');
    const isHtml = /html/i.test(res.contentType);
    if (isHtml) html = res.bodyText;
    const visibleText = isHtml ? stripNonVisibleHtml(res.bodyText) : res.bodyText.slice(0, 128 * 1024);
    sunsetNotice = confirmsSunset(visibleText, domain);
    plans = extractPlansFromPageText(res.bodyText, isHtml)
      .filter(p => !p.capture_warning && (p.monthly_price_usd !== null || p.annual_price_usd !== null))
      .slice(0, 3).map(p => ({ plan: p.name, unit: p.billing_unit, monthly_usd: p.monthly_price_usd, annual_usd: p.annual_price_usd }));
    scope.recordSource({ ...source, status: plans.length || sunsetNotice ? 'OK' : 'UNAVAILABLE', fetched_at: new Date().toISOString() });
  } catch {
    scope.recordSource({ ...source, status: 'UNAVAILABLE' });
  }
  return { plans, script: await osv(runtime, html, scope), sunsetNotice };
}

export const r07 = defineRecipe({
  id: 'R07', slug: 'saas-renewal-churn-intel', mcpName: 'saas_renewal_churn_intel',
  shortLabel: 'R07 SaaS Renewal', title: 'SaaS Renewal Leverage and Churn Risk Signals',
  domain: 'SaaS procurement', audience: 'Software buyers, FinOps and vendor management teams',
  matrixGroup: 'devops-software', creditsPerCall: 25, upstreamCostCapUsd: cap, maxPayloadBytes,
  latencyTarget: '3–16s live multi-source', tags: ['saas', 'renewal', 'churn', 'g2', 'similarweb', 'procurement', 'monid-recipe'],
  requiredIngredients: ['g2_profile'], optionalIngredients: ['similarweb_overview', 'linkedin_company', 'linkedin_jobs', 'reddit_search'],
  freeSources: ['Vendor pricing page', 'Vendor Statuspage API', 'npm and OSV for pinned pricing page scripts'],
  description: 'Combine G2 ratings with traffic, hiring, Reddit discussion, public prices and service status to prepare SaaS renewal negotiations.',
  inputExample: { domain: 'slack.com' }, inputSchema, outputSchema,
  discoverability: {
    slug: 'saas-renewal-churn-intel', mcpName: 'saas_renewal_churn_intel',
    useWhen: 'Use before a SaaS contract renewal to assess churn signals, public pricing and negotiation leverage.',
    minimumInput: 'Supply the vendor domain.',
    valueAndOutput: 'Checks G2 reputation, Similarweb traffic, LinkedIn hiring, Reddit and vendor status to suggest renewal terms.',
    scopeBoundary: 'No measured churn rate, guaranteed savings or security clearance.',
    studioRouting: 'For hiring velocity and funding use hiring_funding_velocity.',
    llmsRoutingTask: 'Screen SaaS churn signals and find renewal negotiation leverage',
    registryTitle: 'SaaS Churn Risk & Renewal Leverage | UnitCostLab',
    registryDescription: 'Check G2, vendor pricing, traffic and service signals before SaaS renewal ($0.25/call).',
  },
  async execute(runtime, input) {
    if (!runtime.recipeRunner) throw new RecipeUpstreamError('Live Monid SaaS renewal ingredients are unavailable. Zero credits charged.');
    const started = performance.now(), now = Date.now();
    const domain = normalizePublicDomain(input.domain)!;
    const brand = domain.split('.')[0]!;
    const slug = input.g2_slug?.toLowerCase() ?? brand;
    const scope = createRecipeCallScope({ runner: runtime.recipeRunner, cache: runtime.recipeCache, maxUpstreamCostUsd: cap });
    const [profile, visits, company, jobs, posts] = await Promise.all([
      scope.callMonid('g2_profile', { url: slug }),
      scope.callMonid('similarweb_overview', { domain }),
      scope.callMonid('linkedin_company', { company: brand }),
      scope.callMonid('linkedin_jobs', { q: brand.replaceAll('-', ' '), page: 1 }),
      scope.callMonid('reddit_search', { query: '"' + domain + '"', sort: 'relevance', timeframe: 'month' }),
    ]);
    const linkedin = verifiedCompany(company?.value, domain);
    const matched = rating(profile?.value, domain, slug, linkedin?.name);
    if (!matched) throw new RecipeUpstreamError('No live G2 rating matched this vendor and product. Zero credits charged.');
    const { domainMatched, ...g2 } = matched;
    const [page, statusResult] = await Promise.all([
      pricing(runtime, domain, scope), statusPage(runtime.recipePublicFetcher ?? safePublicFetch, domain, scope),
    ]);
    const status = statusResult.indicator;
    const sunsetDetected = statusResult.sunsetNotice || page.sunsetNotice;
    const webRaw = traffic(visits?.value, domain, now);
    const staffRaw = team(linkedin, jobs?.value, domain, now);
    const web = webRaw ? { monthly_visits: webRaw.monthly_visits, month: webRaw.month, change_pct: webRaw.change_pct } : null;
    const staff = staffRaw
      ? { employees: staffRaw.employees, change_pct: staffRaw.change_pct, linkedin_job_sample: staffRaw.linkedin_job_sample }
      : null;
    const reddit = discussion(posts?.value, domain, now);
    if (!domainMatched && !staff && !web && !page.plans.length && !status && !sunsetDetected)
      throw new RecipeUpstreamError('No live vendor domain evidence corroborated the G2 product. Zero credits charged.');
    const limitations = ['Public signals cannot measure customer churn, private prices or SLA compliance.'];
    if (!web) limitations.push('No matched Similarweb traffic.');
    else if (web.change_pct === null) limitations.push('No comparable monthly traffic history.');
    else if (web.change_pct < 0 && (!webRaw?.change_recent || web.change_pct > MATERIAL_DECLINE_PCT)) {
      limitations.push(
        !webRaw?.change_recent
          ? `Traffic change (${web.change_pct}% in ${web.month ?? 'prior period'}) is >12 months old and ignored for renewal risk escalation.`
          : `Sub-material monthly traffic movement (${web.change_pct}%) does not trigger major renewal risk (requires <= ${MATERIAL_DECLINE_PCT}%).`,
      );
    }
    if (!staff) limitations.push('LinkedIn vendor unverified. Staff and jobs excluded.');
    else {
      if (staff.change_pct === null) limitations.push('No verified monthly headcount history.');
      else if (staff.change_pct < 0 && (!staffRaw?.change_recent || staff.change_pct > MATERIAL_DECLINE_PCT)) {
        limitations.push(
          !staffRaw?.change_recent
            ? `Headcount change (${staff.change_pct}%) is >12 months old and ignored for renewal risk escalation.`
            : `Sub-material headcount movement (${staff.change_pct}%) does not trigger major renewal risk.`,
        );
      }
      limitations.push(staff.linkedin_job_sample ? 'LinkedIn jobs cover one keyword page.' : 'No matched LinkedIn posting IDs.');
    }
    if (!reddit) limitations.push('No recent domain-matched Reddit posts.');
    if (!page.plans.length) limitations.push('No unambiguous public USD pricing.');
    if (!status) limitations.push('Vendor status unavailable.');
    limitations.push(page.script ? 'OSV covers one pricing-page script only.' : 'No checked pricing-page npm release.');
    const terms: string[] = [];
    if (sunsetDetected) {
      terms.push('Official vendor sunset or end-of-life notice detected; escalate immediately and negotiate migration/exit rights.');
    }
    if (status && ['major', 'critical'].includes(status)) terms.push('Request incident history and SLA credits before signing.');
    if (page.script?.advisories) terms.push('Request remediation evidence for the pricing-page dependency.');
    if (g2.reviews >= 10 && g2.rating_5 < 3.5) terms.push('Request customer references and an early exit clause for low G2 ratings.');
    if (reddit?.switching_mentions) terms.push('Check switching discussions and negotiate export rights.');
    const hasMaterialRecentTrafficDrop = Boolean(webRaw?.change_recent && (webRaw.change_pct ?? 0) <= MATERIAL_DECLINE_PCT);
    const hasMaterialRecentStaffDrop = Boolean(staffRaw?.change_recent && (staffRaw.change_pct ?? 0) <= MATERIAL_DECLINE_PCT);
    if (hasMaterialRecentTrafficDrop || hasMaterialRecentStaffDrop)
      terms.push('Check the monthly decline with the vendor and request shorter terms.');
    const review = terms.length > 0;
    if (page.plans.length) terms.push('Compare the quote against the public billing unit and request a rate lock.');
    const sources = scope.receipts.map(r => {
      if (r.kind !== 'monid') return r;
      if (r.note || (!staff && r.source.endsWith('/linkedin/company')) ||
          (!staff?.linkedin_job_sample && r.source.endsWith('/linkedin/jobs')) ||
          (!web && r.source.endsWith('/similarweb.overview')) ||
          (!reddit && r.source.endsWith('/reddit.search')))
        return { ...r, status: 'UNAVAILABLE' as const, note: 'No matched evidence.' };
      return r;
    });
    const output = outputSchema.parse({
      verdict: review ? 'REVIEW_BEFORE_RENEWAL' : terms.length ? 'NEGOTIATE_TERMS' : 'LIMITED_EVIDENCE',
      domain, summary: domain + ' G2 ' + g2.rating_5 + '/5 from ' + g2.reviews + ' reviews. ' +
        (terms[0] ?? 'Obtain a current quote and SLA before renewal.'),
      g2, traffic: web, team: staff, reddit, public_pricing: page.plans, status_indicator: status,
      pricing_page_osv: page.script, renewal_leverage: terms.slice(0, 6),
      data_freshness: { oldest_fetch: scope.receipts.flatMap(r => r.fetched_at ? [r.fetched_at] : []).sort()[0] ?? null,
        window: 'Reddit 30 days. Changes compare adjacent months. Pricing and status are point-in-time.' },
      limitations: limitations.slice(0, 9), sources,
      meta: { recipe_id: 'R07', schema_version: '1.0', generated_at: new Date().toISOString(),
        latency_ms: Math.max(1, Math.round(performance.now() - started)), upstream_cost_usd: scope.upstreamCostUsd,
        upstream_cost_cap_usd: cap, cache_hits: scope.cacheHits, sources_total: scope.receipts.length,
        sources_succeeded: sources.filter(r => r.status === 'OK' || r.status === 'CACHED').length },
    });
    const responseBytes = Buffer.byteLength(JSON.stringify(output));
    if (responseBytes > maxPayloadBytes) throw new RecipeUpstreamError('Live evidence exceeded the response limit.');
    return { output, responseBytes, upstreamCostUsd: scope.upstreamCostUsd };
  },
});
