import { evaluateCbpClearance, type CbpFeesRules } from './cbp-engine.js';
import { decimalCell, dollarCell, exportDate, mapColumns, portCode } from './factory-export.js';
import type { CarrierBid, FreightBook } from './freight-book.js';
import { freightMode } from './freight-text.js';
import { amountCents, percentCents, usd } from './money.js';
import { reference, requireQuote, rows, type QuoteValues, type SheetRow } from './quote-sheet.js';
import { cbpWindow } from './tariff-window.js';

export type BrokerCap = {
  row: number; invoice: number; duty: number; mpf: number; hmf: number; cents: number;
};
export type BrokerRate = {
  row: number; from: number; through: number; validTo: string;
  pct: number; specific: number; other: number; fiscalYear: string; chapter99: boolean;
};

// Distinguish a named government cap or rate from an estimate or grand
// total that could include brokerage or freight already in the quote.
const headings = new Map(Object.entries({
  brokerid: 'issuer', 报关行编号: 'issuer', brokerquoteno: 'ref', 报关报价号: 'ref',
  freightquoteno: 'freight', 货代报价号: 'freight', htsus: 'hts', 美国税号: 'hts',
  countryoforigin: 'origin', 原产地: 'origin', pod: 'pod', 目的港: 'pod',
  'quantity(pcs)': 'qty', '数量(件)': 'qty', 运输方式: 'mode', cbpentry: 'entry', 预计入境日: 'entry',
  'fobvalue(usd)': 'fob_usd', 'fob总额(usd)': 'fob_usd', 'duty(usd)': 'duty_usd', '关税(usd)': 'duty_usd',
  'mpf(usd)': 'mpf_usd', 'hmf(usd)': 'hmf_usd', 'othergovfees(usd)': 'other_usd', '其他政府费用(usd)': 'other_usd',
  'governmentcap(usd)': 'total_cap_usd', '政府税费上限(usd)': 'total_cap_usd',
  'minfob(usd)': 'min_fob_usd', '最低fob总额(usd)': 'min_fob_usd',
  'maxfob(usd)': 'max_fob_usd', '最高fob总额(usd)': 'max_fob_usd',
  'totaldutyrate(%)': 'total_duty_pct', '总从价税率(%)': 'total_duty_pct',
  'specificduty(usd)': 'specific_usd', '整票从量税(usd)': 'specific_usd',
  feebasis: 'fee_basis', 计费依据: 'fee_basis', chapter99: 'chapter99', 适用第99章: 'chapter99',
}));

function capColumns(data: QuoteValues, ref: string) {
  const f = mapColumns(data, ref, headings);
  if (f.port !== undefined || f.pod !== undefined) {
    requireQuote(f.port && f.pod && f.lane === undefined, ref, 'use either POL and POD or lane');
    f.lane = portCode(f.port) + '-' + portCode(f.pod);
    delete f.port;
    delete f.pod;
  }
  if (f.entry) f.entry = exportDate(f.entry);
  if (f.qty) f.qty = decimalCell(f.qty);
  if (f.mode) f.mode = freightMode(f.mode) ?? '';
  if (f.hts && /^\d{4}(?:[.\s-]?\d{2}){3}$/.test(f.hts)) f.hts = f.hts.replace(/[.\s-]/g, '');
  if (f.total_duty_pct) f.total_duty_pct = f.total_duty_pct.replace(/[%％]$/, '');
  for (const key of ['fob_usd', 'duty_usd', 'mpf_usd', 'hmf_usd', 'other_usd', 'total_cap_usd',
    'min_fob_usd', 'max_fob_usd', 'specific_usd']) {
    if (f[key]) f[key] = dollarCell(f[key]);
  }
  return f;
}

const singleInvoice = ['fob_usd', 'duty_usd', 'mpf_usd', 'hmf_usd', 'total_cap_usd'];
const rangeTerms = ['min_fob_usd', 'max_fob_usd', 'total_duty_pct', 'specific_usd', 'fee_basis', 'chapter99'];
type BrokerLine = { source: SheetRow; rate?: BrokerRate };
function quotedRate(r: SheetRow): BrokerRate {
  requireQuote(!singleInvoice.some(r.has), r.ref, 'do not extend a single-invoice cap to an FOB range');
  const from = amountCents(r.num('min_fob_usd', 1e13));
  const through = amountCents(r.num('max_fob_usd', 1e13));
  requireQuote(from < through, r.ref, 'need an increasing FOB invoice interval');
  const fiscalYear = /^CBP (FY\d{4})$/.exec(r.text('fee_basis'))?.[1];
  const scope = r.text('chapter99');
  requireQuote(fiscalYear && /^(yes|no|是|否)$/i.test(scope), r.ref, 'require CBP fiscal year and chapter 99 scope');
  return { row: r.row, from, through, fiscalYear, chapter99: /^(yes|是)$/i.test(scope),
    validTo: r.date('valid_to'), pct: r.num('total_duty_pct', 200, 4),
    specific: amountCents(r.num('specific_usd', 1e13)), other: amountCents(r.num('other_usd', 1e13)) };
}

