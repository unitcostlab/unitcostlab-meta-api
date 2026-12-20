import assert from 'node:assert/strict';
import { Readable } from 'node:stream';
import { after, describe, it } from 'node:test';
import { parseOfac, parseUflpaHtml } from '../scripts/sync-us-sanctions.js';
import { createAppRuntime } from '../src/core/runtime.js';
import { BudgetGuardError } from '../src/core/cost-guard.js';
import { ChinaSupplierAuditInputSchema as Input, SUPPLIER_AUDIT_SEO_METADATA } from '../src/tools/china-supplier-audit/schema.js';
import { tendataFetcher } from '../src/tools/china-supplier-audit/trade-signals.js';

const configOverrides = { ledgerDbPath: ':memory:' };
describe('#4 purchase-party verification', () => {
  let calls = 0;
  const received: string[] = [];
  const runtime = createAppRuntime({
    configOverrides,
    tradeSignalFetcher: async (name, year) => {
      received.push(name);
      return { company_candidates: 62, us_import_lines: 76, name_match_in_sample: false, year };
    },
    externalTradeFetcher: async () => { calls++; return { sourceName: 'test', actualCostUsd: 0, bolCount: 0 }; },
  });
  after(() => runtime.close());
  const audit = async (input: Record<string, unknown>) => {
    const r = await runtime.supplierAuditService.audit(Input.parse(input));
    assert.equal(r.responseBytes, Buffer.byteLength(JSON.stringify(r.output)));
    assert.ok(r.responseBytes <= 3072);
    assert.equal(r.upstreamCostUsd, 0);
    return r.output;
  };

  it('matches a native alias and the typed USCC independently even if the seller self-reports B/Ls', async () => {
    for (const [input, kind] of [
      [{ supplier_name: '三河市戎邦光电设备股份有限公司', provided_bol_count: 1 }, 'EXACT_ALIAS'],
      [{ supplier_name: 'Unrelated seller', uscc: '9113100033607322XK' }, 'EXACT_USCC'],
    ] as const) {
      const result = await audit(input);
      assert.equal(result.sanctions_screening.hits[0]?.id, 'OFAC-22685');
      assert.equal(result.sanctions_screening.hits[0]?.match_type, kind);
      assert.equal(result.payment_review.action, 'STOP');
      assert.equal(result.risk_level, 'CRITICAL');
      assert.equal(result.export_verification.status, 'sanctioned_block');
    }
  });

  it('retains party and list attribution under the byte cap and skips external work on exact hits', async () => {
    const before = [calls, received.length];
    const r = await audit({
      supplier_name: '青'.repeat(200), supplier_name_en: 'a'.repeat(200),
      beneficiary_name: 'Baoding LYSZD Trade and Business Co., Ltd.',
      manufacturer_name: '三河市戎邦光电设备股份有限公司',
      exporter_name: 'ANGLO-CARIBBEAN CO., LTD.',
      include_trade_signals: true,
    });
    assert.deepEqual(r.sanctions_screening.exact_parties, ['beneficiary', 'exporter', 'manufacturer']);
    assert.ok(r.sanctions_screening.uflpa_hit && r.sanctions_screening.ofac_sdn_hit);
    assert.equal(r.payment_review.action, 'STOP');
    assert.deepEqual([calls, received.length], before);
    assert.ok(r.meta.compacted);
  });

  it('separates candidate review, native-only coverage and actual exact matches', async () => {
    const candidate = await audit({ supplier_name: 'Baoding LYSZD Mold Co. Ltd.' });
    assert.equal(candidate.sanctions_screening.status, 'POSSIBLE_MATCH_REVIEW');
    assert.equal(candidate.sanctions_screening.uflpa_hit, false);
    assert.equal(candidate.payment_review.action, 'HOLD');
    const chinese = await audit({ supplier_name: '青芒有限公司', provided_bol_count: 3,
      claimed_certifications: ['ISO 9001'], business_scope: '不含生产，不涉及制造、加工' });
    assert.equal(chinese.entity_profile.classification, 'insufficient_signals');
    assert.equal(chinese.sanctions_screening.status, 'LIMITED_COVERAGE');
    assert.equal(chinese.export_verification.status, 'reported_unverified');
    assert.equal(chinese.payment_review.action, 'HOLD');
    assert.notEqual(chinese.risk_level, 'LOW');
    const header = await audit({ supplier_name: 'Entity Name' });
    assert.equal(header.sanctions_screening.hits.length, 0);
    const alias = await audit({ supplier_name: 'Hesheng Silicon Industry (Shanshan) Co.' });
    assert.equal(alias.sanctions_screening.hits[0]?.match_type, 'EXACT_ALIAS');
  });

  it('holds payment once a clear snapshot ages past seven days and still stops exact matches', async t => {
    const cutoff = Date.parse(runtime.sanctionsStore.syncedAt) + 7 * 86_400_000;
    let now = cutoff;
    t.mock.method(Date, 'now', () => now);
    const seller = { supplier_name: 'Example Packing Services', provided_bol_count: 0 };
    const fresh = await audit(seller);
    assert.equal(fresh.sanctions_screening.refresh_required, false);
    assert.equal(fresh.payment_review.action, 'VERIFY_BEFORE_PAYMENT');
    now++;
    const stale = await audit(seller);
    assert.equal(stale.sanctions_screening.refresh_required, true);
    assert.equal(stale.payment_review.action, 'HOLD');
    const hit = await audit({ ...seller, uscc: '9113100033607322XK' });
    assert.equal(hit.sanctions_screening.refresh_required, true);
    assert.equal(hit.payment_review.action, 'STOP');
  });

  it('holds a third-party payee without asserting fraud and never promotes caller B/L counts', async () => {
    const r = await audit({ ...SUPPLIER_AUDIT_SEO_METADATA.inputExample,
      beneficiary_name: 'Other Services Limited', provided_bol_count: 42, include_trade_signals: true });
    assert.equal(r.payment_review.action, 'HOLD');
    assert.deepEqual(r.payment_review.different_names, ['beneficiary']);
    assert.notEqual(r.export_verification.status, 'verified_direct_exporter');
    assert.equal(r.export_verification.trade_signals, undefined);
    const same = await audit({ ...SUPPLIER_AUDIT_SEO_METADATA.inputExample, provided_bol_count: 7 });
    assert.equal(same.export_verification.status, 'reported_unverified');
    assert.notEqual(same.risk_level, 'LOW');
  });

  it('caches only successful opt-in signals by seller and year and keeps import lines out of B/L counts', async () => {
    const args = { supplier_name: '比亚迪股份有限公司', supplier_name_en: 'BYD Company', include_trade_signals: true };
    const before = calls;
    for (const item of [args, { ...args, city_or_address: 'Shenzhen' }]) {
      const r = await audit(item);
      assert.equal(r.export_verification.trade_signals?.us_import_lines, 76);
      assert.equal(r.export_verification.direct_us_bol_count, null);
      assert.notEqual(r.risk_level, 'LOW');
    }
    assert.deepEqual(received, ['BYD Company']);
    assert.equal(calls, before);
  });

  it('skips both trade providers on every pre-existing payment hold, including a cached seller', async () => {
    const before = [calls, received.length];
    for (const fields of [
      { supplier_name: 'BYD Company', exporter_name: 'Separate Export Services' },
      { manufacturer_name: 'Separate Industrial Company' },
      { supplier_name: '中文限定供应商公司' },
      { city_or_address: 'Room 218 Shenzhen', product_category: 'furniture' },
      { city_or_address: 'Shenzhen', product_category: 'furniture', claimed_direct_us_exports: true, provided_bol_count: 0 },
    ]) {
      for (const include_trade_signals of [true, false]) {
        const r = await audit({ supplier_name: 'Example Manufacturing Ltd.', ...fields, include_trade_signals });
        assert.equal(r.payment_review.action, 'HOLD');
        assert.equal(r.export_verification.trade_signals, undefined);
        assert.ok(!r.data_sources_used.some(s => /Tendata|External B\/L/.test(s)));
        assert.deepEqual([calls, received.length], before);
      }
    }
    const claimed = await audit({ supplier_name: '中文限定供应商公司', provided_bol_count: 3, include_trade_signals: true });
    assert.equal(claimed.export_verification.status, 'reported_unverified');
    assert.equal(claimed.risk_level, 'MEDIUM');
    assert.deepEqual([calls, received.length], before);
  });

  it('shares pending free signals but isolates caller evidence, failures and later retries', async t => {
    let requests = 0;
    const rt = createAppRuntime({ configOverrides, tradeSignalFetcher: async (_name, year) => {
      if (++requests === 1) throw new Error('Private company and credential details');
      return { year, company_candidates: 1, us_import_lines: 2, name_match_in_sample: true };
    } });
    t.after(() => rt.close());
    const run = (count: number) => rt.supplierAuditService.audit(Input.parse({
      supplier_name: 'Repeated Example Ltd.', include_trade_signals: true, provided_bol_count: count,
    }));
    await Promise.all(Array.from({ length: 8 }, (_, i) =>
      assert.rejects(run(i), { message: 'Trade signals temporarily unavailable. No charge.' })));
    assert.equal(requests, 1);
    const results = await Promise.all(Array.from({ length: 8 }, (_, i) => run(i)));
    assert.equal(requests, 2);
    for (const [i, { output: r }] of results.entries()) {
      assert.equal(r.export_verification.direct_us_bol_count, i);
      assert.equal(r.export_verification.trade_signals?.us_import_lines, 2);
      assert.notEqual(r.export_verification.status, 'verified_direct_exporter');
      assert.match(r.payment_review.next_step, /original B\/L/);
    }
    await run(8);
    assert.equal(requests, 2);
  });

  it('bounds distinct sellers in flight, still coalesces duplicates at capacity and releases every slot', async t => {
    let requests = 0;
    const rt = createAppRuntime({ configOverrides, tradeSignalFetcher: async (_name, year) => {
      requests++;
      await new Promise(resolve => setImmediate(resolve));
      return { year, company_candidates: 0, us_import_lines: 0, name_match_in_sample: false };
    } });
    t.after(() => rt.close());
    const run = (id: number) => rt.supplierAuditService.audit(Input.parse({
      supplier_name: 'Bounded Example ' + id, include_trade_signals: true,
    }));
    const batch = Promise.all([...Array.from({ length: 16 }, (_, i) => run(i)), run(0)]);
    await assert.rejects(run(16), /busy.*No charge/);
    const done = await batch;
    assert.equal(requests, 16);
    assert.equal(done.length, 17);
    const result = await run(16);
    assert.equal(requests, 17);
    assert.equal(result.output.export_verification.direct_us_bol_count, null);
    assert.match(result.output.payment_review.next_step, /shipper|agency/i);
  });

  it('caps queries at USD 0, rejects malformed counts and never escalates to a paid detail lookup', async () => {
    const routes: string[] = [];
    let total = -1;
    const fetcher = tendataFetcher({
      createBudgetGuard: amount => { assert.equal(amount, 0); return {}; },
      createCircuitBreaker: () => ({ isOpen: () => false, recordFailure: () => {}, recordSuccess: () => {} }),
      runMonidRest: async ({ endpoint, input, maxCost }, opts) => {
        assert.equal(maxCost, 0);
        assert.equal(opts.authorizedMaxCostUsd, 0);
        routes.push(endpoint);
        if (endpoint === '/v2/trade/row-count') assert.deepEqual(input, { body: {
          catalog: 'imports', countryOfOriginCode: 'CHN', countryOfDestinationCode: 'USA',
          exporter: 'BYD Company', startDate: '2025-01-01', endDate: '2025-12-31',
        } });
        return { ok: true, status: 'COMPLETED', totalCostUsd: 0, attempts: [{ unresolved: false }],
          output: endpoint === '/v2/company/list' ? { total: 1, content: [{ country: 'CHN', name: 'BYD COMPANY' }] } : { total } };
      },
    }, 'fake');
    await assert.rejects(fetcher('BYD Company', 2025));
    total = 0;
    const zero = await fetcher('BYD Company', 2025);
    assert.equal(zero.us_import_lines, 0);
    assert.ok(zero.name_match_in_sample);
    assert.deepEqual(routes, ['/v2/company/list', '/v2/trade/row-count', '/v2/company/list', '/v2/trade/row-count']);
  });

  it('isolates an all-null directory page from other sellers, real zeroes and genuine source errors', async t => {
    const blank = { page: null, size: null, total: null, content: null, stats: null };
    let failures = 0, requests = 0;
    let page: object = blank, lines = 0;
    const fetcher = tendataFetcher({
      createBudgetGuard: () => ({}),
      createCircuitBreaker: () => ({
        isOpen: () => failures >= 6, recordFailure: () => { failures++; }, recordSuccess: () => {},
      }),
      runMonidRest: async ({ endpoint }) => {
        requests++;
        return { ok: true, status: 'COMPLETED', totalCostUsd: 0, attempts: [{ unresolved: false }],
          output: endpoint === '/v2/company/list' ? page : { total: lines } };
      },
    }, 'fake');
    const rt = createAppRuntime({ configOverrides, tradeSignalFetcher: fetcher });
    t.after(() => rt.close());
    const run = (i: number) => rt.supplierAuditService.audit(Input.parse({
      supplier_name: 'Directory Example ' + i, include_trade_signals: true,
    }));
    for (let i = 0; i < 7; i++) {
      lines = i % 2;
      await assert.rejects(run(i), /company.*English legal name.*include_trade_signals=false.*No charge/);
    }
    assert.equal(requests, 14);
    assert.equal(failures, 0);
    page = { page: 1, size: 3, total: 0, content: [], stats: null };
    const known = await run(0);
    assert.equal(requests, 16);
    assert.equal(known.output.export_verification.trade_signals?.company_candidates, 0);
    assert.equal(known.output.export_verification.trade_signals?.us_import_lines, 0);
    assert.equal(known.output.export_verification.direct_us_bol_count, null);
    page = { ...blank, total: 1 };
    await assert.rejects(run(7), /temporarily unavailable/);
    page = blank;
    lines = -1;
    await assert.rejects(run(8), /temporarily unavailable/);
    assert.equal(failures, 2);
  });

  it('confines the gateway to two zero-cost requests, original receipts and bounded JSON', async t => {
    const base = 'https://api.monid.ai';
    const goodId = '01JGXYZABCDEFGHJKMNPQRSTV1';
    let mode = 'ok', sent = 0, gets = 0;
    const post = { method: 'POST', headers: { Authorization: 'Bearer fake', 'Idempotency-Key': 'example' } };
    const get = { method: 'GET', headers: { Authorization: 'Bearer fake' } };
    type Transport = (url: string, options: RequestInit) => Promise<Response>;
    let selected: Transport | undefined;
    let spec: object | undefined;
    let count = 0;
    t.mock.method(globalThis, 'fetch', async (url: string, init: RequestInit) => {
      sent++;
      assert.equal(init.redirect, 'error');
      assert.equal(new Headers(init.headers).get('authorization'), 'Bearer fake');
      assert.ok(init.signal);
      if (init.method === 'GET') {
        gets++;
        assert.equal(url, base + '/v1/runs/' + goodId);
      } else {
        assert.equal(url, base + '/v1/run');
      }
      if (mode === 'limited') return new Response('', { status: 429, headers: { 'retry-after': '15' } });
      if (mode === 'large') return new Response(' '.repeat(200_000) + '{}');
      const parsed = init.method === 'GET' ? spec : JSON.parse(String(init.body));
      const endpoint = parsed.endpoint;
      const output = endpoint === '/v2/company/list'
        ? { total: 1, content: [{ country: 'CHN', name: 'BYD Company' }] } : { total: 76 };
      return Response.json({ provider: 'tendata', endpoint, runId: goodId, status: 'COMPLETED', output,
        ...(mode === 'download' && { output: { ...output, data: { download_link: 'https://example.com/' } } }),
        ...(mode === 'unsettled' && init.method !== 'GET' ? {} : { cost: { currency: 'USD', value: mode === 'negative' ? -1 : 0 } }),
      });
    });
    const gateway = {
      createBudgetGuard: () => ({}),
      createCircuitBreaker: () => ({ isOpen: () => false, recordFailure: () => {}, recordSuccess: () => {} }),
      runMonidRest: async (input: { provider: string; endpoint: string; maxCost: number; tag: string; input: object }, opts: Record<string, unknown>) => {
        const { provider, endpoint, maxCost, tag } = input;
        const body = { provider, endpoint, maxCost, tag, input: input.input };
        const send = opts.fetchImpl as Transport;
        assert.equal(typeof send, 'function');
        assert.equal(opts.historyDir, false);
        assert.equal(opts.baseUrl, base);
        if (mode === 'unsettled' && endpoint === '/v2/company/list') {
          return { ok: true, status: 'COMPLETED', output: { total: 0, content: [] }, totalCostUsd: 0, attempts: [{ unresolved: false }] };
        }
        selected = send;
        spec = body;
        const r = await send(base + '/v1/run', { ...post, body: JSON.stringify(body) });
        const response = await r.json() as { output: unknown };
        if (mode === 'ok') {
          const calls = sent;
          await assert.rejects(send('https://example.com/data', get));
          await assert.rejects(send(base + '/v1/runs/01JGXYZABCDEFGHJKMNPQRSTV2', get));
          await assert.rejects(send(base + '/v1/run', { ...post, body: JSON.stringify({ ...body, maxCost: 1 }) }));
          await assert.rejects(send(base + '/v1/run', { ...post, body: JSON.stringify({ ...body, endpoint: '/v2/trade' }) }));
          await assert.rejects(send(base + '/v1/run', { ...post, body: JSON.stringify(body) }));
          assert.equal(sent, calls);
        }
        return { ok: true, status: 'COMPLETED', output: response.output, totalCostUsd: 0, attempts: [{ unresolved: false }] };
      },
    };
    const lookup = tendataFetcher(gateway, 'fake');
    assert.equal((await lookup('BYD Company', 2025)).us_import_lines, 76);
    assert.equal(sent, 2);
    await assert.rejects(selected!(base + '/v1/runs/' + goodId, get));
    assert.equal(sent, 2);
    for (mode of ['limited', 'large', 'download', 'negative']) {
      count = sent;
      await assert.rejects(lookup('BYD Company', 2025));
      assert.equal(sent - count, 2);
    }
    mode = 'unsettled';
    assert.equal((await lookup('BYD Company', 2025)).us_import_lines, 76);
    assert.equal(gets, 1);
  });

  it('refuses an over-budget receipt and caches only valid name-linked trade evidence', async () => {
    let attempts = 0;
    const rt = createAppRuntime({ configOverrides, externalTradeFetcher: async () => {
      attempts++;
      return { sourceName: 'fixture', actualCostUsd: attempts === 1 ? 0.08 : 0.01, bolCount: 8, matchedName: 'Unit Test Molding' };
    } });
    try {
      const item = Input.parse({ supplier_name: 'Unit Test Molding' });
      await assert.rejects(rt.supplierAuditService.audit(item), BudgetGuardError);
      const live = await rt.supplierAuditService.audit(item);
      assert.equal(live.upstreamCostUsd, 0.01);
      assert.equal(live.output.export_verification.status, 'verified_direct_exporter');
      assert.equal((await rt.supplierAuditService.audit(item)).upstreamCostUsd, 0);
      assert.equal(attempts, 2);
    } finally { rt.close(); }
  });
});

