import { z } from 'zod';
import { actorRelayEnabled, relayRecipe } from './actor-relay.js';
import { zodToJsonSchema } from 'zod-to-json-schema';
import type { MatrixGroupId } from '../core/catalog.js';
import { CREDIT_UNIT_USD } from '../core/credits.js';
import type { ToolDiscoverabilitySpec } from '../core/discoverability.js';
import { RecipeUpstreamError, type RecipeIngredientId } from '../core/monid-recipes.js';
import type { AppRuntime } from '../core/runtime.js';

export const RecipeSourceReceiptSchema = z.object({
  source: z.string(),
  kind: z.enum(['monid', 'official_live', 'local_rules', 'public_web']),
  status: z.enum(['OK', 'CACHED', 'UNAVAILABLE', 'SKIPPED']),
  cost_usd: z.number(),
  fetched_at: z.string().optional(),
  route: z.string().optional(),
  note: z.string().optional(),
});

export const RecipeMetaSchema = z.object({
  recipe_id: z.string(),
  schema_version: z.literal('1.0'),
  generated_at: z.string(),
  latency_ms: z.number().int().nonnegative(),
  upstream_cost_usd: z.number().nonnegative(),
  upstream_cost_cap_usd: z.number().positive(),
  cache_hits: z.number().int().nonnegative(),
  sources_succeeded: z.number().int().nonnegative(),
  sources_total: z.number().int().nonnegative(),
  compacted: z.boolean().optional(),
});

export interface RecipeExecutionSummary {
  output: Record<string, unknown>;
  upstreamCostUsd: number;
  responseBytes: number;
}

export interface RecipeDefinition<
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  I extends z.ZodTypeAny = any,
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  O extends z.AnyZodObject = any,
> {
  readonly id: `R${string}`;
  readonly slug: string;
  readonly routePath: string;
  readonly mcpName: string;
  readonly shortLabel: string;
  readonly title: string;
  readonly domain: string;
  readonly audience: string;
  readonly matrixGroup: MatrixGroupId;
  readonly creditsPerCall: number;
  readonly priceUsd: number;
  readonly upstreamCostCapUsd: number;
  readonly latencyTarget: string;
  readonly maxPayloadBytes: number;
  readonly tags: readonly string[];
  readonly requiredIngredients: readonly RecipeIngredientId[];
  readonly optionalIngredients: readonly RecipeIngredientId[];
  readonly freeSources: readonly string[];
  readonly description: string;
  readonly inputExample: Record<string, unknown>;
  readonly inputSchema: I;
  readonly outputSchema: O;
  readonly discoverability: ToolDiscoverabilitySpec;
  readonly execute: (runtime: AppRuntime, input: z.output<I>) => Promise<RecipeExecutionSummary>;
}

export function defineRecipe<I extends z.ZodTypeAny, O extends z.AnyZodObject>(
  def: Omit<RecipeDefinition<I, O>, 'routePath' | 'priceUsd'> & { routePath?: string },
): RecipeDefinition<I, O> {
  const priceUsd = Number((def.creditsPerCall * CREDIT_UNIT_USD).toFixed(2));
  if (def.upstreamCostCapUsd > priceUsd * 0.25 + 1e-9) {
    throw new Error(
      `Recipe ${def.id} (${def.slug}) upstreamCostCapUsd ($${def.upstreamCostCapUsd}) exceeds 25% of price ($${priceUsd})`,
    );
  }
  const recipe: RecipeDefinition<I, O> = {
    ...def,
    routePath: def.routePath ?? `/v1/recipes/${def.slug}`,
    priceUsd,
    execute: async (runtime, input) => {
      if (actorRelayEnabled()) return relayRecipe(recipe, input);
      const enabled = runtime.recipeRunner?.enabledIngredients;
      if (enabled) {
        const missing = def.requiredIngredients.filter((id) => !enabled.has(id));
        if (missing.length > 0) {
          throw new RecipeUpstreamError(
            `Required live ingredient(s) not enabled on this host: ${missing.join(', ')}. Zero credits charged.`,
          );
        }
      }
      return def.execute(runtime, input);
    },
  };
  return recipe;
}

export function recipeInputJsonSchema(recipe: RecipeDefinition): Record<string, unknown> {
  const { $schema: _ignored, ...schema } = zodToJsonSchema(recipe.inputSchema, {
    $refStrategy: 'none',
    target: 'jsonSchema7',
  }) as Record<string, unknown>;
  return schema;
}

