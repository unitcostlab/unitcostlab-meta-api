// Preserve sub-cent unit prices until the shipment extension is rounded. A decimal
// conversion also handles exponent notation, where n * 100 can miss a half cent.
export function amountCents(usd: number, units = 1): number {
  if (!Number.isFinite(usd) || !Number.isSafeInteger(units) || units < 0 || usd < 0) {
    throw new RangeError('Invalid monetary amount');
  }
  const [mantissa, exp] = usd.toString().split('e');
  const [whole, fraction = ''] = mantissa!.split('.');
  const shift = Number(exp ?? 0) + 2 - fraction.length;
  const n = BigInt(whole! + fraction) * BigInt(units);
  const factor = 10n ** BigInt(Math.abs(shift));
  return Number(shift < 0 ? (n + factor / 2n) / factor : n * factor);
}

export function percentCents(baseCents: number, ratePct: number): number {
  const rate = BigInt(Math.round(ratePct * 10_000));
  return Number((BigInt(baseCents) * rate + 500_000n) / 1_000_000n);
}

// Both forward and reverse quotes use the same whole-cent search. Comparing
// shipment totals preserves an exactly affordable order at MPF/HMF cutoffs.
export function maxUnitFobCents(
  budgetCents: number, quantity: number, landedAtUnitCents: (unitCents: number) => number,
): number {
  let lo = 0;
  let hi = Math.min(100_000_000, Math.floor(budgetCents / quantity));
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    if (landedAtUnitCents(mid) <= budgetCents) lo = mid;
    else hi = mid - 1;
  }
  return lo;
}

export class AmountPrecisionError extends RangeError {}

export function usd(cents: number): number {
  if (!Number.isSafeInteger(cents) || Math.round(cents / 100 * 100) !== cents) {
    throw new AmountPrecisionError('USD amount exceeds cent precision. Check order size, sellable units, fees and margin.');
  }
  return cents / 100;
}