// Every freight ID must be represented once, with either an invoice-only
// ceiling or a complete rate schedule. Never infer rates from single caps.
export function brokerRows(book: FreightBook, origin: string, hts: string | undefined, count: number, allowRates = false) {
  if (!book.broker_csv) return;
  const digits = hts?.replace(/[.\s-]/g, '');
  requireQuote(digits?.length === 10, 'broker_csv', 'bind to an explicit 10-digit HTS');
  const refs = new Set<string>();
  const line = new Map<string, BrokerLine>();
  const taxByEntry = new Map<string, BrokerRate>();
  for (const r of rows(book.broker_csv, 'broker_csv', count,
    'issuer ref freight sku hts origin lane qty mode entry valid_from valid_to other_usd',
    ['box', ...singleInvoice, ...(allowRates ? rangeTerms : [])].join(' '), capColumns)) {
    r.match('sku', book.sku);
    r.match('lane', book.lane);
    r.match('origin', origin);
    r.match('hts', digits);
    const issuer = r.text('issuer');
    const ref = r.text('ref');
    const id = issuer + ' ' + ref;
    const freight = r.text('freight');
    requireQuote(reference.safeParse(issuer).success && reference.safeParse(ref).success && !refs.has(id) && !line.has(freight),
      r.ref, 'invalid or duplicate broker reference');
    refs.add(id);
    const rate = rangeTerms.some(r.has) ? quotedRate(r) : undefined;
    if (rate) {
      // The same product, invoice quantity and entry date cannot acquire
      // a different duty basis solely because a different carton was used.
      const key = r.date('entry') + '/' + r.num('qty', 10_000_000, 0, 1);
      const prev = taxByEntry.get(key);
      requireQuote(!prev || (rate.pct === prev.pct && rate.specific === prev.specific &&
        rate.chapter99 === prev.chapter99), r.ref, 'conflicting duty basis on the same entry');
      taxByEntry.set(key, rate);
    }
    line.set(freight, { source: r, rate });
  }
  requireQuote(line.size === count, 'broker_csv', 'include every freight quote exactly once');
  return line;
}

export function bindBroker(lines: Map<string, BrokerLine>, freight: SheetRow, asOf: string, qty: number, price?: number) {
  const line = lines.get(freight.text('quote'));
  requireQuote(line && price, freight.ref, 'missing broker quote or invoice');
  const { source: r, rate } = line;
  r.match('entry', freight.date('entry'));
  r.match('mode', freight.text('mode'));
  r.valid(asOf, r.date('entry'));
  if (freight.has('box')) r.match('box', freight.text('box'));
  else requireQuote(!r.has('box'), r.ref, 'unmatched box');
  requireQuote(r.num('qty', 10_000_000, 0, 1) === qty, r.ref, 'quantity mismatch');
  const invoice = amountCents(price, qty);
  if (rate) {
    requireQuote(invoice >= rate.from && invoice <= rate.through, r.ref, 'FOB invoice outside quoted range');
    return { rate };
  }
  const money = (key: string) => amountCents(r.num(key, 2e13));
  requireQuote(money('fob_usd') === invoice, r.ref, 'invoice mismatch');
  const duty = money('duty_usd'), mpf = money('mpf_usd'), hmf = money('hmf_usd'), cents = money('total_cap_usd');
  requireQuote(cents === duty + mpf + hmf + money('other_usd'), r.ref, 'government charge total mismatch');
  return { cap: { row: r.row, invoice, duty, mpf, hmf, cents } };
}

type PublishedDuty = { chapter99: boolean; rate: number; specific: number };
export function conflictingCap(bid: CarrierBid, rules: CbpFeesRules, known?: PublishedDuty) {
  // Outside the tariff window, only test the unavoidable floor of the
  // independently dated CBP schedule. Never infer future Chapter 99 scope.
  if (!bid.cap || !cbpWindow(rules)?.(bid.entry)) return;
  const fees = evaluateCbpClearance({ customsValueFobUsd: usd(bid.cap.invoice),
    shippingMode: bid.mode, chapter99Applies: known?.chapter99 ?? false, rules });
  for (const cap of [bid.cap, bid.resizedCap]) {
    if (cap && (cap.mpf < amountCents(fees.mpf_usd) || cap.hmf < amountCents(fees.hmf_usd) ||
        (cap.hmf && !rules.hmf.applies_to_modes.includes(bid.mode)) ||
        (known && cap.duty < percentCents(cap.invoice, known.rate) + known.specific))) return cap.row;
  }
}
