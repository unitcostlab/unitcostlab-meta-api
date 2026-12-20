import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { AppRuntime } from '../src/core/runtime.js';
import { wave23 } from '../src/products/wave23/index.js';

const cases = new Map(wave23.flatMap(tool => tool.scenarios.map(s => [s.id, { tool, data: s.payload }] as const)));
function example(id: string) {
  return structuredClone(cases.get(id)!.data) as Record<string, any>;
}
async function run(id: string, data = example(id)) {
  const { tool } = cases.get(id)!;
  const input = tool.inputSchema.parse(data);
  const result = await tool.execute({} as AppRuntime, input);
  assert.equal(result.upstreamCostUsd, 0);
  return result.output as Record<string, any>;
}

test('Wave 2–3: three independent products map six unique offline scenarios to validated outputs', async () => {
  assert.deepEqual(wave23.map(t => t.index), [26, 32, 38]);
  assert.deepEqual([...cases.keys()].sort(), ['B025', 'B031', 'B032', 'B062', 'B089', 'C02']);
  assert.equal(wave23.flatMap(t => t.scenarios).length, cases.size);
  for (const tool of wave23) {
    assert.ok(tool.inputSchema.safeParse(tool.inputExample).success, tool.slug);
    assert.equal(tool.inputSchema.safeParse({}).success, false, tool.slug);
    assert.equal(tool.catalog.priceUsd, tool.creditsPerCall / 100);
  }
  for (const id of cases.keys()) assert.ok(Object.keys(await run(id)).length > 0, id);
});

test('#26: filter old versions and duplicates, require mapped releases, exclude resolved complaints', async () => {
  const data = example('C02');
  assert.equal((await run('C02')).higher_low_star_share, 'ios-JP');
  data.stores[1].reviews[0].version = 'old';
  data.stores[1].reviews.push(data.stores[1].reviews[1]);
  assert.equal((await run('C02', data)).comparison, 'INSUFFICIENT_REVIEWS');
  data.stores[1].version = 'other';
  assert.equal((await run('C02', data)).gap_pp, null);
  assert.deepEqual((await run('B031')).stores[1].missing_features, ['offline']);
  const android = example('B089');
  assert.equal((await run('B089')).stores[0].complaints[0].count, 1);
  android.stores[0].reviews[3].resolved = true;
  assert.equal((await run('B089', android)).stores[0].complaints[0].count, 0);
});

test('#32: crawler-specific root rules, JSON-LD extraction, redirects, soft 404, SSRF and source outage', async () => {
  const data = example('B062');
  const out = await run('B062');
  assert.equal(out.root_access[0].signal, 'ROOT_BLOCKED');
  assert.equal(out.root_access[1].signal, 'NO_ROOT_BLOCK_OBSERVED');
  assert.deepEqual(out.json_ld_types, ['Organization']);
  data.snapshot.llms.body = '<html>Oops</html>';
  data.snapshot.robots.status = 302;
  const bad = await run('B062', data);
  assert.equal(bad.files.robots, 'REDIRECT');
  assert.equal(bad.files.llms, 'INVALID_OR_EMPTY');
  assert.equal(bad.root_access[0].signal, 'UNKNOWN');
  await assert.rejects(run('B062', { domain: '127.0.0.1', live: true }), /public hostname/);
  await assert.rejects(run('B062', { domain: 'example.com', snapshot: {
    dns_public: null, rdap: 'UNAVAILABLE', robots: null, llms: null, home: null, sitemap: null,
  } }), { httpStatus: 503 });
});

test('#38: polygon, timezone, alert period, unavailable sources and missing zones', async () => {
  const data = example('B025');
  assert.equal((await run('B025')).verdict, 'URGENT_REVIEW');
  assert.equal((await run('B025', { ...data, venue: [-98.1, 30.25] })).verdict, 'NO_OVERLAP_IN_SNAPSHOT');
  assert.equal((await run('B025', { ...data, nws_alerts: null })).verdict, 'UNKNOWN');
  data.nws_alerts[0].geometry = null;
  assert.equal((await run('B025', data)).verdict, 'UNKNOWN');
  data.nws_alerts[0].ugc = ['TXZ192'];
  assert.equal((await run('B025', { ...data, ugc: ['TXZ192'] })).hits[0].match, 'ZONE');
  data.nws_alerts[0].onset = '2026-06-02T01:00:00Z';
  data.nws_alerts[0].expires = '2026-06-02T02:00:00Z';
  assert.equal((await run('B025', data)).verdict, 'NO_OVERLAP_IN_SNAPSHOT');
  await assert.rejects(run('B025', { ...data, time_zone: 'Not/AZone' }), /Invalid time zone/);
});

function compactDetail(out: Record<string, any>) {
  assert.ok(Buffer.byteLength(JSON.stringify(out)) <= 3072);
  assert.ok(out.compact?.decode);
  return out.compact;
}

test('large #38 output preserves each severe polygon, zone and unknown alert reference', async () => {
  const data = example('B025');
  data.ugc = ['TXZ192'];
  data.nws_alerts = Array.from({ length: 100 }, (_, i) => ({
    ...data.nws_alerts[0], id: 'alert-' + i, ugc: i === 0 ? ['TXZ192'] : [], geometry: i < 2 ? null : data.nws_alerts[0].geometry,
  }));
  const out = await run('B025', data);
  const compact = compactDetail(out);
  assert.equal(out.verdict, 'URGENT_REVIEW');
  assert.deepEqual(compact.zone, [0]);
  assert.deepEqual(compact.unresolved, [1]);
  assert.deepEqual(compact.polygon, Array.from({ length: 98 }, (_, i) => i + 2));
});
