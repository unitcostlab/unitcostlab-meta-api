import { z } from 'zod';

// Zod 3's offset pattern alone accepts +99:99. Require a real instant
// before temporal comparisons or converting a provider timestamp to UTC.
export const registryTime = z.string().max(40).datetime({ offset: true }).refine(value => {
  if (!/(?:Z|[+-](?:(?:0\d|1[0-3]):?[0-5]\d|14:?00))$/.test(value)) return false;
  const ms = Date.parse(value);
  if (!Number.isFinite(ms)) return false;
  const year = new Date(ms).getUTCFullYear();
  return year >= 0 && year <= 9999;
}, 'Expected a valid timestamp and UTC offset.');

export function outsideRegistryWindow(value: string, reference: string | number) {
  const age = (typeof reference === 'number' ? reference : Date.parse(reference)) - Date.parse(value);
  return !Number.isFinite(age) || age < 0 || age > 7 * 86_400_000;
}
