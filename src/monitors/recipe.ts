import type { AppRuntime } from '../core/runtime.js';
import { RECIPES, recipeInputJsonSchema, type RecipeDefinition } from '../recipes/index.js';
import { RecipeMetaSchema, RecipeSourceReceiptSchema } from '../recipes/types.js';
import { limits, MonitorError, parse } from './contracts.js';
import { reportChanges } from './insights.js';
import type { DueJob } from './store.js';
import type { Analysis } from './analyzer.js';

// Only these pairings are callable. A client cannot choose an arbitrary route,
// upstream provider or execution price.
const mapping = new Map([
  ['competitor-ad-angle-tracker', 'R03'],
  ['geo-vs-seo-visibility-monitor', 'R04'],
  ['saas-churn-trigger-digest', 'R07'],
  ['sec-rumor-earnings-clock', 'R08'],
  ['patent-prior-art-timeline', 'R11'],
  ['funded-hiring-velocity-monitor', 'R12'],
]);

export function monitorRecipe(product: string) {
  const id = mapping.get(product);
  return RECIPES.find(recipe => recipe.id === id);
}

export function recipeDetails(product: string) {
  const r = monitorRecipe(product);
  if (!r) return;
  return {
    id: r.id, route: r.routePath, title: r.title, credits_per_run: r.creditsPerCall,
    price_usd: r.priceUsd, max_cost_per_run_usd: r.upstreamCostCapUsd,
    minimum_input: r.discoverability.minimumInput, boundary: r.discoverability.scopeBoundary,
    schema: recipeInputJsonSchema(r),
    job_example: {
      product, source: 'recipe', input: r.inputExample, interval_hours: 24, retention_days: 14,
      confirm_credits: r.creditsPerCall, max_credits: r.creditsPerCall * 3,
    },
  };
}

export function recipePlan(product: string, input: unknown, price: number) {
  const recipe = monitorRecipe(product);
  if (!recipe || !Number.isSafeInteger(recipe.creditsPerCall) || recipe.creditsPerCall < 1 ||
      !Number.isFinite(recipe.upstreamCostCapUsd) || recipe.upstreamCostCapUsd <= 0 ||
      recipe.upstreamCostCapUsd > recipe.priceUsd * 0.25 + 1e-9) throw new MonitorError(503, 'RECIPE_UNAVAILABLE');
  if (price !== recipe.creditsPerCall) {
    throw new MonitorError(409, 'PRICE_CONFIRMATION_REQUIRED', { credits_required: recipe.creditsPerCall });
  }
  const parsed = parse(recipe.inputSchema, input);
  const json = JSON.stringify(parsed);
  if (Buffer.byteLength(json) > limits.max_input_bytes) throw new MonitorError(413, 'PAYLOAD_TOO_LARGE');
  return { recipe, parsed, json };
}

function validateResult(recipe: RecipeDefinition, output: Record<string, unknown>, cost: number) {
  const data = recipe.outputSchema.parse(output);
  const meta = RecipeMetaSchema.parse(data.meta);
  const sources = RecipeSourceReceiptSchema.array().parse(data.sources);
  if (meta.recipe_id !== recipe.id || meta.sources_succeeded < 1 ||
      !sources.some(s => (s.kind === 'monid' || s.kind === 'official_live' || s.kind === 'public_web') &&
        (s.status === 'OK' || s.status === 'CACHED')) ||
      !Number.isFinite(cost) || cost < 0 || cost > recipe.upstreamCostCapUsd + 1e-9 ||
      Math.abs(meta.upstream_cost_usd - cost) > 1e-9) throw new MonitorError(503, 'INVALID_RECIPE_RESULT');
  // Failed provider diagnostics may contain private transport details.
  // Keep the coverage signal and the recipe's public limitations instead.
  const resultJson = JSON.stringify({ ...data, sources: sources.map(({ note: _note, ...source }) => source) });
  if (Buffer.byteLength(resultJson) > limits.max_report_bytes) throw new MonitorError(503, 'REPORT_TOO_LARGE');
  return {
    resultJson,
    complete: !sources.some(s => s.status === 'UNAVAILABLE' || (s.kind === 'monid' && s.status === 'SKIPPED')) &&
      !data.coverage_gaps?.length,
  };
}

export async function checkRecipe(runtime: AppRuntime, job: DueJob): Promise<Analysis> {
  const { recipe, parsed } = recipePlan(job.product, JSON.parse(job.input_json), job.credits_per_report);
  if (!runtime.recipeRunner || recipe.id !== job.recipe_id || recipe.upstreamCostCapUsd > job.max_cost_per_run_usd) {
    throw new MonitorError(503, 'RECIPE_UNAVAILABLE');
  }
  const start = performance.now();
  const { output, upstreamCostUsd } = await recipe.execute(runtime, parsed);
  const { resultJson, complete } = validateResult(recipe, output, upstreamCostUsd);
  const changes = job.previous ? reportChanges(job.previous, resultJson, true) : null;
  return {
    resultJson, complete, changes, materialChange: !changes || changes.changed_fields.length > 0,
    elapsedMs: Math.ceil(performance.now() - start), upstreamCostUsd,
  };
}
