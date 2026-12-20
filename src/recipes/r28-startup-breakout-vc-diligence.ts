import { z } from 'zod';
import { createRecipeCallScope, RecipeUpstreamError } from '../core/monid-recipes.js';
import { normalizePublicDomain } from '../core/safe-http.js';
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

function normEmployerKey(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/[^a-z0-9\s]+/g, ' ')
    .replace(/\b(?:inc|incorporated|llc|ltd|limited|corp|corporation|plc|co|labs|hq|technologies|technology)\b/g, ' ')
    .replace(/\s+/g, '')
    .trim();
}

const CAP_USD = 0.15;
const MAX_PAYLOAD_BYTES = 4096;

const inputSchema = z.strictObject({
  domain: z.string().trim().toLowerCase().regex(/^[a-z0-9.-]+\.[a-z]{2,}$/)
    .describe('Startup primary web domain for Vela Breakout, SimilarWeb and Fundable lookup (e.g. "supabase.com").'),
  company_name: z.string().trim().min(2).max(100)
    .describe('Startup display name for LinkedIn job velocity and cross-source matching (e.g. "Supabase").'),
  yc_slug: z.string().trim().min(2).max(80).optional()
    .describe('Optional Y Combinator directory slug (e.g. "supabase", "posthog") to pull batch, founders & team size.'),
  wellfound_slug: z.string().trim().min(2).max(80).optional()
    .describe('Optional Wellfound company slug (e.g. "supabase") for startup stage & hiring badges.'),
  include_funding: z.boolean().default(true)
    .describe('When true (default), also queries Fundable for total raised, investors and latest valuation.'),
});

const outputSchema = z.object({
  verdict: z.enum([
    'CONFIRMED_BREAKOUT_MOMENTUM',
    'EARLY_TRACTION_WATCH',
    'FUNDING_WITHOUT_TRAFFIC_GAP',
    'STALLING_SIGNALS',
    'LIMITED_EVIDENCE',
  ]),
  company: z.string(),
  domain: z.string(),
  breakout_score_0_to_100: z.number().int().min(0).max(100),
  summary: z.string(),
  traction_and_growth: z.object({
    vela_summary: z.string().nullable(),
    vela_signals_count: z.number().int(),
    vela_rising_signals: z.number().int(),
    similarweb_monthly_visits: z.number().nullable(),
    linkedin_open_roles: z.number().int(),
  }),
  venture_profile: z.object({
    yc_batch: z.string().nullable(),
    yc_team_size: z.number().int().nullable(),
    wellfound_size: z.string().nullable(),
    total_funding_usd: z.number().nullable(),
    latest_stage: z.string().nullable(),
  }),
  highlights: z.array(z.string()).max(6),
  limitations: z.array(z.string()).max(6),
  sources: z.array(RecipeSourceReceiptSchema).max(8),
  meta: RecipeMetaSchema,
});

