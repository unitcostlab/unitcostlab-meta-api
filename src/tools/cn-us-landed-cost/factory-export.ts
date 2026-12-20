import { amountCents } from './money.js';
import { reference, requireQuote, rows, type QuoteValues } from './quote-sheet.js';

const ports = new Map(Object.entries({
  SHANGHAI: 'CNSHA', 上海: 'CNSHA', NINGBO: 'CNNGB', 宁波: 'CNNGB', SHENZHEN: 'CNSZX', 深圳: 'CNSZX',
  YANTIAN: 'CNYTN', 盐田: 'CNYTN', QINGDAO: 'CNTAO', 青岛: 'CNTAO', XIAMEN: 'CNXMN', 厦门: 'CNXMN',
  'HONG KONG': 'HKHKG', 香港: 'HKHKG', 'LOS ANGELES': 'USLAX', 洛杉矶: 'USLAX', 'LONG BEACH': 'USLGB',
  长滩: 'USLGB', 'NEW YORK': 'USNYC', 纽约: 'USNYC', SEATTLE: 'USSEA', 西雅图: 'USSEA',
}));

export function portCode(value: string) {
  const name = value.trim().toUpperCase().replace(/港$/, '');
  return ports.get(name) ?? name;
}

// Only year-first dates. Don't reinterpret 11/12 between suppliers.
export function exportDate(value: string) {
  return value.trim().replace(/^(\d{4})[-/.年](\d{1,2})[-/.月](\d{1,2})日?$/,
    (_, y, m, d) => y + '-' + m.padStart(2, '0') + '-' + d.padStart(2, '0'));
}

export function decimalCell(value: string) {
  return /^\d{1,3}(?:,\d{3})+(?:\.\d+)?$/.test(value) ? value.replaceAll(',', '') : value;
}

export function dollarCell(value: string) {
  return decimalCell(value.replace(/^(?:USD\s*|US\$|\$)/i, '').trim());
}

const common = new Map(Object.entries({
  货号: 'sku', 产品编码: 'sku', 品号: 'sku', itemno: 'sku',
  启运港: 'port', 起运港: 'port', 装运港: 'port', pol: 'port', portofloading: 'port',
  报价日期: 'valid_from', 生效日: 'valid_from', 生效日期: 'valid_from', quotedate: 'valid_from', validfrom: 'valid_from',
  有效期至: 'valid_to', 失效日: 'valid_to', 到期日: 'valid_to', validuntil: 'valid_to', validto: 'valid_to', expirydate: 'valid_to',
  箱号: 'box', 箱型编号: 'box', boxid: 'box', cartonid: 'box', 备注: 'note', remarks: 'note',
}));

export function mapColumns(data: QuoteValues, ref: string, names: ReadonlyMap<string, string>) {
  const fields: QuoteValues = Object.create(null);
  for (const [key, value] of Object.entries(data)) {
    const label = key.replace(/[_.]/g, '').replaceAll('（', '(').replaceAll('）', ')');
    const column = names.get(label) ?? common.get(label) ?? key;
    requireQuote(!Object.hasOwn(fields, column), ref, 'duplicate column');
    requireQuote(value.length <= 96, ref, 'oversized cell');
    fields[column] = column.startsWith('valid_') || column === 'ship_date' ? exportDate(value) : value;
  }
  return fields;
}

const factoryHeaders = new Map(Object.entries({
  报价编号: 'quote', 报价单号: 'quote', 报价号: 'quote', quotationno: 'quote', quoteno: 'quote', quoteid: 'quote',
  fob港口: 'fob_port', fobport: 'fob_port', incoterms: 'terms', 贸易条款: 'terms',
  数量: 'moq', 起订量: 'moq', qty: 'moq', quantity: 'moq',
  '起订量(件)': 'pieces', '数量(件)': 'pieces', 'quantity(pcs)': 'pieces', 'qty(pcs)': 'pieces', 'moq(pcs)': 'pieces',
  'fob单价(美元/件)': 'unit_usd', 'fob单价(usd/件)': 'unit_usd', 'fob(usd/pc)': 'unit_usd',
  'unitprice(usd/pc)': 'unit_usd', 'unitprice(usd/pcs)': 'unit_usd', '单价(usd/件)': 'unit_usd',
  '总金额(美元)': 'total', '总价(usd)': 'total', 'amount(usd)': 'total', 'total(usd)': 'total',
  单价: 'fob', unitprice: 'fob', 币种: 'currency', 单位: 'unit',
}));

function factoryColumns(data: QuoteValues, ref: string) {
  const fields = mapColumns(data, ref, factoryHeaders);
  const set = (key: string, value: string) => {
    requireQuote(fields[key] === undefined || fields[key] === value, ref, 'conflicting ' + key);
    fields[key] = value;
  };
  if (fields.port) fields.port = portCode(fields.port);
  if (fields.unit && /^(件|pc|pcs|pieces)$/i.test(fields.unit)) fields.unit = 'pcs';
  if (fields.terms && /^FOB\s+/i.test(fields.terms)) {
    set('port', portCode(fields.terms.slice(4)));
    fields.terms = 'FOB';
  }
  if (fields.fob_port !== undefined) {
    set('terms', 'FOB');
    set('port', portCode(fields.fob_port));
    delete fields.fob_port;
  }
  if (fields.pieces !== undefined) {
    set('unit', 'pcs');
    set('moq', fields.pieces);
    delete fields.pieces;
  }
  if (fields.unit_usd !== undefined) {
    set('unit', 'pcs');
    set('currency', 'USD');
    set('fob', fields.unit_usd);
    delete fields.unit_usd;
  }
  if (fields.moq) fields.moq = decimalCell(fields.moq);
  if (fields.fob) fields.fob = dollarCell(fields.fob);
  if (fields.total) fields.total = dollarCell(fields.total);
  return fields;
}

export type FactoryOffer = { id: string; row: number; qty: number; price: number; box?: string };
export function factoryOffers(raw: string, book: { sku: string; lane: string; as_of: string }) {
  const offers = new Map<number, FactoryOffer>();
  const ids = new Set<string>();
  for (const r of rows(raw, 'offers_csv', 6, 'quote sku port moq terms currency unit fob valid_from valid_to',
    'box total', factoryColumns)) {
    r.match('sku', book.sku);
    r.match('port', book.lane.slice(0, 5));
    r.match('terms', 'FOB');
    r.match('currency', 'USD');
    r.match('unit', 'pcs');
    r.valid(book.as_of);
    const id = r.text('quote');
    const qty = r.num('moq', 10_000_000, 0, 1);
    const price = r.num('fob', 1_000_000, 8, 0.00000001);
    requireQuote(reference.safeParse(id).success && !ids.has(id) && !offers.has(qty), r.ref, 'invalid or ambiguous quote or quantity');
    if (r.has('total')) requireQuote(amountCents(r.num('total', 1e13)) === amountCents(price, qty), r.ref, 'FOB total mismatch');
    ids.add(id);
    offers.set(qty, { id, qty, price, row: r.row, box: r.has('box') ? r.text('box') : undefined });
  }
  return offers;
}
