import { z } from 'zod';
import { createRecipeCallScope, RecipeUpstreamError } from '../core/monid-recipes.js';
import { safePublicFetch } from '../core/safe-http.js';
import {
  asArray,
  asRecord,
  assertMultiSourceQuorum,
  defineRecipe,
  parseAnyNumber,
  pickNumber,
  pickString,
  RecipeMetaSchema,
  RecipeSourceReceiptSchema,
  round2,
  truncateStr,
} from './types.js';

const CAP_USD = 0.15;
const MAX_PAYLOAD_BYTES = 4096;

const inputSchema = z.strictObject({
  investor_name: z.string().trim().min(2).max(100)
    .describe('Target VC firm or lead investor name to profile across Fundable, Surf portfolio and SEC Form D (e.g. "a16z", "Sequoia Capital", "Paradigm").'),
  stage: z.enum(['pre_seed', 'seed', 'series_a', 'series_b', 'series_c', 'late_stage', 'growth']).default('seed')
    .describe('Startup fundraising stage filter for FundMomentum dry-powder matching (default "seed").'),
  industry: z.enum([
    'ai_ml', 'fintech', 'saas', 'developer_tools', 'cybersecurity', 'cloud_devops',
    'data_infrastructure', 'deep_tech', 'biotech', 'climate_sustainability',
    'ecommerce', 'enterprise_software', 'robotics_automation', 'web3_infrastructure', 'web3_finance',
  ]).default('ai_ml')
    .describe('Vertical thesis filter for FundMomentum recently closed VC funds (default "ai_ml").'),
  country: z.string().trim().min(2).max(60).optional()
    .describe('Optional full country name for FundMomentum (e.g. "United States", "United Kingdom", NOT ISO codes).'),
  closed_since: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/).optional()
    .describe('Optional YYYY-MM-DD floor for recently closed VC funds with fresh dry powder.'),
});

const FundHighlightSchema = z.object({
  fund_name: z.string(),
  close_date: z.string().nullable(),
  size_usd: z.number().nullable(),
  stages: z.string().nullable(),
});

const outputSchema = z.object({
  verdict: z.enum([
    'HIGH_DRY_POWDER_ACTIVE_LEAD',
    'ACTIVE_SECTOR_MATCH',
    'SELECTIVE_OR_THIN_RECENT_DEALS',
    'LOW_THESIS_OVERLAP',
    'LIMITED_EVIDENCE',
  ]),
  investor_name: z.string(),
  stage: z.string(),
  industry: z.string(),
  summary: z.string(),
  dry_powder_and_activity: z.object({
    recently_closed_sector_funds: z.number().int(),
    matched_manager_funds: z.number().int(),
    funds_with_disclosed_balance: z.number().int(),
    remaining_capital_usd: z.number().nullable(),
    fundable_investor_matches: z.number().int(),
    surf_portfolio_deals_sampled: z.number().int(),
    surf_lead_deals_count: z.number().int(),
    yc_partners_indexed: z.number().int(),
    sec_form_d_filings_matched: z.number().int().nullable(),
  }),
  top_fresh_funds: z.array(FundHighlightSchema).max(5),
  recent_portfolio_names: z.array(z.string()).max(6),
  limitations: z.array(z.string()).max(6),
  sources: z.array(RecipeSourceReceiptSchema).max(8),
  meta: RecipeMetaSchema,
});

