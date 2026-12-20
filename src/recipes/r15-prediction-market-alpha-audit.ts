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

const CAP_USD = 0.1;
const MAX_PAYLOAD_BYTES = 4096;

const inputSchema = z.strictObject({
  market_slug: z.string().trim().min(3).max(240).optional()
    .describe('Optional Polymarket market slug (e.g. "fed-rate-cut-in-march-2026") for exact market & resolution rule lookup.'),
  polymarket_condition_id: z.string().trim().min(6).max(120).optional()
    .describe('Optional Polymarket condition_id for exact Polymarket-Kalshi pair and smart-wallet positioning lookup.'),
  kalshi_market_ticker: z.string().trim().min(2).max(120).optional()
    .describe('Optional Kalshi market ticker for cross-venue spread matching.'),
  category: z.enum(['crypto', 'culture', 'economics', 'financials', 'politics', 'stem', 'sports']).optional()
    .describe('Optional prediction market category to scan highest-spread active cross-venue pairs.'),
  query: z.string().trim().min(2).max(120).optional()
    .describe('Optional event keyword for live X (Twitter) ground-truth chatter and UMA dispute matching.'),
}).refine(
  (v) => Boolean(v.market_slug || v.polymarket_condition_id || v.kalshi_market_ticker || v.category || v.query),
  'Provide at least one of market_slug, polymarket_condition_id, kalshi_market_ticker, category, or query.',
);

const outputSchema = z.object({
  verdict: z.enum(['ARBITRAGE_AND_SMART_ALIGNED', 'RESOLUTION_TRAP_WARNING', 'SMART_MONEY_SIGNAL', 'NO_CLEAR_EDGE', 'LIMITED_EVIDENCE']),
  subject: z.string(),
  summary: z.string(),
  cross_venue_arbitrage: z.object({
    matched_pairs_count: z.number().int(),
    best_spread_pct: z.number().nullable(),
    net_spread_after_2pct_fee_pct: z.number().nullable(),
    top_pair_title: z.string().nullable(),
    polymarket_price: z.number().nullable(),
    kalshi_price: z.number().nullable(),
  }),
  smart_money: z.object({
    markets_tracked: z.number().int(),
    net_direction: z.string().nullable(),
    smart_wallets_involved: z.number().int().nullable(),
    smart_buy_usd: z.number().nullable(),
    smart_sell_usd: z.number().nullable(),
  }),
  resolution_audit: z.object({
    uma_disputes_matched: z.number().int(),
    rule_risk_flags: z.array(z.string()).max(6),
    x_posts_sampled: z.number().int(),
  }),
  limitations: z.array(z.string()).max(6),
  sources: z.array(RecipeSourceReceiptSchema).max(8),
  meta: RecipeMetaSchema,
});

function sameEventAlignment(pair: Record<string, unknown> | null, sm: Record<string, unknown> | null): 'ALIGNED' | 'MISMATCH' | 'UNVERIFIED' {
  let matched = false;
  for (const keys of [['polymarket_condition_id', 'condition_id'], ['market_slug', 'polymarket_slug', 'slug'], ['event_id']]) {
    const a = pickString(pair, keys)?.toLowerCase();
    const b = pickString(sm, keys)?.toLowerCase();
    if (!a || !b) continue;
    if (a !== b) return 'MISMATCH';
    matched = true;
  }
  return matched ? 'ALIGNED' : 'UNVERIFIED';
}

function hasOrderbookDepth(pair: Record<string, unknown> | null): boolean {
  const poly = pickNumber(pair, ['polymarket_depth_usd', 'polymarket_executable_size_usd']);
  const kalshi = pickNumber(pair, ['kalshi_depth_usd', 'kalshi_executable_size_usd']);
  const requested = pickNumber(pair, ['order_size_usd', 'trade_size_usd']);
  return poly !== null && kalshi !== null && requested !== null && requested > 0 && Math.min(poly, kalshi) >= requested;
}

function sameSettlement(pair: Record<string, unknown>): boolean {
  const p = pickString(pair, ['polymarket_expiry', 'polymarket_end_date', 'polymarket_close_time']);
  const k = pickString(pair, ['kalshi_expiry', 'kalshi_end_date', 'kalshi_close_time']);
  const polyRules = pickString(pair, ['polymarket_rules', 'polymarket_resolution_criteria'])?.replace(/\s+/g, ' ').toLowerCase();
  const kalshiRules = pickString(pair, ['kalshi_rules', 'kalshi_resolution_criteria'])?.replace(/\s+/g, ' ').toLowerCase();
  const explicitZone = /(?:Z|[+-]\d{2}:?\d{2})$/i;
  return Boolean(p && k && explicitZone.test(p) && explicitZone.test(k) && Date.parse(p) === Date.parse(k) &&
    Date.parse(p) > Date.now() && polyRules && polyRules === kalshiRules);
}

