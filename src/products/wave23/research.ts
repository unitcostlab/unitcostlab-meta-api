import { z } from 'zod';
import { boundedArray } from '../../core/bounded-array.js';
import type { ReadPage } from '../../core/monid-data.js';
import { publicRecord } from '../wave1/public-json.js';
import { defineProduct, UnavailableError } from '../define.js';
import { key, text, fitsResponse, mentions, money, rowIndices, unique } from './shared.js';
import { evaluateRollout, lowStarRange, rolloutInput, rolloutOutput } from './app-rollout.js';

const Store = z.object({
  platform: z.enum(['ios', 'android']), country: z.string().regex(/^[A-Z]{2}$/),
  version: key, release_id: key.optional(), features: z.array(key).max(100).optional(),
  reviews: boundedArray(z.object({
    id: key, version: key, rating: z.number().int().min(1).max(5), body: text,
    device: key.optional(), resolved: z.boolean().optional(),
  }).strict(), 250),
}).strict();
const ios = { platform: 'ios', version: '3.2', country: 'US', release_id: 'R7', features: ['sync', 'offline'],
  reviews: [5, 4, 3, 1, 5].map((rating, i) => ({ id: 'us-' + i, version: '3.2', rating, body: rating < 3 ? 'Sync crash' : 'Works' })) };
const jp = { ...ios, country: 'JP', reviews: ios.reviews.map((r, i) => ({ ...r, id: 'jp-' + i, rating: i < 3 ? 2 : 5, body: 'Sync' })) };
const android = { ...ios, platform: 'android', features: ['sync'], version: '7.1',
  reviews: ios.reviews.map((r, i) => ({ ...r, id: 'and-' + i, version: '7.1', device: 'Tablet', body: 'Export failed', resolved: i === 0 })) };
const sample = { app_id: 'design-notes', stores: [ios, jp], min_reviews: 5 };

function rowMask<T>(rows: T[], include: (row: T) => boolean) {
  const bytes = Buffer.alloc(Math.ceil(rows.length / 8));
  rows.forEach((row, i) => {
    if (include(row)) bytes[i >> 3] = bytes[i >> 3]! | (1 << (i % 8));
  });
  return bytes.toString('base64');
}

export const iosLookup = z.object({ resultCount: z.literal(1).optional(), results: z.array(z.object({
  trackId: z.number().int().safe().positive(), version: key, wrapperType: z.literal('software'),
})).length(1) });

async function currentIosVersion(id: string, country: string, load: typeof publicRecord) {
  const url = new URL('https://itunes.apple.com/lookup');
  url.search = new URLSearchParams({ id, country, entity: 'software' }).toString();
  const record = await load(url.href);
  const app = iosLookup.safeParse(record.data).data?.results[0];
  if (record.status !== 'FOUND' || !app || String(app.trackId) !== id) {
    throw new UnavailableError('Cannot verify the requested app and version in this storefront.');
  }
  return app.version;
}

const liveStorefronts = z.array(z.string().regex(/^[A-Z]{2}$/)).min(1).max(2)
  .refine(items => new Set(items).size === items.length, 'Choose distinct storefronts.');
const reviewFeed = z.object({ feed: z.object({
  id: z.object({ label: z.string().max(256) }),
  entry: boundedArray(z.unknown(), 51, 1),
}) });
const liveEntry = z.object({
  id: z.object({ label: key }),
  'im:version': z.object({ label: key }),
  'im:rating': z.object({ label: z.string().regex(/^[1-5]$/) }),
  updated: z.object({ label: z.string().datetime({ offset: true }) }),
  content: z.object({ label: z.string().trim().min(1).max(10_000) }),
});
const storePage = z.object({
  search_parameters: z.object({ product_id: z.string(), country: z.string(), sort: z.literal('mostrecent'), page: z.literal(1) }),
  reviews: boundedArray(z.object({
    id: key, rating: z.number().int().min(1).max(5), text: z.string().trim().min(1).max(10_000),
    reviewed_version: key, review_date: z.string().min(1).max(64),
  }), 50, 1),
});
const feedEvidence = z.object({
  source: z.enum(['APPLE_LOOKUP_RSS', 'APPLE_LOOKUP_MONID']), checked_at: z.string().datetime(),
  sample: z.literal('FIRST_PAGE_MOST_RECENT'), counts_by_store: z.array(z.object({
    country: key, received: z.number().int(), earliest_update: z.string(), latest_update: z.string(),
    version_counts: z.array(z.object({ version: key, reviews: z.number().int() })),
    other_versions: z.number().int(),
  })), coverage: z.string(),
});

