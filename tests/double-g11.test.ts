import assert from 'node:assert/strict';
import { after, beforeEach, test } from 'node:test';
import { z } from 'zod';
import { AjvJsonSchemaValidator } from '@modelcontextprotocol/sdk/validation/ajv';
import type { JsonSchemaType } from '@modelcontextprotocol/sdk/validation';
import { createAppRuntime } from '../src/core/runtime.js';
import { loadConfig } from '../src/config.js';
import { createHttpApp } from '../src/shells/http-server.js';
import { PRODUCT_INPUT_SCHEMAS } from '../src/shells/monid-connector.js';
import { apps } from '../src/products/wave23/research.js';

const runtime = createAppRuntime({ configOverrides: {
  ledgerDbPath: ':memory:', htsDbPath: ':memory:',
  auth: { ...loadConfig().auth, required: true, adminApiToken: '', stripeWebhookSecret: '' },
} });
after(() => runtime.close());
assert.equal(runtime.config.ledgerDbPath, ':memory:');
let rawKey: string;
beforeEach(() => {
  rawKey = runtime.creditLedger.createAccount({ label: 'g11-local-only', initialCredits: 1000 }).rawKey;
});
const server = createHttpApp(runtime);
const balance = () => runtime.creditLedger.getBalanceByRawKey(rawKey).creditsRemaining;
async function post<T extends z.AnyZodObject>(tool: { catalog: { routePath: string; creditsPerCall: number }; outputSchema: T },
  input: unknown, status = 200): Promise<z.output<T>> {
  const before = balance();
  const res = await server.request(tool.catalog.routePath, { method: 'POST', body: JSON.stringify(input),
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + rawKey } });
  const body = await res.text();
  assert.equal(res.status, status, body.slice(0, 450));
  assert.equal(before - balance(), status === 200 ? tool.catalog.creditsPerCall : 0);
  if (status !== 200) {
    const failure = JSON.parse(body);
    if (status === 503) assert.equal(failure.charged, false);
    else assert.equal(failure.error, status === 413 ? 'PAYLOAD_TOO_LARGE' : 'VALIDATION_ERROR');
    return failure;
  }
  assert.ok(Buffer.byteLength(body) <= 3072, String(Buffer.byteLength(body)));
  assert.doesNotMatch(body, /private-person|internal-user|private-stack/);
  return tool.outputSchema.parse(JSON.parse(body));
}

const ago = (hours: number) => new Date(Date.now() - hours * 3600000).toISOString();
const app_id = '123456789';
function mobile() {
  const territories = ['USA', 'JPN'];
  const version = (n: number) => ({ type: 'appStoreVersions', id: 'r' + n,
    attributes: { platform: 'IOS', appStoreState: n === 2 ? 'READY_FOR_SALE' : 'REPLACED_WITH_NEW_VERSION',
      versionString: n + '.0', createdDate: ago(100 / n) },
    relationships: { build: { data: { type: 'builds', id: 'b' + n } } } });
  const rows = territories.flatMap(territory => [2, 1].map(n => ({
    territory, build_id: 'b' + n, cohort: 'batch' + n, sessions: 10000,
    crashed_sessions: territory === 'USA' && n === 2 ? 300 : 10,
  })));
  const data = territories.flatMap(territory => Array.from({ length: 20 }, (_, i) => ({
    id: territory + i, type: 'customerReviews', attributes: { territory, createdDate: ago(6),
      rating: i < (territory === 'JPN' ? 16 : 1) ? 1 : 5, reviewerNickname: 'private-person' },
  })));
  return { app_id, rollout: { territories, captured_at: ago(1), max_excess_bps: 50,
    versions: { links: { self: 'https://api.appstoreconnect.apple.com/v1/apps/123456789/appStoreVersions?include=build' },
      data: [version(2), version(1)] },
    reviews: { links: { self: 'https://api.appstoreconnect.apple.com/v1/appStoreVersions/r2/customerReviews?limit=100' },
      meta: { paging: { total: data.length } }, data },
    health: { app_id, start: ago(26), end: ago(2), rows },
  } };
}

