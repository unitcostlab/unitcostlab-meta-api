import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dataOffers, pageUsd, sourcePolicy } from '../src/core/data-products.js';
import { dataFetch, dataReader } from '../src/core/monid-data.js';

const allowed = { ios: true };
type Gateway = Parameters<typeof dataReader>[0];
type Reply = Awaited<ReturnType<Gateway['runMonidRest']>>;
function fakeGateway(change?: (reply: Reply) => void) {
  const keys = new Set<string>();
  let guards = 0;
  const gateway: Gateway = {
    createBudgetGuard(max) {
      guards++;
      return { remaining: max };
    },
    createCircuitBreaker() { return {}; },
    async runMonidRest(spec, opts) {
      assert.equal(spec.maxCost, pageUsd);
      assert.equal(spec.estimatedCostUsd, pageUsd);
      assert.equal(opts.authorizedMaxCostUsd, pageUsd);
      assert.equal(opts.historyDir, false);
      assert.equal(opts.baseUrl, 'https://api.monid.ai');
      assert.equal(spec.provider, 'litescrape');
      const budget = opts.budgetGuard as { remaining: number };
      if (budget.remaining < pageUsd) return { ok: false, status: 'SKIPPED', output: null, attempts: [], totalCostUsd: 0 };
      budget.remaining -= pageUsd;
      keys.add(spec.bucketKey);
      const r: Reply = {
        ok: true, status: 'COMPLETED', output: { rows: 1 }, totalCostUsd: pageUsd,
        raw: { cost: { currency: 'USD', value: pageUsd } },
        attempts: [{ runId: 'fixture', status: 'COMPLETED', provider: 'litescrape', endpoint: spec.endpoint,
          costUsd: pageUsd, budgetChargedUsd: pageUsd, unresolved: false }],
      };
      change?.(r);
      return r;
    },
  };
  return { gateway, keys, guardCount: () => guards };
}

test('direct Monid sources require a named opt-in, absolute module, key and positive daily budget', () => {
  const env = { INTEL_MONID_GATEWAY_PATH: '/trusted/module', INTEL_MONID_API_KEY: 'fixture',
    INTEL_MONID_SOURCES: 'places,shopping,ios,sft', INTEL_MONID_DAILY_USD: '0.02' };
  const all = sourcePolicy(env);
  assert.deepEqual(all, allowed);
  assert.equal(dataOffers(all).size, 16);
  assert.deepEqual([...dataOffers(all).keys()].sort(), [...dataOffers(sourcePolicy({})).keys()].sort());
  assert.match(dataOffers(all).get('#26')!.source, /Monid/);
  assert.doesNotMatch(dataOffers(sourcePolicy({})).get('#26')!.source, /Monid/);
  assert.equal(dataOffers(sourcePolicy({})).size, 16);
  for (const override of [
    { INTEL_MONID_GATEWAY_PATH: 'relative' }, { INTEL_MONID_API_KEY: ' ' }, { INTEL_MONID_SOURCES: '*' },
    { INTEL_MONID_DAILY_USD: 'NaN' }, { INTEL_MONID_DAILY_USD: '0' }, { INTEL_MONID_DAILY_USD: '0.00014' },
  ]) {
    const cfg = sourcePolicy({ ...env, ...override });
    assert.equal(cfg.ios, false);
    assert.ok(!dataOffers(cfg).has('#24') && !dataOffers(cfg).has('#28'));
  }
  const { gateway } = fakeGateway();
  assert.throws(() => dataReader(gateway, '', 1, allowed));
  assert.throws(() => dataReader(gateway, 'fixture', 0, allowed));
});

test('share one daily budget across storefronts, stop at the cap, reset on the UTC boundary', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-01-01T23:59:59Z') });
  const { gateway, keys, guardCount } = fakeGateway();
  const denied = dataReader(gateway, 'fixture', 2 * pageUsd, { ios: false });
  await assert.rejects(denied('ios', {}));
  const read = dataReader(gateway, 'fixture', 2 * pageUsd, allowed);
  assert.equal(guardCount(), 0);
  await Promise.all([read('ios', { country: 'us' }), read('ios', { country: 'gb' })]);
  assert.equal(guardCount(), 1);
  await assert.rejects(read('ios', { country: 'jp' }));
  assert.equal(keys.size, 2);
  t.mock.timers.tick(2000);
  assert.equal((await read('ios', { country: 'jp' })).usd, pageUsd);
  assert.equal(keys.size, 3);
  assert.equal(guardCount(), 2);
});