const reviewDay = z.string().date();
const reviewTime = z.string().datetime({ offset: true });
function reportedDate(s: string) {
  // A calendar date has no timezone. Keep it a date on hosts in any timezone.
  const parts = /^([A-Z][a-z]{2}) (\d{1,2}), (\d{4})$/.exec(s);
  if (parts) {
    const month = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ').indexOf(parts[1]!) + 1;
    s = [parts[3], String(month).padStart(2, '0'), parts[2]!.padStart(2, '0')].join('-');
  }
  if (reviewDay.safeParse(s).success && s <= new Date().toISOString().slice(0, 10)) return s;
  if (reviewTime.safeParse(s).success && Date.parse(s) <= Date.now()) return new Date(s).toISOString();
  throw new UnavailableError('Invalid App Store review dates.');
}

function feedStats(country: string, updates: string[], reviews: { version: string }[]) {
  const counts = new Map<string, number>();
  for (const { version } of reviews) {
    if (!/^\d[\d.]{0,31}$/.test(version)) throw new UnavailableError('Missing iOS version label.');
    counts.set(version, (counts.get(version) ?? 0) + 1);
  }
  const ranked = [...counts].sort((a, b) => b[1] - a[1]);
  updates.sort();
  return { country, received: reviews.length, earliest_update: updates[0]!, latest_update: updates.at(-1)!,
    version_counts: ranked.slice(0, 3).map(([version, reviews]) => ({ version, reviews })),
    other_versions: ranked.slice(3).reduce((sum, [, n]) => sum + n, 0) };
}

// Keep review prose inside this request. Only counts, dates, versions and
// the caller's own matched keywords can leave the service.
async function storefront(id: string, country: string, load: typeof publicRecord, viaMonid: boolean, read?: ReadPage) {
  if (viaMonid) {
    if (!read) throw new UnavailableError('No configured app review source.');
    // Avoid paid work when the requested Apple ID cannot be verified.
    const version = await currentIosVersion(id, country, load);
    const region = country.toLowerCase();
    const sample = storePage.safeParse(await read('ios', { product_id: id, country: region, sort: 'mostrecent', page: 1 })).data;
    if (!sample || sample.search_parameters.product_id !== id || sample.search_parameters.country !== region)
      throw new UnavailableError('Unverified App Store review sample.');
    const updates = sample.reviews.map(r => reportedDate(r.review_date));
    const reviews = sample.reviews.map(r => ({
      id: r.id, version: r.reviewed_version.replace(/^Version\s+/i, ''), rating: r.rating, body: r.text,
    }));
    return { store: { platform: 'ios' as const, country, version, reviews }, dates: feedStats(country, updates, reviews) };
  }
  const feedUrl = 'https://itunes.apple.com/' + country.toLowerCase() +
    '/rss/customerreviews/page=1/id=' + id + '/sortby=mostrecent/json';
  const [version, response] = await Promise.all([currentIosVersion(id, country, load), load(feedUrl)]);
  const feed = reviewFeed.safeParse(response.data).data?.feed;
  if (response.status !== 'FOUND' || !feed || feed.id.label !== feedUrl) {
    throw new UnavailableError('Apple review feed or app identity could not be verified.');
  }
  const updates: string[] = [];
  const reviews = feed.entry.flatMap((raw, i) => {
    if (!i && raw && typeof raw === 'object' && 'im:name' in raw && !('im:rating' in raw)) return [];
    const row = liveEntry.safeParse(raw).data;
    if (!row)
      throw new UnavailableError('Invalid review record from Apple.');
    updates.push(reportedDate(row.updated.label));
    return [{ id: row.id.label, version: row['im:version'].label, rating: Number(row['im:rating'].label), body: row.content.label }];
  });
  if (!reviews.length || reviews.length > 50) throw new UnavailableError('No usable Apple review page.');
  return {
    store: { platform: 'ios' as const, country, version, reviews },
    dates: feedStats(country, updates, reviews),
  };
}