test('G11 #26 low ratings point to Japan, concurrent crash excess stops the US rollout, replay exact bound', async () => {
  const input = mobile();
  const result = await post(apps, input);
  assert.equal(result.gap_pp, 75);
  assert.equal(result.higher_low_star_share, 'ios-JPN');
  assert.deepEqual(result.decision, { action: 'PAUSE_ROLLOUT', store: 'ios-USA' });
  const us = result.rollout!.cells[0]!;
  assert.deepEqual(us.rates_bps, [300, 10]);
  assert.deepEqual(us.rows, [0, 1]);
  const limit = us.max_crashed_to_clear!;
  assert.equal(limit, 36);
  input.rollout.reviews.data[0]!.attributes.reviewerNickname = 'different';
  input.rollout.reviews.data.reverse();
  assert.deepEqual(await post(apps, input), result);
  input.rollout.health.rows[0]!.crashed_sessions = limit;
  assert.deepEqual((await post(apps, input)).decision, { action: 'INVESTIGATE_STORE', store: 'ios-JPN' });
  for (const review of input.rollout.reviews.data) review.attributes.rating = 5;
  assert.equal((await post(apps, input)).decision.action, 'MONITOR');
  input.rollout.health.rows[0]!.crashed_sessions++;
  assert.equal((await post(apps, input)).rollout!.reason, 'INTERVAL_CROSSES_BUDGET');
});

test('G11 #26 reject unlabeled batches, stale, filtered, mixed, duplicate or unmatched evidence', async () => {
  const old = apps.inputSchema.parse(apps.inputExample);
  for (const store of old.stores) delete store.release_id;
  assert.equal((await post(apps, old)).comparison, 'UNALIGNED_RELEASE');
  const mixed = apps.inputSchema.parse(apps.inputExample);
  const reviews = mixed.stores[1]!.reviews;
  reviews.push({ ...reviews[1]!, version: 'old', rating: 5 });
  assert.equal((await post(apps, mixed)).stores[1]!.conflicting_ids, 1);
  reviews.reverse();
  assert.equal((await post(apps, mixed)).gap_pp, null);
  const { health, ...incomplete } = mobile().rollout;
  assert.equal((await post(apps, { app_id, rollout: incomplete })).rollout!.reason, 'REQUIRE_CONCURRENT_CONTROL');
  for (const change of [
    (r: typeof incomplete & { health: typeof health }) => { r.captured_at = ago(25); },
    r => { r.health.rows[2]!.cohort = 'canary'; }, r => { r.health.rows.pop(); },
    r => { r.health.app_id = '99999999'; }, r => { r.health.rows[1]!.build_id = 'b99'; },
    r => { Object.assign(r.health.rows[0]!, { app_id: '99999999' }); },
    r => { Object.assign(r.health.rows[1]!, { start: ago(22) }); },
    r => { r.reviews.data[1]!.id = r.reviews.data[0]!.id; }, r => { r.reviews.meta.paging.total++; },
    r => { r.reviews.links.self += '&filter[rating]=1'; }, r => { r.versions.data[0]!.id = 'wrong'; },
  ] as Array<(r: ReturnType<typeof mobile>['rollout']) => void>) {
    const bad = mobile();
    change(bad.rollout);
    const result = await post(apps, bad);
    assert.equal(result.decision.action, 'HOLD_FOR_EVIDENCE');
    assert.equal(result.gap_pp, null);
  }
  const bad = mobile();
  bad.rollout.health.rows[0]!.crashed_sessions = 10001;
  await post(apps, bad, 400);
});

test('G11 provider exports pass published schemas and the registered MCP routes, unused PII is stripped', async () => {
  const ajv = new AjvJsonSchemaValidator();
  for (const [tool, input, expected] of [
    [apps, mobile(), 'PAUSE_ROLLOUT'],
    [apps, rolloutExport(), 'CONTINUE_PHASED_RELEASE'],
    [apps, nativeRollout(), 'CONTINUE_PHASED_RELEASE'],
  ] as const) {
    const validate = ajv.getValidator(PRODUCT_INPUT_SCHEMAS[tool.slug] as JsonSchemaType);
    const acceptance = validate(input);
    assert.ok(acceptance.valid, tool.slug + ': ' + acceptance.errorMessage);
    assert.doesNotMatch(JSON.stringify(tool.inputSchema.parse(input)), /private-person/);
    const before = balance();
    const res = await server.request('/mcp/' + tool.slug, {
      method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream',
        Authorization: 'Bearer ' + rawKey },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call',
        params: { name: tool.catalog.mcpName, arguments: input } }),
    });
    const body = await res.text();
    assert.equal(res.status, 200, body.slice(0, 200));
    assert.doesNotMatch(body, /private-person|internal-user|private-stack/);
    const output = JSON.parse(body).result.structuredContent;
    assert.equal((output?.decision ?? output?.migration)?.action, expected, body.slice(0, 200));
    assert.equal(before - balance(), tool.creditsPerCall);
  }
});

