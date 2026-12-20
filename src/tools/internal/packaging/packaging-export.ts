import { decimalCell, dollarCell, mapColumns, portCode } from '../../cn-us-landed-cost/factory-export.js';
import { amountCents } from '../../cn-us-landed-cost/money.js';
import { reference, requireQuote, rows, sheetRow, type QuoteValues, type SheetRow } from '../../cn-us-landed-cost/quote-sheet.js';

type Dims = [number, number, number];
export function edges(r: SheetRow, key: string, nominal = false): Dims {
  const parts = r.text(key).split(/[xX×]/).map(n => n.trim());
  requireQuote(parts.length === 3 && parts.every(n => /^\d{1,4}(?:\.\d{1,6})?$/.test(n) &&
    +n >= 0.1 && +n <= 3556 && (!nominal || Math.round(+n * 10) / 10 === +n)), r.ref, 'invalid ' + key);
  return parts.map(Number) as Dims;
}

const names = new Map(Object.entries({
  报价编号: 'quote', 报价单号: 'quote', 报价号: 'quote', quotationno: 'quote', 分区: 'lane', zone: 'lane',
  费期: 'period', 订单数: 'units', orders: 'units', '运费合计(usd)': 'total_usd', 'amount(usd)': 'total_usd',
  仓配报价号: 'quote', quoteno: 'quote', rateid: 'quote', 工厂报价号: 'supplier', supplierref: 'supplier',
  '数量(件)': 'qty_pcs', 'qty(pcs)': 'qty_pcs', 'quantity(pcs)': 'qty_pcs', 方案: 'role', variant: 'role',
  仓配服务: 'service', '外箱尺寸(cm)': 'outer_cm', 'outer(cm)': 'outer_cm', 'carton(cm)': 'outer_cm',
  '最大计费尺寸(cm)': 'max_cm', 'maxpacked(cm)': 'max_cm', '毛重(kg)': 'kg', 'weight(kg)': 'kg',
  '售价(usd)': 'retail_usd', 'retail(usd)': 'retail_usd', '配送费(usd/件)': 'fee_usd_per_pc', 'fulfillment(usd/pc)': 'fee_usd_per_pc',
  '包材费(usd/件)': 'pack_usd_per_pc', 'packaging(usd/pc)': 'pack_usd_per_pc', '模具费(usd)': 'tooling_usd', 'tooling(usd)': 'tooling_usd',
  '最小内径(mm)': 'inner', 'mininner(mm)': 'inner', '单壁厚(mm)': 'wall', 'wall(mm)': 'wall',
  '公差(mm)': 'tolerance', 'tolerance(mm)': 'tolerance', 出库日: 'ship_date', shipdate: 'ship_date',
}));

export function packageColumns(data: QuoteValues, ref: string) {
  const fields = mapColumns(data, ref, names);
  if (fields.port) fields.port = portCode(fields.port);
  if (fields.qty_pcs) fields.qty_pcs = decimalCell(fields.qty_pcs);
  if (fields.units) fields.units = decimalCell(fields.units);
  for (const key of ['fee_usd_per_pc', 'pack_usd_per_pc', 'retail_usd', 'tooling_usd', 'total_usd']) {
    if (fields[key]) fields[key] = dollarCell(fields[key]!);
  }
  for (const key of ['outer', 'max']) {
    const cm = fields[key + '_cm'];
    if (cm === undefined) continue;
    requireQuote(!Object.hasOwn(fields, key + '_mm'), ref, 'conflicting dimension units');
    const values = edges(sheetRow(0, ref, { cm }), 'cm');
    fields[key + '_mm'] = values.map(v => Math.round(v * 1e7) / 1e6).join('x');
    delete fields[key + '_cm'];
  }
  return fields;
}

export function cartonRole(r: SheetRow) {
  const role = r.text('role');
  if (/^(?:现箱|current|original)$/i.test(role)) return 'current';
  requireQuote(/^(?:改箱|new|revised)$/i.test(role), r.ref, 'unknown carton variant');
  return 'revised';
}

export function cartonDelta(a: SheetRow, b: SheetRow) {
  const rate = (r: SheetRow) => Math.round(r.num('pack_usd_per_pc', 50_000, 6) * 1e6);
  const change = rate(b) - rate(a);
  requireQuote(a.num('tooling_usd', 1e8) === 0 && change >= 0, b.ref, 'need incremental packaging cost and new tooling only');
  return String(change / 1e6);
}

