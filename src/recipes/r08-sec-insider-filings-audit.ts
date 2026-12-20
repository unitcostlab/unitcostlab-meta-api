import { z } from 'zod';
import { createRecipeCallScope, RecipeUpstreamError } from '../core/monid-recipes.js';
import { safePublicFetch } from '../core/safe-http.js';
import { isValidIsoDate } from '../core/temporal-rules.js';
import {
  asArray, asRecord, defineRecipe, parseUsdNumber, pickString, RecipeMetaSchema,
  RecipeSourceReceiptSchema, truncateStr,
} from './types.js';

const cap = 0.020;
const maxBytes = 4096;
const tickerPattern = /^[A-Z][A-Z0-9]{0,5}(?:[.-][A-Z0-9]{1,3})?$/;
const inputSchema = z.strictObject({
  ticker: z.string().trim().toUpperCase().regex(tickerPattern).optional()
    .describe('US ticker, e.g. AAPL or BRK-B. Give exactly one of ticker or cik.'),
  cik: z.string().trim().regex(/^(?!0+$)\d{1,10}$/).optional()
    .describe('Issuer SEC CIK, 1–10 decimal digits, with or without leading zeros. Omit when using ticker.'),
  as_of_date: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/).refine(isValidIsoDate, 'as_of_date must be a valid YYYY-MM-DD date.').optional()
    .describe('Optional YYYY-MM-DD point-in-time cutoff; excludes SEC filings, Form 4 trades and posts published after this date.'),
}).refine(v => Boolean(v.ticker) !== Boolean(v.cik), 'Supply either ticker or cik.');

const side = z.enum(['Purchase', 'Sale']);
const outputSchema = z.object({
  issuer: z.object({ cik: z.string(), ticker: z.string().nullable(), name: z.string() }),
  summary: z.string(),
  data_freshness: z.object({ from: z.string(), through: z.string(), trades_fetched_at: z.string() }),
  insider_activity: z.object({
    purchases: z.number(), sales: z.number(), purchased_usd: z.number(), sold_usd: z.number(),
    net_usd: z.number(), amendments_excluded: z.number(), edgar_matches: z.number(),
    verified_net_usd: z.number().nullable().optional(),
    unlinked_net_usd: z.number(),
    unlinked_trades_count: z.number().int().nonnegative().optional(),
    excluded_post_cutoff: z.number().int().nonnegative().optional(),
    clusters: z.array(z.object({ day: z.string(), side, insiders: z.number(), total_usd: z.number() })).max(3),
    largest_trades: z.array(z.object({
      day: z.string(), side, insider: z.string(), total_usd: z.number(), accession: z.string().nullable(),
    })).max(4),
  }),
  filings: z.array(z.object({
    form: z.string(), filed: z.string(), accession: z.string(), url: z.string(),
  })).max(6),
  sentiment: z.object({
    matched_posts: z.number(), bullish: z.number(), bearish: z.number(),
    divergence: z.enum(['OPPOSED', 'ALIGNED', 'INSUFFICIENT_EVIDENCE']),
  }).nullable(),
  limitations: z.array(z.string()),
  sources: z.array(RecipeSourceReceiptSchema),
  meta: RecipeMetaSchema,
});

type Report = z.output<typeof outputSchema>;
type Row = Record<string, unknown>;
const cikOf = (value: unknown) => (typeof value === 'string' || typeof value === 'number') &&
  /^(?!0+$)\d{1,10}$/.test(String(value)) ? String(value).padStart(10, '0') : null;
const symbol = (raw: string) => raw.trim().toUpperCase().replace('.', '-');

async function edgar(url: string, fetcher: typeof safePublicFetch) {
  const response = await fetcher(url, {
    timeoutMs: 4500, maxRedirects: 0, maxBytes: 2 * 1024 * 1024,
    headers: { Accept: 'application/json', 'User-Agent': 'UnitCostLab support@unitcostlab.com' },
  });
  if (!response.ok || response.truncated || response.finalUrl !== url) throw new Error('SEC response unavailable');
  const result = asRecord(JSON.parse(response.bodyText));
  if (!result) throw new Error('Invalid SEC response');
  return result;
}

