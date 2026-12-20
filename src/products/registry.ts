import type { defineProduct } from './define.js';
import { wave1 } from './wave1/index.js';
import { wave23 } from './wave23/index.js';

// The five data products implemented with defineProduct share one execution adapter.
export const products: ReturnType<typeof defineProduct>[] = [...wave1, ...wave23]
  .sort((a, b) => a.index - b.index);
