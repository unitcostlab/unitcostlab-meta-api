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
  bubble_risk_score_0_to_100: z.number().int().min(0).max(100),
  summary: z.string(),
  narrative_signals: z.object({
    mindshare_latest_pct: z.number().nullable(),
    mindshare_30d_change_pct: z.number().nullable(),
    bullish_sentiment_pct: z.number().nullable(),
    bearish_sentiment_pct: z.number().nullable(),
    net_sentiment_score: z.number().nullable(),
  }),
  onchain_fundamentals: z.object({
    tvl_usd: z.number().nullable(),
    tvl_7d_change_pct: z.number().nullable(),
    fees_24h_usd: z.number().nullable(),
    market_cap_usd: z.number().nullable(),
    mcap_to_tvl_ratio: z.number().nullable(),
    category_matched: z.string().nullable(),
    category_protocol_count: z.number().int().nullable(),
  }),
  limitations: z.array(z.string()).max(6),
  sources: z.array(RecipeSourceReceiptSchema).max(8),
  meta: RecipeMetaSchema,
});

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
        if (!res.ok) return null;
        const text = res.bodyText.trim();
        const direct = parseAnyNumber(text);
        if (direct !== null && direct > 0 && /^[\d.,eE+-]+$/.test(text)) {
          scope.recordSource({ source: 'defillama:protocol_tvl', kind: 'official_live', status: 'OK', cost_usd: 0, fetched_at: new Date().toISOString() });
          return { tvl: direct, change7d: null as number | null, category: null as string | null, latestTsMs: null as number | null };
        }
        const parsed = asRecord(JSON.parse(text));
        if (!parsed) return null;
        scope.recordSource({ source: 'defillama:protocol_tvl', kind: 'official_live', status: 'OK', cost_usd: 0, fetched_at: new Date().toISOString() });
        const tvlArr = asArray(parsed.tvl).map(asRecord).filter((r): r is Record<string, unknown> => Boolean(r));
        const latestRow = tvlArr.length ? tvlArr[tvlArr.length - 1]! : null;
        const latest = latestRow ? pickNumber(latestRow, ['totalLiquidityUSD']) : null;
        const latestDateNum = latestRow ? pickNumber(latestRow, ['date']) : null;
        const latestTsMs = latestDateNum !== null
          ? (latestDateNum > 1e11 ? latestDateNum : latestDateNum * 1000)
          : null;
        const weekAgo = tvlArr.length >= 8 ? pickNumber(tvlArr[tvlArr.length - 8]!, ['totalLiquidityUSD']) : null;
        const change7d = latest !== null && weekAgo && weekAgo > 0 ? round2(((latest - weekAgo) / weekAgo) * 100) : null;
        return {
          tvl: latest ?? pickNumber(parsed, ['tvl']),
          change7d,
          category: pickString(parsed, ['category']),
          latestTsMs,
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
        if (!res.ok) return null;
        const parsed = asRecord(JSON.parse(res.bodyText));
        if (!parsed) return null;
        scope.recordSource({ source: 'defillama:protocol_fees', kind: 'official_live', status: 'OK', cost_usd: 0, fetched_at: new Date().toISOString() });
        return {
          fees24h: pickNumber(parsed, ['total24h', 'total7d']),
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
    const orderedMsRows = [...msRows].sort((a, b) => {
      const ta = Date.parse(pickString(a, ['date', 'timestamp', 'time']) ?? '');
      const tb = Date.parse(pickString(b, ['date', 'timestamp', 'time']) ?? '');
      if (Number.isFinite(ta) && Number.isFinite(tb)) return ta - tb;
      return 0;
    });
    const msPoints = orderedMsRows
      .map((p) => pickNumber(p, ['value', 'share_ratio', 'mindshare', 'mindshare_pct']))
      .filter((v): v is number => v !== null);
    const scalarMs = pickNumber(msObj, ['mindshare_pct', 'mindshare', 'value']);
    const latestMs = msPoints.length
      ? round2(msPoints[msPoints.length - 1]! * (msPoints[msPoints.length - 1]! <= 1 ? 100 : 1))
      : scalarMs !== null
        ? round2(scalarMs <= 1 ? scalarMs * 100 : scalarMs)
        : null;
    const msChange30d = msPoints.length >= 2 && msPoints[0]! > 0
      ? round2(((msPoints[msPoints.length - 1]! - msPoints[0]!) / msPoints[0]!) * 100)
      : pickNumber(msObj, ['change_30d_pct', 'change_7d_pct']);
    const latestMsDateStr = orderedMsRows.length > 0
      ? pickString(orderedMsRows[orderedMsRows.length - 1]!, ['date', 'timestamp', 'time'])
      : pickString(msObj, ['date', 'timestamp', 'as_of']);
    const msLatestTsMs = latestMsDateStr ? Date.parse(latestMsDateStr) : Number.NaN;
    const tvlLatestTsMs = llamaProto?.latestTsMs ?? null;
    const dateGapDays = Number.isFinite(msLatestTsMs) && tvlLatestTsMs !== null
      ? round2(Math.abs(msLatestTsMs - tvlLatestTsMs) / (24 * 60 * 60 * 1000))
      : null;
    const dateWindowMisaligned = dateGapDays !== null && dateGapDays > 7;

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
    const tvl = llamaProto?.tvl ?? pickNumber(sObj, ['tvl_usd', 'tvl']);
    const mcapToTvl = mcap !== null && tvl !== null && tvl > 0 ? round2(mcap / tvl) : null;

    const targetCategory = input.category ?? llamaProto?.category ?? llamaFees?.category ?? null;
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
    if (msChange30d !== null && msChange30d >= 45) bubble += 22;
    else if (msChange30d !== null && msChange30d <= -20) bubble -= 10;
    if (bullishPct !== null && bullishPct >= 75) bubble += 14;
    else if (bullishPct === null && netSent !== null && netSent >= 0.45) bubble += 10;
    if (llamaProto?.change7d !== null && llamaProto?.change7d !== undefined) {
      if (llamaProto.change7d <= -8) bubble += 16;
      else if (llamaProto.change7d >= 10) bubble -= 14;
    }
    if (mcapToTvl !== null) {
      if (mcapToTvl >= 3.0) bubble += 15;
      else if (mcapToTvl <= 0.4) bubble -= 14;
    }
    if (fees24h !== null && fees24h >= 250_000) bubble -= 10;
    const boundedBubble = Math.max(0, Math.min(100, Math.round(bubble)));

    const hasNarrativeSignal = latestMs !== null || bullishPct !== null || netSent !== null;
    const hasOnchainFundamentals = tvl !== null || fees24h !== null;

    let verdict: z.infer<typeof outputSchema>['verdict'] = 'ALIGNED_MOMENTUM_AND_TVL';
    if (!hasNarrativeSignal || !hasOnchainFundamentals || dateWindowMisaligned) {
      verdict = 'LIMITED_EVIDENCE';
    } else if (boundedBubble >= 68) {
      verdict = 'NARRATIVE_BUBBLE_WARNING';
    } else if (boundedBubble <= 32 && (tvl ?? 0) >= 50_000_000) {
      verdict = 'UNDERHYPED_FUNDAMENTAL_VALUE';
    } else if ((msChange30d ?? 0) < -15 && (llamaProto?.change7d ?? 0) < -5) {
      verdict = 'FADING_NARRATIVE_AND_TVL';
    }

    const limitations: string[] = [];
    if (!hasNarrativeSignal) {
      limitations.push('X narrative mindshare and sentiment signals are unavailable; market cap or TVL alone cannot certify narrative synchronization.');
    }
    if (!hasOnchainFundamentals) {
      limitations.push('On-chain TVL and 24h fee series are unavailable; market cap alone cannot certify narrative-vs-TVL alignment.');
    }
    if (dateWindowMisaligned) {
      limitations.push(`Mindshare and TVL observation timestamps differ by ${dateGapDays} days; align observation dates before concluding synchronization.`);
    }
    if (tvl === null) limitations.push('DefiLlama public TVL not matched under exact protocol slug; pass canonical DefiLlama slug.');
    if (fees24h === null) limitations.push('Protocol 24h fee summary unavailable on DefiLlama.');
    limitations.push('USD TVL reflects both native token price moves and net inflows; adjust for token price and align observation windows before trading.');

    const summary = truncateStr(
      `${input.protocol} (@${cleanHandle}): ${verdict} (bubble score ${boundedBubble}/100). Mindshare 30d=${msChange30d !== null ? `${msChange30d}%` : 'n/a'}, bullish=${bullishPct ?? 'n/a'}%, TVL=${tvl ? `$${round2(tvl / 1e6)}M` : 'n/a'}, MCap/TVL=${mcapToTvl ?? 'n/a'}x.`,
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
        bullish_sentiment_pct: bullishPct,
        bearish_sentiment_pct: bearishPct,
        net_sentiment_score: netSent !== null ? round2(netSent) : null,
      },
      onchain_fundamentals: {
        tvl_usd: tvl !== null ? round2(tvl) : null,
        tvl_7d_change_pct: llamaProto?.change7d ?? null,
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
