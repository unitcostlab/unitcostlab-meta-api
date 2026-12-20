export type Dimension = 'mass' | 'volume' | 'count' | 'length' | 'unknown';

interface UnitFactor {
  dimension: Exclude<Dimension, 'unknown'>;
  // Base units: mass -> grams (g), volume -> milliliters (ml), count -> count (1), length -> meters (m)
  toBase: number;
}

export const UNIT_FACTORS: Record<string, UnitFactor> = {
  mg: { dimension: 'mass', toBase: 0.001 },
  g: { dimension: 'mass', toBase: 1 },
  kg: { dimension: 'mass', toBase: 1000 },
  oz: { dimension: 'mass', toBase: 28.349523125 },
  lb: { dimension: 'mass', toBase: 453.59237 },
  ml: { dimension: 'volume', toBase: 1 },
  l: { dimension: 'volume', toBase: 1000 },
  fl_oz: { dimension: 'volume', toBase: 29.5735295625 },
  gal: { dimension: 'volume', toBase: 3785.411784 },
  count: { dimension: 'count', toBase: 1 },
  cm: { dimension: 'length', toBase: 0.01 },
  m: { dimension: 'length', toBase: 1 },
  in: { dimension: 'length', toBase: 0.0254 },
  ft: { dimension: 'length', toBase: 0.3048 },
};

export const TARGET_UNIT_FACTORS: Record<string, { dimension: Exclude<Dimension, 'unknown'>; baseUnitsPerTarget: number }> = {
  '100g': { dimension: 'mass', baseUnitsPerTarget: 100 },
  kg: { dimension: 'mass', baseUnitsPerTarget: 1000 },
  oz: { dimension: 'mass', baseUnitsPerTarget: 28.349523125 },
  lb: { dimension: 'mass', baseUnitsPerTarget: 453.59237 },
  '100ml': { dimension: 'volume', baseUnitsPerTarget: 100 },
  l: { dimension: 'volume', baseUnitsPerTarget: 1000 },
  fl_oz: { dimension: 'volume', baseUnitsPerTarget: 29.5735295625 },
  count: { dimension: 'count', baseUnitsPerTarget: 1 },
  m: { dimension: 'length', baseUnitsPerTarget: 1 },
  ft: { dimension: 'length', baseUnitsPerTarget: 0.3048 },
};

export function compatibleTarget(unit: string, purchaseUnit?: string) {
  return unit === 'auto' || !purchaseUnit || UNIT_FACTORS[purchaseUnit]!.dimension === TARGET_UNIT_FACTORS[unit]!.dimension;
}

export function defaultTargetUnitForDimension(dim: Exclude<Dimension, 'unknown'>): string {
  switch (dim) {
    case 'mass':
      return '100g';
    case 'volume':
      return '100ml';
    case 'count':
      return 'count';
    case 'length':
      return 'm';
  }
}

const ALIASES: Record<string, string> = {
  gram: 'g', grams: 'g', 克: 'g', kilogram: 'kg', kilograms: 'kg', kilo: 'kg', kilos: 'kg', 公斤: 'kg', 千克: 'kg',
  milligram: 'mg', milligrams: 'mg', 毫克: 'mg', ounce: 'oz', ounces: 'oz', 盎司: 'oz',
  lbs: 'lb', pound: 'lb', pounds: 'lb', 磅: 'lb', milliliter: 'ml', milliliters: 'ml', millilitre: 'ml', millilitres: 'ml', 毫升: 'ml',
  liter: 'l', liters: 'l', litre: 'l', litres: 'l', 升: 'l', floz: 'fl_oz', fluidounce: 'fl_oz', fluidounces: 'fl_oz',
  gallon: 'gal', gallons: 'gal', 厘米: 'cm', centimeter: 'cm', centimeters: 'cm', metre: 'm', metres: 'm',
  meter: 'm', meters: 'm', 米: 'm', foot: 'ft', feet: 'ft', inch: 'in', inches: 'in',
};

