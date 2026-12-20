import { z } from 'zod';
import { createRecipeCallScope, RecipeUpstreamError } from '../core/monid-recipes.js';
import { safePublicFetch } from '../core/safe-http.js';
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

const CAP_USD = 0.15;
const MAX_PAYLOAD_BYTES = 4096;

const inputSchema = z.strictObject({
  ticker: z.string().trim().toUpperCase().regex(/^[A-Z]{1,5}(?:\.[A-Z])?$/, 'Valid US stock ticker required.')
    .describe('US public equity ticker symbol (e.g. "NVDA", "MSFT", "DIS").'),
  issuer_cik: z.string().trim().regex(/^\d{1,10}$/).optional()
    .describe('Optional issuer SEC CIK number (e.g. "1045810" for NVDA) to bypass live ticker-to-CIK lookup for Form 4 insider filings.'),
  hedge_fund_cik: z.string().trim().regex(/^\d{1,10}$/).optional()
    .describe('Optional institutional/activist hedge fund SEC CIK (e.g. "1067983") to check 13F position alignment.'),
  chamber: z.enum(['house', 'senate']).optional()
    .describe('Optional US Congressional chamber filter for STOCK Act filings ("house" or "senate").'),
  date_range: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}\.\.\d{4}-\d{2}-\d{2}$/).optional()
    .describe('Optional transaction window in YYYY-MM-DD..YYYY-MM-DD format for Congressional disclosures.'),
  as_of_date: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/).refine(isValidIsoDate, 'as_of_date must be a valid YYYY-MM-DD date.').optional()
    .describe('Optional YYYY-MM-DD point-in-time cutoff; excludes 13D, Congress and Form 4 disclosures published after this date.'),
});

const outputSchema = z.object({
  verdict: z.enum([
    'TRIPLE_SMART_MONEY_CONVERGENCE',
    'CONGRESS_ACTIVIST_BULLISH',
    'INSIDER_DISTRIBUTION_DIVERGENCE',
    'NEUTRAL_FLOW',
    'LIMITED_EVIDENCE',
  ]),
  ticker: z.string(),
  summary: z.string(),
  activist_13d: z.object({
    matched_filings: z.number().int(),
    recent_filers: z.array(z.string()).max(5),
    latest_filing_date: z.string().nullable().optional(),
    latest_event_date: z.string().nullable().optional(),
  }),
  congress_flow: z.object({
    trades_sampled: z.number().int(),
    purchases: z.number().int(),
    sales: z.number().int(),
    notable_politicians: z.array(z.string()).max(5),
  }),
  insider_and_institution: z.object({
    insider_buys: z.number().int(),
    insider_sells: z.number().int(),
    net_insider_usd: z.number().nullable(),
    hedge_fund_holds_ticker: z.boolean().nullable(),
    wall_street_consensus: z.string().nullable(),
  }),
  convergence_signals: z.array(z.string()).max(6),
  point_in_time: z.object({
    as_of_date: z.string(),
    excluded_post_cutoff_count: z.number().int().nonnegative(),
  }).optional(),
  limitations: z.array(z.string()).max(6),
  sources: z.array(RecipeSourceReceiptSchema).max(8),
  meta: RecipeMetaSchema,
});

