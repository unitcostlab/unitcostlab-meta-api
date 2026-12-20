import { z } from 'zod';
import { actorRelayEnabled, relayRecipe } from './actor-relay.js';
import { zodToJsonSchema } from 'zod-to-json-schema';
import type { MatrixGroupId } from '../core/catalog.js';
import { CREDIT_UNIT_USD } from '../core/credits.js';
import type { ToolDiscoverabilitySpec } from '../core/discoverability.js';
import { RECIPE_INGREDIENTS, RecipeUpstreamError, type RecipeCallScope, type RecipeIngredientId } from '../core/monid-recipes.js';
import type { AppRuntime } from '../core/runtime.js';
import { safePublicFetch } from '../core/safe-http.js';

export const RecipeSourceReceiptSchema = z.object({
  source: z.string(),
  kind: z.enum(['monid', 'official_live', 'local_rules', 'public_web']),
  status: z.enum(['OK', 'CACHED', 'UNAVAILABLE', 'SKIPPED']),
  cost_usd: z.number(),
  fetched_at: z.string().optional(),
  route: z.string().optional(),
  note: z.string().optional(),
});

export const RecipeEvidenceGradeSchema = z.enum([
  'MULTI_SOURCE_FULL',
  'MULTI_SOURCE_PARTIAL',
  'SINGLE_SOURCE_DEGRADED',
]);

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
  distinct_providers_succeeded: z.number().int().nonnegative().optional(),
  evidence_grade: RecipeEvidenceGradeSchema.optional(),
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

function extractExternalProviderKey(receipt: { source: string; kind: string }): string | null {
  const source = receipt.source.trim().toLowerCase();
  if (!source || receipt.kind === 'local_rules') return null;
  // Two delivery routes to one index or two documents on one host are one source.
  if (/^(?:litescrape:\/google\/patents$|anyapi:\/google\.patents$|google patents\b)/.test(source)) return 'google-patents';
  if (/^sec(?: (?:edgar|tickers|submissions)\b|:|_edgar:)/.test(source)) return 'sec.gov';
  if (/^(?:nhtsa|defillama):/.test(source)) return source.split(':')[0]!;
  if (receipt.kind === 'public_web' && source.startsWith('public_web:')) return source.split('/')[0]!;

  if (receipt.kind === 'monid') {
    const colon = receipt.source.indexOf(':');
    return colon > 0 ? `monid:${receipt.source.slice(0, colon).toLowerCase()}` : `monid:${receipt.source.toLowerCase()}`;
  }
  const normalized = receipt.source.trim().toLowerCase().replace(/\s+/g, '_').slice(0, 48);
  return `${receipt.kind}:${normalized}`;
}

export function countDistinctExternalProviders(
  receipts: ReadonlyArray<{ source: string; kind: string; status: string }>,
): number {
  const providers = new Set<string>();
  for (const r of receipts) {
    if (r.status !== 'OK' && r.status !== 'CACHED') continue;
    const key = extractExternalProviderKey(r);
    if (key) providers.add(key);
  }
  return providers.size;
}