test('G11 verbose legacy reports retain counts and original rows within 3072 bytes', async () => {
  const reviews = apps.inputSchema.parse(apps.inputExample);
  reviews.keywords = ['sync'];
  for (const store of reviews.stores) {
    store.reviews = Array.from({ length: 160 }, (_, i) => ({
      id: store.country + i, version: store.version, rating: 1, body: 'sync', device: 'Model-Number-Test-' + i,
    }));
    store.reviews[0]!.resolved = true;
  }
  const result = await post(apps, reviews);
  assert.deepEqual(result.compact!.keyword_counts, [[159], [159]]);
  const bitmap = Buffer.from(result.compact!.unresolved[0]!, 'base64');
  assert.equal(bitmap.length, 20);
  assert.equal(bitmap[0], 254);
  assert.equal(bitmap[19], 255);
});

function rolloutExport(crashed = 0) {
  const { rollout: base } = mobile();
  const state = { phasedReleaseState: 'ACTIVE', startDate: ago(36), currentDayNumber: 2 };
  const phase = { type: 'appStoreVersionPhasedReleases', id: 'phase-2' };
  const active = base.versions.data[0]!;
  Object.assign(active.relationships, { appStoreVersionPhasedRelease: { data: phase }, app: { links: { self: 'link' } } });
  const { appStoreState, ...attributes } = active.attributes;
  Object.assign(active, { attributes: { ...attributes, appVersionState: 'READY_FOR_DISTRIBUTION' } });
  base.versions.links.self += ',appStoreVersionPhasedRelease';
  const versions = { ...base.versions, included: [{ ...phase, attributes: state }] };
  base.reviews.links.self += '&include=response';
  for (const review of base.reviews.data) review.attributes.rating = 5;
  const header = 'app_id,session_id,territory,build_id,cohort,started_at,crash_count';
  const lines = base.health.rows.flatMap(({ territory, build_id, cohort }) =>
    Array.from({ length: 120 }, (_, i) => [
      app_id, 's' + territory + build_id + i, territory, build_id, cohort, ago(6),
      territory === 'USA' && build_id === 'b2' && i < crashed ? 3 : 0,
    ].join(',')));
  const health = { app_id, start: ago(24), end: ago(0.5), sessions_csv: [header, ...lines].join('\r\n') };
  return { app_id, rollout: { ...base, health, versions, captured_at: ago(0.1), max_excess_bps: 550,
    advance: { max_low_star_bps: 2000, max_crashed_bps: 500 } } };
}

test('G11 #26 raw sessions from four groups gate an active Apple phased release and bind actual pause state', async () => {
  const green = rolloutExport();
  const proceed = await post(apps, green);
  assert.equal(proceed.decision.action, 'CONTINUE_PHASED_RELEASE');
  assert.equal(proceed.rollout!.phase!.id, 'phase-2');
  assert.equal(proceed.rollout!.phase!.next_automatic_pct, 5);
  assert.deepEqual(proceed.rollout!.cells[0]!.counts, [0, 120, 0, 120]);
  assert.equal(proceed.rollout!.phase!.upper_crashed_bps, 495);
  assert.equal(proceed.rollout!.phase!.upper_low_star_bps, 1612);
  green.rollout.advance.max_crashed_bps = 494;
  assert.equal((await post(apps, green)).rollout!.reason, 'ABSOLUTE_CRASH_CEILING');
  green.rollout.advance.max_crashed_bps = 500;
  green.rollout.reviews.data[0]!.attributes.rating = 1;
  const review = await post(apps, green);
  assert.equal(review.rollout!.reason, 'LOW_STAR_CEILING');
  assert.equal(review.decision.action, 'PAUSE_ROLLOUT');
  const red = rolloutExport(25);
  const pause = await post(apps, red);
  assert.equal(pause.decision.action, 'PAUSE_ROLLOUT');
  assert.deepEqual(pause.rollout!.cells[0]!.counts, [25, 120, 0, 120]);
  const state = red.rollout.versions.included[0]!.attributes;
  state.phasedReleaseState = 'PAUSED';
  assert.equal((await post(apps, red)).decision.action, 'KEEP_PAUSED');
  state.phasedReleaseState = 'COMPLETE';
  assert.equal((await post(apps, red)).decision.action, 'MITIGATE_RELEASE');
  assert.equal((await post(apps, red)).rollout!.phase!.next_automatic_pct, null);
});