function filingsFor(company: Row, cik: string, from: string, through: string) {
  const recent = asRecord(asRecord(company.filings)?.recent);
  const columns = [recent?.form, recent?.filingDate, recent?.accessionNumber, recent?.primaryDocument];
  const acceptedCol = Array.isArray(recent?.acceptanceDateTime) ? recent.acceptanceDateTime : null;
  const count = asArray(columns[0]).length;
  if (!count || count > 2000 || columns.some(c => !Array.isArray(c) || c.length !== count)) {
    throw new Error('Misaligned SEC columns');
  }
  const rows: Report['filings'] = [];
  const seen = new Set<string>();
  let excludedPostCutoff = 0;
  for (let i = 0; i < count; ++i) {
    const [form, filed, accession, file] = columns.map(c => asArray(c)[i]);
    if (typeof form !== 'string' || typeof filed !== 'string' || !isValidIsoDate(filed)) throw new Error('Invalid filing');
    const acceptedRaw = acceptedCol && acceptedCol.length === count ? acceptedCol[i] : null;
    const acceptedDay = typeof acceptedRaw === 'string' && /^\d{4}-\d{2}-\d{2}/.test(acceptedRaw)
      ? acceptedRaw.slice(0, 10) : null;
    if (filed > through || (acceptedDay && isValidIsoDate(acceptedDay) && acceptedDay > through)) {
      excludedPostCutoff++;
      continue;
    }
    if (filed < from || !/^(8-K|10-Q|10-K|4)(?:\/A)?$/.test(form)) continue;
    if (typeof accession !== 'string' || !/^\d{10}-\d{2}-\d{6}$/.test(accession) || seen.has(accession) ||
        typeof file !== 'string' || file.length > 150 || !/^(?:[\w-]+\/)?[\w-][\w.-]*$/.test(file)) {
      throw new Error('Ambiguous SEC filing');
    }
    seen.add(accession);
    const path = Number(cik) + '/' + accession.replaceAll('-', '') + '/' + file;
    rows.push({ form, filed, accession, url: 'https://www.sec.gov/Archives/edgar/data/' + path });
  }
  return { rows: rows.sort((a, b) => b.filed.localeCompare(a.filed)), excludedPostCutoff };
}

function assertIssuer(row: Row, issuer: Report['issuer']) {
  if ([row.company_cik, row.issuer_cik, row.cik].some(c => c != null && cikOf(c) !== issuer.cik) ||
      [row.ticker, row.company_ticker, row.symbol].some(t => t != null && (typeof t !== 'string' || symbol(t) !== issuer.ticker)) ||
      row.error || row.success === false || (typeof row.status === 'string' && /^(error|failed|failure)$/i.test(row.status))) {
    throw new RecipeUpstreamError('SECForm4 issuer or response could not be verified.');
  }
}

// SECForm4 embeds the direction and amendment marker in transaction_date.
function tradeLabel(raw: unknown) {
  if (typeof raw !== 'string' || raw.length > 64) return null;
  const m = /^(?:(\d{4}-\d{2}-\d{2})|(\d{1,2})[-/](\d{1,2})[-/](\d{4}))\s+(Purchase|Sale)(\s*\(A\))?$/i.exec(raw.trim());
  if (!m) return null;
  const day = m[1] ?? [m[4], m[2]!.padStart(2, '0'), m[3]!.padStart(2, '0')].join('-');
  if (!isValidIsoDate(day)) return null;
  const direction: z.infer<typeof side> = m[5]!.toLowerCase() === 'sale' ? 'Sale' : 'Purchase';
  return { day, side: direction, amended: Boolean(m[6]) };
}

