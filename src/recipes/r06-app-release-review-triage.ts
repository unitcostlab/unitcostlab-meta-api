import { z } from 'zod';
import { createRecipeCallScope, RecipeUpstreamError } from '../core/monid-recipes.js';
import { safePublicFetch } from '../core/safe-http.js';
import { asArray, asRecord, defineRecipe, pickString, RecipeMetaSchema, RecipeSourceReceiptSchema, round2 } from './types.js';

const CAP = 0.005;
const MAX_BYTES = 4096;
const inputSchema = z.strictObject({
  app_id: z.string().trim().regex(/^[1-9][0-9]{0,19}$/)
    .describe('Numeric Apple App Store ID as a string, e.g. 570060128. Required even for a cross-store comparison.'),
  country: z.string().trim().toLowerCase().regex(/^[a-z]{2}$/).default('us')
    .describe('Two-letter ISO storefront country for both stores, e.g. us or gb. Defaults to us.'),
  google_play_id: z.string().trim().max(180).regex(/^[a-zA-Z][\w]*(?:\.[a-zA-Z][\w]*)+$/).optional()
    .describe('Optional matching Android package ID, e.g. com.duolingo. Omit for Apple only. Never inferred from an iOS ID.'),
});

const counts = z.object({
  reviews: z.number().int(), mean_stars: z.number().nullable(), low_stars: z.number().int(),
  crash_mentions: z.number().int(), billing_mentions: z.number().int(),
});
const store = z.object({
  id: z.string(), current_version: z.string().nullable(), previous_version: z.string().nullable(),
  current: counts, previous: counts, other_or_unknown: counts, rating_delta: z.number().nullable(),
  excluded: z.number().int(),
});
const outputSchema = z.object({
  verdict: z.enum(['INVESTIGATE_RELEASE', 'MONITOR', 'INSUFFICIENT_VERSION_SAMPLE']),
  summary: z.string(), country: z.string(),
  ios: store, android: store.nullable(),
  data_freshness: z.object({ apple_lookup_version: z.string().nullable(), app_store_version: z.string().nullable(),
    oldest_fetch: z.string().nullable(), sample: z.string() }),
  limitations: z.array(z.string()).max(12),
  sources: z.array(RecipeSourceReceiptSchema).max(7), meta: RecipeMetaSchema,
});

type Obj = Record<string, unknown>;
type Review = { version: string | null; rating: number; crash: boolean; billing: boolean };

// A bundle identifier is not evidence of an Android package. Check each store's own echoed keys.
function aligned(obj: Obj | null, id: string, country: string, android: boolean): boolean {
  if (!obj || obj.error || obj.success === false) return false;
  return [obj.product_id, obj.app_id, ...(android ? [obj.package_name] : [obj.trackId])]
    .every(v => v === undefined || String(v) === id) &&
    [obj.country, obj.gl].every(v => v === undefined || String(v).toLowerCase() === country) &&
    (obj.store === undefined || obj.store === 'apps');
}

function page(raw: unknown, id: string, country: string, android = false): Obj | null {
  const root = asRecord(raw);
  if (!root) return null;
  const body = asRecord(root.data) ?? root;
  for (const value of [root, body, root.search_parameters, body.search_parameters, body.product_info]) {
    if (value === undefined) continue;
    const obj = asRecord(value);
    if (!aligned(obj, id, country, android)) return null;
    if (obj?.page !== undefined && String(obj.page) !== '1') return null;
    if (android ? obj?.sort_by !== undefined && String(obj.sort_by) !== '2'
      : obj?.sort !== undefined && obj.sort !== 'mostrecent') return null;
  }
  return body;
}

function version(raw: unknown): string | null {
  if (typeof raw !== 'string' || raw.length > 64) return null;
  const text = raw.trim().replace(/^(?:version\s+|v)/i, '');
  return /^\d{1,9}(?:\.\d{1,9}){0,4}$/.test(text) ? text : null;
}

function historyVersion(entry: unknown) {
  const row = asRecord(entry);
  return version(row?.release_version) ?? version(row?.version);
}

function latest(product: Obj | null) {
  const history = asArray(product?.version_history);
  return version(product?.version) ?? version(product?.current_version) ??
    version(asRecord(product?.product_info)?.version) ?? historyVersion(history[0]);
}