function enrichRecipeEvidenceMeta(
  summary: RecipeExecutionSummary,
  requiredIngredients: readonly RecipeIngredientId[],
  maxPayloadBytes: number,
  recipeLabel: string,
  recipeId: string,
): RecipeExecutionSummary {
  const output = summary.output;
  const meta = asRecord(output.meta);
  const rawSources = asArray(output.sources);
  const parsed = RecipeSourceReceiptSchema.array().safeParse(rawSources);
  if (!meta || !parsed.success) {
    throw new RecipeUpstreamError(`${recipeLabel} missing valid evidence receipts ($0.00 charged).`);
  }
  const receipts = parsed.data;
  const distinctProviders = assertMultiSourceQuorum({ receipts }, 2, recipeLabel);
  const okMonidLabels = new Set(
    receipts
      .filter((r) => r.kind === 'monid' && (r.status === 'OK' || r.status === 'CACHED'))
      .map((r) => r.source),
  );
  const label = (id: RecipeIngredientId) => {
    const spec = RECIPE_INGREDIENTS[id];
    return `${spec.provider}:${spec.endpoint}`;
  };
  const usable = (id: RecipeIngredientId) => okMonidLabels.has(label(id));
  const missing = requiredIngredients.filter(id => !usable(id));
  const requiredHealthy = !missing.length && !receipts.some(r => r.kind === 'monid' &&
    (r.status === 'UNAVAILABLE' || r.status === 'SKIPPED') && requiredIngredients.some(id => label(id) === r.source));
  // Substitute only a verified feed for the same role. Coverage remains partial.
  // Failures of unrelated optional sources may never satisfy a required role.
  function substituted(id: RecipeIngredientId): boolean {
    switch (recipeId) {
      case 'R03': return id === 'google_ads_company' && usable('google_ads_serp');
      case 'R06': return id === 'app_store_reviews' && usable('dataforseo_app_store_reviews');
      case 'R21': return id === 'crexi_search' && usable('homes_for_rent');
      case 'R23': return id === 'lmarena_coding_models' && receipts.some(r =>
        r.source === 'openrouter:models_catalog' && r.kind === 'official_live' && r.status === 'OK');
      case 'R26':
      case 'R36': return id === 'trustpilot_review_summary' && usable('google_search');
      case 'R27': return usable('google_ai_overview') && requiredIngredients.filter(usable).length >= 2;
      case 'R32': return id === 'youtube_comments' && usable('dataforseo_youtube_comments');
      case 'R39': return requiredIngredients.filter(usable).length >= 2;
      default: return false;
    }
  }
  for (const id of missing) {
    // Conditional inputs can omit the corresponding lookup entirely.
    if (receipts.some(r => r.kind === 'monid' && r.source === label(id)) && !substituted(id)) {
      throw new RecipeUpstreamError(`${recipeLabel}: no usable evidence for ${id} ($0.00 charged).`);
    }
  }
  const evidenceGrade: z.infer<typeof RecipeEvidenceGradeSchema> = requiredHealthy
    ? 'MULTI_SOURCE_FULL'
    : 'MULTI_SOURCE_PARTIAL';

  const enrichedMeta = {
    ...meta,
    sources_succeeded: receipts.filter(r => r.status === 'OK' || r.status === 'CACHED').length,
    sources_total: receipts.length,
    distinct_providers_succeeded: distinctProviders,
    evidence_grade: evidenceGrade,
  };
  const enrichedOutput = { ...output, meta: enrichedMeta };
  const enrichedBytes = Buffer.byteLength(JSON.stringify(enrichedOutput), 'utf8');
  if (enrichedBytes > maxPayloadBytes) {
    throw new RecipeUpstreamError(`${recipeLabel} cannot fit the evidence report within the response limit ($0.00 charged).`);
  }
  return {
    ...summary,
    output: enrichedOutput,
    responseBytes: enrichedBytes,
  };
}

/**
 * Enforces a fail-closed multi-source quorum before billing a cross-species recipe.
 * Counts distinct external providers (Monid providers + live official/public web feeds, excluding local_rules).
 */
export function assertMultiSourceQuorum(
  scope: Pick<RecipeCallScope, 'receipts'>,
  minDistinctProviders: number,
  recipeLabel: string,
): number {
  const distinct = countDistinctExternalProviders(scope.receipts);
  if (distinct < minDistinctProviders) {
    throw new RecipeUpstreamError(
      `${recipeLabel} requires at least ${minDistinctProviders} independent live external providers (only ${distinct} succeeded; $0.00 charged).`,
    );
  }
  return distinct;
}

// Permanent US SEC EDGAR CIK registry IDs for major liquid tickers (used only when live sec.gov/files/company_tickers.json is unreachable).
const SEC_KNOWN_CIKS: Readonly<Record<string, string>> = {
  AAPL: '320193',
  ABNB: '1559720',
  AMD: '2488',
  AMZN: '1018724',
  AVGO: '1730168',
  'BRK-B': '1067983',
  COIN: '1679788',
  COST: '909832',
  CRM: '1108524',
  DDOG: '1561550',
  DIS: '1744489',
  DUOL: '1562088',
  GME: '1326380',
  GOOG: '1652044',
  GOOGL: '1652044',
  INTC: '50863',
  JPM: '19617',
  MA: '1141391',
  META: '1326801',
  MSFT: '789019',
  NET: '1477333',
  NFLX: '1065280',
  NKE: '320187',
  NVDA: '1045810',
  ORCL: '1341439',
  PLTR: '1321655',
  SBUX: '829224',
  SHOP: '1594805',
  SNOW: '1640147',
  TSLA: '1318605',
  UBER: '1543151',
  V: '1403161',
  WMT: '104169',
};

