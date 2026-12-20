import { SaxesParser } from 'saxes';
import { supportedCurrencies } from '../../core/currency.js';
import { safePublicFetch, UnsafeTargetError, type SafeFetchResult } from '../../core/safe-http.js';
import { isValidIsoDate } from '../../core/temporal-rules.js';

const DAILY = 'https://www.ecb.europa.eu/stats/eurofxref/eurofxref-daily.xml';
const BACKUP = 'https://api.frankfurter.dev/v2/rates?base=EUR&providers=ECB';
const GESMES = 'http://www.gesmes.org/xml/2002-08-01';
const EUROFX = 'http://www.ecb.int/vocabulary/2002-08-01/eurofxref';
const MAX_BYTES = 32 * 1024;

export interface CachedFxTable {
  date: string;
  source: 'live_ecb_reference' | 'live_frankfurter_ecb';
  // Both quotes in a division must belong to the same publication.
  quotes: Record<string, number>;
}

export type ReferenceFetcher = (url: string, options: NonNullable<Parameters<typeof safePublicFetch>[1]>) => Promise<SafeFetchResult>;
export type FxRatesFetcher = (targetCurrency: string) => Promise<SafeFetchResult>;

function valid(condition: unknown): asserts condition {
  if (!condition) throw new Error('Invalid daily reference.');
}

function checkResponse(res: SafeFetchResult, expectedUrl?: string) {
  valid(res.ok && res.status === 200 && !res.truncated && Buffer.byteLength(res.bodyText) <= MAX_BYTES);
  const media = res.contentType.split(';')[0]!.trim().toLowerCase();
  valid(expectedUrl === DAILY ? media === 'text/xml' || media === 'application/xml' : media === 'application/json');
  valid(expectedUrl ? res.finalUrl === expectedUrl : URL.parse(res.finalUrl)?.origin === 'https://api.frankfurter.dev');
}

function checkDate(date: unknown, live = true): asserts date is string {
  valid(typeof date === 'string' && isValidIsoDate(date));
  const age = Date.now() - Date.parse(date);
  valid(age >= 0 && (!live || (age < 7 * 86400000 && ![0, 6].includes(new Date(date).getUTCDay()))));
}

function insert(quotes: Record<string, number>, currency: unknown, rate: unknown) {
  valid(typeof currency === 'string' && supportedCurrencies.has(currency) && !Object.hasOwn(quotes, currency));
  valid(typeof rate === 'number' && rate >= 1e-5 && rate <= 1e12);
  quotes[currency] = rate;
}

function complete(date: unknown, quotes: Record<string, number>, source: CachedFxTable['source']): CachedFxTable {
  checkDate(date);
  // Require the full current reference basket, while permitting newly added currencies.
  const currencies = 'AUD BRL CAD CHF CNY CZK DKK GBP HKD HUF IDR ILS INR ISK JPY KRW MXN MYR NOK NZD PHP PLN RON SEK SGD THB TRY USD ZAR';
  valid(currencies.split(' ').every(code => Object.hasOwn(quotes, code)) && quotes.EUR === 1);
  return { date, source, quotes };
}

function ecbDaily(res: SafeFetchResult): CachedFxTable {
  checkResponse(res, DAILY);
  const quotes: Record<string, number> = { EUR: 1 };
  const parser = new SaxesParser({ xmlns: true });
  const header = ['Envelope', 'subject', 'Sender', 'name', 'Cube', 'Cube'];
  const depths = [0, 1, 1, 2, 1, 2];
  let index = 0, depth = 0, text = '';
  let date: string | undefined;
  parser.on('doctype', () => valid(false));
  parser.on('cdata', () => valid(false));
  parser.on('opentag', ({ local, uri, attributes }) => {
    valid(local === (header[index] ?? 'Cube') && depth === (depths[index] ?? 3));
    valid(uri === (index < 4 ? GESMES : EUROFX));
    const attrs = Object.values(attributes).filter(a => a.uri !== 'http://www.w3.org/2000/xmlns/');
    valid(attrs.every(a => !a.uri) && attrs.length === (index < 5 ? 0 : index === 5 ? 1 : 2));
    if (index === 5) date = attributes.time?.value;
    if (index > 5) {
      const rate = attributes.rate?.value;
      valid(rate && /^\d{1,12}(?:\.\d{1,12})?$/.test(rate));
      insert(quotes, attributes.currency?.value, Number(rate));
    }
    index++;
    depth++;
  });
  parser.on('text', content => { text += content; });
  parser.on('closetag', ({ local }) => {
    const expected = local === 'name' ? 'European Central Bank' : local === 'subject' ? 'Reference rates' : '';
    valid(text.trim() === expected);
    text = '';
    depth--;
  });
  parser.write(res.bodyText).close();
  valid(depth === 0);
  return complete(date, quotes, 'live_ecb_reference');
}

function ecbBackup(res: SafeFetchResult): CachedFxTable {
  checkResponse(res, BACKUP);
  const rows: unknown = JSON.parse(res.bodyText);
  valid(Array.isArray(rows) && rows.length <= 256);
  const quotes: Record<string, number> = {};
  const date = rows[0]?.date;
  for (const row of rows) {
    valid(row.base === 'EUR' && row.date === date && (row.provider === undefined || row.provider === 'ECB'));
    insert(quotes, row.quote, row.rate);
  }
  quotes.EUR ??= 1;
  return complete(date, quotes, 'live_frankfurter_ecb');
}

/** Single 3.5 s budget. Only transport or transient service failures permit a
 * second request. Never repair malformed, partial or mixed-date evidence. */
export async function fetchReference(fetcher: ReferenceFetcher = safePublicFetch): Promise<CachedFxTable> {
  const started = performance.now();
  const options = { maxBytes: MAX_BYTES, maxRedirects: 0 };
  let res: SafeFetchResult | undefined;
  try {
    res = await fetcher(DAILY, { ...options, timeoutMs: 2000, headers: { Accept: 'application/xml, text/xml' } });
  } catch (error) {
    if (error instanceof UnsafeTargetError) throw error;
  }
  if (res && res.status < 500 && ![408, 425, 429].includes(res.status)) return ecbDaily(res);
  const timeoutMs = Math.min(2000, Math.floor(3500 - (performance.now() - started)));
  valid(timeoutMs > 0);
  return ecbBackup(await fetcher(BACKUP, { ...options, timeoutMs, headers: { Accept: 'application/json' } }));
}

/** Preserve the original injected target-based Frankfurter feed contract. A
 * custom adapter never falls through to a live call or shares its cache key. */
export async function injectedReference(fetcher: FxRatesFetcher, target: string): Promise<CachedFxTable> {
  const res = await fetcher(target);
  checkResponse(res);
  const table = JSON.parse(res.bodyText);
  checkDate(table.date, false);
  valid(table.base === target && (table.amount === undefined || table.amount === 1) && Object.keys(table.rates).length > 0);
  const quotes: Record<string, number> = {};
  for (const [code, rate] of Object.entries(table.rates)) insert(quotes, code, rate);
  quotes[target] ??= 1;
  valid(quotes[target] === 1);
  return { date: table.date, quotes, source: 'live_frankfurter_ecb' };
}
