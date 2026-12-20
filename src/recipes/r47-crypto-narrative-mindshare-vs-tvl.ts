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

const CAP_USD = 0.10;
const MAX_PAYLOAD_BYTES = 4096;

const inputSchema = z.strictObject({
  protocol: z.string().trim().min(2).max(80)
    .describe('Crypto/DeFi protocol slug or name (e.g. "aave", "hyperliquid", "pendle", "ethena").'),
  x_handle: z.string().trim().regex(/^@?[A-Za-z0-9_]{1,15}$/)
    .describe('Protocol or founder X (Twitter) handle for TwitterData mindshare and sentiment telemetry (e.g. "aave", "pendle_fi").'),
  category: z.string().trim().min(2).max(60).optional()
    .describe('Optional DeFi sector name (e.g. "Lending", "Derivatives", "Yield", "Liquid Staking") for DefiLlama category share.'),
});

const outputSchema = z.object({
  verdict: z.enum([
    'NARRATIVE_BUBBLE_WARNING',
    'UNDERHYPED_FUNDAMENTAL_VALUE',
    'ALIGNED_MOMENTUM_AND_TVL',
    'FADING_NARRATIVE_AND_TVL',
    'LIMITED_EVIDENCE',
  ]),
  protocol: z.string(),
  x_handle: z.string(),
  bubble_risk_score_0_to_100: z.number().int().min(0).max(100).nullable(),
  summary: z.string(),
  narrative_signals: z.object({
    mindshare_latest_pct: z.number().nullable(),
    mindshare_30d_change_pct: z.number().nullable(),
    mindshare_7d_change_pct: z.number().nullable(),
    bullish_sentiment_pct: z.number().nullable(),
    bearish_sentiment_pct: z.number().nullable(),
    net_sentiment_score: z.number().nullable(),
  }),
  onchain_fundamentals: z.object({
    tvl_usd: z.number().nullable(),
    tvl_7d_change_pct: z.number().nullable(),
    fees_24h_usd: z.number().nullable(),
    fees_7d_usd: z.number().nullable(),
    market_cap_usd: z.number().nullable(),
    mcap_to_tvl_ratio: z.number().nullable(),
    category_matched: z.string().nullable(),
    category_protocol_count: z.number().int().nullable(),
  }),
  limitations: z.array(z.string()).max(6),
  sources: z.array(RecipeSourceReceiptSchema).max(8),
  meta: RecipeMetaSchema,
});

const DAY_MS = 86_400_000;

function dailySeries(rows: Record<string, unknown>[], value: (row: Record<string, unknown>) => number | null) {
  const points = new Map<number, number>();
  for (const row of rows) {
    const date = row.date ?? row.timestamp ?? row.time;
    const ts = typeof date === 'number' ? date * (date < 1e11 ? 1000 : 1)
      : typeof date === 'string' && /^\d{4}-\d\d-\d\d/.test(date) ? Date.parse(date) : NaN;
    const v = value(row);
    if (Number.isFinite(ts) && v !== null && v >= 0) points.set(Math.floor(ts / DAY_MS), v);
  }
  let last: number | null = null;
  for (const day of points.keys()) if (last === null || day > last) last = day;
  const latest = last === null ? null : points.get(last)!;
  const change = (days: number) => {
    const previous = last === null ? undefined : points.get(last - days);
    return previous && previous > 0 && latest !== null ? round2((latest / previous - 1) * 100) : null;
  };
  return { latest, last, change };
}

