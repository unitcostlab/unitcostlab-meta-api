// Shared by whole-pack cart totals and monthly metered invoice lines. Keep
// decimal input values exact through subtraction, conversion and rounding.
export interface Ratio { n: bigint; d: bigint }

export function decimal(value: number): Ratio {
  const [mantissa, exponent] = value.toString().split('e');
  const [whole, fraction = ''] = mantissa!.split('.');
  const places = fraction.length - Number(exponent ?? 0);
  const n = BigInt(whole! + fraction);
  return places <= 0 ? { n: n * 10n ** BigInt(-places), d: 1n } : { n, d: 10n ** BigInt(places) };
}

export const times = (a: Ratio, b: Ratio): Ratio => ({ n: a.n * b.n, d: a.d * b.d });
export const divide = (a: Ratio, b: Ratio): Ratio => ({ n: a.n * b.d, d: a.d * b.n });
export const plus = (a: Ratio, b: Ratio): Ratio => ({ n: a.n * b.d + b.n * a.d, d: a.d * b.d });
export const diff = (a: Ratio, b: Ratio): Ratio => ({ n: a.n * b.d - b.n * a.d, d: a.d * b.d });
export const ceil = (a: Ratio): bigint => (a.n + a.d - 1n) / a.d;
export const roundMinor = (a: Ratio, scale: number): number =>
  Number((a.n * BigInt(scale) * 2n + a.d) / (2n * a.d));
export const compare = (a: Ratio, b: Ratio): number => {
  const delta = a.n * b.d - b.n * a.d;
  return delta < 0n ? -1 : delta > 0n ? 1 : 0;
};
