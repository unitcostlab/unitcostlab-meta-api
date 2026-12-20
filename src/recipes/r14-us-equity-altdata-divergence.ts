import { z } from 'zod';
import { createRecipeCallScope, RecipeUpstreamError } from '../core/monid-recipes.js';
import { normalizePublicDomain, safePublicFetch } from '../core/safe-http.js';
import { isValidIsoDate } from '../core/temporal-rules.js';
import {
  asArray,
  asRecord,
  assertMultiSourceQuorum,
  defineRecipe,
  pickNumber,
  pickString,
  RecipeMetaSchema,
  RecipeSourceReceiptSchema,
  resolveSecCikForTicker,
  round2,
  truncateStr,
} from './types.js';

const CAP_USD = 0.2;
const MAX_PAYLOAD_BYTES = 4096;

const inputSchema = z.strictObject({
  ticker: z.string().trim().toUpperCase().regex(/^[A-Z]{1,5}(?:\.[A-Z])?$/, 'Supply a valid US equity ticker (e.g. DUOL, NVDA).')
    .describe('US listed stock ticker symbol (e.g. "DUOL", "SHOP", "NVDA").'),
  company_domain: z.string().trim().min(3).max(160).optional()
    .refine((v) => v === undefined || Boolean(normalizePublicDomain(v)), 'Supply a public company domain without path.')
    .describe('Optional public company domain (e.g. "duolingo.com") for live Similarweb traffic momentum.'),
  company_name: z.string().trim().min(2).max(100).optional()
    .describe('Optional company or brand name (e.g. "Duolingo") for LinkedIn hiring, Reddit and X sentiment sampling.'),
  exchange: z.enum(['NASDAQ', 'NYSE', 'AMEX']).optional()
    .describe('Optional primary exchange (NASDAQ/NYSE/AMEX) for MarketBeat analyst ratings lookup.'),
  cik: z.string().trim().regex(/^(?!0+$)\d{1,10}$/).optional()
    .describe('Optional SEC CIK (1-10 digits) to bypass ticker-to-CIK resolution for SECForm4 insider lookup.'),
  as_of_date: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/).refine(isValidIsoDate, 'as_of_date must be a valid YYYY-MM-DD date.').optional()
    .describe('Optional YYYY-MM-DD point-in-time cutoff; excludes Form 4 filings published after this date.'),
});

const outputSchema = z.object({
  verdict: z.enum(['BEARISH_DIVERGENCE', 'BULLISH_DIVERGENCE', 'ALIGNED_BULLISH', 'ALIGNED_CAUTIOUS', 'LIMITED_EVIDENCE']),
  ticker: z.string(),
  summary: z.string(),
  wall_street: z.object({
    consensus_score: z.number(),
    buy_ratings: z.number().int().nullable(),
    hold_ratings: z.number().int().nullable(),
    sell_ratings: z.number().int().nullable(),
    pe_ratio: z.string().nullable(),
    revenue_growth: z.string().nullable(),
    profit_margin: z.string().nullable(),
    financial_periods_found: z.number().int(),
  }),
  alt_data_reality: z.object({
    reality_score: z.number(),
    divergence_gap: z.number(),
    insider_buys: z.number().int(),
    insider_sells: z.number().int(),
    finviz_positive_news: z.number().int(),
    finviz_negative_news: z.number().int(),
    monthly_web_visits: z.number().nullable(),
    linkedin_job_sample: z.number().int().nullable(),
    social_bearish_mentions: z.number().int(),
    social_bullish_mentions: z.number().int(),
  }),
  signals: z.array(z.string()).max(6),
  point_in_time: z.object({
    as_of_date: z.string(),
    excluded_post_cutoff_count: z.number().int().nonnegative(),
  }).optional(),
  limitations: z.array(z.string()).max(6),
  sources: z.array(RecipeSourceReceiptSchema).max(10),
  meta: RecipeMetaSchema,
});

