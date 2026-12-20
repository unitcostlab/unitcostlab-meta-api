import type { defineProduct } from '../define.js';
import { apps, gaps, upgrades } from './research.js';
import { channels, places, customs } from './commerce.js';
import { readiness } from './site.js';
import { collectibles } from './collectibles.js';
import { sourcing } from './sourcing.js';
import { vehicles, foods } from './safety.js';
import { musicAudit, outdoor } from './catalog-events.js';

export const wave23: ReturnType<typeof defineProduct>[] = [
  apps, gaps, channels, upgrades, places, customs, readiness,
  collectibles, sourcing, vehicles, foods, musicAudit, outdoor,
];
