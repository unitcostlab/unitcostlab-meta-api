import { z } from 'zod';
import { createRecipeCallScope, RecipeUpstreamError } from '../core/monid-recipes.js';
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

const CAP_USD = 0.1;
const MAX_PAYLOAD_BYTES = 4096;

const inputSchema = z.strictObject({
  company_slug: z.string().trim().min(2).max(80)
    .describe('Levels.fyi company slug in lowercase (e.g. "databricks", "google", "airbnb").'),
  company_name: z.string().trim().min(2).max(100)
    .describe('Employer display name for Indeed reviews, H-1B matching, and LinkedIn hiring checks (e.g. "Databricks").'),
  job_family_slug: z.string().trim().min(2).max(80).default('software-engineer')
    .describe('Levels.fyi job family slug (e.g. "software-engineer", "product-manager", "data-scientist").'),
  location_slug: z.string().trim().min(2).max(80).optional()
    .describe('Optional Levels.fyi location slug (e.g. "san-francisco-bay-area", "greater-seattle-area").'),
  offer_total_comp_usd: z.number().min(20_000).max(5_000_000).optional()
    .describe('Optional quoted annual total compensation in USD to benchmark against Levels.fyi median/percentiles.'),
  offer_base_usd: z.number().min(20_000).max(2_000_000).optional()
    .describe('Optional quoted annual base salary in USD to compare against same-role Levels.fyi base pay and matched H-1B wages.'),
  glassdoor_url: z.string().url().optional()
    .describe('Optional full Glassdoor company Overview/Reviews URL (containing numeric E/IE ID) for employer profile enrichment.'),
  h1b_year: z.number().int().min(2020).max(2025).default(2025)
    .describe('H-1B LCA filing year to query on Levels.fyi (2020–2025).'),
});

const outputSchema = z.object({
  verdict: z.enum([
    'STRONG_COMPETITIVE_OFFER',
    'FAIR_MARKET_OFFER',
    'UNDERPAID_NEGOTIATE_UP',
    'CULTURE_OR_RETENTION_WARNING',
    'LIMITED_EVIDENCE',
  ]),
  company: z.string(),
  job_family: z.string(),
  summary: z.string(),
  compensation_benchmark: z.object({
    levels_median_total_comp_usd: z.number().nullable(),
    levels_median_base_usd: z.number().nullable(),
    vesting_schedule: z.string().nullable(),
    h1b_matched_filings: z.number().int(),
    h1b_median_base_usd: z.number().nullable(),
    offer_vs_median_pct: z.number().nullable(),
    negotiation_target_tc_usd: z.number().nullable(),
  }),
  morale_and_hiring: z.object({
    indeed_reviews_sampled: z.number().int(),
    indeed_avg_rating: z.number().nullable(),
    indeed_job_security_rating: z.number().nullable(),
    indeed_wlb_rating: z.number().nullable(),
    indeed_comp_rating: z.number().nullable(),
    active_linkedin_openings: z.number().int(),
    glassdoor_size_band: z.string().nullable(),
  }),
  risk_flags: z.array(z.string()).max(6),
  limitations: z.array(z.string()).max(6),
  sources: z.array(RecipeSourceReceiptSchema).max(8),
  meta: RecipeMetaSchema,
});

function mean(nums: number[]): number | null {
  if (!nums.length) return null;
  return nums.reduce((a, b) => a + b, 0) / nums.length;
}

function median(nums: number[]): number | null {
  if (!nums.length) return null;
  const s = [...nums].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 === 1 ? s[m]! : (s[m - 1]! + s[m]!) / 2;
}

