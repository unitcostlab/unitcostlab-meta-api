import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { AppRuntime } from '../src/core/runtime.js';
import type { defineProduct } from '../src/products/define.js';
import { outdoor } from '../src/products/wave23/catalog-events.js';
import { readiness } from '../src/products/wave23/site.js';

async function run<T extends ReturnType<typeof defineProduct>>(tool: T, payload: unknown) {
  const { output, upstreamCostUsd } = await tool.execute({} as AppRuntime, tool.inputSchema.parse(payload));
  assert.equal(upstreamCostUsd, 0);
  return output as T['outputSchema']['_output'];
}

test('#32 the most specific root rule wins, noindex and broken XML are separate from crawl permissions', async () => {
  const data = readiness.inputSchema.parse(readiness.inputExample);
  const s = data.snapshot!;
  s.robots!.body = 'User-agent: *\nAllow: /\nDisallow: /$\nUser-agent: GPTBot\nDisallow: /\nAllow: /';
  s.home!.body += '<meta content="follow, NOINDEX" name="robots">';
  s.sitemap = { status: 200, body: '<urlset><url></urlset>', truncated: false };
  const out = await run(readiness, data);
  assert.equal(out.root_access[0]?.signal, 'NO_ROOT_BLOCK_OBSERVED');
  assert.equal(out.root_access[1]?.signal, 'ROOT_BLOCKED');
  assert.deepEqual(out.decision, { action: 'REVIEW_ROOT_POLICY', bot: 'OAI-SearchBot', robots_line: 3 });
  assert.equal(out.indexing, 'META_NOINDEX');
  assert.equal(out.files.home_json_ld, 'PRESENT');
  assert.equal(out.files.sitemap, 'INVALID_OR_EMPTY');
  s.home!.truncated = true;
  assert.equal((await run(readiness, data)).indexing, 'UNKNOWN');
});

test('#32 look up the decisive robots line only in applicable groups and separate retries from changes', async () => {
  const data = readiness.inputSchema.parse(readiness.inputExample);
  const s = data.snapshot!;
  s.robots!.body = 'User-agent : GPTBot\rDisallow: /admin\rUser-agent: *\rDisallow: /';
  s.sitemap!.status = 200;
  s.sitemap!.body = '<sm:urlset xmlns:sm="http://www.sitemaps.org/schemas/sitemap/0.9"/>';
  const first = await run(readiness, data);
  assert.equal(first.files.sitemap, 'PRESENT');
  assert.equal(first.root_access[0]?.signal, 'NO_ROOT_BLOCK_OBSERVED');
  assert.deepEqual(first.decision, { action: 'REVIEW_ROOT_POLICY', bot: 'OAI-SearchBot', robots_line: 4 });
  s.robots!.truncated = true;
  assert.deepEqual((await run(readiness, data)).decision, { action: 'RETRY_ROBOTS', bot: null, robots_line: null });
  s.robots!.truncated = false;
  s.robots!.body = 'User-agent: *\nAllow: /';
  s.home!.body += '<meta name="robots" content="none">';
  assert.equal((await run(readiness, data)).decision.action, 'REVIEW_META_NOINDEX');
  s.sitemap!.body = '<!DOCTYPE urlset><urlset/>';
  assert.equal((await run(readiness, data)).files.sitemap, 'INVALID_OR_EMPTY');
});

test('#38 do not compare county to forecast zone, and reject a collapsed warning polygon', async () => {
  const data = outdoor.inputSchema.parse(outdoor.inputExample);
  const row = data.nws_alerts![0]!;
  const request = { ...data, ugc: ['TXC453'], nws_alerts: [{ ...row, geometry: null, ugc: ['TXZ192'] }] };
  assert.equal((await run(outdoor, request)).verdict, 'UNKNOWN');
  assert.equal((await run(outdoor, { ...request, ugc: ['TXZ193'] })).verdict, 'NO_OVERLAP_IN_SNAPSHOT');
  const matching = await run(outdoor, { ...request, ugc: ['txz192'] });
  assert.deepEqual(matching.priority, { id: 'demo', severity: 'Severe',
    from: '2026-06-01T23:30:00.000Z', until: '2026-06-02T00:30:00.000Z' });
  const invalid = await run(outdoor, { ...data, ugc: ['missing'], nws_alerts: [{ ...row, geometry: null, ugc: ['missing'] }] });
  assert.equal(invalid.verdict, 'UNKNOWN');
  assert.equal(invalid.hit_count, 0);
  assert.equal(outdoor.inputSchema.safeParse({ ...data, nws_alerts: [{ ...row, geometry: {
    type: 'Polygon', coordinates: [[[0, 0], [1, 1], [2, 2], [0, 0]]],
  } }] }).success, false);
});

test('#38 official point lookup uses latitude first. A partial or failed response never becomes a clear result', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-06-01T22:59:00Z') });
  const { observed_at, nws_alerts, ...base } = outdoor.inputExample;
  const live = { ...base, live_nws: true };
  const body = { type: 'FeatureCollection', features: [{ type: 'Feature', properties: {
    id: 'alert', status: 'Actual', messageType: 'Update', event: 'Flood Warning', severity: 'Severe',
    onset: null, effective: '2026-06-01T22:45:00Z', expires: '2026-06-02T00:10:00Z',
  } }] };
  let next = async () => Response.json(body);
  const calls = t.mock.method(globalThis, 'fetch', async (url: string, init: RequestInit) => {
    assert.equal(url, 'https://api.weather.gov/alerts/active?status=actual&point=30.25,-97.75');
    assert.equal(init.redirect, 'error');
    assert.ok(init.signal);
    return next();
  });
  assert.equal(outdoor.inputSchema.safeParse({ ...live, observed_at, nws_alerts }).success, false);
  const out = await run(outdoor, live);
  assert.equal(out.verdict, 'URGENT_REVIEW');
  assert.equal(out.priority?.from, '2026-06-01T23:00:00.000Z');
  assert.equal(out.hits?.[0]?.match, 'NWS_POINT');
  next = async () => Response.json({ ...body, pagination: { next: 'https://example.com/' } });
  await assert.rejects(run(outdoor, live), { httpStatus: 503 });
  next = async () => { throw new DOMException('time limit', 'TimeoutError'); };
  await assert.rejects(run(outdoor, live), { httpStatus: 503 });
  assert.equal(calls.mock.callCount(), 3);
});