function activityFor(
  raw: unknown,
  issuer: Report['issuer'],
  filings: Report['filings'],
  from: string,
  through: string,
  excludedFilingsPostCutoff = 0,
  trackCutoff = false,
) {
  const root = asRecord(raw);
  const data = asRecord(root?.data) ?? root;
  if (root) assertIssuer(root, issuer);
  if (data) assertIssuer(data, issuer);
  const rows = [raw, root?.data, data?.items, data?.transactions, data?.insider_trading, data?.insider_trades,
    data?.trades, data?.results, data?.insider_transactions].find(Array.isArray);
  if (!rows?.length || rows.length > 1000) throw new RecipeUpstreamError('No usable SECForm4 trade sample.');
  const byId = new Map(filings.filter(f => f.form === '4').map(f => [f.accession.replaceAll('-', ''), f]));
  const groups = new Map<string, { day: string; side: z.infer<typeof side>; people: Set<string>; cents: number }>();
  const trades: Report['insider_activity']['largest_trades'] = [];
  const distinct = new Set<string>();
  let purchased = 0, sold = 0, verifiedPurchased = 0, verifiedSold = 0;
  let purchases = 0, amended = 0, matches = 0, skipped = 0, excludedTradesPostCutoff = 0;
  for (const value of rows) {
    const row = asRecord(value);
    if (row) assertIssuer(row, issuer);
    const label = tradeLabel(row?.transaction_date);
    if (!row || !label) { skipped++; continue; }
    const filedRaw = pickString(row, ['filing_date', 'filed_at', 'filed', 'acceptance_date']);
    const filedMatch = filedRaw ? /(\d{4}-\d{2}-\d{2})/.exec(filedRaw) : null;
    const filedDay = filedMatch && isValidIsoDate(filedMatch[1]!) ? filedMatch[1]! : null;
    if (label.day > through || (filedDay && filedDay > through)) {
      excludedTradesPostCutoff++;
      skipped++;
      continue;
    }
    if (label.day < from) continue;
    if (label.amended) { amended++; continue; }
    const insider = pickString(row, ['insider', 'insider_name', 'insider_relationship', 'name']);
    const total = row.total_amount ?? row.total ?? row.total_value ?? row.transaction_total;
    const usd = typeof total === 'number' || typeof total === 'string' && total.length <= 40
      ? parseUsdNumber(total, row.currency) : null;
    const cents = Math.round((usd ?? 0) * 100);
    if (!insider || insider.length > 180 || !Number.isSafeInteger(cents) || cents <= 0 || cents > 1e14) {
      skipped++; continue;
    }
    // Never request or emit an upstream URL. Only SEC accessions present on this issuer are linked.
    const link = pickString(row, ['filing_url']) ?? '';
    if (link && (link.length > 512 || !/^(?:https?:\/\/(?:www\.)?(?:sec\.gov|secform4\.com))?\/(?!\/)/i.test(link))) {
      skipped++; continue;
    }
    const path = link.split(/[?#]/, 1)[0]!;
    const form4 = /^(?:https?:\/\/(?:www\.)?secform4\.com)?\/filings\/(\d{1,10})\/(\d{10}-\d{2}-\d{6})\.html?$/i.exec(path);
    if (rows === data?.items && !form4) { skipped++; continue; }
    const linkedCik = form4?.[1] ?? /\/archives\/edgar\/data\/(\d+)\//i.exec(path)?.[1];
    if (linkedCik && cikOf(linkedCik) !== issuer.cik) { skipped++; continue; }
    const id = (form4?.[2] ?? /(?:^|\D)(\d{10}-?\d{2}-?\d{6})(?!\d)/.exec(path)?.[1])?.replaceAll('-', '');
    const match = id ? byId.get(id) : null;
    if (id && (!match || match.filed < label.day)) { skipped++; continue; }
    const who = insider.replace(/\s+/g, ' ').toLowerCase();
    const quantity = row.shares_traded ?? row.shares;
    const shares = typeof quantity === 'number' || typeof quantity === 'string' ? String(quantity).slice(0, 40) : '';
    const key = JSON.stringify([id ?? link, label.day, label.side, who, cents, shares.replaceAll(',', '')]);
    if (distinct.has(key)) { skipped++; continue; }
    distinct.add(key);
    if (match) {
      matches++;
      if (label.side === 'Purchase') verifiedPurchased += cents;
      else verifiedSold += cents;
    }
    if (label.side === 'Purchase') { purchases++; purchased += cents; } else sold += cents;
    const groupKey = label.day + label.side;
    const group = groups.get(groupKey) ?? { day: label.day, side: label.side, people: new Set<string>(), cents: 0 };
    group.people.add(who);
    group.cents += cents;
    groups.set(groupKey, group);
    trades.push({ day: label.day, side: label.side, insider: truncateStr(insider, 48),
      total_usd: cents / 100, accession: match?.accession ?? null });
  }
  if (!trades.length || !Number.isSafeInteger(purchased + sold)) {
    throw new RecipeUpstreamError('No verifiable recent Form 4 purchase or sale totals.');
  }
  const clusters = [...groups.values()].filter(g => g.people.size > 1)
    .sort((a, b) => b.cents - a.cents).slice(0, 3)
    .map(g => ({ day: g.day, side: g.side, insiders: g.people.size, total_usd: g.cents / 100 }));
  const totalExcludedPostCutoff = excludedFilingsPostCutoff + excludedTradesPostCutoff;
  return { skipped, activity: {
    purchases, sales: trades.length - purchases, purchased_usd: purchased / 100, sold_usd: sold / 100,
    net_usd: (purchased - sold) / 100, amendments_excluded: amended, edgar_matches: matches,
    verified_net_usd: matches > 0 ? (verifiedPurchased - verifiedSold) / 100 : null,
    unlinked_net_usd: (purchased - sold - verifiedPurchased + verifiedSold) / 100,
    unlinked_trades_count: trades.length - matches,
    ...(trackCutoff || totalExcludedPostCutoff > 0 ? { excluded_post_cutoff: totalExcludedPostCutoff } : {}),
    clusters,
    largest_trades: trades.sort((a, b) => b.total_usd - a.total_usd).slice(0, 4),
  } };
}

function sentimentFor(value: unknown, ticker: string | null, from: string, net: number, cutoffEndMs: number): Report['sentiment'] {
  const root = asRecord(value);
  const data = asRecord(root?.data) ?? root;
  const posts = data?.posts;
  if (!ticker || !Array.isArray(posts) || root?.error || data?.error || root?.success === false || data?.success === false ||
      [root?.query, data?.query].some(q => q != null && q !== ticker && q !== '"' + ticker + '"')) return null;
  const seen = new Set<string>(), texts = new Set<string>();
  let bullish = 0, bearish = 0;
  for (const raw of posts.slice(0, 50)) {
    const post = asRecord(raw);
    const id = pickString(post, ['id']), title = pickString(post, ['title'])?.slice(0, 400);
    const when = post?.createdUtc;
    if (!id || seen.has(id) || !title || texts.has(title.toLowerCase()) || typeof when !== 'number' ||
        !Number.isInteger(when) || when * 1000 < Date.parse(from) || when * 1000 > cutoffEndMs) continue;
    const tokens = title.split(/[^a-zA-Z0-9$.-]+/).map(t => t.replace(/\.$/, ''));
    if (!tokens.includes('$' + ticker) && !(ticker.length >= 3 && tokens.includes(ticker))) continue;
    seen.add(id); texts.add(title.toLowerCase());
    const up = /\b(bullish|upgrade[ds]?|rally|buy|buying)\b/i.test(title);
    const down = /\b(bearish|downgrade[ds]?|crash|sell|selling)\b/i.test(title);
    if (up !== down && !/\b(no|not|never|don't)\b/i.test(title)) { if (up) bullish++; else bearish++; }
  }
  const balance = bullish - bearish;
  return { matched_posts: seen.size, bullish, bearish,
    divergence: !net || !balance ? 'INSUFFICIENT_EVIDENCE' : net * balance < 0 ? 'OPPOSED' : 'ALIGNED' };
}

export const r08 = defineRecipe({
  id: 'R08', slug: 'sec-insider-filings-audit', mcpName: 'sec_insider_filings_audit',
  shortLabel: 'R08 SEC Insider Filings', title: 'SEC Insider Trading, Filings & Sentiment Audit',
  domain: 'US public company disclosures', audience: 'Equity research analysts and disclosure monitoring teams',
  matrixGroup: 'compliance-legal', creditsPerCall: 25, upstreamCostCapUsd: cap,
  latencyTarget: '3–20s live SEC and trade lookup', maxPayloadBytes: maxBytes,
  tags: ['sec', 'edgar', 'form-4', 'insider-trading', 'filings', 'reddit', 'monid-recipe'],
  requiredIngredients: ['sec_insider_trading'], optionalIngredients: ['reddit_search'],
  freeSources: ['SEC EDGAR company tickers', 'SEC EDGAR submissions'],
  description: 'Match a US issuer to EDGAR filings, aggregate 90 days of reported Form 4 purchases and sales, and compare their direction with Reddit headlines.',
  inputExample: { ticker: 'AAPL' }, inputSchema, outputSchema,
  discoverability: {
    slug: 'sec-insider-filings-audit', mcpName: 'sec_insider_filings_audit',
    useWhen: 'Use when checking US executives or directors Form 4 buying and selling against SEC EDGAR 8-K, 10-Q and 10-K filings.',
    minimumInput: 'Supply one ticker or SEC CIK.',
    valueAndOutput: 'Returns 90-day net buying/selling USD, insider clusters, EDGAR filing links and Reddit sentiment divergence.',
    scopeBoundary: 'No investment advice, RSU coverage or 10b5-1 classification.',
    studioRouting: 'For supplier risk use audit_company_live_due_diligence.',
    llmsRoutingTask: 'US SEC insider trading, Form 4 clusters, recent filings and sentiment',
    registryTitle: 'SEC Form 4 Insider Trading & Filings Audit | UnitCostLab',
    registryDescription: 'Check 90-day insider trades against EDGAR filings and Reddit by ticker or CIK ($0.25/call).',
  },
  async execute(runtime, input) {
    if (!runtime.recipeRunner) throw new RecipeUpstreamError('SECForm4 is not configured.');
    const started = performance.now(), now = new Date();
    const through = input.as_of_date ?? now.toISOString().slice(0, 10);
    const throughMs = input.as_of_date ? Date.parse(input.as_of_date + 'T00:00:00.000Z') : now.getTime();
    const cutoffEndMs = input.as_of_date ? Date.parse(input.as_of_date + 'T23:59:59.999Z') : now.getTime();
    const from = new Date(throughMs - 89 * 86400000).toISOString().slice(0, 10);
    const scope = createRecipeCallScope({ runner: runtime.recipeRunner, cache: runtime.recipeCache, maxUpstreamCostUsd: cap });
    const fetcher = runtime.recipePublicFetcher ?? safePublicFetch;
    let issuer: Report['issuer'], filings: Report['filings'], excludedFilingsPostCutoff = 0;
    try {
      let cik = cikOf(input.cik);
      const requested = input.ticker && symbol(input.ticker);
      if (requested) {
        const mapping = await edgar('https://www.sec.gov/files/company_tickers.json', fetcher);
        const ids = new Set(Object.values(mapping).map(asRecord).filter(r => r?.ticker === requested).map(r => cikOf(r?.cik_str)));
        if (ids.size !== 1) throw new Error('Unknown or ambiguous ticker');
        cik = [...ids][0]!;
        scope.recordSource({ source: 'SEC tickers', kind: 'official_live', status: 'OK', cost_usd: 0, fetched_at: new Date().toISOString() });
      }
      if (!cik) throw new Error('No CIK');
      const company = await edgar('https://data.sec.gov/submissions/CIK' + cik + '.json', fetcher);
      const tickers = asArray(company.tickers).filter((t): t is string => typeof t === 'string' && tickerPattern.test(t)).map(symbol);
      const name = pickString(company, ['name']);
      if (cikOf(company.cik) !== cik || !name || (requested && !tickers.includes(requested))) throw new Error('Issuer mismatch');
      issuer = { cik, ticker: requested || tickers[0] || null, name: truncateStr(name, 80) };
      const parsedFilings = filingsFor(company, cik, from, through);
      filings = parsedFilings.rows;
      excludedFilingsPostCutoff = parsedFilings.excludedPostCutoff;
      if (!filings.some(f => f.form === '4')) throw new Error('Missing recent Form 4');
      scope.recordSource({ source: 'SEC submissions', kind: 'official_live', status: 'OK', cost_usd: 0, fetched_at: new Date().toISOString() });
    } catch {
      throw new RecipeUpstreamError('SEC issuer or recent Form 4 filings could not be verified.');
    }
    const [trades, reddit] = await Promise.all([
      scope.callMonid('sec_insider_trading', { cik: String(Number(issuer.cik)) }),
      issuer.ticker ? scope.callMonid('reddit_search', { query: '"' + issuer.ticker + '"', sort: 'relevance', timeframe: 'year' }) : null,
    ]);
    if (!trades) throw new RecipeUpstreamError('SECForm4 unavailable.');
    const { skipped, activity } = activityFor(
      trades.value,
      issuer,
      filings,
      from,
      through,
      excludedFilingsPostCutoff,
      Boolean(input.as_of_date),
    );
    const sentiment = sentimentFor(reddit?.value, issuer.ticker, from, activity.verified_net_usd ?? 0, cutoffEndMs);
    const limitations = [
      '90-day sample of purchases and sales only. Excludes amendments, RSUs, gifts, exercises and tax withholding. Check footnotes for 10b5-1.',
      'Clusters require two distinct insider names on one day and side. No investment advice.',
    ];
    if (skipped) limitations.push(skipped + ' duplicate, invalid or unmatched rows excluded.');
    if (activity.unlinked_trades_count) limitations.push(
      `${activity.unlinked_trades_count} trades lack an accession match (net USD ${activity.unlinked_net_usd}). Including them gives USD ${activity.net_usd}.` +
      (activity.verified_net_usd !== null && Math.sign(activity.net_usd) !== Math.sign(activity.verified_net_usd)
        ? ' Direction changes when unlinked trades are included.' : ''));
    limitations.push(sentiment?.matched_posts ? 'Reddit title keywords only, not representative sentiment.' : 'No usable Reddit headlines for this ticker.');
    const byForm = new Map<string, Report['filings'][number]>();
    for (const f of filings) if (!byForm.has(f.form)) byForm.set(f.form, f);
    const examples = [...byForm.values()].sort((a, b) => Number(b.form === '4') - Number(a.form === '4'));
    const sources = scope.receipts.map(({ note: _note, ...r }) =>
      r.route === 'backchannel' && !sentiment ? { ...r, status: 'UNAVAILABLE' as const } : r);
    const report: Report = {
      issuer, summary: (issuer.ticker ?? issuer.name) + (activity.verified_net_usd === null
        ? ' has no EDGAR-linked trades. Net direction is unknown.'
        : ' EDGAR-linked insider net USD ' + activity.verified_net_usd + ' across ' + activity.edgar_matches +
          (activity.edgar_matches === 1 ? ' matched trade.' : ' matched trades.')),
      data_freshness: { from, through, trades_fetched_at: trades.fetchedAt },
      insider_activity: activity, sentiment, filings: examples.slice(0, 6), limitations, sources,
      meta: {
        recipe_id: 'R08', schema_version: '1.0', generated_at: new Date().toISOString(),
        latency_ms: Math.round(performance.now() - started), upstream_cost_usd: scope.upstreamCostUsd,
        upstream_cost_cap_usd: cap, cache_hits: scope.cacheHits,
        sources_succeeded: sources.filter(s => s.status === 'OK' || s.status === 'CACHED').length, sources_total: sources.length,
      },
    };
    while (Buffer.byteLength(JSON.stringify(report)) > maxBytes) {
      report.meta.compacted = true;
      if (activity.largest_trades.length > 1) activity.largest_trades.pop();
      else if (report.filings.length > 1) report.filings.pop();
      else if (activity.clusters.length) activity.clusters.pop();
      else throw new RecipeUpstreamError('SEC evidence exceeds response budget.');
    }
    const output = outputSchema.parse(report);
    return { output, responseBytes: Buffer.byteLength(JSON.stringify(output)), upstreamCostUsd: scope.upstreamCostUsd };
  },
});
