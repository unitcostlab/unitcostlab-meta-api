import { decimalCell, dollarCell, exportDate, portCode } from './factory-export.js';
import { amountCents, usd } from './money.js';
import { reference, requireQuote, sheetRow, type QuoteValues } from './quote-sheet.js';

const labels = new Map(Object.entries({
  sku: 'sku', 货号: 'sku', 产品编码: 'sku', quote: 'quote', quoteno: 'quote', 报价号: 'quote', 报价单号: 'quote',
  pol: 'pol', 起运港: 'pol', 启运港: 'pol', pod: 'pod', 目的港: 'pod', incoterms: 'terms', terms: 'terms', 贸易条款: 'terms',
  currency: 'currency', 币种: 'currency', basis: 'basis', 计费单位: 'basis', excludes: 'excludes', 不含: 'excludes',
  box: 'box', carton: 'box', 箱型: 'box', 箱号: 'box', supplierref: 'supplier', factoryquote: 'supplier', 工厂报价号: 'supplier',
  mode: 'mode', 运输方式: 'mode', 数量: 'qty', qty: 'qty', quantity: 'qty',
  有效期: 'valid', valid: 'valid', validity: 'valid', validfrom: 'valid_from', validuntil: 'valid_to', validthrough: 'valid_to',
  etd: 'etd', 预计开航日: 'etd', eta: 'eta', 预计到港日: 'eta',
  cbpentry: 'entry', entrydate: 'entry', 预计入境日: 'entry', 美国报关日: 'entry', 入境日: 'entry',
  freight: 'base', 海运费: 'sea', 空运费: 'air', 运费: 'base', oceanfreight: 'sea', airfreight: 'air',
  minimum: 'minimum', min: 'minimum', 最低收费: 'minimum', 最低运费: 'minimum',
  fuel: 'fuel', fuelsurcharge: 'fuel', 燃油: 'fuel', 燃油附加费: 'fuel', local: 'local', 本地费: 'local',
  目的港费: 'destination', destinationcharges: 'destination', 起运港费: 'origin', origincharges: 'origin',
  文件费: 'doc', documentation: 'doc', total: 'total', grandtotal: 'total', 总计: 'total', 合计: 'total',
}));

const modes = new Map(Object.entries({
  air: 'air_freight', airfreight: 'air_freight', 空运: 'air_freight',
  express: 'express_air', expressair: 'express_air', 快递: 'express_air',
  lcl: 'ocean_lcl', oceanlcl: 'ocean_lcl', 海运拼箱: 'ocean_lcl', 拼箱: 'ocean_lcl',
  fcl: 'ocean_fcl', oceanfcl: 'ocean_fcl', 海运整柜: 'ocean_fcl', 整柜: 'ocean_fcl',
}));
const token = (s: string) => s.toLowerCase().replace(/[ ._]/g, '');
export const freightMode = (s: string) => modes.get(token(s));
const src = (row: number) => 'quotes_csv[' + row + ']';

// Price a line extension once, rounding half up to cents. Never guess a
// missing chargeable weight from actual weight or equate port ETA to entry.
function extend(value: string, ref: string, mode: string, fields: QuoteValues) {
  const expression = value.split('=');
  requireQuote(expression.length <= 2, ref, 'ambiguous extension');
  const formula = expression[0]!.trim().replace(/^([\d,.]+\s*(?:kg|cbm|m³))\s*[x×*]\s*(.+)$/i, '$2 × $1');
  const parts = /^(.+?)\s*\/\s*(kg|cbm|m³)\s*[x×*]\s*([\d,.]+)\s*(kg|cbm|m³)$/i.exec(formula);
  if (!parts) return dollarCell(value);
  const unit = parts[2]!.toLowerCase();
  requireQuote(unit === parts[4]!.toLowerCase() && (unit === 'kg') === mode.includes('air'), ref, 'wrong freight unit');
  const micro = (s: string) => {
    const v = decimalCell(s);
    requireQuote(/^\d{1,9}(?:\.\d{1,6})?$/.test(v) && +v > 0, ref, 'invalid rate or quantity');
    const [whole, fraction = ''] = v.split('.');
    return BigInt(whole! + fraction.padEnd(6, '0'));
  };
  const cents = (micro(dollarCell(parts[1]!)) * micro(parts[3]!) + 5_000_000_000n) / 10_000_000_000n;
  requireQuote(cents <= 500_000_000n, ref, 'freight over limit');
  if (expression[1] !== undefined) {
    const stated = sheetRow(0, ref, { subtotal: dollarCell(expression[1].trim()) });
    requireQuote(amountCents(stated.num('subtotal', 5_000_000)) === Number(cents), ref, 'freight extension mismatch');
  }
  fields[unit === 'kg' ? 'kg' : 'cbm'] = decimalCell(parts[3]!);
  return String(usd(Number(cents)));
}

