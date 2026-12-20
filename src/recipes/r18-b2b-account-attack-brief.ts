import { z } from 'zod';
import { createRecipeCallScope, RecipeUpstreamError } from '../core/monid-recipes.js';
import { normalizePublicDomain } from '../core/safe-http.js';
import { DomainNotFoundError } from '../tools/cn-us-landed-cost/service.js';
import {
  asArray,
  asRecord,
  assertMultiSourceQuorum,
  defineRecipe,
  pickNumber,
  pickString,
  RecipeMetaSchema,
  RecipeSourceReceiptSchema,
  round2,
  truncateStr,
} from './types.js';

const CAP_USD = 0.12;
const MAX_PAYLOAD_BYTES = 4096;

const inputSchema = z.strictObject({
  domain: z.string().trim().min(3).max(180)
    .describe('Target B2B enterprise account website domain (e.g. "datadoghq.com" or "cloudflare.com").'),
  company_name: z.string().trim().min(2).max(120).optional()
    .describe('Optional display or legal name of the target account (defaults to domain label).'),
  product_pitch_category: z.string().trim().min(2).max(80).optional()
    .describe('Optional solution category you are pitching (e.g. "observability", "CRM", "payments") to tailor displacement hooks.'),
  active_rfp_notice: z.string().trim().min(5).max(200).optional()
    .describe('Optional verified active RFP or public procurement notice for this account, which overrides low-priority momentum baselines.'),
});

const outputSchema = z.object({
  verdict: z.enum([
    'HIGH_PRIORITY_BUYING_WINDOW',
    'ACTIVE_ACCOUNT_QUALIFY',
    'LOW_BUDGET_OR_CONSOLIDATING',
    'LIMITED_EVIDENCE',
  ]),
  domain: z.string(),
  company_name: z.string(),
  summary: z.string(),
  account_intelligence: z.object({
    employee_count: z.number().int().nullable(),
    open_jobs_count: z.number().int().nullable(),
    hiring_departments: z.array(z.string()).max(6),
    total_funding_usd: z.number().nullable(),
    latest_round: z.string().nullable(),
    latest_valuation_usd: z.number().nullable(),
    domain_rating: z.number().nullable(),
    monthly_web_visits: z.number().int().nullable(),
    g2_rating: z.number().nullable(),
    g2_reviews: z.number().int().nullable(),
  }),
  tech_stack: z.object({
    detected_count: z.number().int(),
    technologies: z.array(z.string()).max(15),
    categories: z.array(z.string()).max(8),
  }),
  outbound_hooks: z.array(z.string()).max(6),
  limitations: z.array(z.string()).max(6),
  sources: z.array(RecipeSourceReceiptSchema).max(8),
  meta: RecipeMetaSchema,
});

function slugFromDomain(domain: string): string {
  const first = domain.split('.')[0] ?? domain;
  return first.toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '') || domain;
}

function collectTechStack(raw: unknown): { technologies: string[]; categories: string[] } {
  const techs = new Set<string>();
  const cats = new Set<string>();
  const root = Array.isArray(raw) ? asRecord(raw[0]) : asRecord(raw);
  const firstTask = asRecord(asArray(root?.tasks)[0]);
  const taskResult = asRecord(asArray(firstTask?.result)[0]) ?? root;
  const stackNode = asRecord(taskResult?.technologies ?? taskResult?.data ?? taskResult);

  const walk = (node: unknown, categoryHint?: string, depth = 0): void => {
    if (depth > 4 || techs.size >= 40) return;
    if (typeof node === 'string' && node.trim()) {
      techs.add(node.trim());
      if (categoryHint) cats.add(categoryHint);
      return;
    }
    if (Array.isArray(node)) {
      for (const item of node.slice(0, 20)) {
        if (typeof item === 'string' && item.trim()) {
          techs.add(item.trim());
          if (categoryHint) cats.add(categoryHint);
        } else {
          const rec = asRecord(item);
          const name = pickString(rec, ['name', 'technology', 'title']);
          if (name) {
            techs.add(name);
            const cat = pickString(rec, ['category', 'group']) ?? categoryHint;
            if (cat) cats.add(cat);
          }
        }
      }
      return;
    }
    const rec = asRecord(node);
    if (!rec) return;
    for (const [k, v] of Object.entries(rec)) {
      if (['domain', 'target', 'status', 'country_iso_code', 'language_code', 'phone_numbers', 'emails'].includes(k)) continue;
      walk(v, depth === 0 ? k : categoryHint ?? k, depth + 1);
    }
  };

  if (stackNode) walk(stackNode);
  return { technologies: [...techs], categories: [...cats] };
}

