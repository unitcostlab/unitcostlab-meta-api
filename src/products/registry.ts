import type { defineProduct } from './define.js';
import { wave1 } from './wave1/index.js';
import { wave23 } from './wave23/index.js';

// Only the new synchronous handlers belong here. Existing handlers and scheduled
// monitors have their own execution and billing paths.
export const products: ReturnType<typeof defineProduct>[] = [...wave1, ...wave23]
  .sort((a, b) => a.index - b.index);
