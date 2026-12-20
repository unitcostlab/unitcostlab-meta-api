import { z } from 'zod';
import semver from 'semver';
import { normalizePublicDomain } from '../../core/safe-http.js';
import { canonicalizeComparisonUrl } from '../../core/text-extract.js';
import { publicRecord } from '../wave1/public-json.js';
import { registryFetcherFor } from '../../tools/oss-package-health-audit/registry.js';
import { OssPackageQuerySchema } from '../../tools/oss-package-health-audit/schema.js';
import { defineProduct, UnavailableError } from '../define.js';
import { key, text, fitsResponse, mentions, money, normalize, rowIndices, unique } from './shared.js';

const Store = z.object({
  platform: z.enum(['ios', 'android']), country: z.string().regex(/^[A-Z]{2}$/),
  version: key, release_id: key.optional(), features: z.array(key).max(100).optional(),
  reviews: z.array(z.object({
    id: key, version: key, rating: z.number().int().min(1).max(5), body: text,
    device: key.optional(), resolved: z.boolean().optional(),
  }).strict()).max(250),
}).strict();
const ios = { platform: 'ios', version: '3.2', country: 'US', release_id: 'R7', features: ['sync', 'offline'],
  reviews: [5, 4, 3, 1, 5].map((rating, i) => ({ id: 'us-' + i, version: '3.2', rating, body: rating < 3 ? 'Sync crash' : 'Works' })) };
const jp = { ...ios, country: 'JP', reviews: ios.reviews.map((r, i) => ({ ...r, id: 'jp-' + i, rating: i < 3 ? 2 : 5, body: 'Sync' })) };
const android = { ...ios, platform: 'android', features: ['sync'], version: '7.1',
  reviews: ios.reviews.map((r, i) => ({ ...r, id: 'and-' + i, version: '7.1', device: 'Tablet', body: 'Export failed', resolved: i === 0 })) };
const sample = { app_id: 'design-notes', stores: [ios, jp], min_reviews: 5 };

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

// Wilson score intervals help distinguish a raw ranking from a signal
// worth acting on. Selected store reviews are not a random user sample.
function lowStarRange(low: number, n: number) {
  if (!n) return null;
  const z = 1.96, p = low / n;
  const center = (p + z * z / (2 * n)) / (1 + z * z / n);
  const radius = z * Math.sqrt((p * (1 - p) + z * z / (4 * n)) / n) / (1 + z * z / n);
  return [Math.max(0, center - radius), Math.min(1, center + radius)] as const;
}