function normalizeEmployerKey(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/[^a-z0-9\s]+/g, ' ')
    .replace(/\b(?:inc|incorporated|llc|ltd|limited|corp|corporation|plc|co|technologies|technology|hq)\b/g, ' ')
    .replace(/\s+/g, '')
    .trim();
}

function parseFundingDateMs(rec: Record<string, unknown> | null): { ms: number | null; iso: string | null } {
  if (!rec) return { ms: null, iso: null };
  const raw = pickString(rec, [
    'last_funding_date', 'latest_round_date', 'announced_date', 'funded_at', 'last_round_date', 'funding_date', 'date',
  ]);
  if (!raw) return { ms: null, iso: null };
  if (/^\d{4}$/.test(raw)) {
    const ms = Date.parse(`${raw}-06-15T00:00:00Z`);
    return Number.isFinite(ms) ? { ms, iso: raw } : { ms: null, iso: null };
  }
  const ms = Date.parse(raw);
  if (!Number.isFinite(ms)) return { ms: null, iso: null };
  return { ms, iso: new Date(ms).toISOString().slice(0, 10) };
}

function inferDepartments(
  jobsRaw: unknown,
  targetCompanyName: string,
  targetDomain: string,
): { count: number; departments: string[]; excludedOtherCompany: number } {
  const root = asRecord(jobsRaw);
  const rows = asArray(root?.jobs ?? root?.results ?? root?.data ?? root?.items ?? jobsRaw);
  const counts = new Map<string, number>();
  const aliases = new Set(
    [normalizeEmployerKey(targetCompanyName), normalizeEmployerKey(targetDomain.split('.')[0] ?? '')].filter(
      (s) => s.length >= 2,
    ),
  );
  const buckets: Array<[string, RegExp]> = [
    ['Engineering & AI', /\b(engineer|developer|ml|ai|sre|devops|platform|security|architect|data)\b/i],
    ['Sales & GTM', /\b(account executive|sales|sdr|bdr|revenue|partnerships|gtm|solutions)\b/i],
    ['Product & Design', /\b(product manager|designer|ux|pm|researcher)\b/i],
    ['Marketing & Growth', /\b(marketing|growth|demand|brand|seo|content)\b/i],
    ['Finance & Legal', /\b(finance|accounting|controller|counsel|legal|compliance|procurement)\b/i],
  ];
  let matchedCount = 0;
  let excludedOtherCompany = 0;
  for (const row of rows.slice(0, 40)) {
    const rec = asRecord(row);
    const jobDomainRaw = pickString(rec, ['company_domain', 'company_website', 'domain', 'website']);
    const jobDomain = jobDomainRaw ? normalizePublicDomain(jobDomainRaw) : null;
    if (jobDomain && jobDomain !== targetDomain) {
      excludedOtherCompany += 1;
      continue;
    }
    const employer = pickString(rec, ['company', 'company_name', 'employer', 'employer_name', 'organization']);
    if (!jobDomain && !employer) {
      excludedOtherCompany += 1;
      continue;
    }
    if (employer) {
      const empKey = normalizeEmployerKey(employer);
      const aligned = empKey.length >= 2 && aliases.has(empKey);
      if (!aligned) {
        excludedOtherCompany += 1;
        continue;
      }
    }
    matchedCount += 1;
    const title = pickString(rec, ['title', 'job_title', 'name']) ?? '';
    for (const [label, rx] of buckets) {
      if (rx.test(title)) {
        counts.set(label, (counts.get(label) ?? 0) + 1);
      }
    }
  }
  const topDepts = [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([label, n]) => `${label} (${n})`);
  return { count: matchedCount, departments: topDepts.slice(0, 6), excludedOtherCompany };
}