export const r47 = defineRecipe({
  id: 'R47',
  slug: 'crypto-narrative-mindshare-vs-tvl',
  mcpName: 'detect_crypto_mindshare_tvl_bubble',
  shortLabel: 'Crypto Hype vs TVL',
  title: 'Crypto Narrative Mindshare vs On-Chain TVL/Fees Bubble Detector',
  domain: 'Crypto Market Structure & Sentiment Divergence',
  audience: 'Crypto hedge funds, token analysts, and digital-asset risk desks',
  matrixGroup: 'ecommerce-intel',
  creditsPerCall: 50,
  upstreamCostCapUsd: CAP_USD,
  latencyTarget: '3–12s live TwitterData Mindshare/Sentiment × DefiLlama × Surf',
  maxPayloadBytes: MAX_PAYLOAD_BYTES,
  tags: ['recipes', 'pro', 'crypto', 'mindshare', 'sentiment', 'defillama', 'surf', 'bubble'],
  requiredIngredients: ['twitter_mindshare', 'twitter_user_sentiment', 'defillama_categories', 'surf_project_detail'],
  optionalIngredients: [],
  freeSources: ['DefiLlama Public Protocol TVL & 24h Fees API'],
  description: 'Detects crypto narrative hype bubbles by contrasting X mindshare velocity and bullish/bearish sentiment against live on-chain TVL trajectory, 24h fees and sector benchmarks.',
  inputExample: {
    protocol: 'aave',
    x_handle: 'aave',
    category: 'Lending',
  },
  inputSchema,
  outputSchema,
  discoverability: {
    slug: 'crypto-narrative-mindshare-vs-tvl',
    mcpName: 'detect_crypto_mindshare_tvl_bubble',
    useWhen: 'Use when testing whether a crypto token surge is backed by real on-chain TVL and fees or driven by an unsustainable X narrative bubble.',
    minimumInput: 'Requires protocol slug and x_handle (optional DeFi category).',
    valueAndOutput: 'Fuses X mindshare, X sentiment, DefiLlama category & live TVL/fees, and Surf valuation into a 0-100 bubble risk score.',
    scopeBoundary: 'Not for token unlock cliff schedules, wallet tracing, or smart-contract security audits.',
    llmsRoutingTask: 'Detect crypto narrative hype bubbles by contrasting X mindshare and sentiment against DefiLlama TVL, 24h fees and Surf valuation',
    registryTitle: 'Crypto Mindshare vs On-Chain TVL Bubble Detector | UnitCostLab',
    registryDescription: 'X mindshare × X sentiment × DefiLlama TVL/fees × Surf crypto bubble detector — $0.50/call.',
  },
  async execute(runtime, input) {
    if (!runtime.recipeRunner) {
      throw new RecipeUpstreamError('Monid recipe runner is not configured.');
    }
    const startedAt = Date.now();
    const fetcher = runtime.recipePublicFetcher ?? safePublicFetch;
    const cleanHandle = input.x_handle.replace(/^@/, '');
    const protoSlug = input.protocol.toLowerCase().replace(/\s+/g, '-');
    const scope = createRecipeCallScope({
      runner: runtime.recipeRunner,
      cache: runtime.recipeCache,
      maxUpstreamCostUsd: CAP_USD,
    });

    const llamaTvlPromise = fetcher(`https://api.llama.fi/tvl/${encodeURIComponent(protoSlug)}`, {
      timeoutMs: 4500,
      headers: { Accept: 'application/json, text/plain' },
    })
      .then((res) => {
        if (!res.ok || res.truncated) return null;
        const text = res.bodyText.trim();
        const direct = Number(text);
        if (Number.isFinite(direct) && direct > 0) {
          scope.recordSource({ source: 'defillama:protocol_tvl', kind: 'official_live', status: 'OK', cost_usd: 0, fetched_at: new Date().toISOString() });
          return { tvl: direct, change7d: null as number | null, category: null as string | null, latestTsMs: null as number | null };
        }
        const parsed = asRecord(JSON.parse(text));
        if (!parsed) return null;
        const rows = asArray(parsed.tvl).map(asRecord).filter((r): r is Record<string, unknown> => Boolean(r));
        const series = dailySeries(rows, (row) => pickNumber(row, ['totalLiquidityUSD']));
        const tvl = series.latest ?? pickNumber(parsed, ['tvl']);
        if (tvl === null || tvl < 0) return null;
        scope.recordSource({ source: 'defillama:protocol_tvl', kind: 'official_live', status: 'OK', cost_usd: 0, fetched_at: new Date().toISOString() });
        return {
          tvl,
          change7d: series.change(7),
          category: pickString(parsed, ['category']),
          latestTsMs: series.last !== null ? series.last * DAY_MS : null,
        };
      })
      .catch(() => null);

    const llamaFeesPromise = fetcher(
      `https://api.llama.fi/summary/fees/${encodeURIComponent(protoSlug)}?excludeTotalDataChart=true&excludeTotalDataChartBreakdown=true`,
      {
        timeoutMs: 4500,
        headers: { Accept: 'application/json' },
      },
    )
      .then((res) => {
        if (!res.ok || res.truncated) return null;
        const parsed = asRecord(JSON.parse(res.bodyText));
        if (!parsed) return null;
        const fees24h = pickNumber(parsed, ['total24h']);
        const fees7d = pickNumber(parsed, ['total7d']);
        if (fees24h === null && fees7d === null) return null;
        scope.recordSource({ source: 'defillama:protocol_fees', kind: 'official_live', status: 'OK', cost_usd: 0, fetched_at: new Date().toISOString() });
        return {
          fees24h, fees7d,
          category: pickString(parsed, ['category']),
        };
      })
      .catch(() => null);

    const [msRes, sentRes, catRes, surfRes, llamaProto, llamaFees] = await Promise.all([
      scope.callMonid('twitter_mindshare', { username: cleanHandle, interval: '1d' }, { required: false }),
      scope.callMonid('twitter_user_sentiment', { username: cleanHandle }, { required: false }),
      scope.callMonid('defillama_categories', {}, { required: false }),
      scope.callMonid('surf_project_detail', { q: input.protocol }, { required: false }),
      llamaTvlPromise,
      llamaFeesPromise,
    ]);
    const fees24h = llamaFees?.fees24h ?? null;

    if (!msRes && !sentRes && !catRes && !surfRes) {
      throw new RecipeUpstreamError('All live TwitterData, DefiLlama and Surf crypto feeds failed ($0.00 charged).');
    }
    assertMultiSourceQuorum(scope, 2, 'R47 crypto-narrative-mindshare-vs-tvl');

    const msObj = asRecord(msRes?.value);
    const msRows = asArray(msObj?.data ?? msObj?.points ?? msRes?.value)
      .map(asRecord)
      .filter((r): r is Record<string, unknown> => Boolean(r));
    const mindshare = dailySeries(msRows, (row) => {
      const pct = pickNumber(row, ['mindshare_pct']);
      if (pct !== null) return pct <= 100 ? pct : null;
      const v = pickNumber(row, ['value', 'share_ratio', 'mindshare']);
      return v !== null && v <= 100 ? (v <= 1 ? v * 100 : v) : null;
    });
    const latestMs = mindshare.latest ?? pickNumber(msObj, ['mindshare_pct']);
    const msChange30d = mindshare.change(30);
    const msChange7d = mindshare.change(7);
    let seriesTvl = llamaProto;
    // /tvl commonly returns a scalar. Only fetch bounded history if a matching window is possible.
    if (msChange7d !== null && seriesTvl?.latestTsMs == null) {
      try {
        const res = await fetcher('https://api.llama.fi/protocol/' + encodeURIComponent(protoSlug),
          { timeoutMs: 4500, maxBytes: 2 * 1024 * 1024, headers: { Accept: 'application/json' } });
        const history = res.ok && !res.truncated ? asRecord(JSON.parse(res.bodyText)) : null;
        const rows = asArray(history?.tvl).map(asRecord).filter((r): r is Record<string, unknown> => Boolean(r));
        const series = dailySeries(rows, (row) => pickNumber(row, ['totalLiquidityUSD']));
        if (series.latest !== null && series.last !== null) {
          seriesTvl = { tvl: series.latest, change7d: series.change(7), category: pickString(history, ['category']), latestTsMs: series.last * DAY_MS };
          scope.recordSource({ source: 'defillama:protocol_history', kind: 'official_live', status: 'OK', cost_usd: 0, fetched_at: new Date().toISOString() });
        }
      } catch {
        scope.recordSource({ source: 'defillama:protocol_history', kind: 'official_live', status: 'UNAVAILABLE', cost_usd: 0 });
      }
    }
    const aligned = msChange7d !== null && seriesTvl?.change7d != null && mindshare.last !== null
      && mindshare.last * DAY_MS === seriesTvl.latestTsMs;

    const sentObj = asRecord(asRecord(sentRes?.value)?.data) ?? asRecord(asRecord(sentRes?.value)?.sentiment) ?? asRecord(sentRes?.value);
    const rawBull = pickNumber(sentObj, ['bullish_pct', 'positive_pct', 'bullish', 'positive']);
    const rawBear = pickNumber(sentObj, ['bearish_pct', 'negative_pct', 'bearish', 'negative']);
    const bullishPct = rawBull !== null ? round2(rawBull <= 1 ? rawBull * 100 : rawBull) : null;
    const bearishPct = rawBear !== null ? round2(rawBear <= 1 ? rawBear * 100 : rawBear) : null;
    const netSent = pickNumber(sentObj, ['score', 'net_sentiment', 'sentiment_score'])
      ?? (bullishPct !== null && bearishPct !== null ? round2(bullishPct - bearishPct) : null);

    const sObj = asRecord(asRecord(surfRes?.value)?.data) ?? asRecord(surfRes?.value);
    const tokenInfo = asRecord(sObj?.token_info ?? sObj?.tokenomics ?? sObj);
    const mcap = pickNumber(tokenInfo, ['market_cap_usd', 'market_cap', 'marketCap']);
    const tvl = seriesTvl?.tvl ?? pickNumber(sObj, ['tvl_usd', 'tvl']);
    const mcapToTvl = mcap !== null && tvl !== null && tvl > 0 ? round2(mcap / tvl) : null;

    const targetCategory = input.category ?? seriesTvl?.category ?? llamaFees?.category ?? null;
    const catRec = asRecord(catRes?.value);
    const catDataRec = asRecord(catRec?.data);
    let categoriesMap = asRecord(catRec?.categories ?? catDataRec?.categories ?? catRec?.data ?? catRec);
    const dlUrl = pickString(catDataRec, ['download_link']) ?? pickString(catRec, ['download_link']);
    if (dlUrl && targetCategory) {
      try {
        const parsedUrl = new URL(dlUrl);
        if (parsedUrl.protocol === 'https:' && parsedUrl.hostname === 'sfs.monid.ai') {
          const dlRes = await fetcher(dlUrl, { timeoutMs: 4500, maxBytes: 2 * 1024 * 1024, headers: { Accept: 'application/json' } });
          if (dlRes.ok && !dlRes.truncated) {
            const dlObj = asRecord(JSON.parse(dlRes.bodyText));
            categoriesMap = asRecord(dlObj?.categories ?? dlObj) ?? categoriesMap;
          }
        }
      } catch {
        // Ignore oversized or unreachable Monid SFS download offload cleanly
      }
    }
    let matchedCat: string | null = null;
    let catProtoCount: number | null = null;
    if (categoriesMap && targetCategory) {
      const entry = Object.entries(categoriesMap).find(([k]) => k.toLowerCase() === targetCategory.toLowerCase());
      if (entry) {
        matchedCat = entry[0];
        catProtoCount = Array.isArray(entry[1]) ? entry[1].length : null;
      }
    }

    let bubble = 42;
    if (msChange7d !== null && msChange7d >= 45) bubble += 22;
    else if (msChange7d !== null && msChange7d <= -20) bubble -= 10;
    if (bullishPct !== null && bullishPct >= 75) bubble += 14;
    else if (bullishPct === null && netSent !== null && netSent >= 0.45) bubble += 10;
    if (seriesTvl?.change7d != null) {
      if (seriesTvl.change7d <= -8) bubble += 16;
      else if (seriesTvl.change7d >= 10) bubble -= 14;
    }
    if (mcapToTvl !== null) {
      if (mcapToTvl >= 3.0) bubble += 15;
      else if (mcapToTvl <= 0.4) bubble -= 14;
    }
    if (fees24h !== null && fees24h >= 250_000) bubble -= 10;
    const boundedBubble = aligned ? Math.max(0, Math.min(100, Math.round(bubble))) : null;
    let verdict: z.infer<typeof outputSchema>['verdict'] = 'LIMITED_EVIDENCE';
    if (aligned && boundedBubble !== null && msChange7d !== null && seriesTvl?.change7d != null) {
      if (msChange7d < -15 && seriesTvl.change7d < -5) verdict = 'FADING_NARRATIVE_AND_TVL';
      else if (boundedBubble >= 68 && msChange7d > seriesTvl.change7d) verdict = 'NARRATIVE_BUBBLE_WARNING';
      else if (boundedBubble <= 32 && (tvl ?? 0) >= 50_000_000 && msChange7d < seriesTvl.change7d) verdict = 'UNDERHYPED_FUNDAMENTAL_VALUE';
      else if (Math.sign(msChange7d) === Math.sign(seriesTvl.change7d)) verdict = 'ALIGNED_MOMENTUM_AND_TVL';
    }

    const limitations: string[] = [];
    if (!aligned) limitations.push('Missing matched seven-day series or timestamps differ. Align observation dates before comparing mindshare and TVL.');
    if (tvl === null) limitations.push('DefiLlama public TVL not matched under exact protocol slug; pass canonical DefiLlama slug.');
    if (fees24h === null) limitations.push('Protocol 24h fee summary unavailable on DefiLlama.');
    limitations.push('USD TVL reflects both native token price moves and net inflows; adjust for token price and align observation windows before trading.');

    const summary = truncateStr(
      `${input.protocol} (@${cleanHandle}): ${verdict} (bubble score ${boundedBubble ?? 'n/a'}/100). Mindshare 30d=${msChange30d !== null ? `${msChange30d}%` : 'n/a'}, bullish=${bullishPct ?? 'n/a'}%, TVL=${tvl ? `$${round2(tvl / 1e6)}M` : 'n/a'}, MCap/TVL=${mcapToTvl ?? 'n/a'}x.`,
      360,
    );

    const output = outputSchema.parse({
      verdict,
      protocol: input.protocol,
      x_handle: cleanHandle,
      bubble_risk_score_0_to_100: boundedBubble,
      summary,
      narrative_signals: {
        mindshare_latest_pct: latestMs,
        mindshare_30d_change_pct: msChange30d,
        mindshare_7d_change_pct: msChange7d,
        bullish_sentiment_pct: bullishPct,
        bearish_sentiment_pct: bearishPct,
        net_sentiment_score: netSent !== null ? round2(netSent) : null,
      },
      onchain_fundamentals: {
        tvl_usd: tvl !== null ? round2(tvl) : null,
        tvl_7d_change_pct: seriesTvl?.change7d ?? null,
        fees_7d_usd: llamaFees?.fees7d ?? null,
        fees_24h_usd: fees24h !== null ? round2(fees24h) : null,
        market_cap_usd: mcap !== null ? round2(mcap) : null,
        mcap_to_tvl_ratio: mcapToTvl,
        category_matched: matchedCat,
        category_protocol_count: catProtoCount,
      },
      limitations: limitations.slice(0, 6),
      sources: scope.receipts.slice(0, 8),
      meta: {
        recipe_id: 'R47',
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
