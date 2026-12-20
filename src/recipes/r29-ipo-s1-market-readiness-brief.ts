import { z } from 'zod';
import { isValidIsoDate } from '../core/temporal-rules.js';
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

const CAP_USD = 0.18;
const MAX_PAYLOAD_BYTES = 4096;

const inputSchema = z.strictObject({
  company_name: z.string().trim().min(2).max(100)
    .describe('Pre-IPO or newly filing company name (e.g. "CoreWeave", "Klarna", "Chime").'),
  domain: z.string().trim().toLowerCase().regex(/^[a-z0-9.-]+\.[a-z]{2,}$/)
    .describe('Issuer primary domain for live web demand and customer corroboration (e.g. "klarna.com").'),
  ticker: z.string().trim().toUpperCase().regex(/^[A-Z]{1,5}$/).optional()
    .describe('Optional proposed IPO ticker symbol to match inside the StockAnalysis IPO calendar.'),
  sec_cik: z.string().trim().regex(/^\d{1,10}$/).optional()
    .describe('Optional SEC CIK number to verify live EDGAR S-1 / S-1/A registration filings.'),
  g2_url: z.string().url().optional()
    .describe('Optional G2 product URL to verify enterprise customer satisfaction against S-1 growth claims.'),
  app_store_id: z.string().trim().regex(/^\d{5,15}$/).optional()
    .describe('Optional Apple App Store numeric app ID to sample recent consumer complaints.'),
  glassdoor_url: z.string().url().optional()
    .describe('Optional Glassdoor company Overview/Reviews URL for employer profile corroboration.'),
});