const AMOUNT = /(?<![\d.,])((?:\d{1,3}(?:,\d{3})+|\d{1,7})(?:\.\d+)?|\.\d+)\s*[-]?\s*(fl\.?\s*oz|fluid\s*ounces?|kg|mg|g|kilos?|kilograms?|milligrams?|grams?|oz|ounces?|lbs?|pounds?|ml|l|millilit(?:er|re)s?|lit(?:er|re)s?|gal|gallons?|cm|centimeters?|m|met(?:er|re)s?|ft|feet|foot|in|inch(?:es)?|count|ct|pcs?|pieces?|capsules?|tablets?|pods?|rolls?|sheets?|千克|公斤|毫克|克|磅|盎司|毫升|升|厘米|米|枚|片|张|个|件)(?![a-wyz]|x(?!\s*\d))/gi;
const PACK = /\b(?:pack|case|box|set|lot)\s+of\s+([1-9]\d{0,3})\b|\b([1-9]\d{0,3})[-\s]?(?:pack|pk)\b|([1-9]\d{0,3})\s*(?:袋|瓶|罐|支|盒|包)装/gi;

interface Measure { packCount: number; unitQuantity: number | null; unitName: string | null }

function measureParts(match: RegExpMatchArray) {
  const token = match[2]!.toLowerCase().replace(/[.\s]/g, '');
  const unit = ALIASES[token] ?? (UNIT_FACTORS[token] ? token : 'count');
  return { quantity: Number(match[1]!.replace(/,/g, '')), unit, factor: UNIT_FACTORS[unit]! };
}

export function extractMeasureFromTitle(raw: string): Measure {
  const title = raw.normalize('NFKC').replace(/(\d),(\d{1,2})(?!\d)/g, '$1.$2');
  const counts = new Set([...title.matchAll(PACK)].map(p => Number(p[1] ?? p[2] ?? p[3])));
  const packCount = [...counts][0] ?? 1;
  const unknown = { packCount, unitQuantity: null, unitName: null };
  if (counts.size > 1) return unknown;
  const matches = [...title.matchAll(AMOUNT)];
  if (!matches.length) {
    return packCount > 1 ? { packCount, unitQuantity: 1, unitName: 'count' } : unknown;
  }
  const first = matches[0]!;
  const before = title.slice(0, first.index).replace(PACK, '');
  const after = title.slice(first.index! + first[0].length);
  const left = before.match(/(?<![\d.,])([1-9]\d{0,3})\s*[x×*]\s*$/i);
  const right = after.match(/^\s*[x×*]\s*([1-9]\d{0,3})(?![\d.,])/i);
  const multiplier = Number(left?.[1] ?? right?.[1] ?? packCount);
  const { quantity, unit, factor } = measureParts(first);
  // A dose and a tablet count, dimensions, or two different sizes are not one net amount.
  if ((left && right) || (counts.size && multiplier !== packCount) || /\d\s*(?:[-–~]|to|至)\s*$/i.test(before) ||
      /\d\s*[x×*]\s*\d+\s*[x×*]\s*$/i.test(before) ||
      (factor.dimension === 'length' && left && !counts.size && !/\b(?:rolls?|cords?|spools?|strips?|ribbons?)\b/i.test(title)) ||
      (unit === 'count' && counts.size && packCount === quantity && !left && !right && !/\beach\b/i.test(title)) ||
      quantity < 1e-12 || quantity > 1_000_000 || (unit === 'count' && !Number.isInteger(quantity))) return unknown;
  if (matches.length > 1) {
    const total = measureParts(matches[1]!);
    const expected = multiplier * quantity * factor.toBase;
    if (matches.length > 2 || !/\btotal\b|合计|总重/i.test(after) || total.factor.dimension !== factor.dimension ||
        Math.abs(total.quantity * total.factor.toBase - expected) > expected * 1e-12) return unknown;
  }
  return { packCount: multiplier, unitQuantity: quantity, unitName: unit };
}
