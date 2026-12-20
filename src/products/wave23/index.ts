import type { defineProduct } from '../define.js';
import { apps } from './research.js';
import { readiness } from './site.js';
import { outdoor } from './catalog-events.js';

export const wave23: ReturnType<typeof defineProduct>[] = [apps, readiness, outdoor];
