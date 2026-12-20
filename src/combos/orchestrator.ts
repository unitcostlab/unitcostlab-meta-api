export function roundNum(value: number, digits = 4): number {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

export function quantileSorted(sortedAsc: readonly number[], q: number): number {
  if (sortedAsc.length === 0) return 0;
  if (sortedAsc.length === 1) return sortedAsc[0]!;
  const pos = (sortedAsc.length - 1) * q;
  const base = Math.floor(pos);
  const rest = pos - base;
  const lower = sortedAsc[base]!;
  const upper = sortedAsc[Math.min(base + 1, sortedAsc.length - 1)]!;
  return lower + rest * (upper - lower);
}