async function appleVersion(fetcher: typeof safePublicFetch, id: string, country: string) {
  const url = new URL('https://itunes.apple.com/lookup');
  url.search = new URLSearchParams({ id, country, entity: 'software' }).toString();
  try {
    const res = await fetcher(url.href, { timeoutMs: 4000, maxBytes: 192 * 1024, maxRedirects: 0,
      headers: { Accept: 'application/json' } });
    if (!res.ok || res.status !== 200 || res.truncated || res.finalUrl !== url.href) return null;
    const reply = asRecord(JSON.parse(res.bodyText));
    const rows = asArray(reply?.results);
    const app = asRecord(rows[0]);
    if (rows.length !== 1 || (reply?.resultCount !== undefined && reply.resultCount !== 1) ||
      app?.wrapperType !== 'software' || String(app.trackId) !== id ||
      (typeof app.trackId === 'number' && !Number.isSafeInteger(app.trackId))) return null;
    return version(app.version);
  } catch {
    return null;
  }
}

function parseRows(payload: Obj | null, id: string, country: string, android: boolean) {
  const raw = asArray(payload?.reviews);
  const seen = new Map<string, Review | null>();
  for (const item of raw.slice(0, 25)) {
    const r = asRecord(item);
    if (!r || !aligned(r, id, country, android)) continue;
    const stars = r.rating;
    if (!(typeof stars === 'number' || typeof stars === 'string') || !/^[1-5]$/.test(String(stars))) continue;
    const rating = Number(stars);
    const v = version(r.reviewed_version ?? r.app_version ?? r.version);
    const text = [pickString(r, ['title']), pickString(r, ['text', 'snippet', 'body'])]
      .filter(Boolean).join(' ').slice(0, 2048).toLowerCase().replace(/\s+/g, ' ');
    if (!text) continue;
    const key = pickString(r, ['review_id', 'id']) ?? JSON.stringify([pickString(r, ['date', 'review_date']), v, text]);
    const complaint = rating <= 2;
    const crash = complaint && /\b(?:crash(?:es|ed|ing)?|freez(?:e|es|ing)|froze|hangs|force closes?)\b|闪退|崩溃|卡死/.test(text);
    const billing = complaint && /\b(?:billing|charged?|charges|overcharged|refunds?|subscription|paywall|payment)\b|扣费|退款|订阅|收费/.test(text);
    const prior = seen.get(key);
    if (prior === undefined) seen.set(key, { version: v, rating, crash, billing });
    else if (prior && (prior.version !== v || prior.rating !== rating || prior.crash !== crash || prior.billing !== billing))
      seen.set(key, null);
  }
  const rows = [...seen.values()].filter((row): row is Review => row !== null);
  return { rows, excluded: raw.length - rows.length };
}

// Monid inspect requires both a storefront and language for each DataForSEO app endpoint.
const storefrontNames = new Intl.DisplayNames(['en'], { type: 'region', fallback: 'none' });
function storefront(country: string) {
  const name = storefrontNames.of(country.toUpperCase());
  if (!name) throw new RecipeUpstreamError('Unknown App Store country.');
  return country === 'us' ? { location_code: 2840 } : { location_name: name };
}