export const r18 = defineRecipe({
  id: 'R18',
  slug: 'b2b-account-attack-brief',
  mcpName: 'build_b2b_account_attack_brief',
  shortLabel: 'B2B Account Brief',
  title: 'B2B Enterprise Account Attack Brief (Tech Stack × Funding × Hiring × G2)',
  domain: 'B2B Revenue Intelligence & ABM Research',
  audience: 'Enterprise AEs, RevOps teams, B2B growth marketers, and autonomous outbound sales agents',
  matrixGroup: 'trade-sourcing',
  creditsPerCall: 60,
  upstreamCostCapUsd: CAP_USD,
  latencyTarget: '4–14s live multi-source',
  maxPayloadBytes: MAX_PAYLOAD_BYTES,
  tags: ['recipes', 'pro', 'b2b', 'abm', 'technographics', 'funding'],
  requiredIngredients: ['dataforseo_domain_tech', 'linkedin_company', 'similarweb_overview', 'g2_profile'],
  optionalIngredients: ['fundable_company', 'ahrefs_domain_rating', 'linkedin_jobs'],
  freeSources: ['Deterministic enterprise buying-window & outbound displacement hook engine'],
  description: 'Fuses live DataForSEO tech stack, Fundable funding/valuation, LinkedIn headcount & department hiring, G2 buyer sentiment, Ahrefs DR and Similarweb traffic into a ready-to-pitch B2B account attack brief.',
  inputExample: {
    domain: 'cloudflare.com',
    company_name: 'Cloudflare',
    product_pitch_category: 'observability',
  },
  inputSchema,
  outputSchema,
  discoverability: {
    slug: 'b2b-account-attack-brief',
    mcpName: 'build_b2b_account_attack_brief',
    useWhen: 'Use before outbound enterprise sales or ABM pitches to map a target company tech stack, funding runway, hiring focus and buyer pain.',
    minimumInput: 'Requires company domain (optional company_name and product_pitch_category).',
    valueAndOutput: 'Fuses DataForSEO tech stack, Fundable funding, LinkedIn headcount/jobs, G2 reviews and Ahrefs DR into a targeted attack brief.',
    scopeBoundary: 'Not for KYB supplier sanctions screening or personal lead emails.',
    studioRouting: 'For KYB/sanctions, use audit_company_live_due_diligence; for churn signals, use saas_renewal_churn_intel.',
    llmsRoutingTask: 'Build an outbound B2B enterprise account brief from tech stack, funding, hiring departments and G2 sentiment',
    registryTitle: 'B2B Enterprise Account Attack Brief | UnitCostLab',
    registryDescription: 'Tech stack × Fundable funding × LinkedIn jobs × G2 ABM attack brief — $0.60/call ($0 on errors).',
  },
  async execute(runtime, input) {
    if (!runtime.recipeRunner) {
      throw new RecipeUpstreamError('Monid recipe runner is not configured.');
    }
    const cleanDomain = normalizePublicDomain(input.domain);
    if (!cleanDomain) {
      throw new DomainNotFoundError('INVALID_INPUT', 'Invalid public company domain supplied.', 400);
    }
    const startedAt = Date.now();
    const slug = slugFromDomain(cleanDomain);
    const companyName = input.company_name?.trim() || slug;
    const todayIso = new Date().toISOString().slice(0, 10);

    const scope = createRecipeCallScope({
      runner: runtime.recipeRunner,
      cache: runtime.recipeCache,
      maxUpstreamCostUsd: CAP_USD,
    });

    const [techRes, liCompRes, fundRes, drRes, liJobsRes, g2Res, swRes] = await Promise.all([
      scope.callMonid('dataforseo_domain_tech', { target: cleanDomain }, { required: true }),
      scope.callMonid('linkedin_company', { company: slug }, { required: true }),
      scope.callMonid('fundable_company', { domain: cleanDomain }, { required: false }),
      scope.callMonid('ahrefs_domain_rating', { target: cleanDomain, date: todayIso }, { required: false }),
      scope.callMonid('linkedin_jobs', { q: companyName, page: 1 }, { required: false }),
      scope.callMonid('g2_profile', { url: slug }, { required: true }),
      scope.callMonid('similarweb_overview', { domain: cleanDomain }, { required: true }),
    ]);
    assertMultiSourceQuorum(scope, 2, 'R18 b2b-account-attack-brief');

    const tech = collectTechStack(techRes?.value);

    const liRoot = asRecord(liCompRes?.value);
    const liData = asRecord(liRoot?.company ?? liRoot?.data ?? liRoot);
    const employees = pickNumber(liData, ['employee_count', 'employeeCount', 'employees', 'staff_count', 'staffCount', 'company_size']);
    const resolvedName = pickString(liData, ['name', 'company_name']) ?? companyName;

    const jobs = inferDepartments(liJobsRes?.value, resolvedName, cleanDomain);

    const fundRoot = asRecord(fundRes?.value);
    const fundData = asRecord(fundRoot?.company ?? fundRoot?.data ?? fundRoot);
    const totalFunding = pickNumber(fundData, ['total_funding_usd', 'totalFundingUsd', 'total_funding', 'total_raised', 'funding_total']);
    const latestRound = pickString(fundData, ['latest_round', 'latest_stage', 'last_funding_type', 'stage', 'funding_stage']);
    const valuation = pickNumber(fundData, ['latest_valuation_usd', 'latestValuationUsd', 'valuation', 'post_money_valuation']);
    const fundingDate = parseFundingDateMs(fundData);
    const isFundingStale = fundingDate.ms !== null && Date.now() - fundingDate.ms > 730 * 86_400_000;
    const recentFunding = fundingDate.ms !== null && fundingDate.ms <= Date.now() && !isFundingStale;
    const activeRfp =
      input.active_rfp_notice?.trim() ||
      pickString(liData, ['active_rfp', 'rfp_notice', 'procurement_notice']) ||
      pickString(fundData, ['active_rfp', 'rfp_notice', 'procurement_notice']);

    const drRoot = asRecord(drRes?.value);
    const drInner = asRecord(drRoot?.domain_rating ?? drRoot?.data ?? drRoot);
    const domainRating = pickNumber(drInner, ['domain_rating', 'dr']);

    const swRoot = asRecord(swRes?.value);
    const swData = asRecord(swRoot?.data ?? swRoot?.overview ?? swRoot);
    const monthlyVisits = pickNumber(swData, ['monthly_visits', 'monthlyVisits', 'visits', 'total_visits', 'totalVisits']);

    const g2Root = asRecord(g2Res?.value);
    const g2Data = asRecord(g2Root?.data ?? g2Root?.product ?? g2Root);
    const g2Rating = pickNumber(g2Data, ['rating', 'star_rating', 'score']);
    const g2Reviews = pickNumber(g2Data, ['review_count', 'reviews_count', 'total_reviews']);

    // Outbound hooks synthesis
    const hooks: string[] = [];
    if (activeRfp) {
      hooks.push(`Verified active procurement/RFP notice ("${truncateStr(activeRfp, 80)}") — overrides low-momentum baseline into immediate buying window.`);
    }
    if (totalFunding !== null && totalFunding >= 10_000_000 && recentFunding) {
      hooks.push(`Capitalized account ($${round2(totalFunding / 1e6)}M raised${latestRound ? `, ${latestRound}` : ''}) with enterprise procurement capacity.`);
    }
    if (jobs.count >= 5 && jobs.departments.length > 0) {
      hooks.push(`Active expansion in ${jobs.departments.slice(0, 2).join(' and ')} (${jobs.count} matched open roles) — align pitch to scaling bottlenecks.`);
    }
    if (tech.technologies.length > 0) {
      hooks.push(`Verified live stack (${tech.technologies.slice(0, 5).join(', ')}) enables tailored integration or displacement messaging.`);
    }
    if (input.product_pitch_category) {
      const catRx = new RegExp(input.product_pitch_category.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      const matched = tech.technologies.filter((t) => catRx.test(t));
      hooks.push(
        matched.length > 0
          ? `Direct incumbent overlap detected for "${input.product_pitch_category}": ${matched.slice(0, 3).join(', ')}.`
          : `No obvious "${input.product_pitch_category}" vendor detected in public front-end stack — position as greenfield addition.`,
      );
    }
    if (g2Rating !== null && g2Rating < 4.2) {
      hooks.push(`Below-tier G2 buyer sentiment (${round2(g2Rating)}/5 across ${g2Reviews ?? 0} reviews) suggests internal product/CX pressure.`);
    }
    if (domainRating !== null && domainRating >= 65) {
      hooks.push(`High web authority (Ahrefs DR ${round2(domainRating)}) confirms established brand footprint.`);
    }

    let verdict: z.output<typeof outputSchema>['verdict'] = 'LIMITED_EVIDENCE';
    let momentumScore = 0;
    if ((totalFunding ?? 0) >= 15_000_000 && recentFunding) momentumScore += 2;
    if (jobs.count >= 5) momentumScore += 2;
    if ((employees ?? 0) >= 50) momentumScore += 1;
    if (tech.technologies.length >= 3) momentumScore += 1;
    if ((domainRating ?? 0) >= 50 || (monthlyVisits ?? 0) >= 100_000) momentumScore += 1;

    if (activeRfp) {
      verdict = 'HIGH_PRIORITY_BUYING_WINDOW';
    } else if (tech.technologies.length > 0 || employees !== null) {
      if (momentumScore >= 4) verdict = 'HIGH_PRIORITY_BUYING_WINDOW';
      else if (momentumScore >= 2) verdict = 'ACTIVE_ACCOUNT_QUALIFY';
      else if (recentFunding || jobs.count > 0) verdict = 'LOW_BUDGET_OR_CONSOLIDATING';
    }

    const limitations = [
      'Front-end tech detection captures public web/DNS/tag footprints and cannot observe private back-office ERP or internal cloud workloads.',
      'Does not output personal contact emails or phone numbers; pair with compliant CRM enrichment before outreach.',
    ];
    if (totalFunding !== null && !recentFunding && !isFundingStale) {
      limitations.push('Funding without a valid past round date is context only.');
    }
    if (isFundingStale) {
      limitations.push(`Latest funding (${latestRound ?? 'recorded round'} on ${fundingDate.iso}) is >24 months old and excluded from active buying-window scoring.`);
    }
    if (jobs.excludedOtherCompany > 0) {
      limitations.push(`Excluded ${jobs.excludedOtherCompany} job posting(s) attributed to unrelated employers.`);
    }

    const summary = truncateStr(
      `Verdict ${verdict} for ${resolvedName} (${cleanDomain}): ${tech.technologies.length} techs detected, `
      + `${employees !== null ? Math.round(employees).toLocaleString('en-US') : 'n/a'} employees, ${jobs.count} sampled jobs, `
      + `funding ${totalFunding !== null ? `$${round2(totalFunding / 1e6)}M` : 'n/a'}, Ahrefs DR ${domainRating !== null ? round2(domainRating) : 'n/a'}.`,
      360,
    );

    const output = outputSchema.parse({
      verdict,
      domain: cleanDomain,
      company_name: resolvedName,
      summary,
      account_intelligence: {
        employee_count: employees !== null ? Math.round(employees) : null,
        open_jobs_count: jobs.count,
        hiring_departments: jobs.departments,
        total_funding_usd: totalFunding !== null ? round2(totalFunding) : null,
        latest_round: latestRound,
        latest_valuation_usd: valuation !== null ? round2(valuation) : null,
        domain_rating: domainRating !== null ? round2(domainRating) : null,
        monthly_web_visits: monthlyVisits !== null ? Math.round(monthlyVisits) : null,
        g2_rating: g2Rating !== null ? round2(g2Rating) : null,
        g2_reviews: g2Reviews !== null ? Math.round(g2Reviews) : null,
      },
      tech_stack: {
        detected_count: tech.technologies.length,
        technologies: tech.technologies.slice(0, 15),
        categories: tech.categories.slice(0, 8),
      },
      outbound_hooks: hooks.slice(0, 6),
      limitations: limitations.slice(0, 6),
      sources: scope.receipts.slice(0, 8),
      meta: {
        recipe_id: 'R18',
        schema_version: '1.0',
        generated_at: new Date().toISOString(),
        latency_ms: Math.max(0, Date.now() - startedAt),
        upstream_cost_usd: scope.upstreamCostUsd,
        upstream_cost_cap_usd: CAP_USD,
        cache_hits: scope.cacheHits,
        sources_succeeded: scope.receipts.filter((r) => r.status === 'OK' || r.status === 'CACHED').length,
        sources_total: scope.receipts.length,
      },
    });

    return {
      output,
      upstreamCostUsd: scope.upstreamCostUsd,
      responseBytes: Buffer.byteLength(JSON.stringify(output), 'utf8'),
    };
  },
});