export const apps = defineProduct({
  index: 26, slug: 'app-market-review-triage', title: 'App release review triage by region and platform',
  shortLabel: '#26 App Reviews', domain: 'Mobile releases', audience: 'Mobile QA and app store teams',
  matrixGroup: 'devops-software', creditsPerCall: 5, tags: ['app-store', 'android', 'reviews'],
  openWorldHint: true,
  description: 'Triage release-specific reviews, device complaints and missing features. Optionally verify iOS storefront versions with Apple. Read decision.action to separate observed differences from regions worth investigating.',
  inputSchema: z.object({
    app_id: key, stores: z.array(Store).min(1).max(2), min_reviews: z.number().int().min(5).max(250).default(15),
    keywords: z.array(key).max(25).default([]),
    verify_ios_versions: z.boolean().default(false).describe('Send only numeric Apple app ID and country to Apple Lookup for each iOS storefront.'),
  }).strict().refine(({ stores: [a, b] }) => !b || b.platform !== a!.platform || b.country !== a!.country, 'Duplicate storefront')
    .refine(s => !s.verify_ios_versions || (/^[1-9]\d{4,14}$/.test(s.app_id) && s.stores.some(r => r.platform === 'ios')),
      'Apple verification needs a numeric Apple app ID and an iOS storefront.'),
  outputSchema: z.object({
    decision: z.object({
      action: z.enum(['REFRESH_REVIEWS', 'ALIGN_RELEASES', 'COLLECT_REVIEWS', 'INVESTIGATE_STORE', 'CHECK_FEATURES', 'TRIAGE_COMPLAINTS', 'MONITOR']),
      store: z.string().nullable().describe('Only prioritize a region if the two 95% Wilson intervals do not overlap. Review samples can be biased.'),
    }),
    app_id: key, comparison: z.string(), higher_low_star_share: z.string().nullable(), gap_pp: z.number().nullable(),
    stores: z.array(z.object({
      store: z.string(), version: key, same_version: z.number(), low_star_pct: z.number().nullable(),
      current_ios_version: key.optional(), conflicting_ids: z.number().int().describe('Conflicting edits or IDs shared by storefronts on the same platform.'), reviews_needed: z.number().int(),
      low_star_interval_pct: z.tuple([z.number(), z.number()]).nullable().describe('Approximate 95% Wilson interval for observed low-star share.'),
      missing_features: z.array(key).nullable(), complaints: z.array(z.object({ keyword: key, count: z.number(), devices: z.array(key) })),
    })),
  }),
  inputExample: sample,
  scenarios: [
    { id: 'C02', title: 'Prioritize a same-version regional regression', summary: 'Compare US and Japan reviews on one iOS build.', payload: sample },
    { id: 'B031', title: 'Compare feature parity across mobile releases', summary: 'Use the release manifest to align different iOS and Android version numbers.', payload: { ...sample, stores: [ios, android] } },
    { id: 'B032', title: 'Check store keywords against negative reviews', summary: 'Find unresolved sync complaints in current US reviews.', payload: { ...sample, stores: [ios], keywords: ['sync', 'offline'] } },
    { id: 'B089', title: 'Locate Android review pain by device', summary: 'Exclude resolved export issues before listing device classes.', payload: { ...sample, stores: [android], keywords: ['export'] } },
  ],
  async run({ app_id, stores, min_reviews, keywords, verify_ios_versions }, runtime) {
    const [a, b] = stores;
    const versions = verify_ios_versions ? await Promise.all(stores.map(s =>
      s.platform === 'ios' ? currentIosVersion(app_id, s.country, url => publicRecord(url, runtime.iosVersionFetcher)) : undefined)) : [];
    const stale = versions.some((version, i) => version !== undefined && stores[i]!.version !== version);
    const aligned = !stale && b && (b.platform === a!.platform ? b.version === a!.version && b.release_id === a!.release_id :
      b.country === a!.country && !!b.release_id && b.release_id === a!.release_id);
    const ranges: ReturnType<typeof lowStarRange>[] = [];
    // One review mirrored across countries cannot vote in either regional
    // sample. Apple and Android review IDs use separate namespaces.
    const mirrored = new Set<string>();
    if (a && b && a.platform === b.platform) {
      const ids = new Set(a.reviews.filter(r => r.version === a.version).map(r => r.id));
      for (const r of b.reviews) if (r.version === b.version && ids.has(r.id)) mirrored.add(r.id);
    }
    const results = stores.map((s, i) => {
      const byId = new Map<string, typeof s.reviews[number]>();
      const conflicts = new Set(mirrored);
      for (const r of s.reviews) {
        if (r.version !== s.version || conflicts.has(r.id)) continue;
        const previous = byId.get(r.id);
        if (previous && (previous.rating !== r.rating || previous.body !== r.body ||
            previous.device !== r.device || !!previous.resolved !== !!r.resolved)) {
          conflicts.add(r.id);
          byId.delete(r.id);
        } else byId.set(r.id, r);
      }
      const rows = [...byId.values()];
      const low = rows.filter(r => r.rating <= 2);
      const range = lowStarRange(low.length, rows.length);
      ranges.push(range);
      const other = stores[1 - i];
      return {
        store: s.platform + '-' + s.country, version: s.version, same_version: rows.length,
        ...(versions[i] && { current_ios_version: versions[i] }),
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
    const comparison = stale ? 'STALE_VERSION' : !b ? 'SINGLE_STORE' : !aligned ? 'UNALIGNED_RELEASE' :
      results.some(r => r.same_version < min_reviews) ? 'INSUFFICIENT_REVIEWS' : 'COMPARABLE';
    const delta = comparison === 'COMPARABLE' ? money(results[1]!.low_star_pct! - results[0]!.low_star_pct!) : null;
    const higher_low_star_share = delta ? results[delta > 0 ? 1 : 0]!.store : null;
    const [left, right] = ranges;
    const priority = higher_low_star_share && left && right && (left[1] < right[0] || right[1] < left[0])
      ? higher_low_star_share : null;
    const action = stale ? 'REFRESH_REVIEWS' : b && !aligned ? 'ALIGN_RELEASES'
      : results.some(r => r.reviews_needed) ? 'COLLECT_REVIEWS' : priority ? 'INVESTIGATE_STORE'
      : results.some(r => r.missing_features?.length) ? 'CHECK_FEATURES'
      : results.some(r => r.complaints.some(c => c.count)) ? 'TRIAGE_COMPLAINTS' : 'MONITOR';
    return { app_id, stores: results, comparison, gap_pp: delta, higher_low_star_share,
      decision: { action, store: priority } };
  },
});

const Resource = z.object({
  id: key, title: text, version: key.optional(), language: key, compatible_with: z.array(key).max(25).optional(),
  covers_request: z.boolean(), original_id: key.optional(),
}).strict();
const help = { request: 'install offline', aliases: ['air gap setup'], language: 'en', version: 'v3',
  author_ids: ['a', 'b', 'a'], first_pass: [], second_pass: [{ id: 't1', title: 'Air gap setup', language: 'en', version: 'v3', covers_request: true }] };
const exclusion = z.enum(['REPOST', 'CONTENT', 'LANGUAGE', 'VERSION', 'MODEL', 'TOPIC']);
const webEvidence = z.object({
  source: z.enum(['TINYFISH_WEB', 'CONFIGURED_WEB']), queries: z.array(z.string()), unique_pages: z.number().int(),
  shared_pages: z.number().int(), candidate_hosts: z.array(z.string()).max(3),
  candidate_pages: z.array(z.object({
    url: z.string().url().max(320), query_indexes: z.array(z.number().int().min(0).max(1)).min(1).max(2),
  })).max(3).describe('Unverified public links for manual review. Query indexes start at zero. Shared pages come first.'),
}).describe('Discovery only. A search result cannot establish language, compatibility or coverage.');

// Preserve the observed path and host. The canonical key is for deduplication
// only. Never follow result URLs or return arbitrary query parameters.
function reviewLink(raw: string, tracking: string[]) {
  const url = new URL(raw);
  url.hash = '';
  for (const key of tracking) url.searchParams.delete(key);
  const video = /^(?:www\.|m\.)?youtube\.com$/.test(url.hostname) &&
    url.pathname === '/watch' && /^\?v=[\w-]{11}$/.test(url.search);
  if (url.protocol !== 'https:' || url.search && !video ||
      /@|%40/i.test(url.pathname) || url.href.length > 320) return;
  return url.href;
}

export const gaps = defineProduct({
  index: 27, slug: 'tutorial-faq-gap-falsifier', title: 'Challenge tutorial, FAQ and spare part gaps',
  shortLabel: '#27 Supply Gaps', domain: 'Content and catalog research', audience: 'Support editors and product teams',
  matrixGroup: 'ecommerce-intel', creditsPerCall: 5, tags: ['faq', 'support', 'parts'],
  openWorldHint: true,
  description: 'Choose whether to reuse, update, translate or investigate a tutorial, FAQ or replacement part. Check language, aliases, model and version. Optional Monid web discovery finds leads for manual verification.',
  inputSchema: z.object({
    request: key, aliases: z.array(key).max(20), language: key, version: key.optional(), model: key.optional(),
    author_ids: z.array(key).min(1).max(300), first_pass: z.array(Resource).max(100), second_pass: z.array(Resource).max(100).optional(),
    web_check: z.strictObject({ country_code: z.string().regex(/^[A-Z]{2}$/) }).optional()
      .describe('Only for unresolved requests. Send public request, first alias, model, version and locale to the configured TinyFish search. Never include private data.'),
  }).strict().refine(s => !s.web_check || (/^[a-z]{2,3}$/.test(s.language) &&
    [s.request, ...s.aliases, s.model, s.version].every(term => !term || !/[@\r\n]|:\/\//.test(term))),
    'Use public search terms and a two- or three-letter lowercase language code.'),
  outputSchema: z.object({ verdict: z.string(), unique_authors: z.number(), first_hits: z.array(key),
    second_hits: z.array(key), excluded_ids: z.array(key), searches: z.array(key),
    exclusion_reasons: z.array(exclusion).describe('One first failed check per excluded_ids entry, in the same order.'),
    decision: z.object({
      action: z.enum(['REUSE_RESOURCE', 'SEARCH_AGAIN', 'REVIEW_TRANSLATION', 'CHECK_VERSION_UPDATE',
        'VERIFY_COMPATIBILITY', 'REVIEW_CANDIDATES', 'VALIDATE_DEMAND']),
      resource_id: key.nullable(),
    }),
    web_sample: webEvidence.optional(),
  }),
  inputExample: help,
  scenarios: [
    { id: 'B013', title: 'Retest a tutorial gap under alternate terminology', summary: 'Withdraw a proposed guide if an existing alias covers the request.', payload: help },
    { id: 'B065', title: 'Audit FAQ coverage for the current release', summary: 'Do not count an obsolete answer.', payload: { ...help, version: 'v4' } },
    { id: 'B017', title: 'Find a compatible replacement part', summary: 'Check the manufacturer part number and compatibility list.', payload: {
      request: 'lid seal', aliases: ['R-7'], language: 'en', model: 'B2', author_ids: ['a'], first_pass: [],
      second_pass: [{ id: 'p', title: 'R-7', compatible_with: ['B2'], language: 'en', covers_request: true }] } },
    { id: 'B099', title: 'Deduplicate reposts across short and long video search', summary: 'Match original video IDs and filter by publication language.', payload: {
      ...help, first_pass: help.second_pass, second_pass: [{ ...help.second_pass[0], id: 'copy', original_id: 't1' }] } },
    { id: 'B107', title: 'Retest a proposed utility against existing tools', summary: 'Flag missing second-search evidence.', payload: {
      request: 'resize PDF', language: 'en', aliases: ['compress document'], first_pass: [], author_ids: ['a', 'b'] } },
  ],
  async run(input, runtime) {
    const queries = unique([input.request, ...input.aliases]);
    const seen = new Set<string>();
    const excluded_ids: string[] = [];
    const exclusion_reasons: z.infer<typeof exclusion>[] = [];
    const leads = new Map<string, string>();
    const filter = (rows: typeof input.first_pass) => rows.flatMap(r => {
      const id = r.original_id ?? r.id;
      const mismatch = [
        !r.covers_request && 'CONTENT', !queries.some(q => mentions(r.title, q)) && 'TOPIC',
        r.language.toLowerCase() !== input.language.toLowerCase() && 'LANGUAGE',
        !!input.version && input.version !== r.version && 'VERSION',
        !!input.model && !r.compatible_with?.includes(input.model) && 'MODEL',
      ] as const;
      const failed = mismatch.filter(code => !!code);
      const reason = seen.has(id) ? 'REPOST' : failed[0];
      if (reason) {
        excluded_ids.push(r.id);
        exclusion_reasons.push(reason);
        if (failed.length === 1 && !leads.has(reason)) leads.set(reason, r.id);
        return [];
      }
      seen.add(id);
      return [id];
    });
    const first_hits = filter(input.first_pass);
    const second_hits = filter(input.second_pass ?? []);
    const hit = first_hits[0] ?? second_hits[0];
    let web_sample: z.infer<typeof webEvidence> | undefined;
    if (input.web_check && !hit) {
      const market = runtime.marketSamples;
      if (!market?.web) throw new UnavailableError('Web discovery is not configured. Supply reviewed second_pass evidence instead.');
      const terms = queries.slice(0, 2).map(q => [q, input.model, input.version].filter(Boolean).join(' '));
      try {
        const pages = await market.web(terms, input.web_check.country_code, input.language);
        if (pages.length !== terms.length) throw Error('Missing search');
        const matches = new Map<string, { host: string; queries: Set<number>; link?: string; rank: number }>();
        for (const [i, urls] of pages.entries()) {
          let usable = false;
          for (const [rank, url] of urls.slice(0, 10).entries()) {
            const page = canonicalizeComparisonUrl(url);
            if (!page || !normalizePublicDomain(url)) continue;
            usable = true;
            const match = matches.get(page.canonicalUrl) ?? { host: page.host, queries: new Set<number>(), rank };
            match.link ??= reviewLink(url, page.strippedParams);
            match.rank = Math.min(match.rank, rank);
            match.queries.add(i);
            matches.set(page.canonicalUrl, match);
          }
          if (!usable) throw Error('Empty search');
        }
        const ranked = [...matches.values()].sort((a, b) => b.queries.size - a.queries.size || a.rank - b.rank);
        web_sample = { source: market.webSource ?? 'CONFIGURED_WEB', queries: terms, unique_pages: matches.size,
          candidate_pages: ranked.flatMap(p => p.link ? [{ url: p.link, query_indexes: [...p.queries] }] : []).slice(0, 3),
          shared_pages: ranked.filter(p => p.queries.size > 1).length, candidate_hosts: unique(ranked.map(p => p.host)).slice(0, 3) };
      } catch {
        throw new UnavailableError('Incomplete web evidence. Retry or supply reviewed second_pass evidence.');
      }
    }
    const lead = ['LANGUAGE', 'VERSION', 'MODEL'].find(reason => leads.has(reason));
    const action = hit ? 'REUSE_RESOURCE' : web_sample ? 'REVIEW_CANDIDATES' : !input.second_pass ? 'SEARCH_AGAIN'
      : lead === 'LANGUAGE' ? 'REVIEW_TRANSLATION' : lead === 'VERSION' ? 'CHECK_VERSION_UPDATE'
      : lead === 'MODEL' ? 'VERIFY_COMPATIBILITY' : 'VALIDATE_DEMAND';
    return { verdict: first_hits.length ? 'ALREADY_COVERED' : second_hits.length ? 'WITHDRAW_GAP' :
      web_sample ? 'CANDIDATES_UNVERIFIED' : !input.second_pass ? 'SECOND_SEARCH_REQUIRED' : 'SAMPLED_GAP_REVIEW',
      decision: { action, resource_id: hit ?? (lead && input.second_pass && !web_sample ? leads.get(lead) : null) ?? null },
      unique_authors: unique(input.author_ids).length, first_hits, second_hits, excluded_ids, exclusion_reasons, searches: queries,
      ...(web_sample && { web_sample }) };
  },
});

const version = key.refine(v => !!semver.valid(v), 'Expected semantic version');
const migration = {
  package: 'sample-ui', from: '2.1.0', target: '3.0.0', registry: ['3.0.0'], documented_signatures: ['legacy store'],
  reports: [{ source: 'issue-12', signature: 'legacy store', affected: '>=3 <3.1', fixed: '3.0.1', state: 'open', reproduced: true }],
};
export const upgrades = defineProduct({
  index: 29, slug: 'oss-major-upgrade-risk', title: 'Major version upgrade and release evidence',
  shortLabel: '#29 Upgrade Risk', domain: 'Software migration', audience: 'Release engineers and library maintainers',
  matrixGroup: 'devops-software', creditsPerCall: 4, tags: ['semver', 'migration', 'release'],
  description: 'Isolate new migration blockers and find the first published patch worth retesting. Supply registry versions or opt in to official npm verification.',
  openWorldHint: true,
  inputSchema: z.object({
    package: key, from: version, target: version, registry: z.array(version).max(250).optional(), cloud_only: z.boolean().default(false),
    verify_npm: z.boolean().default(false).describe('Check the exact package and current default release on public npm. Omit registry when enabled.'),
    documented_signatures: z.array(key).max(100).default([]),
    reports: z.array(z.object({
      source: text, signature: key, affected: key.refine(v => !!semver.validRange(v), 'Invalid semver range'),
      fixed: version.optional(), state: z.enum(['open', 'closed']), reproduced: z.boolean(),
    }).strict()).max(250),
  }).strict().refine(s => semver.valid(s.target) && semver.valid(s.from) && semver.gt(s.target, s.from), 'Target must follow source')
    .refine(s => !s.verify_npm || (!s.registry && OssPackageQuerySchema.safeParse({
      ecosystem: 'npm', name: s.package, version: s.target,
    }).success), 'Use an exact public npm package and version without a registry snapshot'),
  outputSchema: z.object({
    release: z.string(), major_change: z.boolean(), docs_coverage_pct: z.number().nullable(),
    migration: z.object({
      action: z.string(), evidence: z.string(), deprecated: z.boolean().nullable(),
      retest_patch: version.nullable().describe('First later stable patch in the supplied target line with no new reproduced blockers. Retest before deploying.'),
      excluded_by_reason: z.record(z.number()),
    }),
    blockers: z.array(z.object({ signature: key, sources: z.array(text), documented: z.boolean() })).optional(), excluded: z.number(),
    compact: z.object({ groups: z.array(rowIndices), documented_groups: rowIndices, decode: z.string() }).optional(),
  }),
  inputExample: migration,
  scenarios: [
    { id: 'B034', title: 'Prioritize reproduced migration blockers', summary: 'Compare the target major version with open issues and the upgrade guide.', payload: migration },
    { id: 'B093', title: 'Check whether a patch removed a common migration error', summary: 'Exclude an issue fixed in the selected patch.', payload: { ...migration, target: '3.0.1', registry: ['3.0.1'] } },
    { id: 'B102', title: 'Check release claims against the registry', summary: 'Keep cloud announcements separate from published software.', payload: { ...migration, reports: [], cloud_only: true, registry: ['3.0.0-rc.1'] } },
  ],
  async run(input) {
    const npm = input.verify_npm
      ? await registryFetcherFor(AbortSignal.timeout(1600))('npm', input.package, input.target)
      : null;
    if (npm?.status === 'UNAVAILABLE') throw new UnavailableError('Could not verify the public npm release.');
    const registry = input.registry ?? (npm?.latestVersion && !npm.latestDeprecated ? [npm.latestVersion] : []);
    const published = npm ? npm.status === 'FOUND' : registry.some(v => semver.compareBuild(v, input.target) === 0);
    const release = published ? (semver.prerelease(input.target) ? 'PRERELEASE' : 'PUBLISHED') :
      input.cloud_only ? 'CLOUD_ONLY' : 'UNCONFIRMED';
    const docs = new Set(input.documented_signatures.map(normalize));
    const groups = new Map<string, { rows: number[]; sources: Set<string>; documented: boolean }>();
    const excluded_by_reason: Record<string, number> = {};
    const open: { range: semver.Range; fixed?: string }[] = [];
    for (const [i, report] of input.reports.entries()) {
      const range = new semver.Range(report.affected);
      const excluded = !report.reproduced ? 'NOT_REPRODUCED' : report.state !== 'open' ? 'CLOSED' :
        range.test(input.from) ? 'PREEXISTING' : report.fixed && semver.gte(input.target, report.fixed) ? 'FIXED' : null;
      if (!excluded) open.push({ range, fixed: report.fixed });
      const reason = excluded ?? (!range.test(input.target) ? 'OTHER_VERSION' : null);
      if (reason) {
        excluded_by_reason[reason] = (excluded_by_reason[reason] ?? 0) + 1;
        continue;
      }
      const id = normalize(report.signature) || report.signature;
      const group = groups.get(id) ?? { rows: [], sources: new Set<string>(), documented: docs.has(id) };
      group.rows.push(i);
      group.sources.add(report.source);
      groups.set(id, group);
    }
    const matches = [...groups.values()];
    const excluded = Object.values(excluded_by_reason).reduce((sum, n) => sum + n, 0);
    const retest_patch = matches.length || npm?.deprecated ? registry.filter(v =>
      !semver.prerelease(v) && semver.gt(v, input.target) && semver.major(v) === semver.major(input.target)
      && semver.minor(v) === semver.minor(input.target)).sort(semver.compare)
      .find(v => open.every(r => !r.range.test(v) || (r.fixed && semver.gte(v, r.fixed)))) ?? null : null;
    const action = !published ? 'VERIFY_RELEASE' : npm?.deprecated ? 'REPLACE_DEPRECATED_TARGET' :
      matches.length ? retest_patch ? 'RETEST_PATCH' : 'RESOLVE_BLOCKERS' :
      release === 'PRERELEASE' ? 'PILOT_ONLY' : !input.reports.length ? 'COLLECT_MIGRATION_EVIDENCE' :
      excluded_by_reason.NOT_REPRODUCED ? 'REPRODUCE_REPORTS' : 'RUN_UPGRADE_TESTS';
    const migration = { action, evidence: npm ? 'NPM' : input.registry ? 'SNAPSHOT' : 'UNVERIFIED',
      deprecated: npm?.status === 'FOUND' ? npm.deprecated : null, retest_patch, excluded_by_reason };
    const documented_groups = matches.flatMap((g, i) => g.documented ? [i] : []);
    const summary = { release, migration, major_change: semver.major(input.target) > semver.major(input.from), excluded,
      docs_coverage_pct: matches.length ? money(documented_groups.length * 100 / matches.length) : null };
    const blockers = matches.map(g => ({ signature: input.reports[g.rows[0]!]!.signature, sources: [...g.sources], documented: g.documented }));
    if (fitsResponse({ ...summary, blockers })) return { ...summary, blockers };
    return { ...summary, compact: { groups: matches.map(g => g.rows), documented_groups,
      decode: 'Each group lists zero-based report indices. Use the first signature and distinct sources. documented_groups indexes groups, starting at zero.' } };
  },
});