function formatMetricValue(value: unknown, suffix = ''): string | null {
  if (typeof value === 'string' && value.trim()) return truncateStr(value.trim(), 24);
  if (typeof value === 'number' && Number.isFinite(value)) return truncateStr(`${round2(value)}${suffix}`, 24);
  return null;
}

function extractStockStats(raw: unknown): { pe: string | null; revGrowth: string | null; margin: string | null } {
  let pe: string | null = null;
  let revGrowth: string | null = null;
  let margin: string | null = null;
  const root = asRecord(raw);
  const flat = asRecord(root?.data) ?? root;
  if (flat) {
    pe = formatMetricValue(flat.peRatio ?? flat.pe_ratio ?? flat.pe ?? flat.forwardPe);
    revGrowth = formatMetricValue(flat.revenueGrowth ?? flat.revenue_growth, '%');
    margin = formatMetricValue(flat.profitMargin ?? flat.profit_margin ?? flat.netMargin ?? flat.operatingMarginPct, '%');
  }
  const walk = (node: unknown, depth = 0): void => {
    if (depth > 5 || !node || (pe && revGrowth && margin)) return;
    if (Array.isArray(node)) {
      for (const item of node.slice(0, 60)) walk(item, depth + 1);
      return;
    }
    const r = asRecord(node);
    if (!r) return;
    const id = `${pickString(r, ['id', 'title', 'label', 'name']) ?? ''}`.toLowerCase();
    const val = pickString(r, ['value', 'formatted']) ?? (typeof r.value === 'number' ? String(r.value) : null);
    if (id && val) {
      if (!pe && (id === 'pe' || id.includes('p/e') || id.includes('pe ratio'))) pe = truncateStr(val, 24);
      if (!revGrowth && id.includes('revenue growth')) revGrowth = truncateStr(val, 24);
      if (!margin && (id.includes('profit margin') || id.includes('net margin'))) margin = truncateStr(val, 24);
    }
    for (const child of Object.values(r)) {
      if (child && typeof child === 'object') walk(child, depth + 1);
    }
  };
  walk(raw);
  return { pe, revGrowth, margin };
}

function extractAnalystCounts(raw: unknown): { buy: number | null; hold: number | null; sell: number | null } {
  const root = asRecord(raw);
  const rows = asArray(root?.ratings ?? root?.history ?? root?.data ?? raw);
  const latest = asRecord(rows[0]) ?? asRecord(root?.latest) ?? root;
  if (!latest) return { buy: null, hold: null, sell: null };
  const strongBuy = pickNumber(latest, ['strong_buy', 'strongBuy', 'strongBuyCount']) ?? 0;
  const buyRaw = pickNumber(latest, ['buy', 'buyCount', 'moderateBuy']);
  const holdRaw = pickNumber(latest, ['hold', 'holdCount']);
  const sellRaw = pickNumber(latest, ['sell', 'sellCount', 'strongSell']);
  if (buyRaw === null && holdRaw === null && sellRaw === null && strongBuy === 0) {
    return { buy: null, hold: null, sell: null };
  }
  return {
    buy: Math.round((buyRaw ?? 0) + strongBuy),
    hold: Math.round(holdRaw ?? 0),
    sell: Math.round(sellRaw ?? 0),
  };
}

function extractIsoDay(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const m = /(\d{4}-\d{2}-\d{2})/.exec(value);
  return m && isValidIsoDate(m[1]!) ? m[1]! : null;
}

function extractInsiderCounts(raw: unknown, asOfDate?: string): { buys: number; sells: number; excludedPostCutoff: number } {
  const root = asRecord(raw);
  const data = asRecord(root?.data) ?? root;
  const rows = asArray(
    data?.items ?? data?.transactions ?? data?.insider_trading ?? data?.trades ?? data?.results ?? root?.data ?? raw,
  );
  let buys = 0;
  let sells = 0;
  let excludedPostCutoff = 0;
  for (const item of rows.slice(0, 60)) {
    const r = asRecord(item);
    if (!r) continue;
    if (asOfDate) {
      const pubDay =
        extractIsoDay(r.filing_date) ??
        extractIsoDay(r.filed_at) ??
        extractIsoDay(r.filed) ??
        extractIsoDay(r.transaction_date);
      if (pubDay && pubDay > asOfDate) {
        excludedPostCutoff += 1;
        continue;
      }
    }
    const tx = `${pickString(r, ['transaction_type', 'transactionType', 'type', 'code', 'action', 'transaction_date']) ?? ''}`.toLowerCase();
    if (/\b(buy|purchase)\b/.test(tx) || tx === 'p') buys += 1;
    else if (/\b(sale|sell)\b/.test(tx) || tx === 's') sells += 1;
  }
  return { buys, sells, excludedPostCutoff };
}

