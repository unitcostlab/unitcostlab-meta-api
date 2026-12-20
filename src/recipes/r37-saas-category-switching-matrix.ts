import { z } from 'zod';
import { createRecipeCallScope, RecipeUpstreamError } from '../core/monid-recipes.js';
import {
  asArray,
  asRecord,
  assertMultiSourceQuorum,
  defineRecipe,
  parseAnyNumber,
  pickString,
  RecipeMetaSchema,
  RecipeSourceReceiptSchema,
  round2,
  truncateStr,
} from './types.js';

const CAP_USD = 0.11;
const MAX_PAYLOAD_BYTES = 4096;

const SWITCH_DRIVERS: ReadonlyArray<{ readonly label: string; readonly re: RegExp }> = [
  { label: 'pricing_or_renewal_hike', re: /\b(expensive|price hike|pricing|renewal|cost|overpriced|seat fee|tier)\b/i },
  { label: 'support_or_onboarding', re: /\b(support|customer service|ticket|onboarding|account manager|unresponsive)\b/i },
  { label: 'bugs_or_performance', re: /\b(slow|buggy|crash|outage|lag|downtime|clunky|broken)\b/i },
  { label: 'missing_features_or_integrations', re: /\b(integration|api|missing feature|reporting|export|migration|lock-?in)\b/i },
];
const CRITICAL_DATA_LOCKIN_RE =
  /\b(cannot\s+export|can'?t\s+export|no\s+(?:data\s+|bulk\s+)?export|unable\s+to\s+export|non-?exportable|impossible\s+to\s+migrate|cannot\s+migrate\s+(?:historical\s+)?data|data\s+(?:is\s+)?locked|proprietary\s+format\s+lock-?in|critical\s+data\s+lock-?in)\b/i;

const inputSchema = z.strictObject({
  product_name: z.string().trim().min(2).max(80)
    .describe('Incumbent SaaS product name to audit switching alternatives and churn drivers (e.g. "HubSpot CRM" or "Monday.com").'),
  g2_slug: z.string().trim().min(2).max(100).optional()
    .describe('Optional exact G2 product slug (e.g. "hubspot-sales-hub") to skip catalog lookup.'),
  capterra_product_id: z.string().trim().regex(/^\d{1,12}$/).optional()
    .describe('Optional numeric Capterra product ID to pull verified buyer reviews directly.'),
  capterra_slug: z.string().trim().min(2).max(100).optional()
    .describe('Optional Capterra URL slug matching capterra_product_id (e.g. "HubSpot-CRM").'),
  data_portability_blocked: z.boolean().optional()
    .describe('Optional flag indicating critical incumbent data cannot be exported/migrated; withdraws switching recommendation when true.'),
});

const AlternativeRowSchema = z.object({
  name: z.string(),
  slug: z.string().nullable(),
  rating: z.number().nullable(),
  review_count: z.number().int().nullable(),
  entry_price: z.string().nullable(),
});

const outputSchema = z.object({
  verdict: z.enum([
    'HIGH_SWITCH_PRESSURE_OPENING',
    'MODERATE_CHURN_NEGOTIABLE',
    'STRONG_INCUMBENT_LOCK_IN',
    'LIMITED_EVIDENCE',
  ]),
  product_name: z.string(),
  summary: z.string(),
  incumbent_baseline: z.object({
    g2_slug: z.string().nullable(),
    g2_rating: z.number().nullable(),
    g2_reviews: z.number().int().nullable(),
    capterra_reviews_sampled: z.number().int(),
    capterra_avg_rating: z.number().nullable(),
    reddit_switching_threads: z.number().int(),
  }),
  top_alternatives: z.array(AlternativeRowSchema).max(6),
  top_switch_drivers: z.array(z.string()).max(4),
  limitations: z.array(z.string()).max(6),
  sources: z.array(RecipeSourceReceiptSchema).max(8),
  meta: RecipeMetaSchema,
});

function rowsOf(payload: unknown): Record<string, unknown>[] {
  const rec = asRecord(payload);
  return asArray(
    rec?.alternatives ?? rec?.products ?? rec?.reviews ?? rec?.posts ?? rec?.results ?? rec?.items ?? rec?.data ?? payload,
  )
    .map((r) => asRecord(r))
    .filter((r): r is Record<string, unknown> => Boolean(r));
}

export const r37 = defineRecipe({
  id: 'R37',
  slug: 'saas-category-switching-matrix',
  mcpName: 'build_saas_switching_matrix',
  shortLabel: 'SaaS Switching Matrix',
  title: 'SaaS Category Churn & Switching Matrix (G2 × Capterra × Reddit)',
  domain: 'SaaS Competitive & Buyer Intelligence',
  audience: 'SaaS product marketers, competitive enablement teams, and IT procurement leads',
  matrixGroup: 'ecommerce-intel',
  creditsPerCall: 55,
  upstreamCostCapUsd: CAP_USD,
  latencyTarget: '8–26s live G2 × Capterra × Reddit switching audit',
  maxPayloadBytes: MAX_PAYLOAD_BYTES,
  tags: ['recipes', 'pro', 'saas', 'g2', 'capterra', 'reddit', 'alternatives', 'churn'],
  requiredIngredients: ['g2_search_software', 'g2_alternatives', 'capterra_search_software', 'reddit_search'],
  optionalIngredients: ['capterra_product_reviews', 'g2_profile'],
  freeSources: ['Deterministic switching-intent & buyer complaint taxonomy classifier'],
  description: 'Builds a live SaaS switching matrix fusing G2 catalog & top alternatives, Capterra software reviews and Reddit migration threads into ranked churn drivers.',
  inputExample: {
    product_name: 'HubSpot CRM',
    g2_slug: 'hubspot-crm',
  },
  inputSchema,
  outputSchema,
  discoverability: {
    slug: 'saas-category-switching-matrix',
    mcpName: 'build_saas_switching_matrix',
    useWhen: 'Use when building a SaaS competitor switching matrix comparing G2 alternatives, Capterra cons and Reddit migration discussions.',
    minimumInput: 'Requires product_name (optional g2_slug, capterra_product_id, capterra_slug).',
    valueAndOutput: 'Fuses live G2 alternatives, Capterra buyer reviews and Reddit migration chatter into top challengers and churn drivers.',
    scopeBoundary: 'Not for single-vendor SaaS renewal leverage checks or B2B agency Clutch audits.',
    llmsRoutingTask: 'Build a SaaS category switching matrix across G2 alternatives, Capterra reviews and Reddit migration threads',
    registryTitle: 'SaaS Category Churn & Switching Matrix | UnitCostLab',
    registryDescription: 'G2 catalog & alternatives × Capterra reviews × Reddit switching threads matrix — $0.55/call.',
  },
  async execute(runtime, input) {
    if (!runtime.recipeRunner) {
      throw new RecipeUpstreamError('Monid recipe runner is not configured.');
    }
    const startedAt = Date.now();
    const scope = createRecipeCallScope({
      runner: runtime.recipeRunner,
      cache: runtime.recipeCache,
      maxUpstreamCostUsd: CAP_USD,
    });

    const [g2SearchRes, capSearchRes, redditRes] = await Promise.all([
      input.g2_slug
        ? scope.callMonid('g2_profile', { url: input.g2_slug }, { required: false })
        : scope.callMonid('g2_search_software', { query: input.product_name }, { required: false }),
      input.capterra_product_id && input.capterra_slug
        ? Promise.resolve(null)
        : scope.callMonid('capterra_search_software', { query: input.product_name }, { required: false }),
      scope.callMonid(
        'reddit_search',
        { query: `"${input.product_name}" (alternative OR switch OR migrate OR leaving)`, sort: 'relevance', timeframe: 'year' },
        { required: false },
      ),
    ]);

    const normalize = (s: string) => s.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
    const publisher = (r: Record<string, unknown> | null) => normalize(pickString(r, ['publisher', 'vendor', 'company_name', 'developer']) ?? '');
    const select = (rows: Record<string, unknown>[], owner = '') => {
      const matches = rows.filter((r) => {
        const name = pickString(r, ['name', 'product_name', 'title', 'slug']);
        return name && normalize(name) === normalize(input.product_name) && (!owner || !publisher(r) || publisher(r) === owner);
      });
      return matches.length === 1 ? matches[0]! : null;
    };
    const profile = asRecord(asRecord(g2SearchRes?.value)?.data) ?? asRecord(g2SearchRes?.value);
    const profileSlug = pickString(profile, ['slug', 'product_slug']);
    const g2First = input.g2_slug
      ? (profileSlug && normalize(profileSlug) !== normalize(input.g2_slug) ? null : profile)
      : select(rowsOf(g2SearchRes?.value));
    const resolvedG2Slug = input.g2_slug ?? pickString(g2First, ['slug', 'product_slug'])
      ?? (g2First ? input.product_name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') : null);

    const capFirst = select(rowsOf(capSearchRes?.value), publisher(g2First));
    const resolvedCapId = input.capterra_product_id ?? pickString(capFirst, ['product_id', 'id']);
    const resolvedCapSlug = input.capterra_slug ?? pickString(capFirst, ['product_name', 'slug']);

    const [g2AltRes, capReviewsRes] = await Promise.all([
      resolvedG2Slug
        ? scope.callMonid('g2_alternatives', { url: resolvedG2Slug, limit: 10 }, { required: false })
        : Promise.resolve(null),
      resolvedCapId && resolvedCapSlug
        ? scope.callMonid(
            'capterra_product_reviews',
            { product_id: resolvedCapId, product_name: resolvedCapSlug, page: 1 },
            { required: false },
          )
        : Promise.resolve(null),
    ]);

    if (!g2SearchRes && !g2AltRes && !capSearchRes && !capReviewsRes && !redditRes) {
      throw new RecipeUpstreamError('All live G2, Capterra and Reddit SaaS switching feeds failed ($0.00 charged).');
    }
    assertMultiSourceQuorum(scope, 2, 'R37 saas-category-switching-matrix');

    const g2Rating = parseAnyNumber(g2First?.rating ?? g2First?.average_rating ?? g2First?.star_rating);
    const g2Reviews = parseAnyNumber(g2First?.review_count ?? g2First?.reviews_count ?? g2First?.total_reviews);

    const altRows = rowsOf(g2AltRes?.value).slice(0, 6).map((row) => ({
      name: truncateStr(pickString(row, ['name', 'title']) ?? 'Unknown alternative', 80),
      slug: pickString(row, ['slug']) ?? null,
      rating: parseAnyNumber(row.rating ?? row.rating_avg),
      review_count: parseAnyNumber(row.review_count ?? row.num_reviews) !== null
        ? Math.round(parseAnyNumber(row.review_count ?? row.num_reviews)!)
        : null,
      entry_price: pickString(row, ['entry_level_price', 'pricing']) ?? null,
    }));

    const capReviews = rowsOf(capReviewsRes?.value).filter((row) => {
      const id = pickString(row, ['product_id']);
      return !id || id === resolvedCapId;
    });
    const capRatings = capReviews
      .map((r) => parseAnyNumber(r.overall_rating ?? r.rating))
      .filter((v): v is number => v !== null && v > 0 && v <= 5);
    const catalogRating = parseAnyNumber(capFirst?.rating ?? capFirst?.average_rating);
    const capAvg = capRatings.length > 0
      ? round2(capRatings.reduce((a, b) => a + b, 0) / capRatings.length)
      : catalogRating !== null && catalogRating > 0 && catalogRating <= 5 ? catalogRating : null;

    const redditPosts = rowsOf(redditRes?.value);
    const corpusParts: string[] = [];
    for (const rev of capReviews) {
      const cons = pickString(rev, ['cons', 'dislikes', 'text', 'title']);
      if (cons) corpusParts.push(cons);
    }
    for (const post of redditPosts) {
      const text = `${pickString(post, ['title']) ?? ''} ${pickString(post, ['selftext', 'body', 'snippet']) ?? ''}`.trim();
      if (text) corpusParts.push(text);
    }

    const driverScores = SWITCH_DRIVERS.map((d) => ({
      label: d.label,
      hits: corpusParts.filter((text) => d.re.test(text)).length,
    }))
      .filter((d) => d.hits > 0)
      .sort((a, b) => b.hits - a.hits);

    const strongerAlts = g2Rating !== null
      ? altRows.filter((a) => a.rating !== null && a.rating >= g2Rating).length
      : altRows.filter((a) => (a.rating ?? 0) >= 4.4).length;

    const dataLockInBlocked =
      input.data_portability_blocked === true || corpusParts.some((text) => CRITICAL_DATA_LOCKIN_RE.test(text));
    const bothRatingsMissing = g2Rating === null && capAvg === null;

    let verdict: z.infer<typeof outputSchema>['verdict'] = 'MODERATE_CHURN_NEGOTIABLE';
    if (altRows.length === 0 && capReviews.length === 0 && redditPosts.length === 0 && bothRatingsMissing) {
      verdict = 'LIMITED_EVIDENCE';
    } else if (dataLockInBlocked) {
      // Withdraw active switch recommendation when critical data is non-exportable / non-migratable.
      verdict = 'STRONG_INCUMBENT_LOCK_IN';
    } else if (bothRatingsMissing && redditPosts.length === 0) {
      // Never impute default high G2/Capterra ratings when both platforms are missing scores.
      verdict = 'LIMITED_EVIDENCE';
    } else if (
      (strongerAlts >= 2 && (redditPosts.length >= 4 || (capAvg !== null && capAvg < 4.1))) ||
      (g2Rating !== null && g2Rating < 4.0)
    ) {
      verdict = 'HIGH_SWITCH_PRESSURE_OPENING';
    } else if (
      !bothRatingsMissing &&
      (g2Rating === null || g2Rating >= 4.5) &&
      (capAvg === null || capAvg >= 4.4) &&
      redditPosts.length <= 2
    ) {
      verdict = 'STRONG_INCUMBENT_LOCK_IN';
    }

    const limitations: string[] = [];
    if (dataLockInBlocked) {
      limitations.push(
        'Critical data-portability / export blocker detected; switch recommendation withdrawn until a verified migration path exists.',
      );
    }
    if (bothRatingsMissing) {
      limitations.push('Both G2 and Capterra incumbent ratings are missing; no default scores were imputed.');
    }
    if (!g2AltRes) limitations.push('G2 alternatives feed unavailable; challenger list omitted.');
    if (!capReviewsRes) limitations.push('Capterra product reviews unavailable or product ID not matched.');
    if (!redditRes) limitations.push('Reddit migration search unavailable.');
    limitations.push('Public review sentiment reflects SMB/mid-market cohorts and may differ from enterprise ELA terms.');

    const summary = truncateStr(
      `SaaS switching matrix (${input.product_name}): ${verdict}. G2=${g2Rating ?? 'n/a'}, alternatives=${altRows.length} (${strongerAlts} matching/beating incumbent), Capterra reviews=${capReviews.length} (avg=${capAvg ?? 'n/a'}), Reddit switch threads=${redditPosts.length}.`,
      360,
    );

    const output = outputSchema.parse({
      verdict,
      product_name: input.product_name,
      summary,
      incumbent_baseline: {
        g2_slug: resolvedG2Slug || null,
        g2_rating: g2Rating !== null ? round2(g2Rating) : null,
        g2_reviews: g2Reviews !== null ? Math.round(g2Reviews) : null,
        capterra_reviews_sampled: capReviews.length,
        capterra_avg_rating: capAvg,
        reddit_switching_threads: redditPosts.length,
      },
      top_alternatives: altRows,
      top_switch_drivers: driverScores.slice(0, 4).map((d) => `${d.label} (${d.hits})`),
      limitations: limitations.slice(0, 6),
      sources: scope.receipts.slice(0, 8),
      meta: {
        recipe_id: 'R37',
        schema_version: '1.0',
        generated_at: new Date().toISOString(),
        latency_ms: Math.max(0, Date.now() - startedAt),
        upstream_cost_usd: scope.upstreamCostUsd,
        upstream_cost_cap_usd: CAP_USD,
        cache_hits: scope.cacheHits,
        sources_succeeded: scope.receipts.filter((r) => r.status === 'OK' || r.status === 'CACHED').length,
        sources_total: scope.receipts.length,
      },
    });

    return {
      output,
      upstreamCostUsd: scope.upstreamCostUsd,
      responseBytes: Buffer.byteLength(JSON.stringify(output), 'utf8'),
    };
  },
});