function scanResolutionTraps(text: string): string[] {
  const flags: string[] = [];
  if (!text.trim()) return flags;
  if (/\b(sole discretion|consensus of credible reporting|widely reported)\b/i.test(text)) {
    flags.push('Subjective resolution clause ("sole discretion" / "credible reporting") raises UMA dispute risk.');
  }
  if (/\b(by|before|on)\s+\w+\s+\d{1,2}\b/i.test(text) && !/\b(UTC|ET|EST|EDT|PT|GMT)\b/.test(text)) {
    flags.push('Cutoff date mentioned without an explicit timezone (UTC/ET) — timezone boundary trap.');
  }
  if (/\b(announced|officially confirmed|scheduled)\b/i.test(text) && /\b(actual|effective|takes effect)\b/i.test(text)) {
    flags.push('Mixed announcement vs effective-date wording can cause Polymarket vs Kalshi settlement divergence.');
  }
  if (/\b(canceled|postponed|void|50-50|N\/A)\b/i.test(text)) {
    flags.push('Contains postponement/cancellation void clause — verify Kalshi equivalent matches void rules.');
  }
  return flags;
}

export const r15 = defineRecipe({
  id: 'R15',
  slug: 'prediction-market-alpha-audit',
  mcpName: 'audit_prediction_market_alpha',
  shortLabel: 'Prediction Market Alpha',
  title: 'Prediction Market Cross-Venue Arbitrage & Rule Risk Audit',
  domain: 'Prediction Markets & Event Trading',
  audience: 'Event traders, market makers, x402 trading agents, and quantitative analysts',
  matrixGroup: 'ecommerce-intel',
  creditsPerCall: 50,
  upstreamCostCapUsd: CAP_USD,
  latencyTarget: '3–10s live multi-source',
  maxPayloadBytes: MAX_PAYLOAD_BYTES,
  tags: ['recipes', 'pro', 'prediction-markets', 'polymarket', 'kalshi'],
  requiredIngredients: ['surf_pm_pairs', 'blockrun_uma_markets'],
  optionalIngredients: ['surf_polymarket_smart_money', 'surf_polymarket_markets', 'x_search_posts'],
  freeSources: ['Polymarket Gamma public API (resolution criteria text)', 'Deterministic resolution-trap rule linter'],
  description: 'Combines Surf Polymarket-Kalshi live spread pairs, smart-wallet positioning, BlockRun UMA disputes, X chatter and Gamma resolution criteria to flag net arbitrage and rule traps.',
  inputExample: {
    category: 'economics',
    query: 'Fed interest rate cut',
  },
  inputSchema,
  outputSchema,
  discoverability: {
    slug: 'prediction-market-alpha-audit',
    mcpName: 'audit_prediction_market_alpha',
    useWhen: 'Use before placing Polymarket or Kalshi prediction market trades to check cross-venue arbitrage spread, smart-wallet positioning and UMA rule traps.',
    minimumInput: 'Requires market_slug, polymarket_condition_id, kalshi_market_ticker, category, or query.',
    valueAndOutput: 'Fuses Surf pair spreads, smart money wallets, BlockRun UMA disputes, Gamma rule text and X chatter into an edge and risk verdict.',
    scopeBoundary: 'Not for crypto spot token prices, sports betting lines, or trade execution.',
    llmsRoutingTask: 'Audit Polymarket and Kalshi cross-venue arbitrage spreads, smart-money wallet flow and UMA resolution rule traps',
    registryTitle: 'Prediction Market Arbitrage & Rule Risk Audit | UnitCostLab',
    registryDescription: 'Polymarket × Kalshi spread, smart money & UMA rule-trap audit — $0.50/call ($0 on errors).',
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

    const fetcher = runtime.recipePublicFetcher ?? safePublicFetch;
    const subject = input.market_slug ?? input.polymarket_condition_id ?? input.kalshi_market_ticker ?? input.query ?? input.category ?? 'prediction-market';

    const pairParams: Record<string, string | number | boolean> = {
      active_only: true,
      sort_by: 'spread_pct',
      order: 'desc',
      limit: 10,
    };
    if (input.polymarket_condition_id) pairParams.polymarket_condition_id = input.polymarket_condition_id;
    if (input.kalshi_market_ticker) pairParams.kalshi_market_ticker = input.kalshi_market_ticker;
    if (input.category) pairParams.category = input.category;

    const smParams: Record<string, string | number | boolean> = { view: 'positioning', limit: 10 };
    if (input.polymarket_condition_id) smParams.condition_id = input.polymarket_condition_id;
    if (input.category) smParams.category = input.category;

    const [pairsRes, smartRes, marketRes, umaRes, xRes, gammaRes] = await Promise.all([
      scope.callMonid('surf_pm_pairs', pairParams, { required: true }),
      scope.callMonid('surf_polymarket_smart_money', smParams, { required: false }),
      input.market_slug
        ? scope.callMonid('surf_polymarket_markets', { market_slug: input.market_slug, limit: 5 }, { required: false })
        : Promise.resolve(null),
      scope.callMonid('blockrun_uma_markets', {}, { required: true }),
      input.query
        ? scope.callMonid('x_search_posts', { query: input.query }, { required: false })
        : Promise.resolve(null),
      input.market_slug
        ? fetcher(`https://gamma-api.polymarket.com/markets?slug=${encodeURIComponent(input.market_slug)}`, { timeoutMs: 4500, maxBytes: 128_000 })
            .catch(() => null)
        : Promise.resolve(null),
    ]);

    let rulesText = '';
    if (gammaRes?.ok && gammaRes.bodyText) {
      try {
        const parsed = JSON.parse(gammaRes.bodyText);
        const first = asRecord(asArray(parsed)[0] ?? parsed);
        rulesText = `${pickString(first, ['description', 'resolutionSource', 'question']) ?? ''}`;
      } catch {
        rulesText = '';
      }
      scope.recordSource({ source: 'polymarket:gamma-api', kind: 'official_live', status: rulesText ? 'OK' : 'UNAVAILABLE', cost_usd: 0 });
    } else if (input.market_slug) {
      scope.recordSource({ source: 'polymarket:gamma-api', kind: 'official_live', status: 'UNAVAILABLE', cost_usd: 0 });
    }
    assertMultiSourceQuorum(scope, 2, 'R15 prediction-market-alpha-audit');

    const pairsRoot = asRecord(pairsRes?.value);
    const pairs = asArray(pairsRoot?.pairs ?? pairsRoot?.data ?? pairsRoot?.items ?? pairsRes?.value);
    const queryWords = input.query?.toLowerCase().match(/[a-z0-9]+/g) ?? [];
    const alignedPairs = pairs.map(asRecord).filter((p): p is Record<string, unknown> => {
      if (!p || !sameSettlement(p) || !hasOrderbookDepth(p)) return false;
      const condition = pickString(p, ['polymarket_condition_id', 'condition_id']);
      const ticker = pickString(p, ['kalshi_market_ticker', 'kalshi_ticker']);
      const slug = pickString(p, ['polymarket_slug', 'market_slug', 'slug']);
      const title = pickString(p, ['title', 'question', 'event', 'polymarket_question', 'event_title']) ?? '';
      const words = new Set(title.toLowerCase().match(/[a-z0-9]+/g));
      if (input.query && (!queryWords.length || queryWords.some(w => !words.has(w)))) return false;
      return Boolean(condition && ticker && (!input.market_slug || input.market_slug === slug) &&
        (!input.polymarket_condition_id || condition === input.polymarket_condition_id) &&
        (!input.kalshi_market_ticker || ticker === input.kalshi_market_ticker));
    });
    const topPair = alignedPairs[0] ?? asRecord(pairs[0]);
    const bestSpread = pickNumber(topPair, ['spread_pct', 'spreadPct', 'spread']);
    const polyPrice = pickNumber(topPair, ['polymarket_price', 'polymarket_yes_price', 'polymarket_yes', 'poly_price']);
    const kalshiPrice = pickNumber(topPair, ['kalshi_price', 'kalshi_yes_price', 'kalshi_yes']);
    const topPairTitle = pickString(topPair, ['title', 'question', 'event', 'polymarket_question', 'event_title']);
    const netSpread = bestSpread !== null ? round2(bestSpread - 2.0) : null;

    const smRoot = asRecord(smartRes?.value);
    const smWallets = asArray(smRoot?.wallets).filter(row => sameEventAlignment(topPair, asRecord(row)) === 'ALIGNED');
    const smList = asArray(smRoot?.markets ?? smRoot?.data ?? smRoot?.items ?? (smWallets.length ? [] : smartRes?.value));
    const smRecords = smList.slice(0, 20).map(asRecord).filter((r): r is Record<string, unknown> => Boolean(r));
    // Prefer a smart-money row aligned to the top Polymarket-Kalshi pair rather than blindly taking smList[0].
    const alignedSm = topPair ? smRecords.find((r) => sameEventAlignment(topPair, r) === 'ALIGNED') ?? null : null;
    const topSm = alignedSm ?? (topPair ? null : smRecords[0] ?? null);
    const eventAlignment = topPair && topSm ? sameEventAlignment(topPair, topSm) : 'UNVERIFIED';
    const depthObserved = hasOrderbookDepth(topPair);
    let netDir = pickString(topSm, ['direction', 'net_direction', 'signal', 'conviction']);
    let wallets = pickNumber(topSm, ['smart_wallets_involved', 'wallet_count', 'wallets']);
    let smartBuy = pickNumber(topSm, ['smart_buy_volume_usd', 'buy_volume_usd']);
    let smartSell = pickNumber(topSm, ['smart_sell_volume_usd', 'sell_volume_usd']);
    if (smWallets.length > 0 && wallets === null) {
      let yesUsd = 0;
      let noUsd = 0;
      for (const item of smWallets.slice(0, 100)) {
        const w = asRecord(item);
        if (!w) continue;
        const side = `${pickString(w, ['side', 'outcome', 'direction']) ?? ''}`.toUpperCase();
        const usd = pickNumber(w, ['usd_value', 'value_usd', 'amount_usd', 'volume_usd']) ?? 0;
        if (side === 'YES' || side === 'BUY' || side === 'LONG') yesUsd += usd;
        else if (side === 'NO' || side === 'SELL' || side === 'SHORT') noUsd += usd;
      }
      wallets = smWallets.length;
      smartBuy = yesUsd > 0 ? round2(yesUsd) : smartBuy;
      smartSell = noUsd > 0 ? round2(noUsd) : smartSell;
      if (!netDir && (yesUsd > 0 || noUsd > 0)) {
        netDir = yesUsd > noUsd * 1.15 ? 'YES' : noUsd > yesUsd * 1.15 ? 'NO' : 'BALANCED';
      }
    }

    const marketRoot = asRecord(marketRes?.value);
    const marketRow = asRecord(asArray(marketRoot?.markets ?? marketRoot?.data ?? marketRes?.value)[0]);
    const combinedRules = `${rulesText} ${pickString(topPair, ['polymarket_rules', 'polymarket_resolution_criteria']) ?? ''} ${pickString(marketRow, ['description', 'rules', 'resolution_criteria']) ?? ''}`.trim();
    const ruleFlags = scanResolutionTraps(combinedRules);

    const umaRoot = asRecord(umaRes?.value);
    const umaRows = asArray(umaRoot?.markets ?? umaRoot?.questions ?? umaRoot?.data ?? umaRes?.value);
    const needle = (input.query ?? input.market_slug ?? '').toLowerCase().replaceAll('-', ' ');
    let umaDisputes = 0;
    for (const item of umaRows.slice(0, 100)) {
      const r = asRecord(item);
      if (!r) continue;
      const state = `${pickString(r, ['state', 'status']) ?? ''}`.toLowerCase();
      const text = `${pickString(r, ['question', 'title', 'slug', 'market_slug', 'condition_id']) ?? ''}`.toLowerCase();
      const isDisputed = r.disputed === true || state.includes('disput') || state.includes('propos');
      if (isDisputed && (!needle || text.includes(needle.slice(0, 20)) || (input.polymarket_condition_id && text.includes(input.polymarket_condition_id.toLowerCase())))) {
        umaDisputes += 1;
      }
    }
    if (umaDisputes > 0) {
      ruleFlags.unshift(`Matched ${umaDisputes} active/disputed UMA optimistic-oracle market item(s).`);
    }

    const xRoot = asRecord(xRes?.value);
    const xCount = asArray(xRoot?.posts ?? xRoot?.tweets ?? xRoot?.data ?? xRoot?.items).length;

    const marketsTracked = smList.length > 0 ? smList.length : smWallets.length > 0 ? 1 : 0;

    // Anti-counterexample guard:
    // 1. Never resonate spread from Market A with smart-money positioning from unrelated Market B.
    // 2. Without verified orderbook depth/liquidity on the pair, treat spread as observation-only (not actionable arb).
    const smartAlignedWithPair = (eventAlignment === 'ALIGNED' || smWallets.length > 0) && (wallets ?? 0) > 0;
    const directional = /^(YES|BUY|LONG|NO|SELL|SHORT)$/i.test(netDir ?? '');
    const pricesAlign = bestSpread !== null && polyPrice !== null && kalshiPrice !== null && polyPrice > 0 && kalshiPrice > 0 &&
      polyPrice < 1 && kalshiPrice < 1 && polyPrice !== kalshiPrice &&
      Math.abs(Math.abs(polyPrice - kalshiPrice) * 100 - bestSpread) <= 0.01 &&
      (polyPrice < kalshiPrice ? /^(YES|BUY|LONG)$/i : /^(NO|SELL|SHORT)$/i).test(netDir ?? '');
    const executableArbitrage = alignedPairs.length > 0 && bestSpread !== null && bestSpread >= 3.5 &&
      pricesAlign && smartAlignedWithPair && ruleFlags.length === 0;

    let verdict: z.output<typeof outputSchema>['verdict'] = 'NO_CLEAR_EDGE';
    if (umaDisputes > 0 || ruleFlags.length >= 2) {
      verdict = 'RESOLUTION_TRAP_WARNING';
    } else if (executableArbitrage && netDir) {
      verdict = 'ARBITRAGE_AND_SMART_ALIGNED';
    } else if (!topPair && directional && (wallets ?? 0) >= 3) {
      verdict = 'SMART_MONEY_SIGNAL';
    } else if (pairs.length === 0 && marketsTracked === 0) {
      verdict = 'LIMITED_EVIDENCE';
    }

    const limitations: string[] = [];
    if (topPair && (!smartAlignedWithPair || !alignedPairs.length || !pricesAlign)) {
      limitations.push('Event identity, expiry, settlement, quoted spread, two-sided depth or wallet alignment unverified. Spread is observation-only.');
    }
    if (topPair && !depthObserved) {
      limitations.push('Orderbook depth/liquidity is absent on the matched pair; reported spread is observation-only and not confirmed executable.');
    }
    limitations.push(
      'Surf pair and smart-money feeds refresh roughly every 5 minutes; confirm live orderbook depth before executing arbitrage.',
      'Cross-venue arbitrage requires verifying identical settlement definitions across Polymarket (UMA) and Kalshi (CFTC rules).',
    );

    const summary = truncateStr(
      `Verdict ${verdict} for "${subject}": ${alignedPairs.length} verified Polymarket-Kalshi pairs (observed spread ${bestSpread ?? 'n/a'}%); `
      + `smart money ${netDir ?? 'n/a'} (${wallets ?? 0} wallets); ${ruleFlags.length} rule/UMA warning(s).`,
      360,
    );

    const output = outputSchema.parse({
      verdict,
      subject: truncateStr(subject, 120),
      summary,
      cross_venue_arbitrage: {
        matched_pairs_count: alignedPairs.length,
        best_spread_pct: bestSpread !== null ? round2(bestSpread) : null,
        net_spread_after_2pct_fee_pct: executableArbitrage ? netSpread : null,
        top_pair_title: topPairTitle ? truncateStr(topPairTitle, 120) : null,
        polymarket_price: polyPrice !== null ? round2(polyPrice) : null,
        kalshi_price: kalshiPrice !== null ? round2(kalshiPrice) : null,
      },
      smart_money: {
        markets_tracked: marketsTracked,
        net_direction: netDir,
        smart_wallets_involved: wallets !== null ? Math.round(wallets) : null,
        smart_buy_usd: smartBuy !== null ? round2(smartBuy) : null,
        smart_sell_usd: smartSell !== null ? round2(smartSell) : null,
      },
      resolution_audit: {
        uma_disputes_matched: umaDisputes,
        rule_risk_flags: ruleFlags.slice(0, 6),
        x_posts_sampled: xCount,
      },
      limitations,
      sources: scope.receipts.slice(0, 8),
      meta: {
        recipe_id: 'R15',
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
