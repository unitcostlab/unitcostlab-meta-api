import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { loadConfig } from '../src/config.js';
import { BoundedTtlCache } from '../src/core/cache.js';
import { createAppRuntime } from '../src/core/runtime.js';
import { createHttpApp } from '../src/shells/http-server.js';
import {
  classifyCommercialLicense as license, defaultOsvBatchFetcher, defaultRegistryPackageFetcher,
  evaluateOssPackageHealth, type OsvBatchFetcher, type RegistryPackageEvidence, type RegistryPackageFetcher,
} from '../src/tools/oss-package-health-audit/engine.js';
import { OSS_PACKAGE_HEALTH_SEO_METADATA as tool, OssPackageHealthInputSchema } from '../src/tools/oss-package-health-audit/schema.js';
import { OssPackageHealthAuditService } from '../src/tools/oss-package-health-audit/service.js';

process.env.LOG_SILENT = '1';
const today = new Date().toISOString().slice(0, 10);
const parse = (body: unknown) => OssPackageHealthInputSchema.parse(body);
const pkg = { ecosystem: 'npm', name: 'sample', version: '1.0.0' } as const;
const snapshot = {
  latest_version: '1.0.0', license: 'MIT', deprecated: false, maintainer_count: 3,
  last_published_date: today, openssf_score: 7, known_vulns: [],
};
const found: RegistryPackageEvidence = {
  status: 'FOUND', latestVersion: '1.0.0', license: 'MIT', deprecated: false,
  lastPublishedDate: today, maintainerCount: 3, openssfScore: 7,
};
const clean: OsvBatchFetcher = async queries => ({ status: 'CHECKED', vulnsByIndex: queries.map(() => []) });
function create(registryFetcher?: RegistryPackageFetcher, osvFetcher?: OsvBatchFetcher) {
  return new OssPackageHealthAuditService({
    packageCache: new BoundedTtlCache({ maxEntries: 20, defaultTtlMs: 60000 }), registryFetcher, osvFetcher,
  });
}
function offline(changes: object, options: object = {}) {
  const input = parse({
    include_live_lookup: false, packages: [{ ...pkg, provided_metadata: { ...snapshot, ...changes } }], ...options,
  });
  return evaluateOssPackageHealth({ input, registryResults: [], osvResult: null, cacheHits: 0, latencyMs: 1 }).packages[0]!;
}

