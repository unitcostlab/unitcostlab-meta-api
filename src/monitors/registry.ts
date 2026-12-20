import { visibility } from './visibility.js';
import { hiring } from './hiring.js';
import { filings } from './filings.js';
import { ads } from './ads.js';
import { churn } from './churn.js';
import { patents } from './patents.js';
import type { MonitorDefinition } from './types.js';

// Keep Async-1 through Async-6 separate from the synchronous tool catalog.
export const monitors: MonitorDefinition[] = [visibility, hiring, filings, ads, churn, patents];