function extractFinvizSentiment(raw: unknown): { pos: number; neg: number } {
  const root = asRecord(raw);
  const rows = asArray(root?.articles ?? root?.news ?? root?.headlines ?? root?.items ?? root?.data ?? raw);
  let pos = 0;
  let neg = 0;
  for (const item of rows.slice(0, 40)) {
    const r = asRecord(item);
    if (!r) continue;
    const tag = `${pickString(r, ['sentiment', 'label', 'tag']) ?? ''}`.toLowerCase();
    if (tag.includes('pos') || tag.includes('bull')) pos += 1;
    else if (tag.includes('neg') || tag.includes('bear')) neg += 1;
  }
  return { pos, neg };
}

function scanSocialTone(raw: unknown): { bullish: number; bearish: number } {
  const root = asRecord(raw);
  const data = asRecord(root?.data) ?? root;
  const rows = asArray(data?.posts ?? data?.tweets ?? data?.items ?? data?.results ?? raw);
  let bullish = 0;
  let bearish = 0;
  const bearRe = /\b(cancel|cancelled|churn|layoff|overpriced|buggy|broken|unusable|leaving|downgrade|terrible|scam|lawsuit|bearish)\b/i;
  const bullRe = /\b(love|amazing|switched to|growing|record|beat|upgraded|worth every penny|best tool|surge|surging|bullish|strong)\b/i;
  for (const item of rows.slice(0, 30)) {
    const r = asRecord(item);
    const legacy = asRecord(r?.legacy);
    const noteTweet = asRecord(asRecord(asRecord(r?.note_tweet)?.note_tweet_results)?.result);
    const text = `${pickString(r, ['title', 'body', 'text', 'snippet']) ?? ''} ${pickString(legacy, ['full_text']) ?? ''} ${pickString(noteTweet, ['text']) ?? ''}`;
    if (!text.trim()) continue;
    if (bearRe.test(text)) bearish += 1;
    if (bullRe.test(text)) bullish += 1;
  }
  return { bullish, bearish };
}

