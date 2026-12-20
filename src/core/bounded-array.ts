import { z } from 'zod';

// Zod 3 still visits every element after a size error. Reject oversized
// collections before item validation while retaining maxItems in discovery.
export function boundedArray<T extends z.ZodTypeAny>(item: T, max: number, min = 0) {
  const schema = z.array(item).max(max);
  return z.preprocess((value, ctx) => {
    if (Array.isArray(value) && value.length > max) {
      ctx.addIssue({ code: 'too_big', type: 'array', maximum: max, inclusive: true, fatal: true });
      return z.NEVER;
    }
    return value;
  }, min ? schema.min(min) : schema);
}