// Parse labelled blocks in copied dispatch emails. Common fields precede
// the first quote. A [reference] charge line can follow any declared bid.
// Unrecognized lines fail closed, including fuel/insurance addenda.
export function freightText(raw: string, max: number) {
  const lines = raw.split(/\r?\n/, 161);
  requireQuote(Buffer.byteLength(raw) <= 8192 && lines.length <= 160, 'quotes_csv', 'max 8192 bytes and 160 lines');
  const shared: QuoteValues = {};
  const groups = new Map<string, { row: number; fields: QuoteValues }>();
  let current = shared;
  for (const [index, line] of lines.entries()) {
    const row = index + 1;
    const ref = src(row);
    if (!line.trim()) continue;
    requireQuote(line.length <= 512, ref, 'line over 512 characters');
    const tag = /^\s*\[([^\]]+)\]\s*/.exec(line);
    if (tag) {
      const group = groups.get(tag[1]!);
      requireQuote(group, ref, 'unknown quote reference');
      current = group.fields;
    }
    const set = (key: string, v: string) => {
      requireQuote(v && v.length <= 96 && !Object.hasOwn(current, key), ref, 'missing, duplicate or conflicting ' + key);
      current[key] = v;
    };
    const body = line.slice(tag?.[0].length ?? 0).replace(/[：]/g, ':');
    for (const [i, part] of body.split(/[;；|，\t]|,\s+/).entries()) {
      const field = part.trim().replace(/\s+/g, ' ');
      if (!field) continue;
      const route = /^FOB\s+(.+?)\s*(?:→|->|\s+to\s+|至)\s*(.+)$/i.exec(field);
      if (route) {
        set('lane', portCode(route[1]!) + '-' + portCode(route[2]!));
        set('terms', 'FOB');
        continue;
      }
      if (/^(?:整票\s*USD[（(]不含关税及CBP费用[）)]|USD\s*\/\s*shipment\s+excl\.?\s+duty\s*(?:&|and)\s*CBP)$/i.test(field)) {
        set('basis', 'shipment');
        set('currency', 'USD');
        set('excludes', 'duty+cbp');
        continue;
      }
      const mode = freightMode(field);
      if (mode) { set('mode', mode); continue; }
      const qty = /^([\d,]+)\s*(?:pcs?|pieces|件)$/i.exec(field);
      if (qty) { set('qty', decimalCell(qty[1]!)); continue; }
      const clause = /^([^:#=]+)[:#=]\s*(.+)$/.exec(field);
      const key = clause && labels.get(token(clause[1]!));
      requireQuote(clause && key, ref, 'unrecognized freight line');
      const v = clause[2]!;
      if (key === 'quote') {
        requireQuote(!tag && !i && reference.safeParse(v).success && groups.size < max && !groups.has(v),
          ref, 'duplicate, oversized or ambiguous quote');
        current = { ...shared };
        groups.set(v, { fields: current, row });
      } else if (key === 'basis') {
        set(key, /^(?:(?:per )?shipment|整票)$/i.test(v) ? 'shipment' : '');
        continue;
      } else if (key === 'excludes') {
        requireQuote(/^(?:dut(?:y|ies)\s*(?:&|and)\s*CBP(?: fees)?|关税(?:及|和)CBP费用)$/i.test(v), ref, 'duty and CBP exclusions required');
        set(key, 'duty+cbp');
        continue;
      } else if (key === 'valid') {
        const days = v.split(/\s+to\s+|至|~|～|\s+-\s+/i);
        requireQuote(days.length === 2, ref, 'invalid validity');
        set('valid_from', exportDate(days[0]!));
        set('valid_to', exportDate(days[1]!));
        continue;
      } else if (key === 'mode') { set(key, freightMode(v) ?? ''); continue; }
      else if (key === 'qty') {
        const count = /^([\d,]+)\s*(?:pcs?|pieces|件)$/i.exec(v);
        set(key, count ? decimalCell(count[1]!) : '');
        continue;
      } else if (['entry', 'etd', 'eta', 'valid_from', 'valid_to'].includes(key)) {
        set(key, exportDate(v)); continue;
      } else if (!['box', 'supplier', 'sku', 'currency', 'terms', 'pol', 'pod'].includes(key)) {
        requireQuote(current !== shared, ref, 'charge without a quote');
        set(key, /^(?:included|已含)$/i.test(v) && ['local', 'fuel'].includes(key) ? '0' : dollarCell(v));
        continue;
      }
      set(key, v);
    }
  }
  requireQuote(groups.size, 'quotes_csv', 'missing freight offers');
  return [...groups.values()].map(({ fields, row }) => {
    const ref = src(row);
    const bid = sheetRow(row, ref, fields);
    bid.match('excludes', 'duty+cbp');
    if (bid.has('pol') || bid.has('pod')) {
      requireQuote(!bid.has('lane'), ref, 'duplicate lane');
      fields.lane = portCode(bid.text('pol')) + '-' + portCode(bid.text('pod'));
    }
    const departure = bid.date('etd');
    if (bid.has('eta')) requireQuote(bid.date('eta') >= departure && bid.date('eta') <= bid.date('entry'), ref, 'ETA conflict');
    const mode = bid.text('mode');
    const line = ['base', 'sea', 'air'].filter(bid.has);
    requireQuote(line.length === 1 && (line[0] === 'base' || (line[0] === 'air') === mode.includes('air')), ref, 'freight line mismatch');
    fields.base = extend(bid.text(line[0]!), ref, mode, fields);
    const extras = ['destination', 'origin', 'doc'].filter(bid.has);
    if (extras.length) {
      requireQuote(!bid.has('local'), ref, 'use either local or itemized charges');
      fields.local = String(usd(extras.reduce((sum, k) => sum + amountCents(bid.num(k, 5_000_000)), 0)));
    }
    bid.num('total', 5_000_000);
    return bid;
  });
}