test('withhold data and further spend after an unresolved or inconsistent completed receipt', async () => {
  const cases: ((r: Reply) => void)[] = [
    r => { r.attempts[0]!.unresolved = true; },
    r => { r.totalCostUsd = 0; },
    r => { r.attempts[0]!.provider = 'alternate'; },
    r => { r.attempts[0]!.endpoint = '/unexpected'; },
    r => { r.attempts[0]!.runId = ''; },
    r => { r.attempts[0]!.budgetChargedUsd = 0; },
    r => { r.raw!.cost!.currency = 'JPY'; },
    r => { r.raw = undefined; },
    r => { r.attempts.push({ ...r.attempts[0]! }); },
    r => { r.attempts[0]!.budgetChargedUsd = r.attempts[0]!.costUsd = r.totalCostUsd = r.raw!.cost!.value = pageUsd * 2; },
  ];
  for (const alter of cases) {
    const { gateway, keys } = fakeGateway(alter);
    const read = dataReader(gateway, 'fixture', 1, allowed);
    await assert.rejects(read('ios', { country: 'us' }));
    await assert.rejects(read('ios', {}));
    assert.equal(keys.size, 1);
  }
});

test('limit in-flight pages and release capacity after settling', async () => {
  const { gateway } = fakeGateway();
  const read = dataReader(gateway, 'fixture', 1, allowed);
  const results = await Promise.allSettled(Array.from({ length: 7 }, () => read('ios', { country: 'us' })));
  assert.equal(results.filter(r => r.status === 'fulfilled').length, 6);
  assert.deepEqual((await read('ios', { country: 'gb' })).value, { rows: 1 });
});

test('only Monid JSON downloads may cross to the document host, without authorization, redirects or oversized bodies', async t => {
  const path = '/' + 'd'.repeat(64);
  const link = 'https://sfs.monid.ai' + path;
  const read = dataFetch(AbortSignal.timeout(2000));
  let contentType = 'application/json', body = '{"count":1}';
  const fetcher = t.mock.method(globalThis, 'fetch', async (url: URL, init: RequestInit) => {
    assert.equal(url.origin, 'https://sfs.monid.ai');
    assert.equal(init.method, 'GET');
    assert.equal(init.credentials, 'omit');
    assert.equal(init.redirect, 'error');
    assert.ok(init.signal);
    assert.equal(init.headers, undefined);
    return new Response(body, { headers: { 'Content-Type': contentType } });
  });
  const get = { method: 'GET', headers: { Authorization: 'Bearer fixture' } };
  for (const invalid of ['http://sfs.monid.ai' + path, 'https://sfs.monid.ai.invalid' + path,
    'https://sfs.monid.ai:8443' + path, 'https://user@sfs.monid.ai' + path, link + '/another', link + '#x',
    'https://api.monid.ai/v1/other']) await assert.rejects(read(invalid, get));
  await assert.rejects(read(link, { method: 'POST' }));
  assert.equal(fetcher.mock.callCount(), 0);
  assert.deepEqual(await (await read(link, get)).json(), { count: 1 });
  contentType = 'text/html';
  await assert.rejects(read(link, get));
  contentType = 'application/json';
  body = 'x'.repeat(512 * 1024 + 1);
  await assert.rejects(read(link, get));

  // Recipe callers can pass an explicit 2 MiB ceiling for large Monid JSON leaderboards while staying bounded.
  const readLarge = dataFetch(AbortSignal.timeout(2000), 2 * 1024 * 1024);
  body = JSON.stringify({ pad: 'x'.repeat(730 * 1024) });
  assert.equal(((await (await readLarge(link, get)).json()) as { pad: string }).pad.length, 730 * 1024);
  body = 'x'.repeat(2 * 1024 * 1024 + 1);
  await assert.rejects(readLarge(link, get));
});