describe('Federal snapshot extraction', () => {
  it('rejects headers, keeps nested parentheses and merges repeated statutory entries', () => {
    const row = (name: string) => '<tr><td>' + name + '</td><td>June 21, 2022</td></tr>';
    const entries = parseUflpaHtml('<tr><th>Entity Name</th><th>Effective Date</th></tr>' +
      row('Company (Branch) (including one alias: ABC (Branch) Co.) and subsidiaries') + row('Company (Branch)'));
    assert.equal(entries.length, 1);
    assert.deepEqual(entries[0]?.aliases, ['ABC (Branch) Co.']);
  });

  it('streams only organization identities, dropping weak aliases, people and non-USCC IDs', async () => {
    const name = (label: string, weak: boolean) => '<name><isPrimary>true</isPrimary><isLowQuality>' + weak +
      '</isLowQuality><translations><translation><isPrimary>true</isPrimary><formattedFullName>' + label +
      '</formattedFullName></translation></translations></name>';
    const doc = '<identityDocument><type>Tax ID</type><documentNumber>123456781234567890</documentNumber><isValid>true</isValid></identityDocument>';
    const xml = '<sanctionsData><entities><entity id="1"><generalInfo><entityType>Individual</entityType></generalInfo></entity>' +
      '<entity id="2"><generalInfo><entityType>Entity</entityType></generalInfo><sanctionsPrograms><sanctionsProgram>T</sanctionsProgram></sanctionsPrograms>' +
      '<names>' + name('公司甲', false) + name('weak', true) + '</names><identityDocuments>' + doc +
      '</identityDocuments></entity></entities></sanctionsData>';
    const bytes = Buffer.from(xml);
    const split = bytes.indexOf('公') + 1;
    const { entries } = await parseOfac(Readable.from([bytes.subarray(0, split), bytes.subarray(split)]));
    assert.equal(entries.length, 1);
    assert.equal(entries[0]?.name, '公司甲');
    assert.deepEqual(entries[0]?.aliases, []);
    assert.equal(entries[0]?.usccs, undefined);
    await assert.rejects(parseOfac(Readable.from([bytes.subarray(0, split)])));
  });
});