export const r28 = defineRecipe({
  id: 'R28',
  slug: 'startup-breakout-vc-diligence',
  mcpName: 'audit_startup_breakout_diligence',
  shortLabel: 'Startup Breakout VC Pack',
  title: 'Early-Stage Startup Breakout & VC Diligence Pack',
  domain: 'Venture Capital & Private Startup Diligence',
  audience: 'VC associates, angel syndicates, corp-dev M&A scouts, and enterprise buyers',
  matrixGroup: 'trade-sourcing',
  creditsPerCall: 75,
  upstreamCostCapUsd: CAP_USD,
  latencyTarget: '5–15s live multi-source',
  maxPayloadBytes: MAX_PAYLOAD_BYTES,
  tags: ['recipes', 'executive', 'venture-capital', 'velabreakout', 'ycombinator', 'wellfound', 'fundable'],
  requiredIngredients: ['velabreakout_company', 'similarweb_overview', 'linkedin_jobs'],
  optionalIngredients: ['yc_company', 'wellfound_company', 'fundable_company'],
  freeSources: ['Deterministic product-led breakout vs capital-efficiency scorer'],
  description: 'Combines Vela Breakout measured growth percentiles, Y Combinator founders/batch, Wellfound profile, Fundable rounds, SimilarWeb visits and LinkedIn hiring velocity.',
  inputExample: {
    domain: 'supabase.com',
    company_name: 'Supabase',
    yc_slug: 'supabase',
  },
  inputSchema,
  outputSchema,
  discoverability: {
    slug: 'startup-breakout-vc-diligence',
    mcpName: 'audit_startup_breakout_diligence',
    useWhen: 'Use when screening early-stage startups for VC diligence to fuse Vela Breakout growth signals, YC/Wellfound and traffic.',
    minimumInput: 'Requires domain and company_name (optional yc_slug, wellfound_slug).',
    valueAndOutput: 'Joins Vela Breakout percentiles, YC/Wellfound metadata, Fundable funding and SimilarWeb traffic into a 0-100 score.',
    scopeBoundary: 'Not for public-equity SEC filings, cap-table audits, or background checks.',
    llmsRoutingTask: 'Run early-stage startup VC diligence across Vela Breakout, Y Combinator, Wellfound, Fundable and SimilarWeb',
    registryTitle: 'Startup Breakout & VC Diligence Pack | UnitCostLab',
    registryDescription: 'Vela Breakout × Y Combinator × Wellfound × Fundable VC diligence pack — $0.75/call ($0 on errors).',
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

    const [vela, sw, liJobs, yc, wf, fund] = await Promise.all([
      scope.callMonid('velabreakout_company', { name_or_domain: input.domain }),
      scope.callMonid('similarweb_overview', { domain: input.domain }),
      scope.callMonid('linkedin_jobs', { q: input.company_name, page: 1 }),
      input.yc_slug ? scope.callMonid('yc_company', { slug: input.yc_slug }) : Promise.resolve(null),
      input.wellfound_slug ? scope.callMonid('wellfound_company', { company_slug: input.wellfound_slug }) : Promise.resolve(null),
      input.include_funding ? scope.callMonid('fundable_company', { domain: input.domain }) : Promise.resolve(null),
    ]);

    const liveOk = [vela, sw, liJobs, yc, wf, fund].filter(Boolean).length;
    if (liveOk === 0) {
      throw new RecipeUpstreamError('All live startup breakout & VC diligence Monid sources failed ($0.00 charged).');
    }
    assertMultiSourceQuorum(scope, 2, 'R28 startup-breakout-vc-diligence');

    const vObj = asRecord(vela?.value);
    const vSummary = pickString(vObj, ['summary', 'headline', 'one_line_summary']);
    const unique = new Map<string, boolean>();
    const seenObservations = new Set<string>();
    for (const item of asArray(vObj?.signals ?? vObj?.measures ?? vObj?.metrics)) {
      const row = asRecord(item);
      const metric = pickString(row, ['metric', 'metric_name', 'name', 'type', 'signal'])?.toLowerCase();
      const period = pickString(row, ['window', 'period', 'timeframe', 'as_of', 'date'])?.toLowerCase();
      const observation = pickString(row, ['observation_id', 'source_id', 'id']);
      if (observation && seenObservations.has(observation)) continue;
      if (observation) seenObservations.add(observation);
      const key = JSON.stringify([metric, period]);
      const ratio = pickNumber(row, ['growth_ratio', 'ratio']);
      const change = pickNumber(row, ['change_pct', 'growth_pct']);
      const rising = (ratio !== null && ratio > 1.05) || (change !== null && change > 5);
      unique.set(key, (unique.get(key) ?? true) && rising);
    }
    const vSignals = [...unique.values()];
    const risingCount = vSignals.filter(Boolean).length;

    const swOuter = asRecord(sw?.value);
    const swObj = asRecord(swOuter?.data) ?? swOuter;
    const swFound = swOuter?.found !== false && swObj?.found !== false;
    const visits = swFound
      ? (pickNumber(swObj, ['monthlyVisits', 'visits', 'totalVisits', 'monthly_visits'])
        ?? pickNumber(asRecord(swObj?.engagements ?? swObj?.engagments ?? swObj?.engagement), ['visits', 'monthlyVisits']))
      : null;
    const liObj = asRecord(liJobs?.value);
    const rawJobs = asArray(liObj?.jobs ?? liObj?.results ?? liJobs?.value);
    const targetAliases = new Set(
      [normEmployerKey(input.company_name), normEmployerKey(input.domain.split('.')[0] ?? '')].filter((s) => s.length >= 2),
    );
    const jobs: unknown[] = [];
    let excludedOtherEmployerJobs = 0;
    for (const row of rawJobs) {
      const rec = asRecord(row);
      const jobDomainRaw = pickString(rec, ['company_domain', 'company_website', 'domain', 'website']);
      const jobDomain = jobDomainRaw ? normalizePublicDomain(jobDomainRaw) : null;
      if (jobDomain && jobDomain !== input.domain) {
        excludedOtherEmployerJobs += 1;
        continue;
      }
      const employer = pickString(rec, ['company', 'company_name', 'employer', 'employer_name', 'organization']);
      if (!jobDomain && !employer) {
        excludedOtherEmployerJobs += 1;
        continue;
      }
      if (employer) {
        const key = normEmployerKey(employer);
        const aligned =
          key.length >= 2 &&
          targetAliases.has(key);
        if (!aligned) {
          excludedOtherEmployerJobs += 1;
          continue;
        }
      }
      jobs.push(row);
    }

    const ycObj = asRecord(yc?.value);
    const ycBatch = pickString(ycObj, ['batch', 'yc_batch']);
    const ycTeamRaw = pickNumber(ycObj, ['team_size', 'teamSize', 'employees']);
    const ycTeam = ycTeamRaw !== null ? Math.round(ycTeamRaw) : null;

    const wfObj = asRecord(wf?.value);
    const wfSize = pickString(wfObj, ['size', 'company_size', 'team_size']);

    const fObj = asRecord(fund?.value);
    const totalFunding = pickNumber(fObj, ['total_funding_usd', 'totalFundingUsd', 'total_raised', 'funding_total']);
    const reportedRevenue =
      pickNumber(fObj, ['annual_revenue_usd', 'revenue_usd', 'arr_usd', 'estimated_revenue_usd', 'revenue', 'arr']) ??
      pickNumber(vObj, ['annual_revenue_usd', 'revenue_usd', 'arr_usd', 'estimated_revenue_usd', 'revenue']);
    const stage = pickString(fObj, ['latest_stage', 'last_funding_type', 'stage']);

    const hasFundingTrafficGap = totalFunding !== null && totalFunding >= 30_000_000 && visits !== null && visits < 40_000;
    const hasRevenueTrafficConflict =
      reportedRevenue !== null && reportedRevenue >= 10_000_000 && visits !== null && visits < 25_000;

    let score = 40;
    if (risingCount >= 2) score += 24;
    else if (risingCount === 1) score += 12;
    if (visits !== null) score += visits >= 1_000_000 ? 18 : visits >= 100_000 ? 10 : visits < 15_000 ? -8 : 0;
    if (jobs.length >= 10) score += 10;
    else if (jobs.length >= 3) score += 5;
    if (ycBatch) score += 5;
    if ((totalFunding !== null && totalFunding >= 50_000_000 && visits !== null && visits < 30_000) || hasRevenueTrafficConflict) {
      score -= 12;
    }
    const boundedScore = Math.max(0, Math.min(100, Math.round(score)));

    const highlights: string[] = [];
    if (vSummary) highlights.push(`Vela Breakout: ${truncateStr(vSummary, 120)}`);
    if (risingCount > 0) highlights.push(`${risingCount}/${vSignals.length} measured external growth tracks show breakout momentum.`);
    if (ycBatch) highlights.push(`Y Combinator alumnus (${ycBatch}${ycTeam ? `, team ~${ycTeam}` : ''}).`);
    if (hasRevenueTrafficConflict) {
      highlights.push(
        `Verification item: claimed revenue ($${round2(reportedRevenue! / 1_000_000)}M) conflicts sharply with low web traffic (~${Math.round(visits!).toLocaleString()}/mo) — audit direct/API revenue vs traffic attribution.`,
      );
    }
    if (hasFundingTrafficGap) {
      highlights.push(`Capital vs web-demand gap: $${round2(totalFunding! / 1_000_000)}M raised with only ~${Math.round(visits!).toLocaleString()} monthly visits.`);
    }

    let verdict: z.infer<typeof outputSchema>['verdict'] = 'EARLY_TRACTION_WATCH';
    if (vSignals.length === 0 && visits === null && totalFunding === null) {
      verdict = 'LIMITED_EVIDENCE';
    } else if (hasRevenueTrafficConflict || hasFundingTrafficGap) {
      verdict = 'FUNDING_WITHOUT_TRAFFIC_GAP';
    } else if (boundedScore >= 72 && risingCount >= 2) {
      verdict = 'CONFIRMED_BREAKOUT_MOMENTUM';
    } else if (boundedScore < 42) {
      verdict = 'STALLING_SIGNALS';
    }

    const limitations: string[] = [];
    if (excludedOtherEmployerJobs > 0) {
      limitations.push(`Excluded ${excludedOtherEmployerJobs} LinkedIn job posting(s) without a matching employer.`);
    }
    if (hasRevenueTrafficConflict) {
      limitations.push(
        `Verify claimed revenue ($${round2(reportedRevenue! / 1_000_000)}M) against audited financials; web traffic (~${Math.round(visits!).toLocaleString()}/mo) is severely divergent.`,
      );
    } else if (hasFundingTrafficGap) {
      limitations.push(
        `Verify $${round2(totalFunding! / 1_000_000)}M raised against low web traffic (~${Math.round(visits!).toLocaleString()}/mo); confirm enterprise/offline distribution before underwriting.`,
      );
    }
    if (!input.yc_slug) limitations.push('Pass yc_slug if the company is a Y Combinator alumnus.');
    if (!input.wellfound_slug) limitations.push('Pass wellfound_slug for Wellfound startup stage badges.');

    const summary = truncateStr(
      `${input.company_name} (${input.domain}): ${verdict} (score ${boundedScore}/100). Vela rising=${risingCount}/${vSignals.length}, visits=${visits ? Math.round(visits).toLocaleString() : 'n/a'}, LinkedIn roles=${jobs.length}, funding=$${totalFunding ? `${round2(totalFunding / 1_000_000)}M` : 'n/a'}.`,
      360,
    );

    const output = outputSchema.parse({
      verdict,
      company: input.company_name,
      domain: input.domain,
      breakout_score_0_to_100: boundedScore,
      summary,
      traction_and_growth: {
        vela_summary: vSummary ? truncateStr(vSummary, 160) : null,
        vela_signals_count: vSignals.length,
        vela_rising_signals: risingCount,
        similarweb_monthly_visits: visits !== null ? Math.round(visits) : null,
        linkedin_open_roles: jobs.length,
      },
      venture_profile: {
        yc_batch: ycBatch,
        yc_team_size: ycTeam,
        wellfound_size: wfSize,
        total_funding_usd: totalFunding !== null ? round2(totalFunding) : null,
        latest_stage: stage,
      },
      highlights: highlights.slice(0, 6),
      limitations: limitations.slice(0, 6),
      sources: scope.receipts.slice(0, 8),
      meta: {
        recipe_id: 'R28',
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
