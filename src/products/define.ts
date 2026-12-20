import { z } from 'zod';
import type { AppRuntime } from '../core/runtime.js';
import type { StudioToolCatalogEntry } from '../core/catalog.js';
import { CREDIT_UNIT_USD } from '../core/credits.js';
import { enabledSources, pageUsd, type PaidSource } from '../core/data-products.js';
import { permission, type ReadPage } from '../core/monid-data.js';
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
  // Small public example shared by the catalog, docs, OpenAPI and x402.
  // The complete multi-row example remains a separately callable scenario.
  catalogExample?: Record<string, unknown>;
  maxPayloadBytes?: number;
  openWorldHint?: boolean;
  inputSchema: I;
  outputSchema: O;
  dataSource?: { name: PaidSource; pages: 1 | 2 };
  run: (input: z.output<I>, runtime: AppRuntime, read?: ReadPage) => unknown;
}

// MCP needs the object shape for discovery. All shells also parse the full schema,
// including cross-field refinements, before executing the operation.
function objectShape(schema: z.ZodTypeAny): z.AnyZodObject {
  while (schema instanceof z.ZodEffects) schema = schema.innerType();
  if (!(schema instanceof z.ZodObject)) throw new Error('Product input must be a Zod object');
  return schema;
}

export function defineProduct<I extends z.ZodTypeAny, O extends z.AnyZodObject>(def: Definition<I, O>) {
  const { inputSchema, outputSchema, run, scenarios, dataSource, catalogExample, ...metadata } = def;
  const pageLimit = dataSource && enabledSources[dataSource.name] ? dataSource.pages : 0;
  const catalog: StudioToolCatalogEntry = {
    ...metadata,
    inputExample: catalogExample ?? metadata.inputExample,
    mcpName: def.slug.replaceAll('-', '_'),
    routePath: '/v1/' + def.slug,
    priceUsd: Number((def.creditsPerCall * CREDIT_UNIT_USD).toFixed(2)),
    upstreamCostCapUsd: pageLimit * pageUsd,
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
      let spent = 0, requested = 0;
      const acquire: ReadPage = async (page, params) => {
        if (!runtime.dataReader || !dataSource || permission[page] !== dataSource.name || ++requested > pageLimit)
          throw new UnavailableError('Requested data source is unavailable on this host.');
        try {
          const result = await runtime.dataReader(page, params);
          if (!Number.isFinite(result.usd) || result.usd < 0 || result.usd > pageUsd) throw Error('Invalid charge');
          spent += Math.round(result.usd * 1e6);
          return result.value;
        } catch {
          throw new UnavailableError('Market data or settled receipt unavailable.');
        }
      };
      const output = outputSchema.parse(await run(input, runtime, pageLimit && runtime.dataReader ? acquire : undefined));
      return { output, responseBytes: Buffer.byteLength(JSON.stringify(output)), upstreamCostUsd: spent / 1e6 };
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