function parseDataForSeoReviews(raw: unknown, id: string, country: string, android: boolean) {
  const root = asRecord(raw);
  if (!root || !aligned(root, id, country, android) || (root.search_parameters !== undefined && !aligned(asRecord(root.search_parameters), id, country, android))) {
    return { rows: [] as Review[], excluded: 0 };
  }
  const task0 = asRecord(asArray(root.tasks)[0]);
  if (task0) {
    if (typeof task0.status_code === 'number' && task0.status_code >= 40000) {
      return { rows: [] as Review[], excluded: 0 };
    }
    if (!aligned(task0, id, country, android)) {
      return { rows: [] as Review[], excluded: 0 };
    }
    if (task0.data !== undefined && !aligned(asRecord(task0.data), id, country, android)) {
      return { rows: [] as Review[], excluded: 0 };
    }
  }
  const res0 = asRecord(asArray(task0?.result)[0]);
  if (res0 && !aligned(res0, id, country, android)) {
    return { rows: [] as Review[], excluded: 0 };
  }
  const items = asArray(res0?.items ?? root.items ?? root.reviews ?? root.data ?? raw);
  const region = storefrontNames.of(country.toUpperCase())?.toLowerCase();
  const matchesStorefront = (record: Obj) =>
    (record.location_code === undefined || (country === 'us' && String(record.location_code) === '2840')) &&
    (record.location_name === undefined || String(record.location_name).trim().toLowerCase() === region);
  const echoesStorefront = (record: Obj) =>
    [record.country, record.gl, record.location_name, record.location_code].some(v => v !== undefined);
  const envelopes = [root, asRecord(root.search_parameters), task0, asRecord(task0?.data), res0]
    .filter((r): r is Obj => r !== null);
  if (!envelopes.every(matchesStorefront)) return { rows: [] as Review[], excluded: items.length };
  const confirmed = envelopes.some(echoesStorefront);
  const seen = new Map<string, Review | null>();
  for (const item of items.slice(0, 25)) {
    const r = asRecord(item);
    if (!r || !aligned(r, id, country, android) || !matchesStorefront(r) || (!confirmed && !echoesStorefront(r))) continue;
    const ratingObj = asRecord(r.rating);
    const stars = ratingObj?.value ?? r.rating ?? r.score;
    if (!(typeof stars === 'number' || typeof stars === 'string') || !/^[1-5]$/.test(String(stars))) continue;
    const rating = Number(stars);
    const v = version(r.version ?? r.app_version ?? r.reviewed_version);
    const text = [pickString(r, ['title']), pickString(r, ['review_text', 'text', 'snippet', 'body'])]
      .filter(Boolean).join(' ').slice(0, 2048).toLowerCase().replace(/\s+/g, ' ');
    if (!text) continue;
    const key = pickString(r, ['id', 'review_id']) ?? JSON.stringify([pickString(r, ['timestamp', 'date']), v, text]);
    const complaint = rating <= 2;
    const crash = complaint && /\b(?:crash(?:es|ed|ing)?|freez(?:e|es|ing)|froze|hangs|force closes?)\b|闪退|崩溃|卡死/.test(text);
    const billing = complaint && /\b(?:billing|charged?|charges|overcharged|refunds?|subscription|paywall|payment)\b|扣费|退款|订阅|收费/.test(text);
    const prior = seen.get(key);
    if (prior === undefined) seen.set(key, { version: v, rating, crash, billing });
    else if (prior && (prior.version !== v || prior.rating !== rating || prior.crash !== crash || prior.billing !== billing))
      seen.set(key, null);
  }
  const rows = [...seen.values()].filter((row): row is Review => row !== null);
  return { rows, excluded: items.length - rows.length };
}

function meanStars(rows: Review[]) {
  return rows.reduce((sum, r) => sum + r.rating, 0) / rows.length;
}

function summarize(rows: Review[]) {
  return {
    reviews: rows.length, mean_stars: rows.length ? round2(meanStars(rows)) : null,
    low_stars: rows.filter(r => r.rating <= 2).length,
    crash_mentions: rows.filter(r => r.crash).length,
    billing_mentions: rows.filter(r => r.billing).length,
  };
}

function compareVersions(a: string, b: string) {
  const left = a.split('.'), right = b.split('.');
  for (let i = 0; i < Math.max(left.length, right.length); i++) {
    const step = Number(left[i] ?? 0) - Number(right[i] ?? 0);
    if (step) return step;
  }
  return 0;
}

function report(id: string, sample: ReturnType<typeof parseRows>, current: string | null, product: Obj | null) {
  const history = asArray(product?.version_history).slice(0, 40).map(historyVersion);
  const older = (versions: (string | null)[]) => versions
    .filter((v): v is string => !!current && !!v && compareVersions(v, current) < 0)
    .sort(compareVersions).at(-1) ?? null;
  const previous = older(history) ?? older(sample.rows.map(r => r.version));
  const now = sample.rows.filter(r => r.version && r.version === current);
  const prior = sample.rows.filter(r => r.version && r.version === previous);
  const other = summarize(sample.rows.filter(r => !r.version || (r.version !== current && r.version !== previous)));
  return { id, current_version: current, previous_version: previous, current: summarize(now), previous: summarize(prior),
    other_or_unknown: other, rating_delta: now.length >= 3 && prior.length >= 3
      ? round2(meanStars(now) - meanStars(prior)) : null, excluded: sample.excluded };
}

