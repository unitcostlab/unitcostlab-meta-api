import { z } from 'zod';
import { createRecipeCallScope, RecipeUpstreamError } from '../core/monid-recipes.js';
import { safePublicFetch } from '../core/safe-http.js';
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

const CAP_USD = 0.08;
const MAX_PAYLOAD_BYTES = 4096;

const inputSchema = z.strictObject({
  protocol: z.string().trim().min(2).max(80)
    .describe('DeFi protocol slug or name (e.g. "aave", "uniswap", "lido", "pendle").'),
  token_symbol: z.string().trim().toUpperCase().min(2).max(16).optional()
    .describe('Optional governance token ticker for Surf token-unlock schedule lookup (e.g. "AAVE", "UNI", "ARB").'),
  x_handle: z.string().trim().min(2).max(40).optional()
    .describe('Optional protocol X (Twitter) handle without @ for TwitterData 30-day crypto mindshare lookup.'),
  chain: z.enum(['ethereum', 'polygon', 'bsc', 'arbitrum', 'optimism', 'base', 'avalanche', 'fantom', 'solana']).optional()
    .describe('Optional blockchain network filter for Surf DeFi TVL and revenue time-series.'),
});

const outputSchema = z.object({
  verdict: z.enum([
    'SUSTAINABLE_REAL_YIELD',
    'BALANCED_PROTOCOL',
    'EMISSION_DILUTION_TRAP',
    'HYPE_VS_REVENUE_BUBBLE',
    'LIMITED_EVIDENCE',
  ]),
  protocol: z.string(),
  summary: z.string(),
  fundamentals: z.object({
    tvl_usd: z.number().nullable(),
    annualized_revenue_usd: z.number().nullable(),
    market_cap_usd: z.number().nullable(),
    fdv_usd: z.number().nullable(),
    fdv_to_mcap_ratio: z.number().nullable(),
    real_yield_revenue_to_mcap_pct: z.number().nullable(),
    revenue_to_tvl_pct: z.number().nullable(),
  }),
  tokenomics_and_mindshare: z.object({
    unlocked_supply_pct: z.number().nullable(),
    emissions_tracked: z.boolean(),
    mindshare_latest_pct: z.number().nullable(),
    mindshare_30d_change_pct: z.number().nullable(),
  }),
  risk_flags: z.array(z.string()).max(6),
  limitations: z.array(z.string()).max(6),
  sources: z.array(RecipeSourceReceiptSchema).max(8),
  meta: RecipeMetaSchema,
});

function latestSeriesValue(payload: unknown): number | null {
  const rec = asRecord(payload);
  const rows = asArray(rec?.data ?? rec?.series ?? rec?.points ?? payload);
  for (let i = rows.length - 1; i >= 0; i -= 1) {
    const v = pickNumber(asRecord(rows[i]), ['value', 'amount', 'tvl', 'revenue', 'fees', 'unlocked_percentage_of_total_supply']);
    if (v !== null) return v;
  }
  return pickNumber(rec, ['value', 'tvl', 'revenue', 'total24h']);
}