describe('OSS release and policy gates', () => {
  it('keeps compound SPDX obligations, recognizes choice and never waives source-available restrictions', () => {
    assert.equal(license('(MIT OR Apache-2.0) AND AGPL-3.0-only', false).commercial_safe, false);
    assert.equal(license('MIT AND (Apache-2.0 OR GPL-3.0-only)', false).selected_expression, 'MIT AND Apache-2.0');
    assert.equal(license('(MIT AND GPL-3.0-only) OR BSD-3-Clause', false).selected_expression, 'BSD-3-Clause');
    for (const raw of ['MIT AND LicenseRef-Proprietary', 'GPL-3.0-only WITH Classpath-exception-2.0',
      'see MIT terms in file', 'MIT OR', 'SSPL-1.0', 'BUSL-1.1', 'Elastic-2.0']) {
      assert.equal(license(raw, true).commercial_safe, false, raw);
    }
    assert.equal(license('BSL-1.0', false).commercial_safe, true); // Boost, not Business Source
    assert.equal(offline({ license: 'GPL-3.0-only' }).verdict, 'BLOCK_RECOMMENDED');
    assert.equal(offline({ license: 'GPL-3.0-only' }, { allow_copyleft: true }).verdict, 'APPROVED');
    assert.equal(offline({ license: 'SSPL-1.0' }, { allow_copyleft: true }).verdict, 'BLOCK_RECOMMENDED');
    assert.equal(offline({ license: 'MPL-2.0' }).verdict, 'REVIEW_REQUIRED');
    assert.equal(offline({ license: 'Unlicensed' }).verdict, 'REVIEW_REQUIRED');
  });

  it('requires evidence for offline approval and honors the legacy offline switch without sending private names', async () => {
    const input = parse({ live_lookup: false, packages: [{ ...pkg, provided_metadata: { license: 'MIT' } }] });
    const service = create(async () => assert.fail('registry called'), async () => assert.fail('OSV called'));
    const report = (await service.audit(input)).output.packages[0]!;
    assert.equal(report.registry_status, 'PROVIDED_ONLY');
    assert.equal(report.verdict, 'UNVERIFIED');
    assert.equal(report.security.osv_status, 'SKIPPED');
    assert.equal(report.next_action, 'COMPLETE_EVIDENCE');
    for (const missing of ['known_vulns', 'deprecated', 'openssf_score', 'last_published_date']) {
      assert.equal(offline({ [missing]: undefined }).verdict, 'UNVERIFIED', missing);
    }
    assert.equal(offline({ openssf_score: null }, { min_openssf_score: 0 }).verdict, 'APPROVED');
    assert.equal(offline({ deprecation_message: 'Unsupported' }).next_action, 'REPLACE');
    assert.equal(offline({ last_published_date: '2099-02-01' }).verdict, 'UNVERIFIED');
    assert.equal(offline({ last_published_date: '2010-01-01' }).next_action, 'REVIEW_MAINTENANCE');
    const result = await service.audit(parse(tool.inputExample));
    assert.equal(result.output.summary.blocked, 1);
    assert.deepEqual(result.output.packages[1]!.security.known_fixes, { 'GHSA-demo-9912': '2.0.0' });
    assert.ok(result.responseBytes < 3072);
  });

  it('fails invalid registry paths, non-exact pins and incoherent inputs at validation', () => {
    for (const bad of [
      { ...pkg, name: '..' }, { ...pkg, version: '..' }, { ...pkg, version: '^1.0.0' },
      { ...pkg, version: 'latest' }, { ...pkg, version: '../other' }, { ...pkg, name: '@scope/name', ecosystem: 'pypi' },
      { ...pkg, version: '1.0.0-rc.01' },
      { ...pkg, provided_metadata: { last_published_date: '2026-02-29' } },
      { ...pkg, provided_metadata: { checked_version: '2.0.0' } },
      { ...pkg, provided_metadata: { known_vulns: [{ id: 'x' }, { id: 'x' }] } },
    ]) assert.throws(() => parse({ packages: [bad] }));
    assert.throws(() => parse({ packages: [pkg], include_live_lookup: false }));
    assert.throws(() => parse({ packages: [pkg], live_lookup: false, include_live_lookup: true }));
    assert.throws(() => parse({ packages: [pkg], allow_copyleft: true, license_policy: 'commercial_permissive_only' }));
    assert.doesNotThrow(() => parse({ packages: [
      { ...pkg, name: '@scope/name', version: '1.0.0-rc.1+build.100' },
      { name: 'Python_lib', ecosystem: 'pypi', version: '2!1.2.0rc2.post1.dev4' },
    ] }));
  });

  it('does not certify a pin from a snapshot that only identifies a different default version', () => {
    const first = offline({ latest_version: '2.0.0' });
    assert.equal(first.verdict, 'UNVERIFIED');
    assert.equal(first.next_action, 'COMPLETE_EVIDENCE');
    assert.equal(first.resolved_version, null);
    assert.ok(first.flags.includes('SNAPSHOT_VERSION_UNCONFIRMED'));
    const pinned = offline({ checked_version: '1.0.0', latest_version: '2.0.0' });
    assert.equal(pinned.resolved_version, '1.0.0');
    assert.equal(pinned.latest_version, '2.0.0');
    assert.equal(pinned.verdict, 'APPROVED');
  });

  it('distinguishes a missing release from an unknown package and keeps subsequent rows aligned', async () => {
    const service = create(async (_, name) => {
      if (name === 'sample') return { ...found, status: 'NOT_FOUND', latestVersion: '3.0.0' };
      if (name === 'missing') return { ...found, status: 'NOT_FOUND', latestVersion: null };
      return found;
    }, async q => {
      assert.deepEqual(q, [{ ...pkg, name: 'other' }]);
      return { status: 'CHECKED', vulnsByIndex: [[{ id: 'GHSA-demo', severity: 'HIGH' }]] };
    });
    const { output } = await service.audit(parse({ packages: [pkg, { ...pkg, name: 'missing' }, { ...pkg, name: 'other' }] }));
    const [pin, absent, other] = output.packages;
    assert.deepEqual(pin?.flags, ['REQUESTED_VERSION_NOT_FOUND']);
    assert.equal(pin?.next_action, 'VERIFY_VERSION');
    assert.equal(pin?.security.osv_status, 'SKIPPED');
    assert.equal(absent?.next_action, 'VERIFY_PACKAGE');
    assert.equal(other?.security.critical_or_high_count, 1);
    assert.equal(output.summary.blocked, 3);
  });

  it('resolves versions before OSV, deduplicates PEP 503 aliases, refreshes advisory data even on registry cache hits', async () => {
    let calls = 0;
    let checked = 0;
    const service = create(async (_, name) => {
      assert.equal(name, 'example-lib');
      calls++;
      return found;
    }, async q => {
      checked++;
      assert.deepEqual(q, [{ name: 'example-lib', ecosystem: 'pypi', version: '1.0.0' }]);
      return { status: 'CHECKED', vulnsByIndex: checked === 1 ? [[]] : [[{ id: 'GHSA-demo', severity: 'HIGH' }]] };
    });
    const input = parse({ packages: ['Example_lib', 'example..LIB'].map(name => ({ name, ecosystem: 'pypi' })) });
    const first = await service.audit(input);
    assert.equal(first.output.summary.approved, 2);
    assert.equal(first.output.packages[0]!.requested_version, null);
    assert.equal(first.output.packages[0]!.resolved_version, '1.0.0');
    const second = await service.audit(input);
    assert.equal(second.output.meta.cache_hits, 2);
    assert.equal(second.output.summary.blocked, 2);
    assert.equal(calls, 1);
    assert.equal(checked, 2);
  });

  it('never recommends a default with advisory hits, deprecation or incompatible terms', async () => {
    const input = parse({ packages: [pkg] });
    for (const [license, deprecated, unsafe] of [['MIT', true, false], ['SSPL-1.0', false, false], ['MIT', false, true]] as const) {
      const service = create(async () => ({
        ...found, resolvedVersion: '1.0.0', latestVersion: '2.0.0', latestLicense: license, latestDeprecated: deprecated,
      }), async () => ({
        status: 'CHECKED', vulnsByIndex: [
          [{ id: 'GHSA-x', severity: 'HIGH' }], unsafe ? [{ id: 'GHSA-y', severity: 'LOW' }] : [],
        ],
      }));
      const out = (await service.audit(input)).output.packages[0]!;
      assert.equal(out.security.latest_vuln_count, unsafe ? 1 : 0);
      assert.equal(out.next_action, 'REVIEW_ADVISORIES');
    }
  });

  it('keeps ten short healthy snapshots within 6 KiB and bounds pathological previews without losing decisions', async () => {
    const service = create();
    const short = await service.audit(parse({
      include_live_lookup: false,
      packages: Array.from({ length: 10 }, (_, i) => ({ ...pkg, name: 'demo-' + i, provided_metadata: snapshot })),
    }));
    assert.ok(short.responseBytes <= 6144, String(short.responseBytes));
    assert.ok(short.output.packages.every(p => p.next_action === 'PIN' && p.resolved_version === pkg.version));
    const version = '1.0.0-' + 'a'.repeat(58);
    const latest_version = '2.0.0-' + 'b'.repeat(58);
    const known_vulns = Array.from({ length: 5 }, (_, i) => ({
      id: 'A'.repeat(63) + i, severity: 'CRITICAL', fixed_version: latest_version,
    }));
    const batch = {
      include_live_lookup: false,
      packages: Array.from({ length: 10 }, (_, i) => ({
        ...pkg, name: 'x'.repeat(159) + i, version,
        provided_metadata: { ...snapshot, latest_version, checked_version: version, license: '汉'.repeat(120), known_vulns },
      })),
    };
    await assert.rejects(service.audit(parse(batch)), { httpStatus: 413, code: 'BATCH_TOO_LARGE' });
    const large = await service.audit(parse({ ...batch, extended_report: true }));
    assert.ok(large.responseBytes <= 16384);
    assert.equal(large.output.meta.advisory_preview_limit, 1);
    assert.equal(large.output.summary.total_vulns_found, 50);
    assert.equal(large.output.summary.blocked, 10);
    assert.ok(large.output.packages.every(p => p.flags.includes('RAW_LICENSE_OMITTED') &&
      p.security.top_vuln_ids.length === 1 && p.security.critical_or_high_count === 5));
  });

  it('treats a repository score as optional only on explicit opt-out and never imports caller assertions into live gaps', async () => {
    for (const change of [
      { openssfScore: null }, { scorecardDate: '2010-01-01' }, { lastPublishedDate: null },
      { license: null }, { openssfScore: 0 },
    ]) {
      const service = create(async () => ({ ...found, ...change }), clean);
      const out = (await service.audit(parse({ packages: [{ ...pkg, provided_metadata: snapshot }] }))).output;
      assert.notEqual(out.overall_verdict, 'APPROVED');
    }
  });
});