// Join one factory price list to unpivoted distribution quotes. Every
// lane/period has exactly one current baseline plus each proposed variant.
export function separateCartons(book: { designs_csv: string; rates_csv: string; sku: string; as_of: string }, tolerance: number) {
  const cartons = new Map<string, SheetRow>();
  let current: SheetRow | undefined;
  for (const r of rows(book.designs_csv, 'designs_csv', 5,
    'quote sku box role outer_mm pack_usd_per_pc tooling_usd valid_from valid_to', '', packageColumns)) {
    r.match('sku', book.sku);
    r.valid(book.as_of);
    const id = r.text('box');
    requireQuote(!cartons.has(id) && reference.safeParse(r.text('quote')).success, r.ref, 'repeated carton or invalid quote');
    if (cartonRole(r) === 'current') {
      requireQuote(!current, r.ref, 'duplicate current carton');
      current = r;
    }
    cartons.set(id, r);
  }
  requireQuote(current && cartons.size > 1, 'designs_csv', 'supply current carton and at least one alternative');
  const baseline = current;
  const designs = [...cartons.values()].filter(r => r !== baseline).map(r => {
    r.match('quote', baseline.text('quote'));
    return sheetRow(r.row, r.ref, { sku: book.sku, box: r.text('box'), outer_mm: r.text('outer_mm'),
      change_usd: cartonDelta(baseline, r), tooling_usd: r.text('tooling_usd'),
      valid_from: r.date('valid_from'), valid_to: r.date('valid_to') });
  });
  const groups = new Map<string, Map<string, SheetRow>>();
  for (const r of rows(book.rates_csv, 'rates_csv', 6 * cartons.size,
    'quote supplier sku box service lane period ship_date units outer_mm max_mm kg fee_usd_per_pc valid_from valid_to',
    'total_usd', packageColumns)) {
    r.match('sku', book.sku);
    r.match('supplier', baseline.text('quote'));
    r.valid(book.as_of, r.date('ship_date'));
    const box = r.text('box');
    const design = cartons.get(box);
    requireQuote(design && reference.safeParse(r.text('quote')).success, r.ref, 'unmatched carton or invalid quote');
    const nominal = edges(design, 'outer_mm');
    requireQuote(edges(r, 'outer_mm').every((n, i) => n === nominal[i]) &&
      edges(r, 'max_mm').every((n, i) => n + 1e-8 >= nominal[i]! + tolerance), r.ref, 'dimensions or tolerance mismatch');
    const amount = amountCents(r.num('fee_usd_per_pc', 100_000), r.num('units', 50_000_000, 0, 1));
    if (r.has('total_usd')) requireQuote(amount === amountCents(r.num('total_usd', 5e12)), r.ref, 'fulfillment total mismatch');
    const key = JSON.stringify([r.text('quote'), r.text('service'), r.text('lane'), r.text('period')]);
    const group = groups.get(key) ?? new Map<string, SheetRow>();
    requireQuote(!group.has(box), r.ref, 'duplicate fee for this carton');
    group.set(box, r);
    groups.set(key, group);
  }
  const rates: SheetRow[] = [];
  const currentRows = new Map<number, number>();
  for (const group of groups.values()) {
    const a = group.get(baseline.text('box'));
    requireQuote(a && group.size === cartons.size, group.values().next().value!.ref, 'missing current or proposed fee');
    const service = a.text('service').toLowerCase().replaceAll(' ', '_');
    const period = a.text('period');
    for (const b of group.values()) {
      if (b === a) continue;
      for (const key of ['units', 'ship_date', 'valid_from', 'valid_to']) b.match(key, a.text(key));
      requireQuote(a.num('kg', 100, 8) === b.num('kg', 100, 8), b.ref, 'packed mass mismatch');
      rates.push(sheetRow(b.row, b.ref, { sku: book.sku, box: b.text('box'), lane: b.text('lane'),
        channel: service === 'fba_us' ? 'amazon_fba_us' : service,
        period: period === '常规' ? 'regular' : period === '旺季' ? 'peak' : period.toLowerCase(),
        ship_date: b.date('ship_date'), units: b.text('units'), currency: 'USD', basis: 'unit',
        current_mm: a.text('outer_mm'), max_mm: b.text('max_mm'), weight: a.text('kg') + 'kg',
        current: a.text('fee_usd_per_pc'), target: b.text('fee_usd_per_pc'),
        valid_from: b.date('valid_from'), valid_to: b.date('valid_to') }));
      currentRows.set(b.row, a.row);
    }
  }
  return { designs, rates, currentRows, currentDesign: baseline.row };
}