export const r45 = defineRecipe({
  id: 'R45',
  slug: 'vc-fund-dry-powder-thesis-radar',
  mcpName: 'scan_vc_fund_dry_powder_thesis',
  shortLabel: 'VC Dry Powder Radar',
  title: 'VC Fund Dry Powder, Recent Deals & Thesis Fit Radar',
  domain: 'Fundraising Intelligence & VC Investor Targeting',
  audience: 'Startup founders raising Seed–Series B, IR advisors, and placement agents',
  matrixGroup: 'trade-sourcing',
  creditsPerCall: 75,
  upstreamCostCapUsd: CAP_USD,
  latencyTarget: '5–16s live FundMomentum × Fundable × Surf × YC × SEC Form D',
  maxPayloadBytes: MAX_PAYLOAD_BYTES,
  tags: ['recipes', 'executive', 'vc', 'fundraising', 'fundmomentum', 'fundable', 'surf', 'ycombinator', 'sec'],
  requiredIngredients: ['fundmomentum_funds', 'fundable_investor_search', 'surf_fund_portfolio', 'yc_partners'],
  optionalIngredients: [],
  freeSources: ['SEC EDGAR EFTS Form D Private-Placement Search'],
  description: 'Checks VC fundraising and lead deals. Remaining capital requires both raised and deployed amounts for a manager-matched fund.',
  inputExample: {
    investor_name: 'a16z',
    stage: 'seed',
    industry: 'ai_ml',
    country: 'United States',
  },
  inputSchema,
  outputSchema,
  discoverability: {
    slug: 'vc-fund-dry-powder-thesis-radar',
    mcpName: 'scan_vc_fund_dry_powder_thesis',
    useWhen: 'Use before pitching VCs to identify funds with freshly closed dry powder, verify lead-deal pace and check sector thesis alignment.',
    minimumInput: 'Requires investor_name (optional stage, industry, country, closed_since).',
    valueAndOutput: 'Reports fundraising and lead deals. Remaining capital requires disclosed amounts raised and deployed.',
    scopeBoundary: 'Not for evaluating an individual startup target or auditing public-market hedge fund 13F/13D filings.',
    llmsRoutingTask: 'Scan VC fund dry powder, lead deal velocity and thesis alignment across FundMomentum, Fundable, Surf, YC and SEC Form D',
    registryTitle: 'VC Fund Dry Powder & Thesis Fit Radar | UnitCostLab',
    registryDescription: 'FundMomentum × Fundable × Surf × YC × SEC Form D VC dry powder & thesis radar — $0.75/call.',
  },
  async execute(runtime, input) {
    if (!runtime.recipeRunner) {
      throw new RecipeUpstreamError('Monid recipe runner is not configured.');
    }
    const startedAt = Date.now();
    const fetcher = runtime.recipePublicFetcher ?? safePublicFetch;
    const scope = createRecipeCallScope({
      runner: runtime.recipeRunner,
      cache: runtime.recipeCache,
      maxUpstreamCostUsd: CAP_USD,
    });

    const secFormDPromise = fetcher(
      `https://efts.sec.gov/LATEST/search-index?q=${encodeURIComponent(`"${input.investor_name}"`)}&forms=D`,
      {
        timeoutMs: 4500,
        headers: { Accept: 'application/json', 'User-Agent': 'UnitCostLab support@unitcostlab.com' },
      },
    )
      .then((res) => {
        if (!res.ok || res.truncated) return null;
        const parsed = asRecord(JSON.parse(res.bodyText));
        const hitsObj = asRecord(parsed?.hits);
        const totalObj = asRecord(hitsObj?.total);
        const count = pickNumber(totalObj, ['value']) ?? (Array.isArray(hitsObj?.hits) ? hitsObj.hits.length : null);
        if (count === null || count < 0 || !Number.isInteger(count)) return null;
        scope.recordSource({ source: 'sec:edgar_form_d', kind: 'official_live', status: 'OK', cost_usd: 0, fetched_at: new Date().toISOString() });
        return Math.max(0, Math.round(count));
      })
      .catch(() => null);

    const [fmRes, invRes, surfRes, ycRes, secFormDCount] = await Promise.all([
      scope.callMonid(
        'fundmomentum_funds',
        {
          stage: input.stage,
          industry: input.industry,
          ...(input.country ? { country: input.country } : {}),
          ...(input.closed_since ? { closed_since: input.closed_since } : {}),
          limit: 8,
        },
        { required: false },
      ),
      scope.callMonid('fundable_investor_search', { name: input.investor_name }, { required: false }),
      scope.callMonid('surf_fund_portfolio', { q: input.investor_name, limit: 10, sort_by: 'invested_at', order: 'desc' }, { required: false }),
      scope.callMonid('yc_partners', {}, { required: false }),
      secFormDPromise,
    ]);

    if (!fmRes && !invRes && !surfRes && !ycRes) {
      throw new RecipeUpstreamError('All live VC dry-powder & investor Monid feeds failed ($0.00 charged).');
    }
    assertMultiSourceQuorum(scope, 2, 'R45 vc-fund-dry-powder-thesis-radar');

    const fmRec = asRecord(fmRes?.value);
    const fmRows = asArray(fmRec?.funds ?? fmRec?.results ?? fmRec?.data ?? fmRes?.value)
      .map(asRecord)
      .filter((r): r is Record<string, unknown> => Boolean(r));

    const topFreshFunds = fmRows.slice(0, 5).map((r) => {
      const stagesRaw = r.fundingStages ?? r.fundingStage ?? r.stages ?? r.stage;
      const stageText = Array.isArray(stagesRaw)
        ? stagesRaw.map(String).slice(0, 3).join(', ')
        : typeof stagesRaw === 'string'
          ? stagesRaw
          : null;
      const sizeM = pickNumber(r, ['fundSizeM', 'fund_size_m']);
      const fundSizeStr = pickString(r, ['fundSize', 'fund_size']);
      const parsedStrSize = fundSizeStr ? parseAnyNumber(fundSizeStr.replace(/^\s*[$€£]\s*/, '')) : null;
      const size = pickNumber(r, ['size_usd', 'fund_size_usd', 'amount_usd', 'size'])
        ?? (sizeM !== null ? sizeM * 1_000_000 : null)
        ?? parsedStrSize;
      return {
        fund_name: truncateStr(pickString(r, ['name', 'fund_name', 'firm_name']) ?? 'Unnamed VC Fund', 70),
        close_date: pickString(r, ['lastCloseDate', 'close_date', 'closed_at', 'latest_close_date']),
        size_usd: size !== null ? round2(size) : null,
        stages: stageText ? truncateStr(stageText, 40) : null,
      };
    });

    const invRec = asRecord(invRes?.value);
    const invData = asRecord(invRec?.data);
    const invRows = asArray(invData?.investors ?? invData?.results ?? invRec?.investors ?? invRec?.results ?? invRec?.data ?? invRes?.value)
      .map(asRecord)
      .filter((r): r is Record<string, unknown> => Boolean(r));

    const sRec = asRecord(surfRes?.value);
    const surfRows = asArray(sRec?.portfolio ?? sRec?.investments ?? sRec?.results ?? sRec?.data ?? surfRes?.value)
      .map(asRecord)
      .filter((r): r is Record<string, unknown> => Boolean(r));

    const recentPortfolioNames = surfRows
      .map((r) => pickString(r, ['project_name', 'name', 'company_name', 'title']))
      .filter((n): n is string => Boolean(n))
      .slice(0, 6)
      .map((n) => truncateStr(n, 48));

    const ycRec = asRecord(ycRes?.value);
    const ycData = asRecord(ycRec?.data);
    const ycRows = asArray(ycData?.partners ?? ycData?.results ?? ycRec?.partners ?? ycRec?.results ?? ycRec?.data ?? ycRes?.value);

    const normalize = (s: string) => s.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
    const aliases = new Set([normalize(input.investor_name)]);
    if (aliases.has('a16z') || aliases.has('andreessenhorowitz')) {
      aliases.add('a16z');
      aliases.add('andreessenhorowitz');
    }
    const matchesManager = (row: Record<string, unknown>, includeName = false): boolean => {
      const firm = pickString(row, ['firm_name', 'firmName', 'manager', 'gp', 'gp_name', 'investor_name', 'investor'])
        ?? (includeName ? pickString(row, ['name']) : null);
      return !!firm && aliases.has(normalize(firm));
    };
    const managerRows = fmRows.filter((r) => matchesManager(r));
    const managerMatchedFunds = managerRows.length;
    const managerMatchedFundable = invRows.filter((r) => matchesManager(r, true)).length;
    const leadCount = surfRows.filter((r) => matchesManager(r) &&
      (r.is_lead === true || r.lead === true || r.is_lead === 'true')).length;
    const balances = new Map<string, { raised: number; balance: number } | null>();
    for (const row of managerRows) {
      const name = pickString(row, ['fund_id', 'fund_name', 'fundName', 'name']);
      const raised = pickNumber(row, ['raised_usd', 'capital_raised_usd', 'total_raised_usd']);
      const deployed = pickNumber(row, ['deployed_usd', 'invested_usd', 'capital_deployed_usd']);
      if (!name || raised === null || deployed === null || raised <= 0 || deployed < 0 || deployed > raised) continue;
      const key = normalize(name);
      if (!key || aliases.has(key)) continue;
      const balance = round2(raised - deployed);
      const prior = balances.get(key);
      const conflict = prior === null || (prior && (prior.balance !== balance || prior.raised !== raised));
      balances.set(key, conflict ? null : { raised, balance });
    }
    const validBalances = [...balances.values()].filter((v): v is NonNullable<typeof v> => v !== null);
    const remaining = validBalances.length ? round2(validBalances.reduce((sum, v) => sum + v.balance, 0)) : null;
    const totalRaised = validBalances.reduce((sum, v) => sum + v.raised, 0);

    let verdict: z.infer<typeof outputSchema>['verdict'] = 'SELECTIVE_OR_THIN_RECENT_DEALS';
    if (fmRows.length === 0 && invRows.length === 0 && surfRows.length === 0) {
      verdict = 'LIMITED_EVIDENCE';
    } else if (leadCount >= 1 && remaining !== null && remaining >= totalRaised / 2) {
      verdict = 'HIGH_DRY_POWDER_ACTIVE_LEAD';
    } else if (managerMatchedFunds >= 1 || managerMatchedFundable >= 1 || surfRows.length >= 1) {
      verdict = leadCount >= 1 ? 'ACTIVE_SECTOR_MATCH' : 'SELECTIVE_OR_THIN_RECENT_DEALS';
    } else {
      verdict = 'LOW_THESIS_OVERLAP';
    }

    const limitations: string[] = [];
    limitations.push('Sector fund listings and Form D search counts do not measure deployable capital. High means at least half of disclosed raised capital remains undeployed across matched funds with both amounts.');
    if (fmRows.length > 0 && managerMatchedFunds === 0) {
      limitations.push(`0/${fmRows.length} recently closed sector funds matched manager "${input.investor_name}"; sector-wide closes do not prove target manager dry powder.`);
    }
    if (leadCount === 0) {
      limitations.push('Zero verified lead deals observed in Surf portfolio; active lead-investor status cannot be certified.');
    }
    if (fmRows.length === 0) limitations.push('No recently closed funds matched the exact FundMomentum stage/industry/country filter.');
    if (surfRows.length === 0) limitations.push('Surf portfolio returned no fuzzy matches; Surf covers Web3/AI venture deals most densely.');
    limitations.push('FundMomentum is capped to 8 fund records per call to preserve the $0.15 upstream budget guardrail.');

    const summary = truncateStr(
      `VC Radar (${input.investor_name}, ${input.stage}/${input.industry}): ${verdict}. Manager-bound funds=${managerMatchedFunds}/${fmRows.length} sector funds, Fundable matches=${managerMatchedFundable}, Surf portfolio=${surfRows.length} (leads=${leadCount}), SEC Form D=${secFormDCount ?? 'n/a'}.`,
      360,
    );

    const output = outputSchema.parse({
      verdict,
      investor_name: input.investor_name,
      stage: input.stage,
      industry: input.industry,
      summary,
      dry_powder_and_activity: {
        recently_closed_sector_funds: fmRows.length,
        matched_manager_funds: managerMatchedFunds,
        funds_with_disclosed_balance: validBalances.length,
        remaining_capital_usd: remaining,
        fundable_investor_matches: managerMatchedFundable,
        surf_portfolio_deals_sampled: surfRows.length,
        surf_lead_deals_count: leadCount,
        yc_partners_indexed: ycRows.length,
        sec_form_d_filings_matched: secFormDCount,
      },
      top_fresh_funds: topFreshFunds,
      recent_portfolio_names: recentPortfolioNames,
      limitations: limitations.slice(0, 6),
      sources: scope.receipts.slice(0, 8),
      meta: {
        recipe_id: 'R45',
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