test('G11 #26 never advance with a wrong build, unmatched phase, bad CSV, reused sessions or stale state', async () => {
  const changes: Array<(r: ReturnType<typeof rolloutExport>['rollout']) => void> = [
    r => { r.health.sessions_csv = r.health.sessions_csv.replace(',b2,', ',wrong,'); },
    r => { r.health.sessions_csv = r.health.sessions_csv.replace('sUSAb21,', 'sUSAb20,'); },
    r => { r.health.sessions_csv = r.health.sessions_csv.replace('crash_count', 'events'); },
    r => { r.health.sessions_csv = r.health.sessions_csv.replace('batch2', 'canary'); },
    r => { r.versions.included[0]!.id = 'phase-1'; },
    r => { r.versions.included.length = 0; },
    r => { r.versions.included.push(r.versions.included[0]!); },
    r => { r.health.end = ago(4); },
    r => { r.versions.included[0]!.attributes.startDate = ago(6); },
    r => { r.versions.included[0]!.attributes.currentDayNumber = 6; },
  ];
  for (const change of changes) {
    const bad = rolloutExport();
    change(bad.rollout);
    assert.equal((await post(apps, bad)).decision.action, 'HOLD_FOR_EVIDENCE');
  }
  const oversized = rolloutExport();
  oversized.rollout.health.sessions_csv = 'x'.repeat(100001);
  await post(apps, oversized, 400);
});

test('G11 #26 phase must belong exclusively to the reviewed release in both directions', async () => {
  const active = rolloutExport();
  const { data, included } = active.rollout.versions;
  const appStoreVersion = { data: { type: 'appStoreVersions', id: 'r2' } };
  Object.assign(included[0]!, { relationships: { appStoreVersion, extra: 'private-person' } });
  assert.equal((await post(apps, active)).decision.action, 'CONTINUE_PHASED_RELEASE');
  appStoreVersion.data.id = 'r1';
  assert.equal((await post(apps, active)).decision.action, 'HOLD_FOR_EVIDENCE');
  appStoreVersion.data.id = 'r2';
  Object.assign(data[1]!.relationships, { appStoreVersionPhasedRelease: {
    data: { type: 'appStoreVersionPhasedReleases', id: 'phase-2' },
  } });
  assert.equal((await post(apps, active)).decision.action, 'HOLD_FOR_EVIDENCE');
});

const invalidTime = '2026-12-20T05:00:00+99:99';
test('G11 #26 reject invalid offsets in release, review, window and session timestamps before billing', async () => {
  const changes: Array<(r: ReturnType<typeof rolloutExport>['rollout']) => void> = [
    r => { r.captured_at = invalidTime; },
    r => { r.versions.included[0]!.attributes.startDate = invalidTime; },
    r => { r.versions.data[0]!.attributes.createdDate = invalidTime; },
    r => { r.reviews.data[0]!.attributes.createdDate = invalidTime; },
    r => { r.health.start = invalidTime; },
    r => { r.health.end = invalidTime; },
    r => { r.health.sessions_csv = r.health.sessions_csv.replace(/\d{4}-[^,]+Z/, invalidTime); },
  ];
  for (const change of changes) {
    const input = rolloutExport();
    change(input.rollout);
    await post(apps, input, 400);
  }
  const input = mobile();
  Object.assign(input.rollout.health.rows[0]!, { start: invalidTime });
  await post(apps, input, 400);
});