export async function resolveSecCikForTicker(
  ticker: string,
  explicitCik: string | undefined,
  fetcher: typeof safePublicFetch,
  scope: Pick<RecipeCallScope, 'recordSource'>,
): Promise<{ cik: string; paddedCik: string; source: 'input' | 'sec_edgar' | 'registry_fallback' } | null> {
  if (explicitCik && /^(?!0+$)\d{1,10}$/.test(explicitCik.trim())) {
    const clean = String(Number(explicitCik.trim()));
    return { cik: clean, paddedCik: clean.padStart(10, '0'), source: 'input' };
  }
  const norm = ticker.trim().toUpperCase().replace('.', '-');
  try {
    const url = 'https://www.sec.gov/files/company_tickers.json';
    const res = await fetcher(url, {
      timeoutMs: 4500,
      maxRedirects: 0,
      maxBytes: 2 * 1024 * 1024,
      headers: { Accept: 'application/json', 'User-Agent': 'UnitCostLab support@unitcostlab.com' },
    });
    if (res.ok && !res.truncated) {
      const mapping = asRecord(JSON.parse(res.bodyText));
      if (mapping) {
        for (const val of Object.values(mapping)) {
          const rec = asRecord(val);
          if (typeof rec?.ticker === 'string' && rec.ticker.trim().toUpperCase().replace('.', '-') === norm) {
            const rawCik = rec.cik_str;
            if ((typeof rawCik === 'number' || typeof rawCik === 'string') && /^(?!0+$)\d{1,10}$/.test(String(rawCik))) {
              const clean = String(Number(rawCik));
              scope.recordSource({
                source: 'sec:company_tickers',
                kind: 'official_live',
                status: 'OK',
                cost_usd: 0,
                fetched_at: new Date().toISOString(),
              });
              return { cik: clean, paddedCik: clean.padStart(10, '0'), source: 'sec_edgar' };
            }
          }
        }
      }
    }
  } catch {
    // Fall through to immutable SEC CIK registry lookup if live SEC tickers file is unavailable
  }
  const fallback = SEC_KNOWN_CIKS[norm];
  if (fallback) {
    return { cik: fallback, paddedCik: fallback.padStart(10, '0'), source: 'registry_fallback' };
  }
  return null;
}

export function defineRecipe<I extends z.ZodTypeAny, O extends z.AnyZodObject>(
  def: Omit<RecipeDefinition<I, O>, 'routePath' | 'priceUsd'> & { routePath?: string },
): RecipeDefinition<I, O> {
  const priceUsd = Number((def.creditsPerCall * CREDIT_UNIT_USD).toFixed(2));
  const tierCap = priceUsd >= 0.15 && priceUsd <= 0.25 ? 0.025
    : priceUsd >= 0.35 && priceUsd <= 0.65 ? 0.12
    : priceUsd >= 0.75 && priceUsd <= 1.50 ? 0.25 : 0;
  if (!(def.upstreamCostCapUsd > 0 && def.upstreamCostCapUsd <= tierCap)) {
    throw new Error(`Recipe ${def.id} violates the upstream cost limit for its price tier ($${tierCap}).`);
  }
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
      const relay = actorRelayEnabled();
      const enabled = relay ? undefined : runtime.recipeRunner?.enabledIngredients;
      if (enabled) {
        const missing = def.requiredIngredients.filter((id) => !enabled.has(id));
        if (missing.length > 0) {
          throw new RecipeUpstreamError(
            `Required live ingredient(s) not enabled on this host: ${missing.join(', ')}. Zero credits charged.`,
          );
        }
      }
      const raw = relay ? await relayRecipe(recipe, input) : await def.execute(runtime, input);
      return enrichRecipeEvidenceMeta(raw, def.requiredIngredients, def.maxPayloadBytes, `${def.id} (${def.slug})`, def.id);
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