export const r24 = defineRecipe({
  id: 'R24',
  slug: 'hedge-fund-activist-13d-radar',
  mcpName: 'scan_activist_13d_and_congress_flow',
  shortLabel: '13D & Congress Flow',
  title: 'Activist 13D/13F, Congressional Trades & Insider Convergence Radar',
  domain: 'Public Equities & Smart-Money Flow Intelligence',
  audience: 'Event-driven funds, equity analysts, quantitative traders, and family offices',
  matrixGroup: 'compliance-legal',
  creditsPerCall: 75,
  upstreamCostCapUsd: CAP_USD,
  latencyTarget: '4–12s live multi-source',
  maxPayloadBytes: MAX_PAYLOAD_BYTES,
  tags: ['recipes', 'executive', 'equities', 'sec-13d', 'congress-trades', 'insider-trading'],
  requiredIngredients: ['sec_13d_filings', 'sec_insider_trading', 'congress_trades'],
  optionalIngredients: ['sec_hedge_fund_portfolio', 'marketbeat_analyst_ratings'],
  freeSources: ['SEC EDGAR official company_tickers.json CIK resolver', 'Deterministic smart-money convergence vs distribution divergence engine'],
  description: 'Cross-matches SEC Schedule 13D activist campaigns, US Congressional STOCK Act disclosures, corporate Form 4 insider flow, 13F fund portfolios and MarketBeat ratings.',
  inputExample: {
    ticker: 'NVDA',
    chamber: 'house',
  },
  inputSchema,
  outputSchema,
  discoverability: {
    slug: 'hedge-fund-activist-13d-radar',
    mcpName: 'scan_activist_13d_and_congress_flow',
    useWhen: 'Use when detecting activist 13D stakes, US Congressional STOCK Act trades and Form 4 insider convergence on a US stock ticker.',
    minimumInput: 'Requires a US stock ticker (optional hedge_fund_cik, chamber, date_range).',
    valueAndOutput: 'Fuses SEC 13D activist filings, Congress trades, Form 4 insider flow and MarketBeat ratings into a smart-money convergence verdict.',
    scopeBoundary: 'Not for investment advice, trade execution, or non-US exchange disclosures.',
    llmsRoutingTask: 'Scan SEC 13D activist filings, US Congress STOCK Act trades and Form 4 insider convergence by ticker',
    registryTitle: 'Activist 13D & Congress Trades Convergence Radar | UnitCostLab',
    registryDescription: 'SEC 13D × Congress STOCK Act × Form 4 insider smart-money convergence — $0.75/call ($0 on errors).',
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

    const resolvedIssuerCik = await resolveSecCikForTicker(input.ticker, input.issuer_cik, fetcher, scope);

    const [f13d, insiders, congress, hfPort, ratings] = await Promise.all([
      scope.callMonid('sec_13d_filings', {}),
      resolvedIssuerCik
        ? scope.callMonid('sec_insider_trading', { cik: resolvedIssuerCik.cik })
        : Promise.resolve(null),
      scope.callMonid('congress_trades', {
        ticker: input.ticker,
        maxItems: '30',
        ...(input.chamber ? { chamber: input.chamber } : {}),
        ...(input.date_range ? { dateRange: input.date_range } : {}),
      }),
      input.hedge_fund_cik
        ? scope.callMonid('sec_hedge_fund_portfolio', { cik: input.hedge_fund_cik })
        : Promise.resolve(null),
      scope.callMonid('marketbeat_analyst_ratings', { ticker: input.ticker }),
    ]);

    const liveOk = [f13d, insiders, congress, hfPort, ratings].filter(Boolean).length;
    if (liveOk === 0) {
      throw new RecipeUpstreamError('All live 13D, Congressional trade and insider Monid sources failed ($0.00 charged).');
    }
    assertMultiSourceQuorum(scope, 2, 'R24 hedge-fund-activist-13d-radar');

    const tUpper = input.ticker.toUpperCase();
    const asOfDate = input.as_of_date;
    const extractIsoDay = (value: unknown): string | null => {
      if (typeof value !== 'string') return null;
      const m = /(\d{4}-\d{2}-\d{2})/.exec(value);
      return m && isValidIsoDate(m[1]!) ? m[1]! : null;
    };
    let excludedPostCutoff = 0;

    const f13dObj = asRecord(f13d?.value);
    const d13Matched = asArray(f13dObj?.filings ?? f13dObj?.data ?? f13d?.value)
      .map(asRecord)
      .filter((r): r is Record<string, unknown> => {
        if (!r) return false;
        const sym = (pickString(r, ['ticker', 'symbol', 'issuer_ticker']) ?? '').toUpperCase();
        const issuer = (pickString(r, ['issuer', 'company', 'subject']) ?? '').toUpperCase();
        return sym === tUpper || issuer.includes(`(${tUpper})`);
      });
    const d13Rows = d13Matched.filter((r) => {
      if (!asOfDate) return true;
      const pubDay = extractIsoDay(r.filing_date) ?? extractIsoDay(r.filed_at) ?? extractIsoDay(r.filed) ?? extractIsoDay(r.date);
      if (pubDay && pubDay > asOfDate) {
        excludedPostCutoff += 1;
        return false;
      }
      return true;
    });
    const d13FilingDates = d13Rows
      .map((r) => extractIsoDay(r.filing_date) ?? extractIsoDay(r.filed_at) ?? extractIsoDay(r.filed) ?? extractIsoDay(r.date))
      .filter((d): d is string => Boolean(d))
      .sort();
    const d13EventDates = d13Rows
      .map((r) => extractIsoDay(r.event_date) ?? extractIsoDay(r.purchase_date) ?? extractIsoDay(r.date_of_event))
      .filter((d): d is string => Boolean(d))
      .sort();
    const latest13dFilingDate = d13FilingDates.at(-1) ?? null;
    const latest13dEventDate = d13EventDates.at(-1) ?? null;
    const recentFilers = [...new Set(
      d13Rows.map((r) => pickString(r, ['filer', 'investor', 'reporting_owner', 'name'])).filter((v): v is string => Boolean(v)),
    )].slice(0, 5);

    const congObj = asRecord(congress?.value);
    const congRows = asArray(congObj?.trades ?? congObj?.items ?? congObj?.data ?? congress?.value)
      .map(asRecord)
      .filter((r): r is Record<string, unknown> => {
        if (!r) return false;
        if (!asOfDate) return true;
        const pubDay =
          extractIsoDay(r.disclosure_date) ??
          extractIsoDay(r.filing_date) ??
          extractIsoDay(r.published_date) ??
          extractIsoDay(r.reported_date) ??
          extractIsoDay(r.transaction_date) ??
          extractIsoDay(r.date);
        if (pubDay && pubDay > asOfDate) {
          excludedPostCutoff += 1;
          return false;
        }
        return true;
      });
    let congBuys = 0;
    let congSells = 0;
    const pols = new Set<string>();
    for (const r of congRows) {
      const tx = (pickString(r, ['type', 'transaction_type', 'action']) ?? '').toLowerCase();
      if (/buy|purchase/.test(tx)) congBuys += 1;
      else if (/sell|sale/.test(tx)) congSells += 1;
      const pol = pickString(r, ['politician', 'representative', 'senator', 'filer', 'name']);
      if (pol) pols.add(pol);
    }

    const insObj = asRecord(insiders?.value);
    const insRows = asArray(insObj?.transactions ?? insObj?.trades ?? insObj?.data ?? insiders?.value)
      .map(asRecord)
      .filter((r): r is Record<string, unknown> => {
        if (!r) return false;
        if (!asOfDate) return true;
        const pubDay =
          extractIsoDay(r.filing_date) ??
          extractIsoDay(r.filed_at) ??
          extractIsoDay(r.filed) ??
          extractIsoDay(r.transaction_date);
        if (pubDay && pubDay > asOfDate) {
          excludedPostCutoff += 1;
          return false;
        }
        return true;
      });
    let insBuys = 0;
    let insSells = 0;
    let netInsUsd = 0;
    let sawVal = false;
    for (const r of insRows) {
      const tx = (
        pickString(r, ['type', 'transactionType', 'transaction_type', 'action', 'code', 'transaction_date']) ?? ''
      ).toLowerCase();
      const val = pickNumber(r, ['value', 'amount', 'totalValue', 'transactionValue', 'total_amount', 'total']) ?? 0;
      if (/(?:buy|purchase)|^p$/i.test(tx)) {
        insBuys += 1;
        if (val > 0) { netInsUsd += val; sawVal = true; }
      } else if (/(?:sell|sale)|^s$/i.test(tx)) {
        insSells += 1;
        if (val > 0) { netInsUsd -= val; sawVal = true; }
      }
    }

    let hfHolds: boolean | null = null;
    if (hfPort) {
      const text = JSON.stringify(hfPort.value ?? '').toUpperCase();
      hfHolds = text.includes(`"${tUpper}"`) || text.includes(`>${tUpper}<`) || text.includes(`(${tUpper})`);
    }
    const consensus = pickString(asRecord(ratings?.value), ['consensus', 'consensusRating', 'rating', 'recommendation']);

    const signals: string[] = [];
    if (d13Rows.length > 0) signals.push(`${d13Rows.length} recent Schedule 13D activist filing(s) matched for ${tUpper}.`);
    if (congBuys > congSells && congBuys >= 2) signals.push(`Congressional disclosures skew bullish (${congBuys} buys vs ${congSells} sales).`);
    if (congSells > congBuys && congSells >= 2) signals.push(`Congressional disclosures skew bearish (${congSells} sales vs ${congBuys} buys).`);
    if (insBuys > insSells) signals.push(`Corporate Form 4 insiders are net buyers (${insBuys} buys vs ${insSells} sells).`);
    if (insSells > insBuys + 2 && congBuys > congSells) {
      signals.push(`Divergence: Congress net buying (${congBuys}) while corporate insiders net selling (${insSells}).`);
    }
    if (hfHolds === true) signals.push(`Target hedge fund CIK ${input.hedge_fund_cik} holds an active 13F position in ${tUpper}.`);

    let verdict: z.infer<typeof outputSchema>['verdict'] = 'NEUTRAL_FLOW';
    if (d13Rows.length === 0 && congRows.length === 0 && insRows.length === 0) {
      verdict = 'LIMITED_EVIDENCE';
    } else if ((d13Rows.length > 0 || hfHolds === true) && congBuys > congSells && insBuys > 0 && insBuys > insSells) {
      verdict = 'TRIPLE_SMART_MONEY_CONVERGENCE';
    } else if (insSells >= insBuys + 3 && (congBuys > congSells || /buy/i.test(consensus ?? ''))) {
      verdict = 'INSIDER_DISTRIBUTION_DIVERGENCE';
    } else if (d13Rows.length > 0 || congBuys > congSells + 1) {
      verdict = 'CONGRESS_ACTIVIST_BULLISH';
    }

    const limitations: string[] = [];
    if (!resolvedIssuerCik) limitations.push(`SEC CIK could not be resolved for ${tUpper}; pass issuer_cik to query Form 4 insider trading.`);
    if (!input.hedge_fund_cik) limitations.push('Pass hedge_fund_cik (e.g. "1067983") to cross-check a specific fund 13F portfolio.');
    limitations.push('Schedule 13D filing date differs from underlying acquisition event date (5 business-day window); STOCK Act carries up to 45-day lag.');

    const summary = truncateStr(
      `${tUpper}: ${verdict}. 13D activist matches=${d13Rows.length}; Congress ${congBuys}B/${congSells}S; Form 4 insiders ${insBuys}B/${insSells}S; Wall Street consensus=${consensus ?? 'n/a'}.`,
      360,
    );

    const output = outputSchema.parse({
      verdict,
      ticker: tUpper,
      summary,
      activist_13d: {
        matched_filings: d13Rows.length,
        recent_filers: recentFilers,
        ...(latest13dFilingDate !== null ? { latest_filing_date: latest13dFilingDate } : {}),
        ...(latest13dEventDate !== null ? { latest_event_date: latest13dEventDate } : {}),
      },
      congress_flow: {
        trades_sampled: congRows.length,
        purchases: congBuys,
        sales: congSells,
        notable_politicians: [...pols].slice(0, 5),
      },
      insider_and_institution: {
        insider_buys: insBuys,
        insider_sells: insSells,
        net_insider_usd: sawVal ? round2(netInsUsd) : null,
        hedge_fund_holds_ticker: hfHolds,
        wall_street_consensus: consensus,
      },
      convergence_signals: signals.slice(0, 6),
      ...(asOfDate ? { point_in_time: { as_of_date: asOfDate, excluded_post_cutoff_count: excludedPostCutoff } } : {}),
      limitations: limitations.slice(0, 6),
      sources: scope.receipts.slice(0, 8),
      meta: {
        recipe_id: 'R24',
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