export const r06 = defineRecipe({
  id: 'R06', slug: 'app-release-review-triage', mcpName: 'app_release_review_triage',
  shortLabel: 'R06 App Release Review Triage', title: 'Mobile App Release, Crash & Review Triage',
  domain: 'Mobile release quality', audience: 'Mobile QA, product and app store operations teams',
  matrixGroup: 'devops-software', creditsPerCall: 15, upstreamCostCapUsd: CAP,
  latencyTarget: '5–15s live', maxPayloadBytes: MAX_BYTES,
  tags: ['app-store', 'google-play', 'ios', 'android', 'crashes', 'billing', 'reviews', 'monid-recipe'],
  requiredIngredients: ['app_store_reviews'],
  optionalIngredients: ['app_store_product', 'google_play_product', 'google_play_reviews', 'dataforseo_app_store_reviews', 'dataforseo_google_play_reviews'],
  freeSources: ['Apple iTunes Lookup', 'Version-specific rating and complaint counts'],
  description: 'Compare recent Apple App Store reviews across releases and optionally check Google Play separately. Requires two live sources, normally Apple Lookup plus the review feed.',
  inputExample: { app_id: '570060128', country: 'us', google_play_id: 'com.duolingo' },
  inputSchema, outputSchema,
  discoverability: {
    slug: 'app-release-review-triage', mcpName: 'app_release_review_triage',
    useWhen: 'Use when App Store ratings drop after an iOS update or users report crashes and billing issues.',
    minimumInput: 'Supply numeric Apple app_id and optionally google_play_id for Android.',
    valueAndOutput: 'Checks Apple Lookup and recent reviews for version rating changes and low-star complaint counts by store.',
    scopeBoundary: 'Review samples only. No crash telemetry or causal diagnosis.',
    studioRouting: 'For local business reviews use local_storefront_reputation.',
    llmsRoutingTask: 'App Store release regression, crash and billing complaints by version with optional Google Play reviews',
    registryTitle: 'App Store Release & Google Play Review Triage | UnitCostLab',
    registryDescription: 'Compare version ratings, crashes and billing complaints across app stores ($0.15/call).',
  },
  async execute(runtime, input) {
    if (!runtime.recipeRunner) throw new RecipeUpstreamError('Live Monid app ingredients are unavailable.');
    const started = performance.now();
    const scope = createRecipeCallScope({ runner: runtime.recipeRunner, cache: runtime.recipeCache, maxUpstreamCostUsd: CAP });
    const { app_id: id, country, google_play_id: play } = input;
    const apple = { product_id: id, country };
    const androidParams = { product_id: play, store: 'apps', gl: country, hl: 'en' };
    const [reviews, product, lookup, playProduct, playReviews] = await Promise.all([
      scope.callMonid('app_store_reviews', { ...apple, page: 1, sort: 'mostrecent' }, { required: false }),
      scope.callMonid('app_store_product', apple),
      appleVersion(runtime.recipePublicFetcher ?? safePublicFetch, id, country),
      play && scope.callMonid('google_play_product', androidParams),
      play && scope.callMonid('google_play_reviews', { ...androidParams, sort_by: 2, num: 25 }),
    ]);
    const appleDetail = page(product?.value, id, country);
    const app = appleDetail?.id === undefined || String(appleDetail.id) === id ? appleDetail : null;
    const listed = latest(app);
    let sample = parseRows(page(reviews?.value, id, country), id, country, false);
    const unusable = new Set<string>();
    if (!sample.rows.some(r => r.version)) {
      if (reviews) unusable.add('litescrape:/app-store/reviews');
      const dfsApple = await scope.callMonid('dataforseo_app_store_reviews', {
        app_id: id,
        ...storefront(country),
        language_code: 'en',
        depth: 25,
        sort_by: 'most_recent',
      });
      if (dfsApple) {
        const altSample = parseDataForSeoReviews(dfsApple.value, id, country, false);
        if (altSample.rows.some(r => r.version)) sample = altSample;
      }
    }
    if (!sample.rows.some(r => r.version) || !(lookup || listed))
      throw new RecipeUpstreamError('Missing aligned live App Store version or versioned reviews for the confirmed storefront.');
    const limitations = [
      'One page per store. Crash and billing counts are keyword mentions in 1–2 star reviews, not incident rates.',
      'Baseline is the closest lower version in history or the sample. Deltas need three reviews per version.',
    ];
    scope.recordSource({ source: 'Apple iTunes Lookup', kind: 'official_live', cost_usd: 0,
      status: lookup ? 'OK' : 'UNAVAILABLE', fetched_at: new Date().toISOString() });
    if (!lookup) limitations.push('Apple Lookup could not verify the app. Using the App Store version only.');
    if (!listed) limitations.push('App Store product version unavailable or mismatched. Using Apple Lookup only.');
    if (lookup && listed && lookup !== listed) limitations.push('Store versions disagree. Apple Lookup takes precedence.');
    const ios = report(id, sample, lookup ?? listed, app);
    if (ios.rating_delta === null) limitations.push('Insufficient matched iOS reviews for a release delta.');
    if (product && !listed) unusable.add('litescrape:/app-store/product');
    let android = null;
    if (play) {
      const detail = page(playProduct && playProduct.value, play, country, true);
      let feedback = parseRows(page(playReviews && playReviews.value, play, country, true), play, country, true);
      if (!feedback.rows.length) {
        if (playReviews) unusable.add('litescrape:/google-play/reviews');
        const dfsPlay = await scope.callMonid('dataforseo_google_play_reviews', {
          app_id: play,
          ...storefront(country),
          language_code: 'en',
          depth: 25,
          sort_by: 'newest',
        });
        if (dfsPlay) {
          feedback = parseDataForSeoReviews(dfsPlay.value, play, country, true);
          if (!feedback.rows.length) unusable.add('dataforseo:/google-play/app-reviews');
        }
      }
      if (playProduct && !detail) unusable.add('litescrape:/google-play/product');
      if (feedback.rows.length) android = report(play, feedback, latest(detail), detail);
      if (!android) limitations.push('Google Play reviews unavailable or mismatched. Android excluded.');
      else {
        limitations.push('Android package pairing is caller-supplied. Google Play counts stay separate.');
        if (!android.current_version) limitations.push('Google Play version unavailable. Android feedback is unassigned.');
      }
    } else limitations.push('Apple only. Supply google_play_id to include Android.');
    const stores = [ios, ...(android ? [android] : [])];
    const alert = stores.some(s => (s.rating_delta !== null && s.rating_delta <= -0.5) ||
      s.current.crash_mentions >= 2 || s.current.billing_mentions >= 2);
    const verdict = alert ? 'INVESTIGATE_RELEASE' : stores.some(s => s.rating_delta !== null)
      ? 'MONITOR' : 'INSUFFICIENT_VERSION_SAMPLE';
    const sources = scope.receipts.map(r => {
      if (unusable.has(r.source)) return { ...r, status: 'UNAVAILABLE' as const, note: 'No matching app evidence.' };
      return r.note ? { ...r, note: 'Ingredient unavailable.' } : r;
    });
    const ok = sources.filter(r => r.status === 'OK' || r.status === 'CACHED');
    const output = outputSchema.parse({
      verdict, summary: 'iOS ' + ios.current_version + ' has ' + ios.current.reviews + ' recent reviews, ' +
        ios.current.low_stars + ' with 1–2 stars. ' + (alert ? 'Check release telemetry and billing logs.' : 'Monitor further feedback.'),
      country, ios, android, limitations, sources,
      data_freshness: { apple_lookup_version: lookup, app_store_version: listed,
        oldest_fetch: ok.map(r => r.fetched_at).filter(Boolean).sort()[0] ?? null, sample: 'NEWEST_25_PER_STORE' },
      meta: { recipe_id: 'R06', schema_version: '1.0', generated_at: new Date().toISOString(),
        latency_ms: Math.max(1, Math.round(performance.now() - started)), upstream_cost_usd: scope.upstreamCostUsd,
        upstream_cost_cap_usd: CAP, cache_hits: scope.cacheHits, sources_succeeded: ok.length, sources_total: sources.length },
    });
    const responseBytes = Buffer.byteLength(JSON.stringify(output));
    if (responseBytes > MAX_BYTES) throw new RecipeUpstreamError('App evidence report exceeded its size limit.');
    return { output, responseBytes, upstreamCostUsd: scope.upstreamCostUsd };
  },
});