test('G11 #26 explicit review and build parents must agree with the release even with matching page URLs', async () => {
  const input = rolloutExport();
  const parent = (id: string) => ({ appStoreVersion: { data: { type: 'appStoreVersions', id } } });
  const review = input.rollout.reviews.data[0]!;
  Object.assign(review, { relationships: parent('r1') });
  assert.equal((await post(apps, input)).decision.action, 'HOLD_FOR_EVIDENCE');
  Object.assign(review, { relationships: parent('r2') });
  const build = { id: 'b2', type: 'builds', relationships: parent('r1') };
  const { versions } = input.rollout;
  const request = { app_id, rollout: { ...input.rollout, versions: { ...versions, included: [...versions.included, build] } } };
  assert.equal((await post(apps, request)).decision.action, 'HOLD_FOR_EVIDENCE');
  build.relationships = parent('r2');
  assert.equal((await post(apps, request)).decision.action, 'CONTINUE_PHASED_RELEASE');
});

function nativeRollout(crashes = 0) {
  const { rollout } = rolloutExport(crashes);
  const { territories, versions, health, ...rest } = rollout;
  // CFBundleVersion is often reused across marketing versions.
  const native = ['b1', 'b2'].map(id => ({ type: 'builds', id,
    attributes: { version: '41', processingState: 'VALID' }, uploader: 'private-person' }));
  const sessions_csv = health.sessions_csv.replace('build_id', 'CFBundleShortVersionString,CFBundleVersion')
    .replaceAll(',b1,', ',1.0,41,').replaceAll(',b2,', ',2.0,41,');
  return { app_id, rollout: { ...rest, health: { start: health.start, end: health.end, sessions_csv },
    versions: { ...versions, included: [...native, ...versions.included] } } };
}

test('G11 #26 native build numbers join ASC version and build artifacts without manual territory or internal build mapping', async () => {
  const green = nativeRollout();
  const allowed = await post(apps, green);
  assert.equal(allowed.decision.action, 'CONTINUE_PHASED_RELEASE');
  assert.deepEqual(allowed.rollout!.builds, ['b2', 'b1']);
  assert.deepEqual(allowed.rollout!.cells.map(c => c.store).sort(), ['ios-JPN', 'ios-USA']);
  assert.deepEqual((await post(apps, nativeRollout(25))).decision, { action: 'PAUSE_ROLLOUT', store: 'ios-USA' });
  const changes: Array<(r: ReturnType<typeof nativeRollout>['rollout']) => void> = [
    r => { r.versions.included.splice(1, 1); },
    r => { r.versions.included.push(r.versions.included[1]!); },
    r => { Object.assign(r.versions.included[1]!.attributes, { processingState: 'FAILED' }); },
    r => { r.health.sessions_csv = r.health.sessions_csv.replace(',2.0,41,', ',2.0,42,'); },
    r => { r.health.sessions_csv = r.health.sessions_csv.replace(',2.0,41,', ',3.0,41,'); },
    r => { r.health.sessions_csv = r.health.sessions_csv.replace(',USA,', ',CAN,'); },
    r => { r.health.sessions_csv = r.health.sessions_csv.replace(',CFBundleVersion', '').replaceAll(',41,', ','); },
  ];
  for (const change of changes) {
    const input = nativeRollout();
    change(input.rollout);
    assert.equal((await post(apps, input)).decision.action, 'HOLD_FOR_EVIDENCE');
  }
});

test('G11 #26 the build, phase and review must belong to the requested Apple application', async () => {
  for (const index of [0, 1, 2, 3]) {
    const input = nativeRollout();
    const record = index === 3 ? input.rollout.reviews.data[0]! : input.rollout.versions.included[index]!;
    const app = { data: { type: 'apps', id: '987654321' } };
    Object.assign(record, { relationships: { app } });
    const wrong = await post(apps, input);
    assert.equal(wrong.decision.action, 'HOLD_FOR_EVIDENCE');
    assert.equal(wrong.rollout!.reason, 'APP_MISMATCH');
    app.data.id = app_id;
    assert.equal((await post(apps, input)).decision.action, 'CONTINUE_PHASED_RELEASE');
    Object.assign(app, { data: null });
    assert.equal((await post(apps, input)).decision.action, 'HOLD_FOR_EVIDENCE');
    Object.assign(app, { data: { id: app_id, type: 'builds' } });
    await post(apps, input, 400);
  }
});
