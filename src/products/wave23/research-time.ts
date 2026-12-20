import { z } from 'zod';

// Zod 3 accepts offsets such as +99:99. A NaN instant bypasses both age
// and deadline comparisons, so reject it before the request is billed.
export const stamp = z.string().datetime({ offset: true }).max(40)
  .refine(value => Number.isFinite(Date.parse(value)), 'Invalid timestamp or UTC offset');
