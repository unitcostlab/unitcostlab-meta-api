import type { z } from 'zod';

export interface MonitorDefinition<I extends z.ZodTypeAny = z.ZodTypeAny> {
  slug: string;
  title: string;
  audience: string;
  description: string;
  credits: number;
  schema: I;
  scenarios: { id: string; title: string; input: Record<string, unknown> }[];
  analyze(input: z.output<I>): Record<string, unknown>;
}

export function defineMonitor<I extends z.ZodTypeAny>(d: MonitorDefinition<I>): MonitorDefinition<I> {
  return d;
}