export const r22 = defineRecipe({
  id: 'R22',
  slug: 'employer-offer-truth-audit',
  mcpName: 'audit_employer_offer_truth',
  shortLabel: 'Employer Offer Truth',
  title: 'Tech Employer Offer Truth, H-1B LCA & Employee Morale Audit',
  domain: 'Compensation Benchmarking & Career Due Diligence',
  audience: 'Software engineers, executive candidates, recruiting teams, and comp committees',
  matrixGroup: 'compliance-legal',
  creditsPerCall: 45,
  upstreamCostCapUsd: CAP_USD,
  latencyTarget: '5–15s live multi-source',
  maxPayloadBytes: MAX_PAYLOAD_BYTES,
  tags: ['recipes', 'pro', 'compensation', 'levels-fyi', 'h1b', 'indeed', 'glassdoor'],
  requiredIngredients: ['levels_company', 'levels_salary_data', 'indeed_company_reviews'],
  optionalIngredients: ['levels_h1b_salaries', 'glassdoor_profile', 'linkedin_jobs'],
  freeSources: ['Deterministic offer-percentile & paper-equity morale risk scorer'],
  description: 'Cross-checks Levels.fyi level compensation & vesting, H-1B LCA base wages, Indeed employee morale sub-ratings, Glassdoor profile and LinkedIn hiring velocity.',
  inputExample: {
    company_slug: 'databricks',
    company_name: 'Databricks',
    job_family_slug: 'software-engineer',
    offer_total_comp_usd: 265000,
    offer_base_usd: 185000,
  },
  inputSchema,
  outputSchema,
  discoverability: {
    slug: 'employer-offer-truth-audit',
    mcpName: 'audit_employer_offer_truth',
    useWhen: 'Use before accepting or negotiating a tech job offer to audit Levels.fyi comp bands, H-1B wages and morale.',
    minimumInput: 'Requires company_slug and company_name (optional offer_total_comp_usd, offer_base_usd).',
    valueAndOutput: 'Fuses Levels.fyi bands, H-1B LCA wages, Indeed morale and LinkedIn hiring into an offer verdict and counter-offer.',
    scopeBoundary: 'Not for background checks, payroll tax, or employment law.',
    llmsRoutingTask: 'Audit a tech employer job offer against Levels.fyi bands, H-1B wages and employee morale reviews',
    registryTitle: 'Tech Employer Offer Truth & H-1B Audit | UnitCostLab',
    registryDescription: 'Levels.fyi × H-1B LCA × Indeed/Glassdoor offer & morale audit — $0.45/call ($0 on err).',
  },
  async execute(runtime, input) {
    if (!runtime.recipeRunner) {
      throw new RecipeUpstreamError('Monid recipe runner is not configured.');
    }
    const startedAt = Date.now();
    const scope = createRecipeCallScope({
      runner: runtime.recipeRunner,
      cache: runtime.recipeCache,
      maxUpstreamCostUsd: CAP_USD,
    });

    const [lvlOverview, lvlSalary, lvlH1b, indeedRev, gdProfile, liJobs] = await Promise.all([
      scope.callMonid('levels_company', { company_slug: input.company_slug }),
      scope.callMonid('levels_salary_data', {
        company_slug: input.company_slug,
        job_family_slug: input.job_family_slug,
        ...(input.location_slug ? { location: input.location_slug } : {}),
      }),
      scope.callMonid('levels_h1b_salaries', { year: input.h1b_year, page: 1 }),
      scope.callMonid('indeed_company_reviews', {
        company: input.company_name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''),
        limit: 20,
      }),
      input.glassdoor_url
        ? scope.callMonid('glassdoor_profile', { url: input.glassdoor_url })
        : Promise.resolve(null),
      scope.callMonid('linkedin_jobs', { q: `${input.company_name} ${input.job_family_slug.replace(/-/g, ' ')}`, page: 1 }),
    ]);

    const liveOk = [lvlOverview, lvlSalary, lvlH1b, indeedRev, gdProfile, liJobs].filter(Boolean).length;
    if (liveOk === 0) {
      throw new RecipeUpstreamError('All live employer compensation and morale Monid sources failed ($0.00 charged).');
    }
    assertMultiSourceQuorum(scope, 2, 'R22 employer-offer-truth-audit');

    const ovObj = asRecord(lvlOverview?.value);
    const roleKey = (name: string) => name.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
    const companyKey = (name: string) => roleKey(name).replace(/ (inc|llc|corp|ltd|corporation|incorporated)$/, '');
    const role = roleKey(input.job_family_slug);
    const employer = companyKey(input.company_name);
    // Levels salary calls are scoped to company and role. The H-1B feed is a broad year-wide sample.
    const matchesRole = (r: Record<string, unknown> | null, scoped: boolean) => {
      const company = pickString(r, ['company', 'employer', 'company_name', 'company_slug']);
      const title = pickString(r, ['job_family_slug', 'job_family', 'job_title', 'jobTitle', 'role']);
      if (company && companyKey(company) !== employer && companyKey(company) !== companyKey(input.company_slug)) return false;
      if (title && !` ${roleKey(title)} `.includes(` ${role} `)) return false;
      return scoped || Boolean(title && company);
    };
    const salary = asRecord(lvlSalary?.value);
    const salObj = matchesRole(salary, true) ? salary : null;
    const vesting = pickString(ovObj, ['vestingSchedule', 'vesting_info', 'vesting']) ?? pickString(asRecord(ovObj?.company), ['vestingSchedule']);

    const levelRows = asArray(salObj?.levels ?? salObj?.levelAverages ?? salObj?.data ?? salObj?.samples)
      .filter(r => matchesRole(asRecord(r), true));
    const tcValues = levelRows
      .map((r) => pickNumber(asRecord(r), ['totalCompensation', 'medianTotalComp', 'avgTotalComp', 'total_comp', 'total']))
      .filter((v): v is number => v !== null && v > 20_000);
    const baseValues = levelRows
      .map((r) => pickNumber(asRecord(r), ['baseSalary', 'medianBase', 'avgBase', 'base']))
      .filter((v): v is number => v !== null && v > 20_000);

    const medianTc = pickNumber(salObj, ['medianTotalComp', 'median_total_comp', 'totalCompensation'])
      ?? (tcValues.length ? round2(median(tcValues)!) : null);
    const medianBase = pickNumber(salObj, ['medianBase', 'medianBaseSalary', 'median_base', 'baseSalary'])
      ?? (baseValues.length ? round2(median(baseValues)!) : null);

    const h1bObj = asRecord(lvlH1b?.value);
    const h1bRows = asArray(h1bObj?.records ?? h1bObj?.data ?? lvlH1b?.value)
      .map(asRecord)
      .filter((r): r is Record<string, unknown> => r !== null && matchesRole(r, false));
    const h1bWages = h1bRows
      .map((r) => pickNumber(r, ['wage', 'salary', 'baseSalary', 'annual_wage']))
      .filter((v): v is number => v !== null && v > 20_000);
    const h1bMedianBase = h1bWages.length ? round2(median(h1bWages)!) : null;

    const indeedObj = asRecord(indeedRev?.value);
    const reviews = asArray(indeedObj?.results ?? indeedObj?.reviews ?? indeedRev?.value)
      .slice(0, 20)
      .map(asRecord)
      .filter((r): r is Record<string, unknown> => r !== null);
    const ratings = reviews.map((r) => pickNumber(r, ['rating', 'overall_rating'])).filter((v): v is number => v !== null && v > 0);
    const secRatings = reviews.map((r) => pickNumber(r, ['rating_job_security', 'job_security'])).filter((v): v is number => v !== null && v > 0);
    const wlbRatings = reviews.map((r) => pickNumber(r, ['rating_work_life', 'work_life_balance'])).filter((v): v is number => v !== null && v > 0);
    const compRatings = reviews.map((r) => pickNumber(r, ['rating_compensation', 'compensation'])).filter((v): v is number => v !== null && v > 0);

    const avgRating = ratings.length ? round2(mean(ratings)!) : null;
    const avgSec = secRatings.length ? round2(mean(secRatings)!) : null;
    const avgWlb = wlbRatings.length ? round2(mean(wlbRatings)!) : null;
    const avgComp = compRatings.length ? round2(mean(compRatings)!) : null;

    const liObj = asRecord(liJobs?.value);
    const liRows = asArray(liObj?.jobs ?? liObj?.results ?? liObj?.data ?? liJobs?.value);
    const gdObj = asRecord(asRecord(gdProfile?.value)?.data) ?? asRecord(gdProfile?.value);
    const gdSize = pickString(gdObj, ['size', 'employee_count', 'headcount']);

    const offerVsMedianPct = input.offer_total_comp_usd && medianTc && medianTc > 0
      ? round2(((input.offer_total_comp_usd - medianTc) / medianTc) * 100)
      : null;
    const baseBenchmark = medianBase ?? h1bMedianBase;
    const baseVsMedianPct = input.offer_base_usd && baseBenchmark && baseBenchmark > 0
      ? ((input.offer_base_usd - baseBenchmark) / baseBenchmark) * 100
      : null;
    const targetTc = medianTc !== null ? Math.round(medianTc * 1.1) : null;
    const hasOfferQuote = input.offer_total_comp_usd !== undefined || input.offer_base_usd !== undefined;
    const hasCompBenchmark =
      (input.offer_total_comp_usd === undefined || offerVsMedianPct !== null) &&
      (input.offer_base_usd === undefined || baseVsMedianPct !== null);

    const riskFlags: string[] = [];
    if (offerVsMedianPct !== null && offerVsMedianPct <= -8) {
      riskFlags.push(`Quoted total comp is ${Math.abs(offerVsMedianPct)}% below Levels.fyi median ($${Math.round(medianTc!).toLocaleString()}) — counter higher.`);
    }
    if (baseVsMedianPct !== null && baseVsMedianPct <= -8 && medianBase !== null) {
      riskFlags.push(`Quoted base is ${round2(-baseVsMedianPct)}% below the Levels.fyi job-family median ($${medianBase.toLocaleString()}).`);
    }
    if (input.offer_base_usd && h1bMedianBase && input.offer_base_usd < h1bMedianBase * 0.92) {
      riskFlags.push(`Quoted base ($${input.offer_base_usd.toLocaleString()}) trails certified H-1B LCA base median ($${Math.round(h1bMedianBase).toLocaleString()}).`);
    }
    if (avgSec !== null && avgSec < 3.0) {
      riskFlags.push(`Low Indeed job-security score (${avgSec}/5) signals layoff or restructuring anxiety.`);
    }
    if (avgRating !== null && avgRating < 3.2) {
      riskFlags.push(`Weak employee review score (${avgRating}/5 across ${reviews.length} reviews) indicates retention/morale drag.`);
    }
    if (input.offer_total_comp_usd && input.offer_base_usd && input.offer_base_usd / input.offer_total_comp_usd < 0.55) {
      riskFlags.push('Over 45% of total comp is variable/equity — verify liquidity, refreshers, and vesting cliff.');
    }

    let verdict: z.infer<typeof outputSchema>['verdict'] = 'LIMITED_EVIDENCE';
    if ((avgRating !== null && reviews.length >= 2 && avgRating < 3.1) || (avgSec !== null && reviews.length >= 2 && avgSec < 2.8)) {
      verdict = 'CULTURE_OR_RETENTION_WARNING';
    } else if (!hasOfferQuote) {
      verdict = 'LIMITED_EVIDENCE';
    } else if (!hasCompBenchmark) {
      // Reviews alone (e.g. a single 4-star Indeed review with zero salary comps) can never certify offer fairness.
      verdict = 'LIMITED_EVIDENCE';
    } else if ((offerVsMedianPct !== null && offerVsMedianPct <= -8) || (baseVsMedianPct !== null && baseVsMedianPct <= -8)) {
      verdict = 'UNDERPAID_NEGOTIATE_UP';
    } else if (
      ((offerVsMedianPct !== null && offerVsMedianPct >= 8) || (offerVsMedianPct === null && baseVsMedianPct !== null && baseVsMedianPct >= 8)) &&
      (avgRating === null || avgRating >= 3.6)
    ) {
      verdict = 'STRONG_COMPETITIVE_OFFER';
    } else {
      verdict = 'FAIR_MARKET_OFFER';
    }

    const limitations: string[] = [];
    if (!hasOfferQuote) {
      limitations.push('No offer quote supplied; returning sampled market benchmarks only without certifying offer fairness.');
    } else if (!hasCompBenchmark) {
      limitations.push('A matching base or total-compensation benchmark is missing for this offer.');
    }
    if (!input.glassdoor_url) limitations.push('Pass glassdoor_url for Glassdoor headcount/revenue and employer award signals.');

    const summary = truncateStr(
      `${input.company_name} (${input.job_family_slug}): ${verdict}. Levels median TC ~$${medianTc ?? 'n/a'}, base ~$${medianBase ?? 'n/a'}, Indeed morale ${avgRating ?? 'n/a'}/5 (${reviews.length} reviews), ${liRows.length} LinkedIn openings.`,
      360,
    );

    const output = outputSchema.parse({
      verdict,
      company: input.company_name,
      job_family: input.job_family_slug,
      summary,
      compensation_benchmark: {
        levels_median_total_comp_usd: medianTc,
        levels_median_base_usd: medianBase,
        vesting_schedule: vesting ? truncateStr(vesting, 120) : null,
        h1b_matched_filings: h1bRows.length,
        h1b_median_base_usd: h1bMedianBase,
        offer_vs_median_pct: offerVsMedianPct,
        negotiation_target_tc_usd: targetTc,
      },
      morale_and_hiring: {
        indeed_reviews_sampled: reviews.length,
        indeed_avg_rating: avgRating,
        indeed_job_security_rating: avgSec,
        indeed_wlb_rating: avgWlb,
        indeed_comp_rating: avgComp,
        active_linkedin_openings: liRows.length,
        glassdoor_size_band: gdSize,
      },
      risk_flags: riskFlags.slice(0, 6),
      limitations: limitations.slice(0, 6),
      sources: scope.receipts.slice(0, 8),
      meta: {
        recipe_id: 'R22',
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