export const apps = defineProduct({
  index: 26, slug: 'app-market-review-triage', title: 'App release review triage by region and platform',
  shortLabel: '#26 App Reviews', domain: 'Mobile releases', audience: 'Mobile QA and app store teams',
  matrixGroup: 'devops-software', creditsPerCall: 5, tags: ['app-store', 'android', 'reviews'],
  openWorldHint: true, dataSource: { name: 'ios', pages: 2 },
  description: 'Fetch a recent Apple review sample by app ID and country, or triage supplied iOS and Android reviews by version. Check rollout telemetry separately.',
  inputSchema: z.object({
    app_id: key, stores: boundedArray(Store, 2).default([]), min_reviews: z.number().int().min(5).max(250).default(15),
    review_feed: z.enum(['apple', 'monid']).optional().describe('For live_ios_reviews only. Apple RSS by default. Explicit monid uses the configured connector for reviews and Apple Lookup for versions. No silent fallback.'),
    live_ios_reviews: liveStorefronts.optional().describe('Fetch Apple Lookup and the newest RSS page for one or two ISO country codes such as ["US"]. Numeric app_id. Omit stores, rollout and verify_ios_versions.'),
    rollout: rolloutInput.optional().describe('Instead of stores, check two territories on one iOS release. Use exports and window end within 24h.'),
    keywords: z.array(key).max(25).default([]),
    verify_ios_versions: z.boolean().default(false).describe('Send only numeric Apple app ID and country to Apple Lookup for each iOS storefront.'),
  }).strict().refine(s => s.live_ios_reviews
    ? !s.stores.length && !s.rollout && !s.verify_ios_versions && s.keywords.length <= 5 &&
      s.keywords.every(k => k.length <= 40) && /^[1-9]\d{4,14}$/.test(s.app_id)
    : s.review_feed ? false : s.rollout ? !s.stores.length && !s.keywords.length && !s.verify_ios_versions && /^[1-9]\d{4,14}$/.test(s.app_id) :
    !!s.stores.length, 'Use stores, an offline rollout, or live_ios_reviews with a numeric Apple ID and up to five short keywords.')
    .refine(({ stores: [a, b] }) => !b || b.platform !== a!.platform || b.country !== a!.country, 'Duplicate storefront')
    .refine(s => !s.verify_ios_versions || (/^[1-9]\d{4,14}$/.test(s.app_id) && s.stores.some(r => r.platform === 'ios')),
      'Apple verification needs a numeric Apple app ID and an iOS storefront.'),
  outputSchema: z.object({
    decision: z.object({
      action: z.enum(['REFRESH_REVIEWS', 'ALIGN_RELEASES', 'COLLECT_REVIEWS', 'INVESTIGATE_STORE', 'CHECK_FEATURES', 'TRIAGE_COMPLAINTS', 'MONITOR',
        'PAUSE_ROLLOUT', 'HOLD_FOR_EVIDENCE', 'MITIGATE_RELEASE', 'KEEP_PAUSED', 'REVIEW_RESUME', 'CONTINUE_PHASED_RELEASE']),
      store: z.string().nullable().describe('Store investigations use separated review intervals. Rollout pauses use the independent session guardrail.'),
    }),
    rollout: rolloutOutput.optional(),
    acquisition: feedEvidence.optional(),
    compact: z.object({
      keyword_counts: z.array(rowIndices), unresolved: z.array(z.string()), missing_features: z.array(z.string().nullable()), decode: z.string(),
    }).optional(),
    app_id: key, comparison: z.string(), higher_low_star_share: z.string().nullable(), gap_pp: z.number().nullable(),
    stores: z.array(z.object({
      store: z.string(), version: key, same_version: z.number(), low_star_pct: z.number().nullable(),
      current_ios_version: key.optional(), low_star_count: z.number().int().optional(), conflicting_ids: z.number().int().describe('Conflicting edits or IDs shared by storefronts on the same platform.'), reviews_needed: z.number().int(),
      low_star_interval_pct: z.tuple([z.number(), z.number()]).nullable().describe('Approximate 95% Wilson interval for observed low-star share.'),
      missing_features: z.array(key).nullable(), complaints: z.array(z.object({ keyword: key, count: z.number(), devices: z.array(key) })),
    })),
  }),
  inputExample: sample,
  catalogExample: { app_id: sample.app_id, stores: [{
    platform: ios.platform, country: ios.country, version: ios.version, reviews: ios.reviews.slice(0, 1),
  }] },
  scenarios: [
    { id: 'C02', title: 'Prioritize a same-version regional regression', summary: 'Compare US and Japan reviews on one iOS build.', payload: sample },
    { id: 'B031', title: 'Compare feature parity across mobile releases', summary: 'Use the release manifest to align different iOS and Android version numbers.', payload: { ...sample, stores: [ios, android] } },
    { id: 'B032', title: 'Check store keywords against negative reviews', summary: 'Find unresolved sync complaints in current US reviews.', payload: { ...sample, stores: [ios], keywords: ['sync', 'offline'] } },
    { id: 'B089', title: 'Locate Android review pain by device', summary: 'Exclude resolved export issues before listing device classes.', payload: { ...sample, stores: [android], keywords: ['export'] } },
  ],
  async run({ app_id, stores, min_reviews, keywords, verify_ios_versions, rollout, live_ios_reviews, review_feed }, runtime, read) {
    if (rollout) return evaluateRollout(app_id, rollout, min_reviews);
    const pages = live_ios_reviews && await Promise.all(live_ios_reviews.map(country =>
      storefront(app_id, country, url => publicRecord(url, runtime.iosVersionFetcher), review_feed === 'monid', read)));
    if (pages) stores = pages.map(page => page.store);
    const [a, b] = stores;
    const versions = pages ? stores.map(s => s.version) : verify_ios_versions ? await Promise.all(stores.map(s =>
      s.platform === 'ios' ? currentIosVersion(app_id, s.country, url => publicRecord(url, runtime.iosVersionFetcher)) : undefined)) : [];
    const stale = versions.some((version, i) => version !== undefined && stores[i]!.version !== version);
    const aligned = !stale && b && (pages || (!!b.release_id && b.release_id === a!.release_id)) &&
      (b.platform === a!.platform ? b.version === a!.version : b.country === a!.country);
    const ranges: ReturnType<typeof lowStarRange>[] = [];
    const unresolved: Set<z.infer<typeof Store>['reviews'][number]>[] = [];
    // One review mirrored across countries cannot vote in either regional
    // sample. Apple and Android review IDs use separate namespaces.
    const mirrored = new Set<string>();
    if (a && b && a.platform === b.platform) {
      const ids = new Set(a.reviews.map(r => r.id));
      for (const r of b.reviews) if (ids.has(r.id)) mirrored.add(r.id);
    }
    const results = stores.map((s, i) => {
      const byId = new Map<string, typeof s.reviews[number]>();
      const old = new Set(s.reviews.filter(r => r.version !== s.version).map(r => r.id));
      const conflicts = new Set<string>();
      for (const r of s.reviews) {
        if (r.version !== s.version || conflicts.has(r.id)) continue;
        if (mirrored.has(r.id) || old.has(r.id)) {
          conflicts.add(r.id);
          continue;
        }
        const previous = byId.get(r.id);
        if (previous && (previous.rating !== r.rating || previous.body !== r.body ||
            previous.device !== r.device || !!previous.resolved !== !!r.resolved)) {
          conflicts.add(r.id);
          byId.delete(r.id);
        } else byId.set(r.id, r);
      }
      const rows = [...byId.values()];
      const low = rows.filter(r => r.rating <= 2);
      unresolved.push(new Set(low.filter(r => !r.resolved)));
      const range = lowStarRange(low.length, rows.length);
      ranges.push(range);
      const other = stores[1 - i];
      return {
        store: s.platform + '-' + s.country, version: s.version, same_version: rows.length,
        ...(versions[i] && { current_ios_version: versions[i] }), ...(pages && { low_star_count: low.length }),
        conflicting_ids: conflicts.size, reviews_needed: Math.max(min_reviews - rows.length, 0),
        low_star_interval_pct: range && range.map(p => money(p * 100)),
        low_star_pct: rows.length ? money(100 * low.length / rows.length) : null,
        missing_features: aligned && other?.features && s.features ? other.features.filter(f => !s.features!.includes(f)) : null,
        complaints: unique(keywords).map(keyword => {
          const hits = low.filter(r => !r.resolved && mentions(r.body, keyword));
          return { keyword, count: hits.length, devices: unique(hits.flatMap(r => r.device ? [r.device] : [])) };
        }),
      };
    });
    const thin = results.some(r => r.same_version < min_reviews);
    const thinUnmarkedSample = thin && b?.platform === a!.platform && b.version === a!.version && !a!.release_id && !b.release_id;
    const comparison = stale ? 'STALE_VERSION' : !b ? 'SINGLE_STORE' :
      !aligned && !thinUnmarkedSample ? 'UNALIGNED_RELEASE' :
      thin ? 'INSUFFICIENT_REVIEWS' : 'COMPARABLE';
    const delta = comparison === 'COMPARABLE' ? money(results[1]!.low_star_pct! - results[0]!.low_star_pct!) : null;
    const higher_low_star_share = delta ? results[delta > 0 ? 1 : 0]!.store : null;
    const [left, right] = ranges;
    const priority = higher_low_star_share && left && right && (left[1] < right[0] || right[1] < left[0])
      ? higher_low_star_share : null;
    const action = stale ? 'REFRESH_REVIEWS' : comparison === 'UNALIGNED_RELEASE' ? 'ALIGN_RELEASES'
      : results.some(r => r.reviews_needed) ? 'COLLECT_REVIEWS' : priority ? 'INVESTIGATE_STORE'
      : results.some(r => r.missing_features?.length) ? 'CHECK_FEATURES'
      : results.some(r => r.complaints.some(c => c.count)) ? 'TRIAGE_COMPLAINTS' : 'MONITOR';
    const summary = { app_id, stores: results, comparison, gap_pp: delta, higher_low_star_share,
      ...(pages && { acquisition: { source: review_feed === 'monid' ? 'APPLE_LOOKUP_MONID' : 'APPLE_LOOKUP_RSS', checked_at: new Date().toISOString(),
        sample: 'FIRST_PAGE_MOST_RECENT', counts_by_store: pages.map(page => page.dates),
        coverage: 'Public iOS version labels only. One recent page per market, not all users or proof of a common binary.' } }),
      decision: { action, store: priority } };
    if (fitsResponse(summary)) return summary;
    const compact = {
      keyword_counts: results.map(r => r.complaints.map(c => c.count)),
      unresolved: pages ? [] : stores.map((s, i) => rowMask(s.reviews, r => unresolved[i]!.has(r))),
      missing_features: results.map((r, i) => r.missing_features === null ? null :
        rowMask(stores[1 - i]!.features!, f => r.missing_features!.includes(f))),
      decode: pages ? 'Store order. Counts follow distinct keywords. Public review rows omitted.' : 'Store order. Counts follow distinct keywords. Base64 masks, bit i%8 of byte floor(i/8) selects input row i. Unresolved low reviews include device fields. Feature bits index the other store.',
    };
    const reduced = { ...summary, stores: results.map(r => ({ ...r, complaints: [], missing_features: null })), compact };
    if (!fitsResponse(reduced)) throw new UnavailableError('Store identifiers exceed the report budget. Use shorter opaque IDs.');
    return reduced;
  },
});