export const r25 = defineRecipe({
  id: 'R25',
  slug: 'defi-protocol-real-yield-audit',
  mcpName: 'audit_defi_protocol_real_yield',
  shortLabel: 'DeFi Real Yield Audit',
  title: 'DeFi Protocol Real Yield vs Token Emission & Mindshare Audit',
  domain: 'DeFi Fundamental Research & Tokenomics',
  audience: 'Crypto funds, DAO treasuries, DeFi yield allocators, and on-chain analysts',
  matrixGroup: 'devops-software',
  creditsPerCall: 45,
  upstreamCostCapUsd: CAP_USD,
  latencyTarget: '3–10s live multi-source',
  maxPayloadBytes: MAX_PAYLOAD_BYTES,
  tags: ['recipes', 'pro', 'defi', 'surf', 'defillama', 'tokenomics', 'mindshare'],
  requiredIngredients: ['surf_project_detail', 'surf_defi_metrics', 'defillama_emissions'],
  optionalIngredients: ['surf_tokenomics', 'twitter_mindshare'],
  freeSources: ['DefiLlama public TVL & protocol fees API', 'Deterministic real-yield vs FDV overhang engine'],
  description: 'Cross-checks Surf protocol fundamentals, DeFi TVL/revenue series, token unlock overhang, DefiLlama emissions and TwitterData crypto mindshare to separate real yield from inflation.',
  inputExample: {
    protocol: 'aave',
    token_symbol: 'AAVE',
    x_handle: 'aave',
  },
  inputSchema,
  outputSchema,
  discoverability: {
    slug: 'defi-protocol-real-yield-audit',
    mcpName: 'audit_defi_protocol_real_yield',
    useWhen: 'Use before allocating to a DeFi protocol or governance token to audit real protocol revenue vs FDV unlock dilution and social mindshare.',
    minimumInput: 'Requires protocol slug/name (optional token_symbol, x_handle, chain).',
    valueAndOutput: 'Fuses Surf TVL/revenue/tokenomics, DefiLlama emissions and TwitterData mindshare into real-yield %, FDV overhang and a dilution verdict.',
    scopeBoundary: 'Not for wallet custody, DEX swap routing, or smart-contract bytecode verification.',
    llmsRoutingTask: 'Audit a DeFi protocol real revenue yield versus token unlock emissions and crypto social mindshare',
    registryTitle: 'DeFi Real Yield vs Emission Dilution Audit | UnitCostLab',
    registryDescription: 'Surf × DefiLlama × X mindshare DeFi real yield & FDV unlock audit — $0.45/call ($0 on err).',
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
    const protoSlug = input.protocol.toLowerCase().replace(/\s+/g, '-');

    const llamaTvlPromise = fetcher(`https://api.llama.fi/tvl/${encodeURIComponent(protoSlug)}`, {
      timeoutMs: 5000,
      headers: { Accept: 'application/json' },
    })
      .then((res) => {
        if (!res.ok) return null;
        const val = Number(res.bodyText.trim());
        if (!Number.isFinite(val)) return null;
        scope.recordSource({ source: 'defillama:public_tvl', kind: 'official_live', status: 'OK', cost_usd: 0 });
        return val;
      })
      .catch(() => null);

    const [detail, tvlSeries, revSeries, emissions, tokenomics, mindshare, freeTvl] = await Promise.all([
      scope.callMonid('surf_project_detail', { q: input.protocol }),
      scope.callMonid('surf_defi_metrics', { q: input.protocol, metric: 'tvl', ...(input.chain ? { chain: input.chain } : {}), limit: 14 }),
      scope.callMonid('surf_defi_metrics', { q: input.protocol, metric: 'revenue', ...(input.chain ? { chain: input.chain } : {}), limit: 14 }),
      scope.callMonid('defillama_emissions', {}),
      input.token_symbol ? scope.callMonid('surf_tokenomics', { symbol: input.token_symbol }) : Promise.resolve(null),
      input.x_handle ? scope.callMonid('twitter_mindshare', { username: input.x_handle.replace(/^@/, ''), interval: '1d' }) : Promise.resolve(null),
      llamaTvlPromise,
    ]);

    const liveOk = [detail, tvlSeries, revSeries, emissions, tokenomics, mindshare].filter(Boolean).length;
    if (liveOk === 0) {
      throw new RecipeUpstreamError('All live DeFi fundamental & tokenomics Monid sources failed ($0.00 charged).');
    }
    assertMultiSourceQuorum(scope, 2, 'R25 defi-protocol-real-yield-audit');

    const dObj = asRecord(asRecord(detail?.value)?.data) ?? asRecord(detail?.value);
    const tokenInfo = asRecord(dObj?.token_info ?? dObj?.tokenomics ?? dObj);
    const tokenomicsObj = asRecord(dObj?.tokenomics ?? dObj);
    const mcap = pickNumber(tokenInfo, ['market_cap_usd', 'market_cap', 'marketCap']) ?? pickNumber(tokenomicsObj, ['market_cap_usd']);
    const fdv = pickNumber(tokenInfo, ['fdv', 'fdv_usd', 'fully_diluted_valuation']) ?? pickNumber(tokenomicsObj, ['fdv']);
    const tvl = latestSeriesValue(tvlSeries?.value) ?? freeTvl;
    const revRoot = asRecord(asRecord(revSeries?.value)?.data) ?? asRecord(revSeries?.value);
    const revDaily = latestSeriesValue(revSeries?.value) ?? (() => {
      const m30 = pickNumber(revRoot, ['revenue_30d_usd', 'fees_30d_usd']);
      return m30 !== null ? m30 / 30 : pickNumber(revRoot, ['revenue_24h_usd', 'daily_revenue_usd']);
    })();
    const revAnnual = revDaily !== null ? round2(revDaily * 365) : null;

    // Separate protocol revenue from actual tokenholder distribution:
    // growing protocol revenue with explicit 0 holder distribution is NOT tokenholder real yield.
    const revRows = asArray(revRoot?.data ?? revRoot?.series ?? revRoot?.points ?? revSeries?.value);
    const latestRevRow = revRows.length ? asRecord(revRows[revRows.length - 1]) : null;
    const holderSources = [latestRevRow, revRoot, tokenInfo, tokenomicsObj];
    const holderDistDaily = holderSources.map(row => {
      const daily = pickNumber(row, ['holders_revenue_24h', 'holder_revenue_24h_usd', 'holders_revenue_24h_usd',
        'holder_distribution_daily_usd', 'holder_revenue_daily_usd', 'holder_distribution_24h_usd']);
      if (daily !== null) return daily;
      const monthly = pickNumber(row, ['holder_revenue_30d_usd', 'holders_revenue_30d_usd',
        'holder_distribution_30d_usd', 'holders_distribution_30d_usd']);
      if (monthly !== null) return monthly / 30;
      const amount = pickNumber(row, ['holders_revenue', 'holder_revenue', 'holder_distribution_usd', 'holders_distribution_usd', 'staking_revenue']);
      return amount === 0 || (row === latestRevRow && /^(1d|daily|24h)$/i.test(pickString(row, ['interval', 'period']) ?? '')) ? amount : null;
    }).find(value => value !== null) ?? null;
    const holderDistSharePct =
      pickNumber(revRoot, ['holder_distribution_pct', 'holder_share_pct', 'revenue_share_pct']) ??
      pickNumber(latestRevRow, ['holder_distribution_pct', 'holder_share_pct', 'revenue_share_pct']) ??
      pickNumber(tokenInfo, ['holder_distribution_pct', 'holder_share_pct', 'revenue_share_pct']) ??
      pickNumber(tokenomicsObj, ['holder_distribution_pct', 'holder_share_pct', 'revenue_share_pct']);
    const feeSwitchFlag =
      typeof tokenInfo?.fee_switch_active === 'boolean'
        ? tokenInfo.fee_switch_active
        : typeof tokenomicsObj?.fee_switch_active === 'boolean'
          ? tokenomicsObj.fee_switch_active
          : typeof revRoot?.fee_switch_active === 'boolean'
            ? revRoot.fee_switch_active
            : typeof tokenInfo?.distributes_to_holders === 'boolean'
              ? tokenInfo.distributes_to_holders
              : null;

    const explicitZeroHolderDistribution =
      feeSwitchFlag === false ||
      (holderDistDaily !== null && holderDistDaily <= 0) ||
      (holderDistSharePct !== null && holderDistSharePct <= 0);

    const effectiveHolderAnnualUsd = explicitZeroHolderDistribution
      ? 0
      : holderDistDaily !== null
        ? round2(holderDistDaily * 365)
        : holderDistSharePct !== null && holderDistSharePct <= 100 && revAnnual !== null
          ? round2(revAnnual * (Math.min(100, Math.max(0, holderDistSharePct)) / 100))
          : null;

    const fdvToMcap = mcap && fdv && mcap > 0 ? round2(fdv / mcap) : null;
    const realYieldPct =
      mcap && effectiveHolderAnnualUsd !== null && mcap > 0
        ? Number(((effectiveHolderAnnualUsd / mcap) * 100).toFixed(6))
        : null;
    const revToTvlPct = tvl && revAnnual !== null && tvl > 0 ? round2((revAnnual / tvl) * 100) : null;

    const unlockedPct = latestSeriesValue(tokenomics?.value);
    const emObj = asRecord(emissions?.value);
    const emRows = asArray(emObj?.protocols ?? emObj?.data ?? emissions?.value);
    const emissionsTracked = emRows.some((r) => {
      const obj = asRecord(r);
      const n = (pickString(obj, ['name', 'protocol', 'symbol']) ?? '').toLowerCase();
      return n === protoSlug || (input.token_symbol ? n === input.token_symbol.toLowerCase() : false);
    });

    const msObj = asRecord(mindshare?.value);
    const msPoints = asArray(msObj?.data ?? msObj?.points ?? mindshare?.value)
      .map((p) => pickNumber(asRecord(p), ['value', 'share_ratio', 'mindshare']))
      .filter((v): v is number => v !== null);
    const latestMs = msPoints.length ? round2(msPoints[msPoints.length - 1]! * (msPoints[msPoints.length - 1]! <= 1 ? 100 : 1)) : null;
    const msChange = msPoints.length >= 2 && msPoints[0]! > 0
      ? round2(((msPoints[msPoints.length - 1]! - msPoints[0]!) / msPoints[0]!) * 100)
      : null;

    const riskFlags: string[] = [];
    if (explicitZeroHolderDistribution) {
      riskFlags.push('Protocol revenue is NOT distributed to tokenholders ($0 holder distribution / fee switch off) — do not treat protocol fees as holder yield.');
    }
    if (fdvToMcap !== null && fdvToMcap >= 2.5) riskFlags.push(`High FDV/MCap overhang (${fdvToMcap}x) indicates heavy future token unlock supply pressure.`);
    if (unlockedPct !== null && unlockedPct < 45) riskFlags.push(`Only ${round2(unlockedPct)}% of total supply is unlocked — watch upcoming cliff emissions.`);
    if (realYieldPct !== null && realYieldPct < 1.5 && (msChange ?? 0) > 40) {
      riskFlags.push(`Social mindshare surged +${msChange}% while holder real yield sits at just ${realYieldPct}%.`);
    }
    if (revAnnual !== null && tvl !== null && tvl > 0 && revAnnual / tvl < 0.003) {
      riskFlags.push('Very low protocol fee capture relative to TVL (<0.3% annualized).');
    }

    let verdict: z.infer<typeof outputSchema>['verdict'] = 'BALANCED_PROTOCOL';
    if (realYieldPct === null) {
      verdict = 'LIMITED_EVIDENCE';
    } else if ((fdvToMcap !== null && fdvToMcap >= 3.0) || (unlockedPct !== null && unlockedPct < 35 && realYieldPct < 3)) {
      verdict = 'EMISSION_DILUTION_TRAP';
    } else if ((msChange ?? 0) >= 50 && realYieldPct < 2) {
      verdict = 'HYPE_VS_REVENUE_BUBBLE';
    } else if (!explicitZeroHolderDistribution && realYieldPct !== null && realYieldPct >= 4 && (fdvToMcap === null || fdvToMcap <= 1.8)) {
      verdict = 'SUSTAINABLE_REAL_YIELD';
    }

    const limitations: string[] = [];
    if (explicitZeroHolderDistribution) {
      limitations.push('Tokenholder distribution is explicitly $0; annualized_revenue_usd reflects treasury/protocol fees only, while real_yield_revenue_to_mcap_pct is reported as 0%.');
    } else if (effectiveHolderAnnualUsd === null) {
      limitations.push('Upstream feed did not break out separate tokenholder fee-switch distribution; verify whether protocol revenue accrues to governance holders.');
    }
    if (!input.token_symbol) limitations.push('Pass token_symbol to pull Surf token unlock schedule percentages.');
    if (!input.x_handle) limitations.push('Pass x_handle to compare on-chain revenue against 30-day X crypto mindshare.');

    const summary = truncateStr(
      `${input.protocol}: ${verdict}. TVL ~$${tvl ? Math.round(tvl).toLocaleString() : 'n/a'}, annualized revenue ~$${revAnnual ? Math.round(revAnnual).toLocaleString() : 'n/a'}, real yield ${realYieldPct ?? 'n/a'}%, FDV/MCap=${fdvToMcap ?? 'n/a'}x.`,
      360,
    );

    const output = outputSchema.parse({
      verdict,
      protocol: input.protocol,
      summary,
      fundamentals: {
        tvl_usd: tvl !== null ? round2(tvl) : null,
        annualized_revenue_usd: revAnnual,
        market_cap_usd: mcap !== null ? round2(mcap) : null,
        fdv_usd: fdv !== null ? round2(fdv) : null,
        fdv_to_mcap_ratio: fdvToMcap,
        real_yield_revenue_to_mcap_pct: realYieldPct,
        revenue_to_tvl_pct: revToTvlPct,
      },
      tokenomics_and_mindshare: {
        unlocked_supply_pct: unlockedPct !== null ? round2(unlockedPct) : null,
        emissions_tracked: emissionsTracked,
        mindshare_latest_pct: latestMs,
        mindshare_30d_change_pct: msChange,
      },
      risk_flags: riskFlags.slice(0, 6),
      limitations: limitations.slice(0, 6),
      sources: scope.receipts.slice(0, 8),
      meta: {
        recipe_id: 'R25',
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