export const r14 = defineRecipe({
  id: 'R14',
  slug: 'us-equity-altdata-divergence',
  mcpName: 'audit_us_equity_altdata_divergence',
  shortLabel: 'US Equity Alt-Data Radar',
  title: 'US Equity Wall Street vs Alt-Data Divergence Radar',
  domain: 'Public Equities & Alternative Data Research',
  audience: 'Equity research analysts, hedge funds, earnings traders, and investment agents',
  matrixGroup: 'compliance-legal',
  creditsPerCall: 99,
  upstreamCostCapUsd: CAP_USD,
  latencyTarget: '5–15s live multi-source',
  maxPayloadBytes: MAX_PAYLOAD_BYTES,
  tags: ['recipes', 'executive', 'equities', 'altdata', 'earnings'],
  requiredIngredients: ['stockanalysis_stats', 'sec_insider_trading', 'marketbeat_analyst_ratings', 'finviz_news_sentiment'],
  optionalIngredients: [
    'nasdaq_financials',
    'similarweb_overview',
    'linkedin_jobs',
    'reddit_search',
    'x_search_posts',
  ],
  freeSources: ['SEC EDGAR company tickers (CIK resolution)', 'Cross-dimensional Wall Street vs Alt-Data divergence scoring engine'],
  description: 'Compares Wall Street ratings and financial statements against live SEC Form 4 insider flow, Finviz news sentiment, web traffic, hiring and social chatter.',
  inputExample: {
    ticker: 'DUOL',
    company_domain: 'duolingo.com',
    company_name: 'Duolingo',
    exchange: 'NASDAQ',
  },
  inputSchema,
  outputSchema,
  discoverability: {
    slug: 'us-equity-altdata-divergence',
    mcpName: 'audit_us_equity_altdata_divergence',
    useWhen: 'Use before earnings or equity trades to measure divergence between Wall Street ratings and live insider, traffic, hiring and social alt-data.',
    minimumInput: 'Requires US stock ticker (plus optional domain, company_name and exchange).',
    valueAndOutput: 'Fuses StockAnalysis, Nasdaq, MarketBeat, Finviz, SEC Form 4, Similarweb, LinkedIn and Reddit/X into a divergence score.',
    scopeBoundary: 'Not investment advice or real-time tick quotes; built for Wall Street consensus vs multi-source alt-data.',
    studioRouting: 'For SEC Form 4 and EDGAR filings alone, use sec_insider_filings_audit.',
    llmsRoutingTask: 'Detect divergence between Wall Street equity consensus and live insider trading, web traffic, hiring and social alt-data',
    registryTitle: 'US Equity Wall Street vs Alt-Data Divergence Radar | UnitCostLab',
    registryDescription: 'Wall Street ratings vs Form 4 insiders, traffic, hiring & sentiment — $0.99/call ($0 on errors).',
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

    const domain = input.company_domain ? normalizePublicDomain(input.company_domain) : null;
    const queryTerm = input.company_name ?? input.ticker;
    const fetcher = runtime.recipePublicFetcher ?? safePublicFetch;
    const resolvedCik = await resolveSecCikForTicker(input.ticker, input.cik, fetcher, scope);
    if (!resolvedCik) {
      throw new RecipeUpstreamError(
        `Could not resolve SEC CIK for ticker ${input.ticker}; supply explicit cik or retry when SEC EDGAR is reachable ($0.00 charged).`,
      );
    }

    const [statsRes, insiderRes, nasdaqRes, analystRes, finvizRes, webRes, jobsRes, redditRes, xRes] = await Promise.all([
      scope.callMonid('stockanalysis_stats', { symbol: input.ticker }, { required: true }),
      scope.callMonid('sec_insider_trading', { cik: resolvedCik.cik }, { required: true }),
      scope.callMonid('nasdaq_financials', { symbol: input.ticker, frequency: 2 }, { required: false }),
      scope.callMonid(
        'marketbeat_analyst_ratings',
        { ticker: input.ticker, ...(input.exchange ? { exchange: input.exchange } : {}) },
        { required: true },
      ),
      scope.callMonid('finviz_news_sentiment', { ticker: input.ticker }, { required: true }),
      domain
        ? scope.callMonid('similarweb_overview', { domain }, { required: false })
        : Promise.resolve(null),
      input.company_name
        ? scope.callMonid('linkedin_jobs', { q: input.company_name, page: 1 }, { required: false })
        : Promise.resolve(null),
      scope.callMonid(
        'reddit_search',
        { query: `${queryTerm} stock OR product`, sort: 'relevance', timeframe: 'month' },
        { required: false },
      ),
      scope.callMonid('x_search_posts', { query: `$${input.ticker} ${queryTerm}` }, { required: false }),
    ]);
    assertMultiSourceQuorum(scope, 2, 'R14 us-equity-altdata-divergence');

    const stats = extractStockStats(statsRes?.value);
    const analysts = extractAnalystCounts(analystRes?.value);
    const insiders = extractInsiderCounts(insiderRes?.value, input.as_of_date);
    const finviz = extractFinvizSentiment(finvizRes?.value);
    const redditTone = scanSocialTone(redditRes?.value);
    const xTone = scanSocialTone(xRes?.value);

    const nasdaqRoot = asRecord(nasdaqRes?.value);
    const nasdaqData = asRecord(nasdaqRoot?.data) ?? nasdaqRoot;
    const nasdaqPeriodsArr = asArray(
      nasdaqData?.incomeStatement ?? nasdaqData?.income_statement ?? nasdaqData?.periods ?? nasdaqData?.rows,
    );
    const periodsFound = nasdaqPeriodsArr.length > 0
      ? nasdaqPeriodsArr.length
      : nasdaqData && (pickNumber(nasdaqData, ['revenue', 'netIncome', 'freeCashFlow']) !== null)
        ? 1
        : 0;
    const effectiveMargin = stats.margin ?? formatMetricValue(nasdaqData?.operatingMarginPct ?? nasdaqData?.profitMarginPct, '%');

    const webRoot = asRecord(asRecord(webRes?.value)?.data) ?? asRecord(webRes?.value);
    const monthlyVisits = pickNumber(webRoot, ['monthly_visits', 'monthlyVisits', 'visits', 'totalVisits']);
    const jobsRoot = asRecord(jobsRes?.value);
    const employer = input.company_name?.trim().toLowerCase();
    const matchedJobs = asArray(jobsRoot?.jobs ?? jobsRoot?.results ?? jobsRoot?.data ?? jobsRes?.value)
      .map(asRecord).filter(row => employer && pickString(row, ['company', 'company_name', 'employer'])?.toLowerCase() === employer);
    const jobCount = matchedJobs.length || null;
    // Page 1 is a sample. Only compare complete counts for the same employer and equal windows.
    const priorJobs = pickNumber(jobsRoot, ['previous_period_count', 'prior_job_count']);
    const covered = jobsRoot?.coverage_complete === true && jobsRoot?.comparable_periods === true &&
      employer && pickString(jobsRoot, ['company', 'company_name', 'employer'])?.toLowerCase() === employer &&
      matchedJobs.length === pickNumber(jobsRoot, ['total_jobs', 'current_period_count']);

    // Wall Street score (-100 to +100)
    const totalRatings = (analysts.buy ?? 0) + (analysts.hold ?? 0) + (analysts.sell ?? 0);
    let wallStreetScore = 0;
    let hasWallStreetEvidence = false;
    if (totalRatings > 0) {
      wallStreetScore = round2((((analysts.buy ?? 0) - (analysts.sell ?? 0)) / totalRatings) * 100);
      hasWallStreetEvidence = true;
    } else if (stats.revGrowth && stats.revGrowth.includes('%')) {
      const g = Number(stats.revGrowth.replace(/[^0-9.-]/g, ''));
      if (Number.isFinite(g)) {
        wallStreetScore = Math.max(-80, Math.min(80, round2(g * 2)));
        hasWallStreetEvidence = true;
      }
    }

    // Alt-data reality score (-100 to +100)
    const components: number[] = [];
    if (insiders.buys + insiders.sells > 0) {
      components.push(((insiders.buys - insiders.sells) / (insiders.buys + insiders.sells)) * 100);
    }
    if (finviz.pos + finviz.neg > 0) {
      components.push(((finviz.pos - finviz.neg) / (finviz.pos + finviz.neg)) * 100);
    }
    const socialBull = redditTone.bullish + xTone.bullish;
    const socialBear = redditTone.bearish + xTone.bearish;
    if (socialBull + socialBear > 0) {
      components.push(((socialBull - socialBear) / (socialBull + socialBear)) * 100);
    }
    if (covered && priorJobs !== null && priorJobs > 0 && matchedJobs.length !== priorJobs) {
      components.push(Math.min(100, ((matchedJobs.length - priorJobs) / priorJobs) * 100));
    }

    const hasAltDataEvidence = components.length > 0;
    const realityScore = hasAltDataEvidence
      ? round2(components.reduce((a, b) => a + b, 0) / components.length)
      : 0;
    // Never treat missing alt-data or missing Wall Street consensus as directional divergence.
    const divergenceGap = hasWallStreetEvidence && hasAltDataEvidence ? round2(realityScore - wallStreetScore) : 0;

    let verdict: z.output<typeof outputSchema>['verdict'] = 'LIMITED_EVIDENCE';
    if (hasWallStreetEvidence && hasAltDataEvidence) {
      if (wallStreetScore >= 25 && divergenceGap <= -35) verdict = 'BEARISH_DIVERGENCE';
      else if (wallStreetScore <= 10 && divergenceGap >= 35) verdict = 'BULLISH_DIVERGENCE';
      else if (wallStreetScore >= 20 && realityScore >= 10) verdict = 'ALIGNED_BULLISH';
      else verdict = 'ALIGNED_CAUTIOUS';
    }

    const signals: string[] = [];
    if (insiders.sells > insiders.buys * 2 && insiders.sells >= 3) {
      signals.push(`Heavy insider selling (${insiders.sells} sells vs ${insiders.buys} buys in Form 4 sample).`);
    } else if (insiders.buys > insiders.sells && insiders.buys >= 2) {
      signals.push(`Net insider buying (${insiders.buys} buys vs ${insiders.sells} sells in Form 4 sample).`);
    }
    if (totalRatings > 0) {
      signals.push(`Wall Street consensus: ${analysts.buy ?? 0} Buy / ${analysts.hold ?? 0} Hold / ${analysts.sell ?? 0} Sell.`);
    }
    if (finviz.pos + finviz.neg > 0) {
      signals.push(`Finviz headline sentiment: ${finviz.pos} positive vs ${finviz.neg} negative.`);
    }
    if (monthlyVisits !== null) {
      signals.push(`Similarweb web footprint: ${Math.round(monthlyVisits).toLocaleString('en-US')} monthly visits.`);
    }
    if (socialBear > socialBull && socialBear >= 2) {
      signals.push(`Social chatter skews bearish/churn (${socialBear} negative vs ${socialBull} positive matches).`);
    }

    const limitations = [
      'Form 4 sales may include pre-scheduled Rule 10b5-1 executive selling plans; confirm plan footnotes in SEC EDGAR.',
      'Not financial advice; scores summarize sampled public fundamentals and alternative-data feeds only.',
    ];
    if (!hasAltDataEvidence) {
      limitations.push('No alt-data reality signals extracted; directional divergence withheld to avoid false bearish calls.');
    }
    if (!hasWallStreetEvidence) {
      limitations.push('Wall Street analyst ratings and growth baseline missing; directional divergence withheld.');
    }

    const summary = truncateStr(
      `${input.ticker} verdict ${verdict}: Wall Street score ${wallStreetScore} vs Alt-Data reality ${realityScore} `
      + `(divergence ${divergenceGap >= 0 ? '+' : ''}${divergenceGap}); Form 4 ${insiders.buys}B/${insiders.sells}S, `
      + `Finviz ${finviz.pos}+/${finviz.neg}-, Social ${socialBull}+/${socialBear}-.`,
      360,
    );

    const output = outputSchema.parse({
      verdict,
      ticker: input.ticker,
      summary,
      wall_street: {
        consensus_score: wallStreetScore,
        buy_ratings: analysts.buy,
        hold_ratings: analysts.hold,
        sell_ratings: analysts.sell,
        pe_ratio: stats.pe,
        revenue_growth: stats.revGrowth,
        profit_margin: effectiveMargin,
        financial_periods_found: periodsFound,
      },
      alt_data_reality: {
        reality_score: realityScore,
        divergence_gap: divergenceGap,
        insider_buys: insiders.buys,
        insider_sells: insiders.sells,
        finviz_positive_news: finviz.pos,
        finviz_negative_news: finviz.neg,
        monthly_web_visits: monthlyVisits !== null ? Math.round(monthlyVisits) : null,
        linkedin_job_sample: jobCount,
        social_bearish_mentions: socialBear,
        social_bullish_mentions: socialBull,
      },
      signals: signals.slice(0, 6),
      ...(input.as_of_date
        ? { point_in_time: { as_of_date: input.as_of_date, excluded_post_cutoff_count: insiders.excludedPostCutoff } }
        : {}),
      limitations: limitations.slice(0, 6),
      sources: scope.receipts.slice(0, 10),
      meta: {
        recipe_id: 'R14',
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