describe('OSS upstream contracts, using isolated public metadata fixtures', () => {
  it('binds npm release licenses, PyPI PEP 639 and yank status to pins, checks candidates in the same OSV batch', async t => {
    const calls: string[] = [];
    const queries: unknown[] = [];
    t.mock.method(globalThis, 'fetch', async (url: string, init: RequestInit) => {
      calls.push(url);
      const body = init.body ? JSON.parse(String(init.body)) : {};
      if (url.startsWith('https://registry.npmjs.org/')) {
        const pin = url.endsWith('/1.0.0');
        return Response.json({ name: 'sample', version: pin ? '1.0.0' : '2.0.0', license: pin ? 'GPL-3.0-only' : 'MIT' });
      }
      if (url.startsWith('https://pypi.org/')) {
        const pin = url.endsWith('/1.0/json');
        return Response.json({
          info: { name: 'Py_Web', version: pin ? '1.0' : '2.0', license_expression: 'Apache-2.0', license: 'GPL-3.0-only', yanked: pin },
          urls: [{ upload_time_iso_8601: (pin ? '2016-01-01' : today) + 'T12:00:00Z' }],
        });
      }
      if (url.endsWith('versionbatch')) {
        return Response.json({
          responses: body.requests.reverse().map((request: { versionKey: { name: string; version: string } }) => ({
            request,
            version: {
              versionKey: request.versionKey, publishedAt: (request.versionKey.version === '1.0.0' ? '2016-01-01' : today) + 'T13:00:00Z',
              relatedProjects: [
                { relationType: 'SOURCE_REPO', projectKey: { id: 'github.com/test/' + request.versionKey.name } },
                ...(request.versionKey.name === 'py-web' ? [{
                  relationType: 'SOURCE_REPO', relationProvenance: 'PYPI_PUBLISH_ATTESTATION',
                  projectKey: { id: 'github.com/test/py-web-attested' },
                }] : []),
              ],
            },
          })),
        });
      }
      if (url.endsWith('projectbatch')) {
        return Response.json({
          responses: body.requests.reverse().map((request: { projectKey: { id: string } }) => ({
            request, project: { projectKey: request.projectKey, scorecard: {
              overallScore: request.projectKey.id.endsWith('/sample') ? 8.4 : 6.5, date: today + 'T00:00:00Z',
            } },
          })),
        });
      }
      if (url.endsWith('querybatch')) {
        queries.push(...body.queries);
        return Response.json({ results: [{ vulns: [{ id: 'GHSA-a' }] }, {}, {}, {}] });
      }
      if (url.endsWith('/query')) return Response.json({ vulns: [{
        id: 'GHSA-a', database_specific: { severity: 'HIGH' },
        affected: [
          { package: { ecosystem: 'npm', name: 'other' }, ranges: [{ type: 'SEMVER', events: [{ fixed: '5.0.0' }] }] },
          { package: { ecosystem: 'npm', name: 'sample' }, ranges: [{ type: 'SEMVER', events: [{ fixed: '1.0.1' }] }] },
        ],
      }] });
      return assert.fail('Unexpected metadata call ' + url);
    });

    const audit = await create().audit(parse({ packages: [pkg, { name: 'py.web', ecosystem: 'pypi', version: '1.0' }] }));
    assert.equal(calls.length, 8);
    assert.deepEqual(queries, [
      { package: { name: 'sample', ecosystem: 'npm' }, version: '1.0.0' },
      { package: { name: 'py-web', ecosystem: 'PyPI' }, version: '1.0' },
      { package: { name: 'sample', ecosystem: 'npm' }, version: '2.0.0' },
      { package: { name: 'py-web', ecosystem: 'PyPI' }, version: '2.0' },
    ]);
    const [npm, py] = audit.output.packages;
    assert.equal(npm?.resolved_version, '1.0.0');
    assert.equal(npm?.latest_version, '2.0.0');
    assert.equal(npm?.license.commercial_safe, false);
    assert.equal(npm?.maintenance.is_stale, false);
    assert.equal(npm?.security.openssf_score, 8.4);
    assert.equal(npm?.security.repository_link, 'UNVERIFIED_METADATA');
    assert.equal(npm?.security.scorecard_repository, 'github.com/test/sample');
    assert.equal(npm?.security.critical_or_high_count, 1);
    assert.deepEqual(npm?.security.known_fixes, { 'GHSA-a': '1.0.1' });
    assert.equal(py?.license.spdx_or_raw, 'Apache-2.0');
    assert.equal(py?.maintenance.yanked, true);
    assert.equal(py?.security.openssf_score, 6.5);
    assert.equal(py?.security.repository_link, 'PYPI_PUBLISH_ATTESTATION');
    assert.equal(py?.security.scorecard_repository, 'github.com/test/py-web-attested');
    assert.equal(audit.output.summary.blocked, 2);
    assert.ok(audit.output.packages.every(p => p.next_action === 'TEST_LATEST'));
    assert.ok(audit.responseBytes < 3072);
  });

  it('finds the closest higher stable audited release and never lets it clear the original pin', async () => {
    const candidate = (version: string, changes = {}, name = 'Sample.Lib', ecosystem = 'pypi') => ({
      ecosystem, name, version, provided_metadata: { ...snapshot, checked_version: version, latest_version: '4.0.0', ...changes },
    });
    const affected = { known_vulns: [{ id: 'GHSA-demo', severity: 'HIGH' }] };
    const list = [
      candidate('1.9.0', affected), candidate('4.0.0'), candidate('1.9.8', {}, 'sample-lib'),
      candidate('1.9.2', {}, 'sample_lib'), candidate('1.9.1rc1'), candidate('1.9.1.dev1'),
      candidate('1.9.1', { deprecated: true }), candidate('1.9.1', {}, 'sample-lib', 'npm'),
      candidate('1.9.1+private'), candidate('1.8.9'),
    ];
    const api = create(async () => assert.fail('Offline comparison attempted registry access'));
    const audit = async (packages: unknown[]) =>
      (await api.audit(parse({ extended_report: true, include_live_lookup: false, packages }))).output;
    const first = await audit(list);
    assert.equal(first.overall_verdict, 'BLOCK_RECOMMENDED');
    assert.equal(first.packages[0]!.verdict, 'BLOCK_RECOMMENDED');
    assert.equal(first.packages[0]!.next_action, 'TEST_VERSION');
    assert.deepEqual(first.packages[0]!.upgrade_path, { target_version: '1.9.2', package_index: 3 });
    assert.equal(first.packages[3]!.next_action, 'PIN');
    assert.match(first.action_checklist[0]!, /1\.9\.2/);
    const conflict = await audit([list[0], list[3], candidate('1.9.2', { license: 'AGPL-3.0-only' }), list[5]]);
    assert.equal(conflict.packages[0]!.upgrade_path, undefined);
    assert.equal(conflict.packages[0]!.next_action, 'REVIEW_ADVISORIES');
  });

  it('withholds a pin and upgrade when equivalent releases have contradictory evidence', () => {
    for (const [ecosystem, rejected, equivalent] of [
      ['pypi', '1.2', '1.2.0'], ['npm', '1.2.0+build', '1.2.0'],
    ] as const) {
      const entry = (version: string, changes = {}) => ({ ...pkg, ecosystem, version,
        provided_metadata: { ...snapshot, checked_version: version, ...changes } });
      const input = parse({ include_live_lookup: false, packages: [
        entry('1.0.0', { deprecated: true }), entry(rejected, { license: 'AGPL-3.0-only' }), entry(equivalent),
      ] });
      const audit = evaluateOssPackageHealth({ input, registryResults: [], osvResult: null, cacheHits: 0, latencyMs: 1 });
      assert.equal(audit.packages[0]!.next_action, 'REPLACE');
      assert.equal(audit.packages[0]!.upgrade_path, undefined);
      assert.equal(audit.packages[2]!.verdict, 'UNVERIFIED');
      assert.equal(audit.packages[2]!.next_action, 'COMPLETE_EVIDENCE');
      assert.ok(audit.packages[2]!.flags.includes('CONFLICTING_RELEASE_EVIDENCE'));
      assert.equal(audit.summary.approved, 0);
    }
  });

  it('checks upgrade candidates against all supplied fixes even beyond the advisory preview', () => {
    const known_vulns = Array.from({ length: 7 }, (_, i) => ({
      id: 'GHSA-test-' + i, severity: 'HIGH', fixed_version: i === 6 ? '1.0.4' : '1.0.1',
    }));
    const input = parse({ include_live_lookup: false, packages: ['1.0.0', '1.0.1', '1.0.4'].map((version, i) => ({
      ...pkg, version, provided_metadata: { ...snapshot, checked_version: version, known_vulns: i ? [] : known_vulns },
    })) });
    const audit = evaluateOssPackageHealth({ input, registryResults: [], osvResult: null, cacheHits: 0, latencyMs: 1 });
    assert.deepEqual(audit.packages[0]!.upgrade_path, { target_version: '1.0.4', package_index: 2 });
    assert.equal(audit.packages[1]!.next_action, 'COMPLETE_EVIDENCE');
    assert.equal(audit.packages[2]!.next_action, 'PIN');
  });

  it('uses one live advisory batch and disqualifies a default rejected elsewhere in the batch', async () => {
    let count = 0;
    const api = create(async (_system, _name, version) => ({
      ...found, resolvedVersion: version, latestVersion: '4.0.0', latestLicense: 'MIT', latestDeprecated: false,
      openssfScore: version === '4.0.0' ? 2 : 8,
    }), async queries => {
      count++;
      assert.equal(queries.length, 3);
      return { status: 'CHECKED', vulnsByIndex: queries.map(q => q.version === '1.0.0'
        ? [{ id: 'GHSA-demo', severity: 'CRITICAL' }] : []) };
    });
    const input = parse({ packages: [pkg, { ...pkg, version: '4.0.0' }, { ...pkg, version: '1.0.1-beta' }] });
    const { output } = await api.audit(input);
    assert.equal(count, 1);
    assert.equal(output.packages[0]!.next_action, 'REVIEW_ADVISORIES');
    assert.equal(output.packages[0]!.upgrade_path, undefined);
    assert.equal(output.packages[1]!.verdict, 'REVIEW_REQUIRED');
  });

  it('does not recommend an unconfirmed default even when an earlier cached record suggested it', async () => {
    const service = create(async (_eco, _name, version) => version === '1.1.0'
      ? { ...found, status: 'NOT_FOUND', latestVersion: '1.2.0' }
      : { ...found, resolvedVersion: version, latestVersion: '1.1.0', latestDeprecated: false, latestLicense: 'MIT' },
      async queries => ({ status: 'CHECKED', vulnsByIndex: queries.map(q => q.version === '1.0.0'
        ? [{ id: 'GHSA-fixture', severity: 'HIGH' }] : []) }));
    const { output } = await service.audit(parse({ packages: [pkg, { ...pkg, version: '1.1.0' }] }));
    assert.equal(output.packages[0]!.next_action, 'REVIEW_ADVISORIES');
    assert.equal(output.packages[1]!.next_action, 'VERIFY_VERSION');
  });

  it('does not count malformed or truncated OSV responses as empty results', async t => {
    let fixture: unknown;
    t.mock.method(globalThis, 'fetch', async () => Response.json(fixture));
    for (fixture of [{}, { results: [] }, { results: [null] }, { results: [{ bad: true }] },
      { results: [{ vulns: [{}] }] }, { results: [{ next_page_token: 'remaining' }] },
      { results: [{ vulns: [{ id: 'X' }, { id: 'X' }] }] }, { results: [{}], padding: 'x'.repeat(1024 * 1024) }]) {
      assert.equal((await defaultOsvBatchFetcher([pkg])).status, 'UNAVAILABLE');
    }
    fixture = { results: [{}] };
    assert.equal((await defaultOsvBatchFetcher([pkg])).status, 'CHECKED');
    assert.equal((await defaultOsvBatchFetcher([{ ...pkg, version: undefined }])).status, 'UNAVAILABLE');
  });

  it('keeps regressions open and never suggests a past patch, an unrelated branch or a rolled-back default', async t => {
    const ref = { ...pkg, version: '3.0.0' };
    const events: Array<{ introduced?: string; fixed?: string }> = [
      { introduced: '0' }, { fixed: '1.1.0' }, { introduced: '2.0.0' },
    ];
    const record = {
      id: 'GHSA-demo', database_specific: { severity: 'HIGH' },
      affected: [{ package: { ecosystem: 'npm', name: ref.name }, ranges: [
        { type: 'SEMVER', events },
        { type: 'SEMVER', events: [{ introduced: '4.0.0' }, { fixed: '4.0.5' }] },
      ] }],
    };
    t.mock.method(globalThis, 'fetch', async (url: string) => url.endsWith('querybatch')
      ? Response.json({ results: [{ vulns: [{ id: record.id }] }, {}] })
      : Response.json({ vulns: [record] }));
    const service = create(async () => ({
      ...found, resolvedVersion: ref.version, latestVersion: '1.1.0', latestLicense: 'MIT', latestDeprecated: false,
    }));
    const input = parse({ packages: [ref] });
    const initial = (await service.audit(input)).output.packages[0]!;
    assert.equal(initial.next_action, 'REVIEW_ADVISORIES');
    assert.equal(initial.security.vuln_count, 1);
    assert.equal(initial.security.known_fixes, undefined);
    events.push({ fixed: '3.1.0' });
    const updated = (await service.audit(input)).output.packages[0]!;
    assert.deepEqual(updated.security.known_fixes, { 'GHSA-demo': '3.1.0' });
    assert.equal(updated.verdict, 'BLOCK_RECOMMENDED');
  });

  it('uses SemVer and PEP 440 ordering for offline repair candidates', () => {
    for (const [ecosystem, version, earlier, later] of [
      ['npm', '1.9.0', '1.9.0+rebuilt', '1.10.0'],
      ['npm', '2.0.0-rc.9', '2.0.0-rc.1', '2.0.0-rc.10'],
      ['pypi', '2!1.0', '1!9.9', '2!1.0.post1'],
      ['pypi', '2.0rc1', '2.0.dev1', '2.0'],
    ] as const) {
      const input = parse({ include_live_lookup: false, packages: [{
        ...pkg, ecosystem, version, provided_metadata: { ...snapshot, latest_version: version, known_vulns: [
          { id: 'previous', fixed_version: earlier }, { id: 'candidate', fixed_version: later },
        ] },
      }] });
      const report = evaluateOssPackageHealth({ input, registryResults: [], osvResult: null, cacheHits: 0, latencyMs: 1 }).packages[0]!;
      assert.equal(report.security.vuln_count, 2);
      assert.deepEqual(report.security.known_fixes, { candidate: later });
    }
  });

  it('merges explicit OSV aliases within a release and keeps unrelated records and the strongest severity', async t => {
    const records = [
      { id: 'A-1', aliases: ['CVE-1'], database_specific: { severity: 'MODERATE' } },
      { id: 'B-1', aliases: ['CVE-1', 'C-1'], database_specific: { severity: 'HIGH' } },
      { id: 'C-1', aliases: ['B-1'] },
      { id: 'D-2', related: ['B-1'], database_specific: { severity: 'LOW' } },
    ];
    t.mock.method(globalThis, 'fetch', async (url: string) => url.endsWith('querybatch')
      ? Response.json({ results: [{ vulns: records.map(r => ({ id: r.id })) }] })
      : Response.json({ vulns: records }));
    const { output } = await create(async () => found).audit(parse({ packages: [pkg] }));
    const sec = output.packages[0]!.security;
    assert.equal(sec.source_advisory_count, 4);
    assert.equal(sec.vuln_count, 2);
    assert.equal(sec.critical_or_high_count, 1);
    assert.equal(sec.unknown_severity_count, undefined);
    assert.deepEqual(sec.top_vuln_ids, ['B-1', 'D-2']);
    assert.equal(output.overall_verdict, 'BLOCK_RECOMMENDED');
  });

  it('retains all advisory hits if detail is unavailable and does not rank an unknown severity as safe', async t => {
    let details = 0;
    t.mock.method(globalThis, 'fetch', async (url: string) => {
      if (!url.endsWith('querybatch')) {
        details++;
        return new Response('', { status: 503 });
      }
      return Response.json({ results: Array.from({ length: 10 }, () => ({
        vulns: Array.from({ length: 24 }, (_, i) => ({ id: 'GHSA-' + i })),
      })) });
    });
    const { output, responseBytes } = await create(async () => found).audit(parse({
      extended_report: true,
      packages: Array.from({ length: 10 }, (_, i) => ({ ...pkg, name: 'package-' + i })),
    }));
    assert.ok(responseBytes <= 16_384);
    assert.equal(details, 3);
    assert.equal(output.summary.approved, 0);
    assert.equal(output.summary.review_required, 10);
    assert.equal(output.summary.total_vulns_found, 240);
    assert.equal(output.packages[0]!.security.unknown_severity_count, 24);
    assert.equal(output.packages[0]!.security.top_vuln_ids.length, 5);
    for (const report of output.packages) {
      assert.equal(report.next_action, 'REVIEW_ADVISORIES');
      assert.equal(report.security.unknown_severity_count, 24);
      assert.equal(report.security.top_vuln_ids.length, 5);
    }
  });

  it('rejects forged or missing registry identity and only recognizes a registry-shaped 404', async t => {
    let answer: Response;
    t.mock.method(globalThis, 'fetch', async () => answer.clone());
    for (answer of [
      Response.json({ name: 'other', version: '1.0.0', license: 'MIT' }),
      Response.json({ name: 'sample', version: '9.0.0' }),
      new Response('not found', { status: 404 }),
      Response.json({ error: 'unavailable' }, { status: 404 }), Response.json({}),
    ]) assert.equal((await defaultRegistryPackageFetcher('npm', 'sample', '1.0.0')).status, 'UNAVAILABLE');
    answer = Response.json('Not Found', { status: 404 });
    assert.equal((await defaultRegistryPackageFetcher('npm', 'sample')).status, 'NOT_FOUND');
  });
});