const outputSchema = z.object({
  verdict: z.enum([
    'STRONG_MARKET_READINESS',
    'SOLID_WITH_WATCH_ITEMS',
    'VALUATION_VS_TRACTION_RISK',
    'CUSTOMER_OR_MORALE_RED_FLAG',
    'LIMITED_EVIDENCE',
  ]),
  company: z.string(),
  summary: z.string(),
  ipo_filing_status: z.object({
    calendar_matched: z.boolean(),
    proposed_ticker: z.string().nullable(),
    ipo_date: z.string().nullable(),
    exchange: z.string().nullable(),
    price_range: z.string().nullable(),
    est_market_cap_usd: z.number().nullable(),
    edgar_s1_filings_count: z.number().int(),
    latest_s1_date: z.string().nullable(),
  }),
  live_reality_check: z.object({
    similarweb_monthly_visits: z.number().nullable(),
    g2_rating: z.number().nullable(),
    app_store_avg_rating: z.number().nullable(),
    indeed_morale_rating: z.number().nullable(),
    indeed_reviews_sampled: z.number().int(),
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

export const r29 = defineRecipe({
  id: 'R29',
  slug: 'ipo-s1-market-readiness-brief',
  mcpName: 'audit_ipo_s1_market_readiness',
  shortLabel: 'IPO S-1 Reality Audit',
  title: 'Pre-IPO S-1 Narrative vs Live Customer, Traffic & Morale Reality',
  domain: 'Capital Markets & Pre-IPO Diligence',
  audience: 'IPO syndicate investors, crossover funds, equity research analysts, and late-stage employees',
  matrixGroup: 'compliance-legal',
  creditsPerCall: 85,
  upstreamCostCapUsd: CAP_USD,
  latencyTarget: '5–14s live multi-source',
  maxPayloadBytes: MAX_PAYLOAD_BYTES,
  tags: ['recipes', 'executive', 'ipo', 'sec-s1', 'stockanalysis', 'similarweb', 'g2'],
  requiredIngredients: ['stockanalysis_ipo_calendar', 'similarweb_overview', 'indeed_company_reviews'],
  optionalIngredients: ['g2_profile', 'app_store_reviews', 'glassdoor_profile'],
  freeSources: ['SEC EDGAR official S-1 submissions API', 'IPO narrative vs ground-truth divergence checker'],
  description: 'Confronts upcoming IPO calendar & SEC EDGAR S-1 filings against unfiltered SimilarWeb demand, G2 enterprise ratings, App Store reviews and Indeed/Glassdoor morale.',
  inputExample: {
    company_name: 'Klarna',
    domain: 'klarna.com',
    ticker: 'KLAR',
  },
  inputSchema,
  outputSchema,
  discoverability: {
    slug: 'ipo-s1-market-readiness-brief',
    mcpName: 'audit_ipo_s1_market_readiness',
    useWhen: 'Use before investing in an upcoming IPO or pre-IPO shares to verify IPO calendar and S-1 status vs live demand.',
    minimumInput: 'Requires company_name and domain (optional ticker, sec_cik, g2_url, app_store_id).',
    valueAndOutput: 'Fuses StockAnalysis IPO pricing, SEC S-1 dates, SimilarWeb visits, G2/App Store and Indeed into a readiness verdict.',
    scopeBoundary: 'Not for post-IPO earnings models, prospectus drafting, or investment advice.',
    llmsRoutingTask: 'Audit a pre-IPO issuer S-1 readiness against IPO calendar pricing, SimilarWeb demand and customer/employee reviews',
    registryTitle: 'Pre-IPO S-1 vs Live Market Reality Audit | UnitCostLab',
    registryDescription: 'StockAnalysis IPO × SEC S-1 × SimilarWeb × G2/Indeed IPO audit — $0.85/call ($0 on err).',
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

    const legalName = (name: string) => name.toLowerCase().replace(/[,./]/g, ' ').trim()
      .replace(/\s+(inc|incorporated|corp|corporation|llc|ltd|limited|plc)$/, '').replace(/\s+/g, ' ');
    const companyKey = legalName(input.company_name);
    const edgarPromise = input.sec_cik
      ? fetcher(
          `https://data.sec.gov/submissions/CIK${input.sec_cik.padStart(10, '0')}.json`,
          {
            timeoutMs: 5500,
            headers: {
              Accept: 'application/json',
              'User-Agent': 'UnitCostLab-Research/2.0 (api@unitcostlab.com)',
            },
          },
        )
          .then((res) => {
            if (!res.ok || res.truncated) throw Error('SEC unavailable');
            const parsed = JSON.parse(res.bodyText) as Record<string, unknown>;
            const tickers = asArray(parsed.tickers).map(t => String(t).toUpperCase());
            if (Number(parsed.cik) !== Number(input.sec_cik) || legalName(String(parsed.name ?? '')) !== companyKey ||
                (input.ticker && tickers.length && !tickers.includes(input.ticker.toUpperCase()))) throw Error('Unverified SEC issuer');
            const recent = asRecord(asRecord(parsed.filings)?.recent);
            const forms = asArray(recent?.form).map(String);
            const dates = asArray(recent?.filingDate).map(String);
            if (!Array.isArray(recent?.form) || forms.length !== dates.length) throw Error('Incomplete SEC filing history');
            let count = 0;
            let latest: string | null = null;
            for (let i = 0; i < forms.length; i += 1) {
              const day = dates[i];
              if (/^(?:S-1|F-1)(?:\/A)?$/i.test(forms[i]?.trim() ?? '') && day && isValidIsoDate(day) &&
                  day <= new Date().toISOString().slice(0, 10)) {
                count += 1;
                if (!latest || day > latest) latest = day;
              }
            }
            scope.recordSource({ source: 'sec_edgar:s1_submissions', kind: 'official_live', status: 'OK', cost_usd: 0 });
            return { count, latest };
          })
          .catch(() => {
            scope.recordSource({ source: 'sec_edgar:s1_submissions', kind: 'official_live', status: 'UNAVAILABLE', cost_usd: 0 });
            return { count: 0, latest: null as string | null };
          })
      : Promise.resolve({ count: 0, latest: null as string | null });

    const [ipoCal, sw, indeed, g2, appRev, gd, edgar] = await Promise.all([
      scope.callMonid('stockanalysis_ipo_calendar', {}),
      scope.callMonid('similarweb_overview', { domain: input.domain }),
      scope.callMonid('indeed_company_reviews', {
        company: input.company_name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''),
        limit: 20,
      }),
      input.g2_url ? scope.callMonid('g2_profile', { url: input.g2_url }) : Promise.resolve(null),
      input.app_store_id
        ? scope.callMonid('app_store_reviews', { product_id: input.app_store_id, country: 'us', page: 1, sort: 'mostrecent' })
        : Promise.resolve(null),
      input.glassdoor_url ? scope.callMonid('glassdoor_profile', { url: input.glassdoor_url }) : Promise.resolve(null),
      edgarPromise,
    ]);

    const liveOk = [ipoCal, sw, indeed, g2, appRev, gd].filter(Boolean).length;
    if (liveOk === 0) {
      throw new RecipeUpstreamError('All live IPO calendar & market-reality Monid sources failed ($0.00 charged).');
    }
    assertMultiSourceQuorum(scope, 2, 'R29 ipo-s1-market-readiness-brief');

    const calObj = asRecord(ipoCal?.value);
    const allCalRows = [
      ...asArray(calObj?.this_week ?? calObj?.thisWeek),
      ...asArray(calObj?.next_week ?? calObj?.nextWeek),
      ...asArray(calObj?.later ?? calObj?.upcoming),
      ...asArray(calObj?.ipos ?? calObj?.data ?? ipoCal?.value),
    ]
      .map(asRecord)
      .filter((r): r is Record<string, unknown> => r !== null);

    const tickNeedle = input.ticker?.toUpperCase();
    const matched = allCalRows.find((r) => {
      const n = (pickString(r, ['company', 'company_name', 'name']) ?? '').toLowerCase();
      const s = (pickString(r, ['symbol', 'ticker']) ?? '').toUpperCase();
      if (tickNeedle && s && s !== tickNeedle) return false;
      if (input.sec_cik && r.cik && Number(r.cik) !== Number(input.sec_cik)) return false;
      return n ? legalName(n) === companyKey : Boolean(tickNeedle && s === tickNeedle);
    });

    const swOuter = asRecord(sw?.value);
    const swObj = asRecord(swOuter?.data) ?? swOuter;
    const swFound = swOuter?.found !== false && swObj?.found !== false;
    const visits = swFound
      ? (pickNumber(swObj, ['monthlyVisits', 'visits', 'totalVisits', 'monthly_visits'])
        ?? pickNumber(asRecord(swObj?.engagements ?? swObj?.engagments ?? swObj?.engagement), ['visits', 'monthlyVisits']))
      : null;
    const g2Rec = asRecord(asRecord(g2?.value)?.data) ?? asRecord(g2?.value);
    const g2Rating = pickNumber(g2Rec, ['rating', 'stars', 'overall_rating', 'score']);

    const appObj = asRecord(appRev?.value);
    const appRows = asArray(appObj?.reviews ?? appObj?.results ?? appRev?.value)
      .map(asRecord)
      .filter((r): r is Record<string, unknown> => r !== null);
    const appRatings = appRows.map((r) => pickNumber(r, ['rating', 'score', 'stars'])).filter((v): v is number => v !== null && v > 0);
    const appAvg = appRatings.length ? round2(mean(appRatings)!) : null;

    const indObj = asRecord(indeed?.value);
    const indRows = asArray(indObj?.results ?? indObj?.reviews ?? indeed?.value)
      .slice(0, 20)
      .map(asRecord)
      .filter((r): r is Record<string, unknown> => r !== null);
    const indRatings = indRows.map((r) => pickNumber(r, ['rating', 'overall_rating'])).filter((v): v is number => v !== null && v > 0);
    const indAvg = indRatings.length ? round2(mean(indRatings)!) : null;
    const gdSize = pickString(asRecord(gd?.value), ['size', 'employee_count']);

    const estMcap = matched ? pickNumber(matched, ['market_cap', 'marketCap', 'estimated_market_cap', 'valuation']) : null;
    const riskFlags: string[] = [];
    if (indAvg !== null && indAvg < 3.2) riskFlags.push(`Pre-IPO employee morale is weak (${indAvg}/5 on Indeed) — watch post-lockup attrition.`);
    if (appAvg !== null && appAvg < 3.4) riskFlags.push(`Recent App Store sentiment is strained (${appAvg}/5) — check churn or billing complaints.`);
    if (g2Rating !== null && g2Rating < 3.8) riskFlags.push(`Enterprise G2 rating (${g2Rating}/5) lags top SaaS IPO benchmarks.`);
    if (estMcap !== null && estMcap >= 2_000_000_000 && visits !== null && visits < 250_000) {
      riskFlags.push(`Multi-billion target valuation ($${round2(estMcap / 1e9)}B) contrasts with modest web traffic (~${Math.round(visits).toLocaleString()}/mo).`);
    }

    const hasVerifiedIpoFiling = Boolean(matched) || edgar.count > 0;
    let verdict: z.infer<typeof outputSchema>['verdict'] = 'SOLID_WITH_WATCH_ITEMS';
    if ((indAvg !== null && indAvg < 3.0) || (appAvg !== null && appAvg < 3.2)) {
      verdict = 'CUSTOMER_OR_MORALE_RED_FLAG';
    } else if (!hasVerifiedIpoFiling) {
      // High web traffic alone without a matched IPO calendar issuer or valid SEC S-1/F-1 filing cannot certify IPO readiness.
      verdict = 'LIMITED_EVIDENCE';
    } else if (estMcap !== null && estMcap >= 2_000_000_000 && visits !== null && visits < 250_000) {
      verdict = 'VALUATION_VS_TRACTION_RISK';
    } else if (riskFlags.length === 0 && ((visits ?? 0) >= 500_000 || (indAvg ?? 0) >= 3.8 || (g2Rating ?? 0) >= 4.3)) {
      verdict = 'STRONG_MARKET_READINESS';
    }

    const limitations: string[] = [];
    if (!hasVerifiedIpoFiling) {
      limitations.push(
        'No matched IPO calendar issuer and 0 verified SEC S-1/F-1 filings; high web traffic alone cannot confirm IPO readiness.',
      );
    }
    if (!input.sec_cik) limitations.push('Pass sec_cik to verify official SEC EDGAR S-1 / F-1 amendment dates.');
    if (!input.g2_url && !input.app_store_id) limitations.push('Pass g2_url or app_store_id for direct customer sentiment corroboration.');

    const summary = truncateStr(
      `${input.company_name} (${input.domain}) IPO audit: ${verdict}. Calendar matched=${Boolean(matched)}, EDGAR S-1 filings=${edgar.count}, monthly visits=${visits ? Math.round(visits).toLocaleString() : 'n/a'}, Indeed morale=${indAvg ?? 'n/a'}/5.`,
      360,
    );

    const output = outputSchema.parse({
      verdict,
      company: input.company_name,
      summary,
      ipo_filing_status: {
        calendar_matched: Boolean(matched),
        proposed_ticker: matched ? pickString(matched, ['symbol', 'ticker']) ?? input.ticker ?? null : input.ticker ?? null,
        ipo_date: matched ? pickString(matched, ['ipo_date', 'ipoDate', 'date']) : null,
        exchange: matched ? pickString(matched, ['exchange']) : null,
        price_range: matched ? pickString(matched, ['price_range', 'priceRange']) : null,
        est_market_cap_usd: estMcap,
        edgar_s1_filings_count: edgar.count,
        latest_s1_date: edgar.latest,
      },
      live_reality_check: {
        similarweb_monthly_visits: visits !== null ? Math.round(visits) : null,
        g2_rating: g2Rating,
        app_store_avg_rating: appAvg,
        indeed_morale_rating: indAvg,
        indeed_reviews_sampled: indRows.length,
        glassdoor_size_band: gdSize,
      },
      risk_flags: riskFlags.slice(0, 6),
      limitations: limitations.slice(0, 6),
      sources: scope.receipts.slice(0, 8),
      meta: {
        recipe_id: 'R29',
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
