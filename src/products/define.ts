import { z } from 'zod';
import type { AppRuntime } from '../core/runtime.js';
import type { StudioToolCatalogEntry } from '../core/catalog.js';
import { CREDIT_UNIT_USD } from '../core/credits.js';
import { DomainNotFoundError } from '../tools/cn-us-landed-cost/service.js';

export class UnavailableError extends DomainNotFoundError {
  constructor(message: string) {
    super('UPSTREAM_UNAVAILABLE', message, 503);
  }
}

export interface RoadmapScenario {
  id: string;
  title: string;
  summary: string;
  payload: Record<string, unknown>;
}

type Metadata = Pick<StudioToolCatalogEntry, 'index' | 'slug' | 'title' | 'shortLabel' | 'domain'
  | 'audience' | 'matrixGroup' | 'creditsPerCall' | 'description' | 'tags' | 'inputExample'>;

interface Definition<I extends z.ZodTypeAny, O extends z.AnyZodObject> extends Metadata {
  scenarios: readonly RoadmapScenario[];
  maxPayloadBytes?: number;
  openWorldHint?: boolean;
  inputSchema: I;
  outputSchema: O;
  run: (input: z.output<I>, runtime: AppRuntime) => unknown;
}

// MCP needs the object shape for discovery. All shells also parse the full schema,
// including cross-field refinements, before executing the operation.
function objectShape(schema: z.ZodTypeAny): z.AnyZodObject {
  while (schema instanceof z.ZodEffects) schema = schema.innerType();
  if (!(schema instanceof z.ZodObject)) throw new Error('Product input must be a Zod object');
  return schema;
}

export function defineProduct<I extends z.ZodTypeAny, O extends z.AnyZodObject>(def: Definition<I, O>) {
  const { inputSchema, outputSchema, run, scenarios, ...metadata } = def;
  const catalog: StudioToolCatalogEntry = {
    ...metadata,
    mcpName: def.slug.replaceAll('-', '_'),
    routePath: '/v1/' + def.slug,
    priceUsd: Number((def.creditsPerCall * CREDIT_UNIT_USD).toFixed(2)),
    upstreamCostCapUsd: 0,
    latencyTarget: '<2s snapshot',
    maxPayloadBytes: def.maxPayloadBytes ?? 128 * 1024,
    openWorldHint: def.openWorldHint ?? false,
    scenarios: scenarios.map(s => toPreset(def.slug, s)),
  };
  return {
    ...def,
    catalog,
    shape: objectShape(inputSchema),
    async execute(runtime: AppRuntime, input: z.output<I>) {
      const output = outputSchema.parse(await run(input, runtime));
      return { output, responseBytes: Buffer.byteLength(JSON.stringify(output)), upstreamCostUsd: 0 };
    },
  };
}

export function toPreset(slug: string, scenario: RoadmapScenario) {
  return {
    id: scenario.id,
    taskSlug: slug + '-' + scenario.id.toLowerCase(),
    title: scenario.title,
    summary: scenario.summary,
    searchIntentQuery: scenario.title.toLowerCase() + ' api',
    payload: scenario.payload,
  };
}