export function recipeOutputJsonSchema(recipe: RecipeDefinition): Record<string, unknown> {
  const { $schema: _ignored, ...schema } = zodToJsonSchema(recipe.outputSchema, {
    $refStrategy: 'none',
    target: 'jsonSchema7',
  }) as Record<string, unknown>;
  return schema;
}

// --- Shared Upstream Parsing & Normalization Helpers ---

export function asRecord(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

export function asArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

export function pickString(obj: Record<string, unknown> | null, keys: readonly string[]): string | null {
  if (!obj) return null;
  for (const key of keys) {
    const val = obj[key];
    if (typeof val === 'string' && val.trim()) return val.trim();
  }
  return null;
}

export function pickNumber(obj: Record<string, unknown> | null, keys: readonly string[]): number | null {
  if (!obj) return null;
  for (const key of keys) {
    if (!(key in obj)) continue;
    const parsed = parseAnyNumber(obj[key]);
    if (parsed !== null) return parsed;
  }
  return null;
}

// A US-market default can disambiguate a plain number or "$", but must
// never override the explicit currency on a row or nested price object.
export function parseUsdNumber(value: unknown, currency?: unknown, assumeUsd = true): number | null {
  const code = typeof currency === 'string' ? currency.trim().toUpperCase() : '';
  const explicitUsd = /^(?:USD|US\s*\$)$/.test(code);
  if (currency != null && !explicitUsd && !(assumeUsd && code === '$')) return null;
  const inUsd = assumeUsd || explicitUsd;
  if (typeof value === 'number') return inUsd && Number.isFinite(value) && value >= 0 ? value : null;
  if (typeof value === 'string') {
    const match = /^(?:(USD|US\s*\$|\$)\s*)?((?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d{1,4})?)(?:\s*(USD))?$/i.exec(value.trim());
    if (!match || (!inUsd && !match[3] && !/^US/i.test(match[1] ?? ''))) return null;
    const amount = Number(match[2]!.replaceAll(',', ''));
    return Number.isFinite(amount) ? amount : null;
  }
  const rec = asRecord(value);
  if (!rec) return null;
  return parseUsdNumber(rec.amount ?? rec.value ?? rec.raw ?? rec.price ?? rec.extracted_price,
    rec.currency ?? rec.currency_code ?? rec.currencyCode, inUsd);
}

export function parseAnyNumber(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string') {
    const cleaned = value.trim().replaceAll(',', '');
    const suffixMatch = cleaned.match(/^([+-]?\d+(?:\.\d+)?)\s*([KMBkmb])?$/);
    if (suffixMatch) {
      const base = Number(suffixMatch[1]);
      const mult =
        suffixMatch[2]?.toUpperCase() === 'B'
          ? 1e9
          : suffixMatch[2]?.toUpperCase() === 'M'
            ? 1e6
            : suffixMatch[2]?.toUpperCase() === 'K'
              ? 1e3
              : 1;
      return Number.isFinite(base * mult) ? base * mult : null;
    }
    const match = cleaned.match(/([+-]?\d+(?:\.\d+)?)/);
    if (!match) return null;
    const parsed = Number(match[1]);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

export function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export function percentile(sortedAsc: readonly number[], p: number): number | null {
  if (!sortedAsc.length) return null;
  if (sortedAsc.length === 1) return sortedAsc[0]!;
  const idx = (sortedAsc.length - 1) * p;
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  const weight = idx - lo;
  return sortedAsc[lo]! * (1 - weight) + sortedAsc[hi]! * weight;
}

export function truncateStr(text: string, maxLen: number): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  return clean.length <= maxLen ? clean : clean.slice(0, Math.max(1, maxLen - 1)).trimEnd() + '…';
}

export function normalizeDomainToken(raw: string): string | null {
  const trimmed = raw.trim().toLowerCase();
  if (!trimmed) return null;
  try {
    const url = new URL(/^https?:\/\//.test(trimmed) ? trimmed : `https://${trimmed}`);
    const host = url.hostname.toLowerCase().replace(/^www\./, '').replace(/\.$/, '');
    if (!host || !host.includes('.') || /\s/.test(host)) return null;
    return host;
  } catch {
    return null;
  }
}