describe('OSS charge-on-success contract', () => {
  it('identifies the failed evidence source without echoing package names or provider errors', async t => {
    const sample = { ...pkg, name: 'synthetic-private-name' };
    const input = parse({ packages: [sample] });
    const checkFailure = (service: OssPackageHealthAuditService, source: string, payload = input) =>
      assert.rejects(service.audit(payload), (error: Error) => {
        assert.ok(error.message.startsWith(source + ' '), error.message);
        assert.doesNotMatch(error.message, /synthetic-private-name|provider detail/);
        return true;
      });
    const fail = async (): Promise<never> => { throw new Error('provider detail'); };
    await checkFailure(create(fail, clean), 'npm registry');
    await checkFailure(create(fail, clean), 'PyPI registry', parse({ packages: [{ ...sample, ecosystem: 'pypi' }] }));
    await checkFailure(create(async () => found, fail), 'OSV');
    t.mock.method(globalThis, 'fetch', async (url: string) => {
      if (url.startsWith('https://registry.npmjs.org/')) return Response.json({ name: sample.name, version: sample.version });
      if (url.startsWith('https://api.deps.dev/')) return fail();
      return assert.fail('Unexpected evidence lookup');
    });
    await checkFailure(create(undefined, clean), 'deps.dev');
  });

  it('leaves all four credits untouched across incomplete batches and validation failures, then charges once', async t => {
    const config = loadConfig();
    let mode = 'partial';
    const runtime = createAppRuntime({
      configOverrides: {
        ledgerDbPath: ':memory:', htsDbPath: ':memory:',
        auth: { ...config.auth, required: false }, x402: { ...config.x402, enabled: false },
      },
      ossRegistryFetcher: async (_, name) => mode === 'registry' && name === 'other'
        ? { ...found, status: 'UNAVAILABLE' } : found,
      osvBatchFetcher: async queries => {
        if (mode === 'partial') return { status: 'CHECKED', vulnsByIndex: [[]] };
        if (mode === 'osv') return { status: 'UNAVAILABLE', vulnsByIndex: [] };
        if (mode === 'throw') throw new Error('Private provider failure');
        return clean(queries);
      },
    });
    t.after(() => runtime.close());
    const app = createHttpApp(runtime);
    const { rawKey } = runtime.creditLedger.createAccount({ label: 'oss', initialCredits: 4 });
    const balance = () => runtime.creditLedger.getBalanceByRawKey(rawKey).creditsRemaining;
    const submit = (body: object) => app.request(tool.routePath, {
      method: 'POST', body: JSON.stringify(body),
      headers: { Authorization: 'Bearer ' + rawKey, 'Content-Type': 'application/json', 'Idempotency-Key': 'oss-paid-gate' },
    });
    const input = { packages: [{ ...pkg, provided_metadata: snapshot }, { ...pkg, name: 'other' }] };
    assert.equal((await submit({ packages: [pkg], include_live_lookup: false })).status, 400);
    assert.equal(balance(), 4);
    for (mode of ['partial', 'osv', 'registry', 'throw']) {
      const res = await submit(input);
      assert.equal(res.status, 503, mode);
      const body = await res.text();
      assert.doesNotMatch(body, /Private provider/);
      const detail = JSON.parse(body);
      assert.equal(detail.error, 'UPSTREAM_UNAVAILABLE');
      assert.equal(detail.charged, false);
      assert.match(detail.message, mode === 'registry' ? /^npm registry / : /^OSV /);
      assert.equal(balance(), 4);
    }
    mode = 'ok';
    assert.equal((await submit(input)).status, 200);
    assert.equal(balance(), 0);
    assert.equal(runtime.creditLedger.getAccountSummaryByRawKey(rawKey)?.totalConsumed, 4);
  });
});
