import { valid } from 'semver';
import { z } from 'zod';
import { boundedArray } from '../../core/bounded-array.js';

const label = z.string().trim().min(1).max(100);
const index = z.number().int().min(0).max(9);
const counts = z.strictObject({
  mentions: z.number().int().min(0).max(1e8), downloads: z.number().int().min(0).max(1e12),
});
const language = z.strictObject({
  name: label, version: label, supported: z.boolean().optional(), official_notes: z.boolean(),
});
const cargoVersion = z.string().trim().max(64).refine(v => !!valid(v), 'An exact Rust release is required');
export const ReleaseChecksSchema = z.strictObject({
  as_of: z.string().date(),
  runtimes: boundedArray(z.strictObject({
    name: label, eol: z.string().date().optional(),
    extended_through: z.string().date().optional().describe('Last supported day under a confirmed extended support contract.'),
  }), 8, 1).optional(),
  cargo_locks: boundedArray(z.strictObject({
    crate: label, locked: cargoVersion, checked: cargoVersion,
    yanked: z.boolean().optional(), advisory_count: z.number().int().min(0).max(10000).optional(),
  }), 10, 1).optional(),
  repositories: boundedArray(z.strictObject({
    package_index: index, official_link_verified: z.boolean(), archived: z.boolean().optional(),
    verified_successor: label.optional(),
  }), 10, 1).optional(),
  sdk_feature: z.strictObject({
    feature: label, languages: boundedArray(language, 2, 2),
  }).optional(),
  attention: z.strictObject({
    package_index: index, days_per_window: z.number().int().min(1).max(365),
    same_package: z.boolean(), includes_mirrors: z.boolean(), before: counts, after: counts,
  }).optional(),
}).superRefine((v, ctx) => {
  if (!v.runtimes && !v.cargo_locks && !v.repositories && !v.sdk_feature && !v.attention)
    ctx.addIssue({ code: 'custom', message: 'Supply at least one release observation.' });
  const schedules = new Map<string, string>();
  v.runtimes?.forEach(({ name, eol, extended_through }, index) => {
    if (eol && extended_through && extended_through < eol) ctx.addIssue({ code: 'custom',
      path: ['runtimes', index, 'extended_through'], message: 'Extended support cannot end before standard support.' });
    const key = name.normalize('NFKC').toLowerCase().replace(/\s+/g, ' ');
    const dates = [eol, extended_through].join('/');
    if (schedules.has(key) && schedules.get(key) !== dates) ctx.addIssue({ code: 'custom',
      path: ['runtimes', index], message: 'Resolve conflicting support dates for this runtime or identify distinct versions and contracts.' });
    schedules.set(key, dates);
  });
  if (v.sdk_feature?.languages.length === 2 &&
      v.sdk_feature.languages[0]!.name.toLowerCase() === v.sdk_feature.languages[1]!.name.toLowerCase())
    ctx.addIssue({ code: 'custom', path: ['sdk_feature'], message: 'Compare two different SDK languages.' });
});

export function checkRelease(data: z.infer<typeof ReleaseChecksSchema>) {
  const runtimes = data.runtimes?.map(({ name, eol, extended_through }) => ({
    name, eol: eol ?? null, extended_through: extended_through ?? null,
    status: !eol ? 'UNKNOWN' : data.as_of <= eol ? 'STANDARD' :
      extended_through && data.as_of <= extended_through ? 'EXTENDED' : 'END_OF_SUPPORT',
  }));
  const cargo_locks = data.cargo_locks?.map(({ crate, locked, checked, yanked, advisory_count }) => ({
    crate, locked, status: checked !== locked || yanked === undefined ? 'UNKNOWN' : yanked ? 'YANKED' : 'NOT_YANKED',
    advisories: checked === locked ? advisory_count ?? null : null,
  }));
  const repositories = data.repositories?.map(row => ({
    package_index: row.package_index, status: !row.official_link_verified ? 'VERIFY_LINK' : row.verified_successor ? 'MIGRATED'
      : row.archived === undefined ? 'UNKNOWN' : row.archived ? 'ARCHIVED' : 'NOT_ARCHIVED',
    successor: row.official_link_verified ? row.verified_successor ?? null : null,
  }));
  const sdk = data.sdk_feature;
  const feature = sdk && { feature: sdk.feature, status:
    sdk.languages.some(l => !l.official_notes || l.supported === undefined) ? 'UNKNOWN'
      : sdk.languages[0]!.supported === sdk.languages[1]!.supported ? 'ALIGNED' : 'FEATURE_GAP',
    missing: sdk.languages.filter(l => l.official_notes && l.supported === false).map(l => l.name) };
  const t = data.attention;
  const attention = t && { package_index: t.package_index, days_per_window: t.days_per_window,
    ...(!t.same_package || t.includes_mirrors ? { status: 'INCOMPARABLE' }
      : { status: 'OBSERVED', mention_delta: t.after.mentions - t.before.mentions, download_delta: t.after.downloads - t.before.downloads }) };
  const review = runtimes?.some(r => ['UNKNOWN', 'END_OF_SUPPORT'].includes(r.status))
    || cargo_locks?.some(c => c.status !== 'NOT_YANKED' || c.advisories !== 0)
    || repositories?.some(r => r.status !== 'NOT_ARCHIVED') || (feature && feature.status !== 'ALIGNED');
  return { as_of: data.as_of, source: 'CALLER_SNAPSHOT', review: Boolean(review), runtimes, cargo_locks, repositories, feature, attention };
}
