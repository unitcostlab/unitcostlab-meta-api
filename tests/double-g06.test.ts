import assert from 'node:assert/strict';
import { after, describe, it, type TestContext } from 'node:test';
import { AjvJsonSchemaValidator } from '@modelcontextprotocol/sdk/validation/ajv';
import type { JsonSchemaType } from '@modelcontextprotocol/sdk/validation';
import { loadConfig } from '../src/config.js';
import { createAppRuntime } from '../src/core/runtime.js';
import { createHttpApp } from '../src/shells/http-server.js';
import type { EntityDomainConsistencyOutput } from '../src/tools/entity-domain-consistency/schema.js';
import type { OssPackageHealthOutput } from '../src/tools/oss-package-health-audit/schema.js';
import type { ShopifyCatalogDiffOutput } from '../src/tools/shopify-catalog-diff/schema.js';
import { ShopifyCatalogDiffService, type ShopifyCatalogServiceDeps } from '../src/tools/shopify-catalog-diff/service.js';
import { compareShopifyPeriod } from '../src/tools/shopify-catalog-diff/shopify-period.js';
import { freshStorefrontRead } from '../src/tools/shopify-catalog-diff/storefront-identity.js';
import type { StorefrontNetwork } from '../src/tools/shopify-catalog-diff/storefront-observation.js';

process.env.LOG_SILENT = '1';
const config = loadConfig();
const at = (minutes: number) => new Date(Date.now() - 60_000 * minutes).toISOString();
const today = at(0).slice(0, 10);
const registryCalls: string[] = [];
type PeriodClient = {
  apiKey: string; balance: () => number; send: (url: string, options: RequestInit) => Promise<Response>;
};
function createFixture(variantRequest?: ShopifyCatalogServiceDeps['variantRequest'], nativeNpm = false,
  expose?: (client: PeriodClient) => void) {
  const rt = createAppRuntime({
    configOverrides: {
      ledgerDbPath: ':memory:', htsDbPath: ':memory:', auth: { ...config.auth, required: true },
      x402: { ...config.x402, enabled: false }, llm: { ...config.llm, apiKey: '' },
    },
    rdapFetcher: async () => ({ status: 'OK', registrationDate: '2012-01-01', registrar: 'fixture' }),
    dnsResolver: async () => ({ status: 'OK', hasMx: true, hasSpf: true, hasDmarc: true }),
    websiteProbeFetcher: async () => { throw new Error('offline'); },
    shopifyCatalogFetcher: async () => { throw new Error('offline'); },
    ossRegistryFetcher: nativeNpm ? undefined : async (_ecosystem, name, version) => {
      assert.ok(version);
      registryCalls.push(name + '@' + version);
      return {
        status: 'FOUND', resolvedVersion: version, latestVersion: version, license: 'MIT', lastPublishedDate: today,
        deprecated: false, maintainerCount: 4, openssfScore: 8, checkedAt: at(0),
        manifest: { name, version, engines: { node: '>=20' }, peerDependencies: { framework: '^18' } },
      };
    },
    osvBatchFetcher: nativeNpm ? undefined : async rows => ({ status: 'CHECKED', vulnsByIndex: rows.map(() => []) }),
  });
  after(() => rt.close());
  if (variantRequest) rt.shopifyCatalogDiffService = new ShopifyCatalogDiffService({ variantRequest });
  assert.equal(rt.config.ledgerDbPath, ':memory:');
  assert.equal(rt.config.htsDbPath, ':memory:');
  const { rawKey } = rt.creditLedger.createAccount({ label: 'g06-isolated', initialCredits: 1000 });
  const balance = () => rt.creditLedger.getBalanceByRawKey(rawKey).creditsRemaining;
  const app = createHttpApp(rt);
  expose?.({ apiKey: rawKey, balance, send: async (url, options) => app.request(url, options) });
  let serial = 0;
  return <T>(slug: string, price: number, maxBytes: number) => async (body: object, status = 200, mcpName?: string): Promise<T> => {
    const initial = balance();
    const response = await app.request('/v1/' + slug, {
      method: 'POST', headers: {
        'content-type': 'application/json', authorization: 'Bearer ' + rawKey, 'idempotency-key': 'g06-' + ++serial,
      }, body: JSON.stringify(body),
    });
    const text = await response.text();
    assert.equal(response.status, status, text);
    assert.equal(initial - balance(), status === 200 ? price : 0);
    if (status === 200) {
      assert.equal(response.headers.get('x-upstream-cost-usd'), '0.000000');
      assert.ok(Buffer.byteLength(text) <= maxBytes);
    }
    const result = JSON.parse(text);
    if (mcpName) {
      const rpc = async (method: string, params: object) => {
        const response = await app.request('/mcp', {
          method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream',
            authorization: 'Bearer ' + rawKey, 'idempotency-key': 'g06-' + ++serial },
          body: JSON.stringify({ jsonrpc: '2.0', id: serial, method, params }),
        });
        assert.equal(response.status, 200);
        return (await response.json() as { result: {
          tools: Array<{ name: string; inputSchema: JsonSchemaType; outputSchema: JsonSchemaType }>;
          isError?: boolean; structuredContent: Record<string, unknown>; content: Array<{ text: string }>;
        } }).result;
      };
      const tool = (await rpc('tools/list', {})).tools.find(t => t.name === mcpName)!;
      const validator = new AjvJsonSchemaValidator();
      assert.ok(validator.getValidator(tool.inputSchema)(JSON.parse(JSON.stringify(body))).valid);
      const called = await rpc('tools/call', { name: mcpName, arguments: body });
      assert.ok(!called.isError, called.content[0]?.text);
      assert.equal(initial - balance(), price * 2);
      assert.ok(validator.getValidator(tool.outputSchema)(called.structuredContent).valid);
      for (const field of ['payment_review', 'packages', 'coverage', 'merchant_actions']) {
        if (field in result) assert.deepEqual(called.structuredContent[field], result[field]);
      }
    }
    return result;
  };
}
const pay = createFixture()<EntityDomainConsistencyOutput>('entity-domain-consistency', 8, 3072);
const audit = createFixture()<OssPackageHealthOutput>('oss-package-health-audit', 4, 6144);
const compare = createFixture()<ShopifyCatalogDiffOutput>('shopify-catalog-diff', 5, 8192);

describe('#10 AP reconciliation', () => {
  const vendor = {
    vendor_ref: 'vend-A', destination_ref: 'dest_One', contact_ref: 'contact_A',
    payee: 'Oak Ceramic Supply Ltd', domain: 'oakceramics.com', verified_at: at(600),
  };
  const invoice = { vendor_ref: vendor.vendor_ref, invoice_ref: 'bill-A', currency: 'USD' };
  const instruction = {
    ...invoice, order_ref: 'order-A', payee: vendor.payee, amount_minor: 8000,
    destination_ref: vendor.destination_ref, requested_at: at(60),
  };
  const bill = { ...invoice, open_minor: 10000, captured_at: at(10), pending: [{ order_ref: 'order-B', amount_minor: 2000 }] };
  const records = { vendor, bill, instruction };
  const request = { claimed_entity_name: vendor.payee, website_domain: vendor.domain, contact_email: 'ap@oakceramics.com',
    include_website_probe: false, payment_records: records };
  const review = async (rows: object, extra = {}) => (await pay({ ...request, ...extra, payment_records: rows })).payment_review;

  it('detects a same-name destination swap without a change flag and binds a callback to the exact corrected order', async () => {
    const unknown = await pay({ ...request, payment_records: undefined, previous_verified_payee_name: vendor.payee,
      payee_or_beneficiary_name: vendor.payee, previous_verified_domain: vendor.domain });
    assert.equal(unknown.payment_review.action, 'COLLECT_EVIDENCE');
    const clean = await review(records);
    assert.equal(clean.reconciliation?.status, 'RECONCILED');
    assert.equal(clean.reconciliation?.unreserved_minor, 8000);
    assert.equal(clean.bank_details_changed, false);
    const changed = { ...instruction, destination_ref: 'dest_Two' };
    const swapped = { ...records, instruction: changed };
    const hold = await review(swapped);
    assert.equal(hold.action, 'HOLD_AND_CALL_BACK');
    assert.equal(hold.payee_changed, false);
    assert.equal(hold.bank_details_changed, true);
    assert.deepEqual(hold.reconciliation?.issues, ['CALLBACK_MISSING']);
    assert.ok((await review(swapped, { bank_details_changed: false })).reconciliation?.issues.includes('CHANGE_FLAG_CONFLICT'));
    const callback = { contact_ref: vendor.contact_ref, instruction: changed, confirmed_at: at(15) };
    const checked = await review({ ...swapped, callback });
    assert.equal(checked.action, 'VERIFY_DOCUMENTS');
    assert.equal(checked.reconciliation?.status, 'VERIFY_BANK_PROOF');
    assert.equal((await review({ ...swapped, callback }, { reply_to_domain: '0akceramics.com' })).action, 'HOLD_AND_CALL_BACK');
    for (const mismatch of [
      { contact_ref: 'new_channel' }, { confirmed_at: at(90) }, { instruction },
      { instruction: { ...changed, invoice_ref: 'bill-X' } }, { instruction: { ...changed, amount_minor: 7999 } },
    ]) {
      assert.equal((await review({ ...swapped, callback: { ...callback, ...mismatch } })).action, 'HOLD_AND_CALL_BACK');
    }
    assert.doesNotMatch(JSON.stringify(await pay({ ...request, payment_records: swapped })), /dest_Two|contact_A|bill-A/);
  });

  it('nets pending orders, holds a one-cent excess and refuses stale, mismatched or duplicate reservations', async () => {
    const proposed = { ...records, instruction: { ...instruction, amount_minor: 8001 } };
    const hold = await review(proposed);
    assert.equal(hold.action, 'HOLD_AND_CALL_BACK');
    assert.equal(hold.reconciliation?.reduce_by_minor, 1);
    assert.deepEqual((await review(proposed, { claimed_country: 'CA' })).reconciliation, hold.reconciliation);
    assert.equal((await review(records)).reconciliation?.reduce_by_minor, 0);
    assert.equal((await review({ ...records, bill: { ...bill, open_minor: 0 } })).reconciliation?.reduce_by_minor, 8000);
    for (const change of [
      { bill: undefined }, { vendor: undefined }, { vendor: { ...vendor, vendor_ref: 'vend-B' } },
      { vendor: { ...vendor, verified_at: at(45) } }, { bill: { ...bill, captured_at: at(70) } },
      { bill: { ...bill, currency: 'CAD' } }, { bill: { ...bill, pending: [...bill.pending, ...bill.pending] } },
      { bill: { ...bill, pending: [{ order_ref: instruction.order_ref, amount_minor: 300 }] } },
      { instruction: { ...instruction, requested_at: at(5000) } },
    ]) assert.equal((await review({ ...records, ...change })).action, 'HOLD_AND_CALL_BACK');
    await pay({ ...request, payee_name: 'Other Supplier' }, 400);
    await pay({ ...request, payment_records: { ...records, instruction: { ...instruction, destination_ref: '123456789' } } }, 400);
    await pay({ ...request, payment_records: { ...records, bill: { ...bill, pending: Array(33).fill(bill.pending[0]) } } }, 400);
    await pay({ ...request, payment_records: { ...records, bill: { ...bill, currency: 'ZZZ' },
      instruction: { ...instruction, currency: 'ZZZ' } } }, 400);
    await pay({ ...request, require_live_evidence: true, include_website_probe: true }, 503);
  });

  it('joins redacted AP exports by order and invoice, checks control totals, callback, minor units and the prior channel', async () => {
    const send = createFixture()<EntityDomainConsistencyOutput>('entity-domain-consistency', 8, 3072);
    const cols = 'Vendor ID,Invoice ID,Payment ID,Currency Code,Payment Amount';
    const orderCols = cols + ',Beneficiary Name,Destination ID,Requested At';
    const order = 'vend-A,bill-A,order-A,USD,80.00,"' + vendor.payee + '",dest_Two,' + instruction.requested_at;
    const rows = {
      order_ref: instruction.order_ref, as_of: bill.captured_at,
      vendors: 'supplier_id,vendor_name,website_domain,destination_id,contact_id,verified_at\n' +
        [vendor.vendor_ref, vendor.payee, vendor.domain, vendor.destination_ref, vendor.contact_ref, vendor.verified_at].join(','),
      bills: 'vendor_id\tinvoice_id\tcurrency\topen_amount\tpending_count\tpending_total\nvend-A\tbill-A\tUSD\t100.00\t2\t20',
      instructions: orderCols + '\n' + order,
      pending: cols + '\nvend-A,bill-A,order-B,USD,12.31\nvend-A,bill-A,order-C,USD,7.69',
      callbacks: orderCols + ',Contact ID,Confirmed At\n' + order + ',contact_A,' + at(30),
    };
    const body = { ...request, payment_records: undefined, ap_exports: rows };
    const check = async (delta: object) => (await send({ ...body, ap_exports: { ...rows, ...delta } })).payment_review;
    const checked = (await send(body, 200, 'check_entity_domain_consistency')).payment_review;
    assert.equal(checked.action, 'VERIFY_DOCUMENTS');
    assert.equal(checked.reconciliation?.reserved_minor, 2000);
    assert.equal(checked.reconciliation?.unreserved_minor, 8000);
    assert.doesNotMatch(JSON.stringify(checked), /contact_A|dest_Two|bill-A|order-C/);
    assert.deepEqual((await check({ pending: rows.pending + '\nvend-B,bill-B,order-Z,USD,100' })).reconciliation, checked.reconciliation);
    const oneCent = await check({ bills: rows.bills.replace('100.00', '99.99') });
    assert.equal(oneCent.action, 'HOLD_AND_CALL_BACK');
    assert.equal(oneCent.reconciliation?.reduce_by_minor, 1);
    for (const delta of [
      { callbacks: undefined }, { callbacks: rows.callbacks.replace('contact_A', 'contact_B') },
      { callbacks: rows.callbacks.replace('order-A', 'order-B') }, { callbacks: rows.callbacks.replace('80.00', '80.01') },
      { vendors: rows.vendors.replace('vend-A', 'vend-B') }, { bills: rows.bills.replace('bill-A', 'bill-B') }, { as_of: at(70) },
    ]) assert.equal((await check(delta)).action, 'HOLD_AND_CALL_BACK');
    for (const delta of [
      { pending: undefined }, { pending: cols }, { pending: rows.pending.replace('12.31', '12.30') },
      { pending: rows.pending.replace('order-C', 'order-B') }, { pending: rows.pending.replace('USD', 'JPY') },
      { pending: rows.pending.replace('vend-A', 'vend-X') }, { instructions: rows.instructions.replace('80.00', '80.001') },
      { vendors: rows.vendors.replace('contact_id', 'phone_number') }, { callbacks: rows.callbacks.replace('dest_Two', '0012345678') },
      { bills: rows.bills.replace('USD', 'ZZZ') }, { as_of: at(10).replace('Z', '+99:99') },
      { instructions: rows.instructions + '\n' + order },
      { pending: rows.pending + Array.from({ length: 99 }, (_, i) => '\nvend-Z,bill-Z,other-' + i + ',USD,25').join('') },
    ]) await send({ ...body, ap_exports: { ...rows, ...delta } }, 400);
    const clear = await check({ pending: cols, bills: rows.bills.replace('2\t20', '0\t0') });
    assert.equal(clear.reconciliation?.unreserved_minor, 10000);
    await send({ ...body, payment_records: records }, 400);
  });
});

describe('#11 direct install gates', () => {
  const name = 'demo-client';
  const lock = {
    lockfileVersion: 3, packages: {
      '': { dependencies: { [name]: '^1.0.0' }, engines: { node: '>=18' } },
      'node_modules/demo-client': { version: '1.0.0' },
      'node_modules/framework': { version: '18.3.0' },
      'node_modules/plugin': { version: '4.2.0', peerDependencies: { [name]: '<1.5' } },
    },
  };
  const evidence = { checked_at: at(0), license: 'MIT', last_published_date: today, deprecated: false, openssf_score: 8, known_vulns: [] };
  const release = (version: string, node = '>=18', peer = '^18') => ({
    ecosystem: 'npm', name, version, provided_metadata: {
      ...evidence, checked_version: version, npm_manifest: {
        name, version, license: 'MIT', engines: { node }, peerDependencies: { framework: peer },
      },
    },
  });
  const installed = release('1.0.0');
  const unsafe = { ...installed, provided_metadata: { ...installed.provided_metadata,
    known_vulns: [{ id: 'TEST-1', severity: 'HIGH', fixed_version: '1.1.0' }] } };
  const request = { include_live_lookup: false, node_version: '20.12.2', npm_lock: lock,
    packages: [unsafe, release('1.1.0', '>=22'), release('1.2.0', '>=18', '^19'), release('1.3.0'), release('1.5.0')] };

  it('V0544 stops contradictory locked requirements, root peers and a publication after the observation', async () => {
    const single = { ...request, packages: [installed] };
    const update = (extra: object, root = {}) => ({ ...lock, packages: { ...lock.packages,
      '': { ...lock.packages[''], ...root }, 'node_modules/demo-client': { version: '1.0.0', ...extra } } });
    assert.equal((await audit(single)).packages[0]?.next_action, 'PIN');
    const checks = [];
    for (const body of [
      ({ ...single, npm_lock: update({ engines: { node: '>=22' } }) }),
      ({ ...single, npm_lock: update({ peerDependencies: { framework: '^19' } }) }),
      ({ ...single, npm_lock: update({}, { peerDependencies: { [name]: '^2' } }) }),
      ({ ...single, npm_lock: update({ peerDependencies: { framework: '^19' } }), packages: [{
        ...installed, provided_metadata: { ...installed.provided_metadata, npm_manifest: {
          ...installed.provided_metadata.npm_manifest, peerDependencies: undefined,
        } },
      }] }),
      ...[at(5), at(-60)].map(last_published_date => ({ ...single, packages: [{ ...installed,
        provided_metadata: { ...installed.provided_metadata, last_published_date, checked_at: at(10) } }] })),
    ]) checks.push(await audit(body));
    assert.deepEqual(checks.map(o => o.packages[0]?.next_action === 'PIN'), Array(6).fill(false));
    assert.ok(checks.every(o => o.overall_verdict !== 'APPROVED' && o.packages[0]?.install_check?.status !== 'COMPATIBLE'));
  });

  it('rejects unparseable observation and publication offsets before billing', async () => {
    for (const key of ['checked_at', 'last_published_date']) {
      await audit({ ...request, packages: [{ ...installed, provided_metadata: {
        ...installed.provided_metadata, [key]: at(10).replace('Z', '+99:99'),
      } }] }, 400);
    }
  });

  it('finds the first audited fix compatible with Node, the lock range and forward and reverse peers', async () => {
    const result = await audit(request);
    assert.equal(result.overall_verdict, 'BLOCK_RECOMMENDED');
    assert.deepEqual(result.packages[0]?.upgrade_path, { target_version: '1.3.0', package_index: 3 });
    assert.deepEqual([1, 2, 4].map(i => result.packages[i]?.install_check?.problems[0]?.check),
      ['engines.node', 'peerDependencies.framework', 'plugin.peerDependencies']);
    assert.equal((await audit({ ...request, node_version: '22.0.0' })).packages[0]?.upgrade_path?.target_version, '1.1.0');
    const project = { ...lock, packages: { ...lock.packages, 'node_modules/framework': { version: '19.0.0' } } };
    assert.equal((await audit({ ...request, npm_lock: project })).packages[0]?.upgrade_path?.target_version, '1.2.0');
    const range = { ...lock, packages: { ...lock.packages, '': { dependencies: { [name]: '~1.0.0' } } } };
    assert.equal((await audit({ ...request, npm_lock: range })).packages[0]?.upgrade_path, undefined);
    const unrelated = { ...lock, packages: { ...lock.packages, 'node_modules/other': { version: '9.9.9' } } };
    assert.deepEqual((await audit({ ...request, npm_lock: unrelated })).packages[0]?.upgrade_path, result.packages[0]?.upgrade_path);
  });

  it('keeps a clean OSV row from overriding an unbound, stale, yanked, archived or conflicting release', async () => {
    const good = release('1.3.0');
    for (const changes of [
      { checked_at: at(1500) }, { checked_at: undefined }, { checked_at: at(-90) }, { npm_manifest: undefined },
      { known_vulns: undefined }, { yanked: true }, { license: 'Apache-2.0' },
    ]) {
      const candidate = { ...good, provided_metadata: { ...good.provided_metadata, ...changes } };
      const out = await audit({ ...request, packages: [unsafe, candidate] });
      assert.notEqual(out.packages[1]?.next_action, 'PIN');
      assert.equal(out.packages[0]?.upgrade_path, undefined);
    }
    const repo = { package_index: 0, official_link_verified: true, archived: true };
    const archived = { ...request, packages: [good], release_checks: { as_of: today, repositories: [repo] } };
    assert.equal((await audit(archived)).packages[0]?.next_action, 'REVIEW_MAINTENANCE');
    await audit({ ...archived, release_checks: { as_of: today, repositories: [repo, repo] } }, 400);
    await audit({ ...request, packages: [{ ...good, name: 'other' }] }, 400);
    await audit({ ...request, packages: [{ ...good, version: '2.0.0' }] }, 400);
    const altered = { ...good, provided_metadata: { ...good.provided_metadata, license: 'ISC',
      npm_manifest: { ...good.provided_metadata.npm_manifest, license: 'ISC' } } };
    const conflict = await audit({ ...request, packages: [unsafe, good, altered] });
    assert.equal(conflict.summary.approved, 0);
    assert.equal(conflict.packages[0]?.upgrade_path, undefined);
  });

  it('holds the candidate when the same package has unresolved archival evidence', async () => {
    const repo = { package_index: 0, official_link_verified: true, archived: true };
    const out = await audit({ ...request, packages: [unsafe, release('1.3.0')], release_checks: { as_of: today, repositories: [repo] } });
    assert.equal(out.packages[0]?.upgrade_path, undefined);
    assert.notEqual(out.packages[1]?.next_action, 'PIN');
  });

  it('does not claim project compatibility without the target runtime even with no explicit engines constraint', async () => {
    const unlocked = { ...lock, packages: { ...lock.packages, '': { dependencies: { [name]: '^1.0.0' } } } };
    const unknown = await audit({ ...request, node_version: undefined, npm_lock: unlocked, packages: [{
      ...installed, provided_metadata: { ...installed.provided_metadata,
        npm_manifest: { ...installed.provided_metadata.npm_manifest, engines: undefined } },
    }] });
    assert.equal(unknown.packages[0]?.next_action, 'COMPLETE_EVIDENCE');
  });

  it('reads package-lock v3 directly only on opt-in, using a local registry fixture, and rechecks tarball identity', async () => {
    const input = { npm_lock: lock, node_version: '20.0.0' };
    await audit(input, 400);
    assert.equal(registryCalls.length, 0);
    const out = await audit({ ...input, include_live_lookup: true });
    assert.deepEqual(registryCalls, ['demo-client@1.0.0']);
    assert.equal(out.packages[0]?.next_action, 'PIN');
    const swapped = { ...lock, packages: { ...lock.packages, 'node_modules/demo-client': { version: '1.0.0', integrity: 'different' } } };
    const mismatch = await audit({ ...input, npm_lock: swapped, include_live_lookup: true });
    assert.equal(mismatch.packages[0]?.next_action, 'COMPLETE_EVIDENCE');
    assert.equal(mismatch.packages[0]?.install_check?.problems[0]?.check, 'LOCK_INTEGRITY');
    assert.equal(registryCalls.length, 1);
  });

  it('reuses real npm, OSV and deps.dev response shapes to screen a second project in the same request budget', async t => {
    const calls: string[] = [];
    let hit = true, score = 8, blocked = false, future = false, incomplete = false;
    const pin = '1.0.0', latest = '1.3.0';
    const repo = (v: string) => 'github.com/example/' + (v === pin ? 'prior' : 'client');
    t.mock.method(globalThis, 'fetch', async (url: string, init: RequestInit) => {
      calls.push(url);
      const body = init.body && JSON.parse(String(init.body));
      if (url.startsWith('https://registry.npmjs.org/' + name + '/')) {
        const version = url.endsWith('/latest') ? latest : pin;
        return Response.json({ name, version, license: 'MIT', engines: { node: '>=18' },
          peerDependencies: { framework: '^18' }, maintainers: [{}, {}] });
      }
      if (url.endsWith('/querybatch')) {
        assert.deepEqual(body.queries, [pin, latest].map(version => ({ package: { name, ecosystem: 'npm' }, version })));
        return Response.json({ results: incomplete ? [{}] :
          [hit ? { vulns: [{ id: 'TEST-1' }] } : {}, blocked ? { vulns: [{ id: 'TEST-2' }] } : {}] });
      }
      if (url.endsWith('/query')) return Response.json({ vulns: [{
        id: 'TEST-1', database_specific: { severity: 'HIGH' }, affected: [{
          package: { name, ecosystem: 'npm' }, ranges: [{ type: 'SEMVER', events: [{ introduced: '0' }, { fixed: '1.1.0' }] }],
        }],
      }] });
      if (url.endsWith('/versionbatch')) {
        assert.equal(body.requests.length, 2);
        return Response.json({ responses: body.requests.reverse().map((request: { versionKey: { version: string } }) => ({
          request, version: { versionKey: request.versionKey, publishedAt: at(future && request.versionKey.version === latest ? -60 : 60),
            relatedProjects: [{ relationType: 'SOURCE_REPO', relationProvenance: 'SLSA_ATTESTATION',
              projectKey: { id: repo(request.versionKey.version) } }] },
        })) });
      }
      if (url.endsWith('/projectbatch')) {
        assert.equal(body.requests.length, 2);
        return Response.json({ responses: body.requests.reverse().map((request: { projectKey: { id: string } }) => ({
          request, project: { projectKey: request.projectKey, scorecard: {
            date: today, overallScore: request.projectKey.id === repo(latest) ? score : 9.7,
          } },
        })) });
      }
      return assert.fail('Unexpected URL ' + url);
    });
    const live = () => createFixture(undefined, true)<OssPackageHealthOutput>('oss-package-health-audit', 4, 6144);
    const read = live();
    const input = { include_live_lookup: true, node_version: '20.12.2', npm_lock: lock };
    const out = await read(input);
    assert.equal(calls.length, 6);
    assert.equal(out.overall_verdict, 'BLOCK_RECOMMENDED');
    assert.equal(out.packages[0]?.next_action, 'TEST_VERSION');
    assert.deepEqual(out.packages[0]?.upgrade_path, { package_index: 1, target_version: latest });
    assert.equal(out.packages[1]?.security.scorecard_repository, repo(latest));
    assert.equal(out.packages[1]?.security.openssf_score, score);
    const dependent = { ...input, npm_lock: { ...lock, packages: { ...lock.packages,
      'node_modules/plugin': { version: '4.2.0', peerDependencies: { [name]: '<1.3' } },
    } } };
    const reverse = await read(dependent);
    assert.equal(reverse.packages[0]?.upgrade_path, undefined);
    assert.equal(reverse.packages[1]?.install_check?.problems[0]?.check, 'plugin.peerDependencies');
    assert.equal(calls.length, 8);
    blocked = true;
    assert.equal((await read(input)).packages[0]?.upgrade_path, undefined);
    hit = false;
    const clean = await read(dependent);
    assert.equal(clean.summary.total_packages, 1);
    assert.equal(clean.overall_verdict, 'APPROVED');
    hit = true; blocked = false; score = 1.5;
    assert.equal((await live()(input)).packages[0]?.upgrade_path, undefined);
    score = 8; future = true;
    assert.equal((await live()(input)).packages[0]?.upgrade_path, undefined);
    incomplete = true;
    await read(input, 503);
  });

  it('joins one npm packument to its saved OSV querybatch and attested repository, without inventing a clean or scored row', async () => {
    const read = createFixture()<OssPackageHealthOutput>('oss-package-health-audit', 4, 6144);
    const versions = ['1.0.0', '1.1.0', '1.3.0', '1.5.0'];
    const projectKey = { id: 'github.com/example/client' };
    const registry = {
      name, 'dist-tags': { latest: '1.5.0' },
      versions: Object.fromEntries(versions.map(v => [v, release(v, v === '1.1.0' ? '>=22' : '>=18').provided_metadata.npm_manifest])),
      time: Object.fromEntries(versions.map(v => [v, at(400)])),
    };
    const versionRows = versions.map(version => {
      const versionKey = { system: 'NPM', name, version };
      return { request: { versionKey }, version: { versionKey, publishedAt: registry.time[version],
        relatedProjects: [{ relationType: 'SOURCE_REPO', relationProvenance: 'SLSA_ATTESTATION', projectKey }] } };
    });
    const deps_dev = {
      checked_at: at(10), versionbatch: { responses: versionRows.reverse() },
      projectbatch: { responses: [{ request: { projectKey }, project: { projectKey, scorecard: { date: at(100), overallScore: 8 } } }] },
    };
    const bundle = {
      registry, registry_at: at(20), deps_dev, osv_at: at(12),
      osv_request: { queries: versions.map(version => ({ package: { name, ecosystem: 'npm' }, version })) },
      osv_response: { results: [{ vulns: [{ id: 'TEST-1', modified: at(45) }] }, {}, {}, {}] },
    };
    const input = { npm_lock: lock, node_version: '20.12.2', include_live_lookup: false, npm_evidence: bundle };
    const out = await read(input, 200, 'audit_oss_package_health');
    assert.equal(out.meta.live_lookup_enabled, false);
    assert.equal(out.packages[0]?.security.osv_status, 'PROVIDED');
    assert.equal(out.packages[0]?.security.unknown_severity_count, 1);
    assert.equal(out.packages[0]?.upgrade_path?.target_version, '1.3.0');
    assert.equal(out.packages[2]?.security.scorecard_repository, projectKey.id);
    assert.equal(out.packages[2]?.registry_status, 'PROVIDED_ONLY');
    assert.equal(out.packages[3]?.install_check?.problems[0]?.check, 'plugin.peerDependencies');
    assert.equal((await read({ ...input, node_version: '22.0.0' })).packages[0]?.upgrade_path?.target_version, '1.1.0');
    const noRepo = { ...input, npm_evidence: { ...bundle, deps_dev: undefined } };
    assert.equal((await read(noRepo)).packages[0]?.upgrade_path, undefined);
    assert.equal((await read({ ...noRepo, min_openssf_score: 0 })).packages[0]?.upgrade_path?.target_version, '1.3.0');
    const stale = { ...bundle, osv_at: at(1500),
      registry: { ...registry, time: Object.fromEntries(versions.map(v => [v, at(1800)])) }, deps_dev: undefined };
    await read({ ...input, npm_evidence: stale, min_openssf_score: 0 }, 400);
    const expired = await read({ ...input, npm_evidence: { ...stale, osv_response: {
      results: [{ vulns: [{ id: 'TEST-1', modified: at(1600) }] }, {}, {}, {}],
    } }, min_openssf_score: 0 });
    assert.equal(expired.packages[0]?.upgrade_path, undefined);
    assert.ok(expired.packages[2]?.flags.includes('INVALID_OR_STALE_EVIDENCE'));
    const noLink = structuredClone(bundle);
    noLink.deps_dev.versionbatch.responses[1]!.version.relatedProjects[0]!.relationProvenance = 'UNVERIFIED_METADATA';
    assert.equal((await read({ ...input, npm_evidence: noLink })).packages[0]?.upgrade_path, undefined);
    for (const change of [
      { osv_response: { results: [{}] } }, { osv_response: { results: [{}, {}, { next_page_token: 'more' }, {}] } },
      { osv_request: { queries: bundle.osv_request.queries.slice(1) } }, { osv_at: at(-5) },
      { osv_request: { queries: Array(11).fill(bundle.osv_request.queries[0]) } },
      { registry: { ...registry, name: 'different' } },
      { registry: { ...registry, time: { ...registry.time, '1.3.0': at(5) } } },
      { registry: { ...registry, versions: { ...registry.versions, '1.3.0': registry.versions['1.1.0'] } } },
      { deps_dev: { ...deps_dev, versionbatch: { responses: versionRows.slice(1) } } },
      { deps_dev: { ...deps_dev, projectbatch: { responses: [] } } },
      { osv_response: { results: [{ vulns: [{ id: 'TEST-1', modified: at(-30) }] }, {}, {}, {}] } },
    ]) await read({ ...input, npm_evidence: { ...bundle, ...change } }, 400);
    await read({ ...input, include_live_lookup: true }, 400);
    await read({ ...input, packages: [installed] }, 400);
    await read({ ...input, npm_lock: undefined }, 400);
  });

  it('checks Python support and withdrawal before pinning a PyPI candidate', async () => {
    const row = { name: 'demo_python', ecosystem: 'pypi', version: '2.0.0',
      provided_metadata: { ...evidence, requires_python: '>=3.10,<3.13', yanked: false } };
    const input = { include_live_lookup: false, python_version: '3.12.1', packages: [row] };
    assert.equal((await audit(input)).overall_verdict, 'APPROVED');
    assert.equal((await audit({ ...input, python_version: '3.13.0' })).overall_verdict, 'BLOCK_RECOMMENDED');
    assert.equal((await audit({ ...input, packages: [{ ...row, provided_metadata: { ...row.provided_metadata, yanked: undefined } }] })).overall_verdict, 'UNVERIFIED');
  });
});

describe('#12 catalog evidence and price boundary', () => {
  const host = 'shop.example.com';
  const shop = { primaryDomain: { host }, currencyCode: 'USD' };
  const pageInfo = { hasNextPage: false, hasPreviousPage: false };
  const context = (minutes: number) => ({ store_domain: host, currency: 'USD', market: 'US', captured_at: at(minutes), complete: true });
  const product = (id: number, price = 20) => ({
    id, handle: 'item-' + id, title: 'Item', variants: [{ id: id * 10, price, available: true }],
  });
  const admin = {
    id: 'gid://shopify/ProductVariant/10', price: '15.00', inventoryQuantity: 4,
    inventoryItem: { unitCost: { amount: '9.51', currencyCode: 'USD' } },
    product: { id: 'gid://shopify/Product/1', status: 'ACTIVE', publishedOnPublication: true },
  };
  const merchant = { captured_at: at(20), market: 'US', fee_bps: 1000, minimum_margin_bps: 2000,
    fixed_cost_minor: 100, data: { shop, nodes: [admin] } };
  const input = { baseline_products: [product(1)], current_products: [product(1, 15)], baseline_context: context(180),
    current_context: context(25), merchant_check: merchant };
  const purchased = (id: number, amount = '20.00') => {
    const parent = 'gid://shopify/Product/' + id;
    return { title: 'Item ' + id, variantTitle: 'Blue',
      product: { id: parent, handle: 'item-' + id },
      variant: { id: 'gid://shopify/ProductVariant/' + id * 10, product: { id: parent } },
      originalUnitPriceSet: { presentmentMoney: { amount, currencyCode: 'USD' } } };
  };
  const orderReceipt = (nodes = [purchased(1)]) => ({ data: {
    shop: { primaryDomain: { host } },
    order: { createdAt: at(30 * 1440), sourceName: 'web', cancelledAt: null, test: false, edited: false,
      displayFinancialStatus: 'PAID', presentmentCurrencyCode: 'USD', shippingAddress: { countryCodeV2: 'US' },
      lineItems: { pageInfo, nodes } },
  }, extensions: { cost: { actualQueryCost: 9 } } });

  it('replays existing Online Store webhook deliveries by product time and confirms withdrawals and relistings against the current Admin revision', async () => {
    const read = createFixture()<ShopifyCatalogDiffOutput>('shopify-catalog-diff', 5, 8192);
    const domain = 'oak-supply.myshopify.com';
    const publication = { id: 'gid://shopify/Publication/123', name: 'Online Store' };
    const event = (key: string, time: string, published: string | null, price: string, id = 1) => ({
      headers: { 'X-Shopify-Event-Id': key, 'X-Shopify-Triggered-At': time, 'X-Shopify-Shop-Domain': domain,
        'X-Shopify-Topic': key.startsWith('initial') ? 'products/create' : 'products/update' },
      body: {
        id, admin_graphql_api_id: 'gid://shopify/Product/' + id, status: 'active', title: 'Sample', handle: 'item-' + id,
        published_scope: 'web', updated_at: time, published_at: published,
        variants: [{ id: id * 10, product_id: id, title: 'Blue', price, admin_graphql_api_id: 'gid://shopify/ProductVariant/' + id * 10 }],
        variant_gids: [{ admin_graphql_api_id: 'gid://shopify/ProductVariant/' + id * 10 }],
      },
    });
    const current = ({ body: p }: ReturnType<typeof event>) => ({
      id: p.admin_graphql_api_id, title: p.title, handle: p.handle, updatedAt: p.updated_at, status: 'ACTIVE',
      publishedAt: p.published_at, publishedOnPublication: !!p.published_at,
      resourcePublicationsV2: { pageInfo, nodes: [{ isPublished: !!p.published_at, publication: { id: publication.id } }] },
      variants: { pageInfo, nodes: p.variants.map(v => ({ id: v.admin_graphql_api_id, title: v.title, price: v.price, availableForSale: true })) },
    });
    const t0 = at(400), t1 = at(160), t2 = at(60);
    const initial = event('initial-1', t0, t0, '20.00');
    const remove = event('withdraw-1', t1, null, '20.00');
    const restore = event('restore-1', t2, t2, '15.00');
    const bridge = { detail: { metadata: remove.headers, payload: remove.body } };
    const request = (events: object[], nodes: object[]) => ({
      baseline_context: { captured_at: at(300), currency: 'USD' }, baseline_products: { events },
      current_context: { captured_at: at(15) }, current_products: { data: {
        shop: { ...shop, myshopifyDomain: domain }, publication, products: { pageInfo, nodes },
      } },
    });
    const withdrawn = request([bridge, initial], [current(remove)]);
    const hidden = await read(withdrawn);
    assert.equal(hidden.coverage.publication_review?.variant_counts.WITHDRAWN, 1);
    assert.equal(hidden.coverage.publication_review?.lines[0]?.withdrawn_observed_at, t1);
    assert.equal(hidden.coverage.absence_basis, 'PUBLICATION_EVENTS_AND_ADMIN');
    assert.equal(hidden.summary.removed_products_count, 1);
    assert.equal(hidden.summary.stockouts_count, 0);
    assert.equal(hidden.current_context.complete, false);
    assert.equal(hidden.coverage.comparable_assortment, false);
    const items = [restore, initial, bridge], state = current(restore);
    const body = request(items, [state]);
    const visible = await read(body, 200, 'diff_shopify_catalog');
    const history = visible.coverage.publication_review!;
    assert.equal(history.variant_counts.REPUBLISHED, 1);
    assert.equal(history.lines[0]?.republished_at, t2);
    assert.equal(history.lines[0]?.withdrawn_observed_at, t1);
    assert.equal(visible.summary.removed_products_count, 0);
    assert.equal(visible.price_changes[0]?.old_price, 20);
    assert.equal(visible.price_changes[0]?.new_price, 15);
    assert.equal(visible.price_changes[0]?.delta_pct, -25);
    assert.doesNotMatch(JSON.stringify(visible), /X-Shopify-|restore-1|initial-1/);
    const later = await read({ ...body, baseline_context: { currency: 'USD', captured_at: t1 } });
    assert.equal(later.coverage.publication_review?.variant_counts.PUBLISHED, 1);
    assert.equal(later.summary.price_cuts_count, 0);
    const unchanged = event('initial-2', t0, t0, '17.00', 2);
    const control = await read(request([bridge, unchanged, restore, initial], [current(unchanged), state]));
    assert.deepEqual(control.price_changes, visible.price_changes);
    assert.equal(control.coverage.publication_review?.variant_counts.LISTED, 1);
    const wrongVariant = { ...state, variants: { pageInfo, nodes: [{ ...state.variants.nodes[0], id: 'gid://shopify/ProductVariant/11' }] } };
    const partial = structuredClone(withdrawn);
    partial.current_products.data.products.pageInfo.hasNextPage = true;
    const flaggedPartial = { ...withdrawn, current_context: { ...withdrawn.current_context, complete: false } };
    const older = at(3900), revoked = at(3600);
    const pastRemoval = event('old-remove', revoked, null, '20.00');
    const stale = { ...request([event('initial-old', older, older, '20.00'), pastRemoval], [current(pastRemoval)]),
      baseline_context: { captured_at: at(3800), currency: 'USD' }, current_context: { captured_at: at(3000) } };
    const otherChannel = { ...state, resourcePublicationsV2: { pageInfo, nodes: [
      { isPublished: true, publication: { id: 'gid://shopify/Publication/777' } },
    ] } };
    for (const bad of [
      partial, flaggedPartial, stale, request([bridge, initial], []), request([initial], [current(remove)]), request([restore, bridge], [state]),
      request([initial, restore], [state]), request(items, [wrongVariant]), request(items, [otherChannel]),
      request(items, [{ ...state, variants: { pageInfo, nodes: [{ ...state.variants.nodes[0], price: '14.99' }] } }]),
      request(items, [{ ...state, variants: { ...state.variants, pageInfo: { ...pageInfo, hasNextPage: true } } }]),
      request(items, [{ ...state, updatedAt: at(20) }]), request(items, [{ ...state, publishedOnPublication: false }]),
    ]) {
      const held = await read(bad);
      assert.ok(held.coverage.publication_review!.variant_counts.RECHECK > 0);
      assert.equal(held.summary.removed_products_count, 0);
      assert.equal(held.summary.price_cuts_count, 0);
    }
    const badDelivery = (change: object) => request([{ ...remove, body: { ...remove.body, ...change } }, initial], [current(remove)]);
    for (const bad of [
      badDelivery({ published_scope: 'global' }), badDelivery({ variant_gids: [] }), badDelivery({ published_at: at(-30) }),
      request([initial, event('initial-again', t1, null, '20.00')], [current(remove)]),
      request([initial, remove, remove], [current(remove)]), request(Array(129).fill({}), [state]),
      request([{ ...initial, headers: { ...initial.headers, 'X-Shopify-Shop-Domain': 'other.myshopify.com' } }], [state]),
      request([{ ...initial, headers: { ...initial.headers, 'X-Shopify-Triggered-At': t0.replace('Z', '+99:99') } }], [state]),
      { ...body, baseline_context: { captured_at: at(300), currency: 'CAD' } },
      { ...body, current_products: { data: { ...body.current_products.data, publication: { ...publication, name: 'POS' } } } },
      { ...body, current_products: [product(1)] }, { ...body, verify_missing: true }, { ...body, include_compact_snapshot: true },
    ]) await read(bad, 400);
  });

  it('compares a native paid order to a current same-country catalog, separating price evidence and missing variants', async () => {
    const visits: string[] = [];
    const read = createFixture(async (url) => {
      visits.push(url);
      return { ok: false, status: 404, finalUrl: url, contentType: 'text/html', truncated: false,
        bodyText: '<script>Shopify.country = "US"; Shopify.currency = {"active":"USD"};</script>' };
    })<ShopifyCatalogDiffOutput>('shopify-catalog-diff', 5, 8192);
    const receipt = orderReceipt([purchased(1), purchased(2, '32.50')]);
    const body = { baseline_products: receipt, current_products: [product(1, 15)], current_context: { ...context(10), complete: false } };
    const out = await read(body, 200, 'diff_shopify_catalog');
    assert.equal(visits.length, 0);
    assert.equal(out.coverage.order_comparison?.ordered_at, receipt.data.order.createdAt);
    assert.equal(out.coverage.order_comparison?.basis, 'SHOPIFY_ORDER_ORIGINAL_UNIT');
    assert.deepEqual(out.coverage.order_comparison?.lines, [
      { product_id: '1', variant_id: '10', original_price: 20, current_price: 15, status: 'OBSERVED' },
      { product_id: '2', variant_id: '20', original_price: 32.5, current_price: null, status: 'MISSING_FROM_CAPTURE' },
    ]);
    assert.equal(out.summary.price_cuts_count, 1);
    assert.equal(out.price_changes[0]?.delta_pct, -25);
    assert.equal(out.price_changes[0]?.was_available, null);
    assert.equal(out.summary.removed_products_count, 0);
    assert.equal(out.summary.stockouts_count, 0);
    assert.deepEqual(out.coverage.recheck, [{ product: '2', variant: '20' }]);
    assert.doesNotMatch(JSON.stringify(out), /shippingAddress|customer|actualQueryCost/);
    const changed = await read({ ...body, baseline_products: orderReceipt([purchased(1, '12.50')]) });
    assert.equal(changed.price_changes[0]?.direction, 'INCREASE');
    assert.equal(changed.price_changes[0]?.delta_pct, 20);
    assert.deepEqual((await read({ ...body, current_products: [product(3, 5), product(1, 15)] })).coverage.order_comparison,
      out.coverage.order_comparison);
    const checked = await read({ ...body, current_context: context(10), verify_missing: true });
    assert.deepEqual(visits, ['https://' + host + '/products/item-2?variant=20&country=US']);
    assert.equal(checked.coverage.order_comparison?.lines[1]?.status, 'NOT_VISIBLE_AT_URL');
    assert.equal(checked.summary.removed_products_count, 0);
    assert.equal(checked.coverage.comparable_assortment, false);
    const order = receipt.data.order;
    for (const changes of [
      { sourceName: 'pos' }, { edited: true }, { test: true }, { cancelledAt: at(30) }, { displayFinancialStatus: 'REFUNDED' },
      { shippingAddress: { countryCodeV2: 'CA' } }, { shippingAddress: { countryCodeV2: 'US', address1: 'private' } },
      { createdAt: at(5) }, { createdAt: at(20).replace('Z', '+99:99') }, { presentmentCurrencyCode: 'CAD' },
      { lineItems: { ...order.lineItems, pageInfo: { ...pageInfo, hasNextPage: true } } },
      { lineItems: { pageInfo, nodes: [purchased(1), purchased(1)] } },
      { lineItems: { pageInfo, nodes: [{ ...purchased(1), product: purchased(2).product }] } },
      { lineItems: { pageInfo, nodes: [{ ...purchased(1), originalUnitPriceSet: undefined }] } },
      { lineItems: { pageInfo, nodes: [{ ...purchased(1), variant: null }] } },
      { lineItems: { pageInfo, nodes: Array.from({ length: 7 }, (_, i) => purchased(i + 1)) } },
    ]) await read({ ...body, baseline_products: { data: { ...receipt.data, order: { ...order, ...changes } } } }, 400);
    for (const changes of [
      { baseline_context: context(20) }, { current_context: undefined }, { current_context: { ...context(5), store_domain: 'other.example.com' } },
      { current_products: [{ ...product(1), id: undefined }] }, { current_products: [{ ...product(1), variants: product(2).variants }] },
      { current_products: [product(1, 15.001)] },
      { baseline_products: { ...receipt, errors: [{ message: 'partial' }] } },
    ]) await read({ ...body, ...changes }, 400);
    assert.equal(visits.length, 1);
  });

  it('checks a single order against its authorized variant link in one GET and never treats fallback markup as a confirmed current quote', async () => {
    const body = { baseline_products: orderReceipt(), store_domain: host, verify_missing: true };
    const canonical = '<link rel="canonical" href="https://' + host + '/products/item-1">';
    const market = '<script>Shopify.country="US";Shopify.currency={"active":"USD"};</script>';
    const variant = '<script type="application/json">{"id":1,"variants":[{"id":10,"price":1500}]}</script>';
    const listing = '<script type="application/ld+json">{"@type":"Product","offers":[{"@type":"Offer","url":"/products/item-1?variant=10","priceCurrency":"USD","price":"15.00"}]}</script>';
    const full = canonical + market + variant + listing;
    let page = full, status = 200;
    const visits: string[] = [];
    const read = createFixture(async (url, opts) => {
      visits.push(url);
      assert.equal(opts?.maxRedirects, 0);
      assert.equal(opts?.timeoutMs, 4500);
      assert.equal(opts?.maxBytes, 1_500_000);
      return { ok: status === 200, status, finalUrl: url, contentType: 'text/html', truncated: false, bodyText: page };
    })<ShopifyCatalogDiffOutput>('shopify-catalog-diff', 5, 8192);
    await read({ ...body, verify_missing: undefined }, 400);
    await read({ ...body, store_domain: 'other.example.com' }, 400);
    await read({ ...body, baseline_products: orderReceipt([purchased(1), purchased(2)]) }, 400);
    assert.equal(visits.length, 0);
    const out = await read(body);
    assert.deepEqual(visits, ['https://' + host + '/products/item-1?variant=10&country=US']);
    assert.equal(out.meta.mode, 'LIVE_STORE_DIFF');
    assert.equal(out.coverage.direct_check?.status, 'RECOVERED');
    assert.equal(out.current_context.captured_at, out.coverage.direct_check?.checked_at);
    assert.equal(out.current_context.complete, false);
    assert.equal(out.summary.price_cuts_count, 1);
    assert.equal(out.price_changes[0]?.old_price, 20);
    assert.equal(out.price_changes[0]?.new_price, 15);
    assert.equal(out.price_changes[0]?.available, null);
    for (const invalid of [
      full.replace('USD', 'CAD'), full.replace('country="US"', 'country="CA"'), full.replace('variant=10', 'variant=11'),
      full.replace('"id":10', '"id":11'), full.replace('priceCurrency":"USD', 'priceCurrency":"CAD'), full + listing,
      market + variant + listing, canonical + market + listing, canonical + market + variant, full.replace('1500', '900'),
    ]) {
      page = invalid;
      const held = await read(body);
      assert.equal(held.coverage.order_comparison?.lines[0]?.current_price, null);
      assert.equal(held.summary.price_cuts_count, 0);
      assert.equal(held.summary.removed_products_count, 0);
    }
    page = market; status = 410;
    const missing = await read(body);
    assert.equal(missing.coverage.order_comparison?.lines[0]?.status, 'NOT_VISIBLE_AT_URL');
    assert.equal(missing.summary.removed_products_count, 0);
    status = 429;
    await read(body, 503);
    assert.equal(visits.length, 13);
  });

  it('T180 does not treat a plain array, missing variant or replay as proof of removal', async () => {
    const arrays = { baseline_products: [product(1), product(2)], current_products: [product(1, 15)] };
    const out = await compare(arrays);
    assert.equal(out.summary.removed_products_count, 0);
    assert.equal(out.coverage.baseline_only_unconfirmed, 1);
    assert.deepEqual(out.coverage.recheck, [{ product: '2' }]);
    assert.equal(out.current_context.complete, false);
    assert.equal(out.verdict, 'PARTIAL_COVERAGE');
    assert.equal(out.summary.price_cuts_count, 1);
    assert.equal((await compare({ ...arrays, baseline_context: { complete: true } })).summary.removed_products_count, 0);
    await compare({ ...arrays, baseline_context: context(30) }, 400);
    const extra = product(1);
    extra.variants.push({ id: 77, price: 30, available: true });
    const variant = await compare({ ...arrays, baseline_products: [extra] });
    assert.equal(variant.summary.removed_variants_count, 0);
    assert.equal(variant.coverage.unconfirmed_variants, 1);
    assert.deepEqual(variant.coverage.recheck, [{ product: '1', variant: '77' }]);
    const saved = await compare({ current_products: [product(1), product(2)], include_compact_snapshot: true });
    const next = await compare({ ...arrays, baseline_context: saved.current_context, current_context: { complete: true } });
    assert.equal(next.coverage.comparable_assortment, false);
    assert.equal(next.summary.removed_products_count, 0);
    await compare({ ...arrays, current_context: { captured_at: at(-15) } }, 400);
    await compare({ ...arrays, current_products: [{ ...product(3), variants: product(1).variants }] }, 400);
    await compare({ ...arrays, current_products: [product(1), { ...product(3), variants: product(1).variants }] }, 400);
  });

  it('joins native Storefront pages only across contiguous cursors, matching shop, market, time and nested coverage', async () => {
    const page = (id: number, minutes: number, after: string | null, endCursor: string | null) => ({
      captured_at: at(minutes), after, data: { shop, localization: { country: { isoCode: 'US' } }, products: {
        pageInfo: { ...pageInfo, hasPreviousPage: !!after, hasNextPage: !!endCursor, endCursor },
        nodes: [{ ...product(id), variants: { pageInfo, nodes: [{
          id: 'gid://shopify/ProductVariant/' + (id * 10), availableForSale: true, price: { amount: '18.00', currencyCode: 'USD' },
        }] } }],
      } },
    });
    const first = page(1, 25, null, 'p1'), second = page(2, 24, 'p1', null);
    const full = { baseline_context: context(300), baseline_products: [product(1), product(2), product(3)], current_products: { pages: [first, second] } };
    const result = await compare(full);
    assert.equal(result.coverage.comparable_assortment, true);
    assert.equal(result.summary.removed_products_count, 1);
    assert.equal(result.summary.in_stock_price_cuts_count, 2);
    assert.equal(result.current_context.store_domain, host);
    assert.equal(result.current_context.market, 'US');
    assert.doesNotMatch(JSON.stringify(result), /endCursor|afterCursor/);
    const partial = await compare({ ...full, current_products: { pages: [first] } });
    assert.equal(partial.summary.removed_products_count, 0);
    assert.equal(partial.coverage.baseline_only_unconfirmed, 2);
    for (const fields of [
      { after: 'wrong' }, { captured_at: at(60) }, { errors: [{ message: 'timeout' }] },
      { data: { ...second.data, shop: { primaryDomain: { host: 'other.example.com' } } } },
      { data: { ...second.data, localization: { country: { isoCode: 'CA' } } } },
    ]) await compare({ ...full, current_products: { pages: [first, { ...second, ...fields }] } }, 400);
    const clipped = structuredClone(second);
    clipped.data.products.nodes[0]!.variants.pageInfo.hasNextPage = true;
    assert.equal((await compare({ ...full, current_products: { pages: [first, clipped] } })).summary.removed_products_count, 0);
    await compare({ ...full, current_products: { pages: Array(7).fill(first) } }, 400);
    await compare({ ...full, current_products: { pages: [{ ...first, captured_at: at(25).replace('Z', '+99:99') }, second] } }, 400);
  });

  it('reconstructs a requested instant from one authorized dbt history export with no prior catalog and checks current overlaps', async () => {
    const read = createFixture()<ShopifyCatalogDiffOutput>('shopify-catalog-diff', 5, 8192);
    const split = at(120);
    const head = 'store_domain,market,currency,product_id,id,dbt_valid_from,dbt_valid_to,variant_price,availableForSale';
    const rows = [
      [host, 'US', 'USD', 1, 10, at(360), split, '20.00', 1].join(','),
      [host, 'US', 'USD', 1, 'gid://shopify/ProductVariant/10', split, '', '15.00', 1].join(','),
      [host, 'US', 'USD', 2, 20, at(360), split, '25.00', 0].join(','),
    ];
    const raw = [head, ...rows].join('\r\n');
    const body = { ...input, baseline_context: { captured_at: at(180) }, baseline_products: raw };
    const out = await read(body, 200, 'diff_shopify_catalog');
    assert.equal(out.summary.price_cuts_count, 1);
    assert.equal(out.coverage.history?.historical_only, 1);
    assert.deepEqual(out.coverage.history?.source_lines, [2]);
    assert.equal(out.summary.removed_products_count, 0);
    const hold = out.merchant_actions![0]!;
    assert.equal(hold.action, 'HOLD_BELOW_FLOOR');
    assert.equal(hold.raise_by_minor, 2);
    assert.equal((await read({ ...body, baseline_context: { captured_at: split } })).summary.price_cuts_count, 0);
    assert.deepEqual((await read({ ...body, baseline_products: [head, ...rows.slice(0, 2)].join('\n').replaceAll(',', '\t') })).price_changes, out.price_changes);
    for (const bad of [
      [head, ...rows.slice(1)].join('\n'), raw.replace('US,', 'CA,'), raw.replace(host, 'different.example.com'),
      raw.replace('USD,1,10', 'USD,2,10'), raw.replace('15.00', '15.01'), raw.replace(split, at(60)),
      raw.replace('20.00', 'NaN'), raw.replace('Z', '+99:99'), raw.replace('gid:', '1gid:'),
    ]) await read({ ...body, baseline_products: bad }, 400);
    await read({ ...body, baseline_context: context(180) }, 400);
    await read({ ...body, verify_missing: true, merchant_check: undefined }, 400);
    const overLimit = [head, rows[0], ...Array.from({ length: 500 }, (_, i) =>
      [host, 'US', 'USD', 2, 500 + i, at(360), split, '25.00', 0].join(','))].join('\n');
    await read({ ...body, baseline_products: overLimit }, 400);
  });

  it('rechecks one authorized missing variant at its direct same-market URL, with no deletion inference', async () => {
    const visits: string[] = [];
    const market = '<script>Shopify.country = "US"; Shopify.currency = {"active":"USD"};</script>';
    const canonical = '<link rel="canonical" href="https://' + host + '/products/item-1">';
    const item = '<script type="application/json">{"id":1,"variants":[{"id":10}]}</script>';
    let page = canonical + market + item, status = 200, truncated = false;
    const probe = createFixture(async (url, opts) => {
      visits.push(url);
      assert.equal(opts?.maxBytes, 1_500_000);
      assert.equal(opts?.maxRedirects, 0);
      assert.equal(opts?.timeoutMs, 4500);
      return { ok: status === 200, status, finalUrl: url, contentType: 'text/html', bodyText: page, truncated };
    })<ShopifyCatalogDiffOutput>('shopify-catalog-diff', 5, 8192);
    const body = { ...input, merchant_check: undefined, baseline_products: [product(1), product(2)],
      current_products: [product(3)], verify_missing: true };
    await probe({ ...body, verify_missing: undefined });
    const stale = await probe({ ...body, baseline_context: context(3100), current_context: context(2000) });
    assert.equal(stale.coverage.direct_check?.status, 'RECHECK');
    assert.equal(visits.length, 0);
    const found = await probe(body);
    assert.deepEqual(visits, ['https://' + host + '/products/item-1?variant=10&country=US']);
    assert.equal(found.coverage.direct_check?.status, 'RECOVERED');
    assert.equal(found.current_context.complete, false);
    assert.equal(found.summary.removed_products_count, 0);
    for (const mismatch of [
      canonical + market.replace('US', 'CA') + item, canonical + market.replace('USD', 'CAD') + item,
      canonical + market + item.replace('10', '11'), canonical + item, canonical + market + item.replace('1,', '2,'),
      canonical + market + item + item.replace('10', '20'), canonical.replace('item-1', 'other') + market + item,
      market + item,
      canonical + market + item.replace('{"id":10}', Array.from({ length: 51 }, (_, i) => JSON.stringify({ id: i + 10 })).join(',')),
    ]) {
      page = mismatch;
      assert.equal((await probe(body)).coverage.direct_check?.status, 'RECHECK');
    }
    page = market + '<script>ShopifyAnalytics.meta = {"product":{"id":1,"variants":[{"id":10}]},"page":{"pageType":"product","resourceId":1}};</script>';
    assert.equal((await probe(body)).coverage.direct_check?.status, 'RECOVERED');
    status = 404;
    page = market;
    const hidden = await probe(body);
    assert.equal(hidden.coverage.direct_check?.status, 'NOT_VISIBLE_AT_URL');
    assert.equal(hidden.summary.removed_products_count, 0);
    page = '';
    assert.equal((await probe(body)).coverage.direct_check?.status, 'RECHECK');
    status = 429;
    await probe(body, 503);
    status = 200; truncated = true;
    await probe(body, 503);
    await probe({ ...body, current_products: undefined, store_domain: host }, 400);
    assert.equal(visits.length, 15);
  });

  it('finds the minimum safe price in minor units and holds on stale, missing or contradictory Admin evidence', async () => {
    const result = await compare(input);
    const action = result.merchant_actions![0]!;
    assert.equal(action.action, 'HOLD_BELOW_FLOOR');
    assert.equal(action.floor_minor, 1502);
    assert.equal(action.raise_by_minor, 2);
    assert.ok(1501 * 7000 < 1051 * 10000 && 1502 * 7000 >= 1051 * 10000);
    const reprice = async (price: number) => compare({ ...input, current_products: [product(1, price)], merchant_check: {
      ...merchant, data: { shop, nodes: [{ ...admin, price: price.toFixed(2) }] },
    } });
    assert.equal((await reprice(15.01)).merchant_actions![0]!.action, 'HOLD_BELOW_FLOOR');
    assert.equal((await reprice(15.02)).merchant_actions![0]!.action, 'WITHIN_FLOOR');
    assert.deepEqual((await compare({ ...input, current_products: [product(1, 15), product(2)] })).merchant_actions, result.merchant_actions);
    for (const changes of [
      { price: '14.99' }, { inventoryItem: null }, { inventoryQuantity: 0 }, { id: 'gid://shopify/ProductVariant/77' },
      { inventoryItem: { unitCost: { amount: '9.51', currencyCode: 'CAD' } } },
      { product: { ...admin.product, status: 'DRAFT' } },
    ]) {
      const out = await compare({ ...input, merchant_check: { ...merchant, data: { shop, nodes: [{ ...admin, ...changes }] } } });
      assert.equal(out.merchant_actions![0]!.action, 'RECHECK');
    }
    for (const change of [{ market: 'CA' }, { captured_at: at(90) }, { captured_at: at(-10) }]) {
      const out = await compare({ ...input, merchant_check: { ...merchant, ...change } });
      assert.equal(out.merchant_actions![0]!.action, 'RECHECK');
    }
    await compare({ ...input, merchant_check: { ...merchant, data: { shop, nodes: [admin, admin] } } }, 400);
    await compare({ ...input, merchant_check: { ...merchant, fee_bps: 8000 } }, 400);
  });

  it('V1199 checks a single authorized Admin response and proposed offer without dbt, a previous snapshot or a storefront read', async () => {
    const read = createFixture()<ShopifyCatalogDiffOutput>('shopify-catalog-diff', 5, 8192);
    const current = { ...admin, price: '22.00', availableForSale: true, sellableOnlineQuantity: 3,
      contextualPricing: { price: { amount: '20.00', currencyCode: 'USD' } } };
    const offer = { store_domain: host, captured_at: at(15), market: 'US', currency: 'USD',
      product_id: current.product.id, variant_id: current.id, price: '15.00' };
    const single = { store_domain: host, merchant_check: { ...merchant, data: { shop, nodes: [current] }, offer } };
    const out = await read(single, 200, 'diff_shopify_catalog');
    assert.equal(out.verdict, 'PARTIAL_COVERAGE');
    assert.equal(out.coverage.admin_current_only, true);
    assert.equal(out.coverage.matched_variants, 0);
    assert.equal(out.summary.baseline_product_count, 0);
    assert.equal(out.summary.current_product_count, 1);
    assert.equal(out.summary.current_avg_price, 20);
    assert.equal(out.summary.price_cuts_count, 0);
    assert.equal(out.summary.matched_basket_change_pct, null);
    assert.equal(out.current_context.complete, false);
    assert.equal(out.compact_current_snapshot, undefined);
    assert.deepEqual(out.merchant_actions?.[0], { index: 0, product_id: '1', variant_id: '10', basis: 'PROPOSED_OFFER',
      action: 'HOLD_BELOW_FLOOR', currency: 'USD', listed_minor: 2000, price_minor: 1500, floor_minor: 1502, raise_by_minor: 2 });
    assert.match(out.next_action, /Raise by at least 2/);
    const review = async (changes: object) => (await read({ ...single, merchant_check: { ...single.merchant_check, ...changes } })).merchant_actions![0]!;
    assert.equal((await review({ offer: { ...offer, price: '15.01' } })).action, 'HOLD_BELOW_FLOOR');
    assert.equal((await review({ offer: { ...offer, price: '15.02' } })).action, 'WITHIN_FLOOR');
    assert.equal((await review({ offer: undefined })).action, 'WITHIN_FLOOR');
    const listing = (changes: object) => ({ data: { shop, nodes: [{ ...current, ...changes }] } });
    assert.equal((await review({ offer: undefined, ...listing({ contextualPricing: { price: { amount: '15.01', currencyCode: 'USD' } } }) })).action, 'HOLD_BELOW_FLOOR');
    assert.equal((await review(listing({ price: '40.00' }))).action, 'HOLD_BELOW_FLOOR');
    for (const changes of [
      { product_id: 'gid://shopify/Product/2' }, { variant_id: 'gid://shopify/ProductVariant/11' },
      { currency: 'CAD' }, { market: 'CA' }, { store_domain: 'other.example.com' }, { captured_at: at(90) },
      { captured_at: at(-1) }, { price: '15.023' },
    ]) assert.equal((await review({ offer: { ...offer, ...changes } })).action, 'RECHECK');
    for (const changes of [
      { availableForSale: false }, { sellableOnlineQuantity: 0 }, { inventoryQuantity: 0 }, { inventoryItem: null },
      { contextualPricing: null }, { availableForSale: undefined, sellableOnlineQuantity: undefined },
      { contextualPricing: { price: { amount: '20', currencyCode: 'CAD' } } },
      { product: { ...current.product, publishedOnPublication: false } },
    ]) assert.equal((await review(listing(changes))).action, 'RECHECK');
    assert.equal((await review({ captured_at: at(1500) })).action, 'RECHECK');
    await read({ ...single, store_domain: 'other.example.com' }, 400);
    await read({ ...single, current_context: context(20) }, 400);
    await read({ ...single, include_compact_snapshot: true }, 400);
    await read({ ...single, merchant_check: { ...single.merchant_check, captured_at: at(-10) } }, 400);
    await read({ ...single, merchant_check: { ...single.merchant_check, errors: [{ message: 'partial' }] } }, 400);
  });

  it('pauses promotion only when a complete observed absence agrees with the Admin publication state', async () => {
    const missing = { ...input, current_products: [product(2)] };
    const archived = { ...admin, product: { ...admin.product, status: 'ARCHIVED', publishedOnPublication: false } };
    const verified = { ...missing, merchant_check: { ...merchant, data: { shop, nodes: [archived] } } };
    assert.equal((await compare(missing)).merchant_actions![0]?.action, 'RECHECK');
    assert.equal((await compare(verified)).merchant_actions![0]?.action, 'PAUSE_PROMOTION');
    const gap = await compare({ ...verified, current_context: { ...verified.current_context, complete: undefined } });
    assert.equal(gap.merchant_actions![0]?.action, 'RECHECK');
    assert.equal(gap.summary.removed_products_count, 0);
    const stillVisible = { ...product(1), variants: [{ id: 11, price: 20, available: true }] };
    assert.equal((await compare({ ...verified, current_products: [stillVisible] })).merchant_actions![0]?.action, 'RECHECK');
    await compare({ store_domain: host, limit: 10 }, 503);
  });
});

describe('#12 authorized foreground storefront period', () => {
  const domain = 'lamps.example.com';
  const plan = { store_domain: domain, interval_minutes: 30, authorized_public_reads: true };
  const scope = '<script>Shopify.shop = "lamps.myshopify.com"; Shopify.country = "US"; ' +
    'Shopify.currency = {"active":"USD","rate":"1.0"}; Shopify.routes.root = "/";</script>';
  const direct = '/products/shade?variant=20&country=US';
  const path = '/products.json?limit=4';
  const product = (id: number, handle: string, states: Array<[string, number, number | null, boolean]>) => ({
    id, handle, title: handle, body_html: 'not exported', options: [{ position: 1, name: 'Size', values: states.map(s => s[0]) }],
    variants: states.map(([size, amount, reference, available], i) => ({
      product_id: id, id: id * 10 + i, title: size, option1: size, option2: null, option3: null,
      price: amount.toFixed(2), compare_at_price: reference?.toFixed(2) ?? null, available,
    })),
  });
  const shade = product(2, 'shade', [['One', 20, null, true]]);
  const items = (second: boolean) => [product(1, 'lamp', second
    ? [['S', 22.99, 30, true], ['M', 10, null, false], ['L', 40, 50, true]]
    : [['S', 23, null, true], ['M', 50, null, true], ['L', 40, null, true]]), ...second ? [] : [shade]];
  const ajax = (p: ReturnType<typeof product>) => ({
    ...p, variants: p.variants.map(v => ({ ...v, options: [v.title], price: Math.round(Number(v.price) * 100),
      compare_at_price: v.compare_at_price === null ? null : Math.round(Number(v.compare_at_price) * 100) })).reverse(),
  });
  type Page = { status: number; body: string; headers: Record<string, string> };
  type Edit = (path: string, page: Page, second: boolean) => void;
  function period(t: TestContext) {
    const now = Date.now() - 12 * 3600_000;
    t.mock.timers.enable({ apis: ['Date'], now });
    const visits: string[] = [], posts: Array<{ status: number; charged: number; body: Record<string, unknown> }> = [];
    let second = false, edit: Edit = () => {}, baselineCount = 0;
    const network: StorefrontNetwork = {
      lookupFn: async name => { assert.equal(name, domain); return [{ address: '93.184.216.34' }]; },
      fetchImpl: async (target, options) => {
        assert.equal(options.redirect, 'manual');
        assert.equal(options.method, 'GET');
        assert.ok(options.signal);
        const headers = new Headers(options.headers as Record<string, string>);
        assert.equal(headers.get('cache-control'), 'no-cache');
        assert.equal(headers.has('authorization') || headers.has('cookie'), false);
        assert.equal(new URL(target).origin, 'https://' + domain);
        const key = target.slice(('https://' + domain).length);
        visits.push(key);
        const products = items(second), item = products.find(p => key === '/products/' + p.handle + '.js');
        const recovery = key === direct || /^\/products\/lamp\?variant=1[01]&country=US$/.test(key);
        assert.ok(key === '/' || key === path || recovery || item);
        const page = {
          status: recovery ? 404 : 200,
          headers: { 'content-type': key === path || item ? 'application/json' : 'text/html', date: new Date().toUTCString() },
          body: key === path ? JSON.stringify({ products }) : item ? JSON.stringify(ajax(item)) : scope,
        };
        edit(key, page, second);
        return new Response(page.body, { status: page.status, headers: page.headers });
      },
    };
    let client!: PeriodClient;
    const replay = createFixture((target, options) => freshStorefrontRead(target, { ...options, ...network }),
      false, c => { client = c; })<ShopifyCatalogDiffOutput>('shopify-catalog-diff', 5, 8192);
    const run = (modify: Edit = () => {}, change: object = {}, lag = 0) => {
      second = false;
      edit = modify;
      const submitted = posts.length;
      return compareShopifyPeriod({ ...plan, ...change }, {
        ...network, apiKey: client.apiKey,
        onBaseline: saved => {
          baselineCount++;
          assert.equal(second, false);
          assert.equal(saved.current_context.captured_at, new Date().toISOString());
          assert.equal(saved.current_context.complete, false);
          assert.equal(posts.length, submitted);
          saved.compact_current_snapshot[0]!.variants[0]!.price = 0; // exported copy cannot poison the comparison
        },
        waitUntil: async target => { t.mock.timers.tick(target + lag - Date.now()); second = true; },
        send: async (url, init) => {
          assert.equal(url, 'https://api.unitcostlab.com/v1/shopify-catalog-diff');
          assert.equal(init.redirect, 'error');
          assert.match(new Headers(init.headers).get('idempotency-key')!, /^shopify-[a-f0-9]{64}$/);
          const initial = client.balance();
          const res = await client.send(url, init);
          posts.push({ status: res.status, charged: initial - client.balance(), body: JSON.parse(String(init.body)) });
          return res;
        },
      });
    };
    return { run, now, visits, posts, replay, client, baselines: () => baselineCount };
  }

  it('collects two native public captures from just a domain, ranks the available cent cut and checks the lost URL once', async t => {
    const f = period(t), { baseline, current, report } = await f.run();
    assert.deepEqual(f.visits, ['/', path, '/products/lamp.js', '/products/shade.js', '/', path, '/products/lamp.js', direct]);
    assert.equal(f.baselines(), 1);
    assert.equal(f.posts.length, 1);
    assert.equal(f.posts[0]!.charged, 5);
    assert.doesNotMatch(JSON.stringify(f.posts[0]!.body), /body_html|not exported|ama_live_/);
    assert.equal(f.client.balance(), 995);
    assert.equal(baseline.current_context.captured_at, new Date(f.now).toISOString());
    assert.equal(current.current_context.captured_at, new Date(f.now + 1800_000).toISOString());
    assert.equal(current.evidence.catalog_http_date, new Date(Math.floor(f.now / 1000) * 1000 + 1800_000).toISOString());
    assert.equal(baseline.evidence.checked_variants, 4);
    assert.equal(current.evidence.checked_variants, 3);
    assert.equal(current.current_context.shop, 'lamps.myshopify.com');
    assert.equal(report.coverage.comparable_assortment, false);
    assert.equal(report.summary.removed_products_count, 0);
    assert.equal(report.coverage.baseline_only_unconfirmed, 1);
    assert.equal(report.coverage.direct_check?.status, 'NOT_VISIBLE_AT_URL');
    assert.equal(report.summary.stockouts_count, 1);
    assert.equal(report.summary.in_stock_price_cuts_count, 1);
    assert.deepEqual(report.price_changes.map(p => [p.variant_key, p.old_price, p.new_price, p.available]),
      [['10', 23, 22.99, true], ['11', 50, 10, false]]);
    assert.deepEqual(report.discount_changes.map(p => [p.variant_key, p.event, p.basis]),
      [['10', 'PROMO_STARTED', 'PRICE_AND_REFERENCE'], ['12', 'PROMO_STARTED', 'REFERENCE_ONLY']]);
    assert.equal(report.availability_changes[0]?.variant_key, '11');
    const body = { baseline_context: baseline.current_context, baseline_products: baseline.compact_current_snapshot,
      current_context: current.current_context, current_products: current.compact_current_snapshot, price_change_threshold_pct: 0 };
    const replay = await f.replay(body, 200, 'diff_shopify_catalog');
    assert.deepEqual(replay.price_changes, report.price_changes);
    await f.replay({ ...body, current_context: { ...body.current_context, shop: 'other.myshopify.com' } }, 400);
    await f.replay({ ...body, current_context: { ...body.current_context, complete: true } }, 400);
    assert.equal(f.visits.length, 8);
  });

  it('distinguishes recovery, invisible URLs and uncertain shop identity and skips the direct read for a fully retained sample', async t => {
    const f = period(t);
    const page = '<link rel="canonical" href="https://' + domain + '/products/shade">' + scope +
      '<script type="application/json">' + JSON.stringify(ajax(shade)) + '</script>';
    const found = await f.run((key, res) => {
      if (key === direct) { res.status = 200; res.body = page; }
    });
    assert.equal(found.report.coverage.direct_check?.status, 'RECOVERED');
    assert.equal(found.report.summary.removed_products_count, 0);
    assert.equal(found.report.summary.stockouts_count, 1);
    for (const mismatch of [
      scope.replace('lamps.myshopify', 'other.myshopify'), scope.replace('"USD"', '"CAD"'),
      scope.replace('"US"', '"CA"'), scope.replace(/Shopify\.shop[^;]+;/, ''),
    ]) {
      const check = await f.run((key, res) => { if (key === direct) res.body = mismatch; });
      assert.equal(check.report.coverage.direct_check?.status, 'RECHECK');
      assert.equal(check.report.summary.removed_products_count, 0);
    }
    const complete = await f.run((key, res, second) => {
      if (key === path && !second) res.body = JSON.stringify({ products: [items(false)[0]] });
    });
    assert.equal(complete.report.coverage.direct_check, undefined);
    assert.equal(complete.report.coverage.matched_variants, 3);
    assert.equal(f.visits.filter(key => key === direct).length, 5);
    assert.deepEqual(f.posts.map(p => p.charged), [5, 5, 5, 5, 5, 5]);
    assert.deepEqual(complete.report.price_changes, found.report.price_changes);
  });

  it('rechecks one missing option even when its product remains and never converts missing rows to a stock signal', async t => {
    const f = period(t);
    const { report } = await f.run((key, page, second) => {
      if (!second || (key !== path && key !== '/products/lamp.js')) return;
      const response = JSON.parse(page.body);
      const lamp = key === path ? response.products[0] : response;
      lamp.variants = lamp.variants.filter((v: { id: number }) => v.id !== 11);
      lamp.options[0].values = ['S', 'L'];
      page.body = JSON.stringify(response);
    });
    assert.equal(f.visits.at(-1), '/products/lamp?variant=11&country=US');
    assert.equal(report.coverage.direct_check?.variant_id, '11');
    assert.equal(report.coverage.unconfirmed_variants, 1);
    assert.equal(report.summary.removed_variants_count, 0);
    assert.equal(report.summary.stockouts_count, 0);
    const empty = await f.run((key, page, second) => {
      if (second && key === path) page.body = '{"products":[]}';
    });
    assert.equal(f.visits.at(-1), '/products/lamp?variant=10&country=US');
    assert.equal(empty.report.coverage.baseline_only_unconfirmed, 2);
    assert.equal(empty.report.summary.stockouts_count, 0);
    assert.equal(empty.report.summary.removed_products_count, 0);
    assert.equal(empty.report.coverage.direct_check?.status, 'NOT_VISIBLE_AT_URL');
    assert.equal(empty.report.summary.current_avg_price, null);
    await assert.rejects(f.run((key, page) => { if (key === path) page.body = '{"products":[]}'; }), /EMPTY_BASELINE/);
    assert.deepEqual(f.posts.map(p => p.charged), [5, 5]);
  });

  it('refuses mismatched, omitted or contradictory public option, price, time, shop and availability evidence before billing', async t => {
    const f = period(t);
    const malformed: Array<[string, (p: Page) => void, RegExp]> = [
      ['/', p => { p.body = scope.replace('lamps.myshopify', 'another.myshopify'); }, /STORE_MARKET/],
      ['/', p => { p.body = scope.replace('"USD"', '"EUR"'); }, /STORE_MARKET/],
      ['/', p => { p.body = scope.replace('"US"', '"CA"'); }, /STORE_MARKET/],
      ['/', p => { p.body = scope.replace('"USD"', '"ZZZ"'); }, /CURRENCY_UNCONFIRMED/],
      ['/', p => { p.body = scope.replace('"USD"', '"JPY"'); }, /CURRENCY_UNCONFIRMED/],
      ['/', p => { p.body = scope + scope.replace('"US"', '"CA"'); }, /MARKET_UNCONFIRMED/],
      ['/', p => { p.body = scope.replace('"/"', '"/fr/"'); }, /SHOP_UNCONFIRMED/],
      [path, p => { p.headers.date = at(3).replace('Z', '+99:99'); }, /STALE_OR_PAGED/],
      [path, p => { p.headers.date = new Date(Date.now() - 120_000).toUTCString(); }, /STALE_OR_PAGED/],
      [path, p => { p.headers.age = '120'; }, /STALE_OR_PAGED/],
      [path, p => { p.headers.link = '<https://lamps.example.com/products.json?page=2>; rel="next"'; }, /STALE_OR_PAGED/],
      [path, p => { p.body = '{"products":['; }, /INVALID_OR_OVERSIZED/],
      [path, p => { p.body = ' '.repeat(350_001); }, /INCOMPLETE_STOREFRONT/],
      [path, p => { p.body = JSON.stringify({ products: Array(4).fill(shade) }); }, /INVALID_OR_OVERSIZED/],
      [path, p => { p.body = p.body.replace('"id":11', '"id":10'); }, /AMBIGUOUS_CATALOG_ID/],
      [path, p => { p.body = p.body.replace('"option1":"S",', ''); }, /INVALID_OR_OVERSIZED/],
      [path, p => { p.body = p.body.replace('"price":"22.99",', ''); }, /INVALID_OR_OVERSIZED/],
      [path, p => { p.body = p.body.replace('"compare_at_price":"30.00",', ''); }, /INVALID_OR_OVERSIZED/],
      [path, p => { p.body = p.body.replace(',"available":true', ''); }, /INVALID_OR_OVERSIZED/],
      ['/products/lamp.js', p => { p.body = p.body.replace('"options":["S"]', '"options":["M"]'); }, /VARIANT_OR_OPTION/],
      ['/products/lamp.js', p => { p.body = p.body.replace('"price":2299', '"price":2300'); }, /PRICE_OR_AVAILABILITY/],
      ['/products/lamp.js', p => { p.body = p.body.replace('"available":false', '"available":true'); }, /PRICE_OR_AVAILABILITY/],
      ['/products/lamp.js', p => { p.body = p.body.replace('"compare_at_price":3000', '"compare_at_price":null'); }, /PRICE_OR_AVAILABILITY/],
      ['/products/lamp.js', p => { p.body = p.body.replace('{"id":1,', '{"available":false,"id":1,'); }, /PRICE_OR_AVAILABILITY/],
      ['/products/lamp.js', p => { p.body = p.body.replace('{"id":1,', '{"price_min":1001,"id":1,'); }, /PRICE_OR_AVAILABILITY/],
      ['/products/lamp.js', p => { p.body = p.body.replace('"price":2299', '"currency":"CAD","price":2299'); }, /SCOPE_MISMATCH/],
      [path, p => { p.body = p.body.replace('"price":"22.99"', '"country":"GB","price":"22.99"'); }, /SCOPE_MISMATCH/],
      ['/products/lamp.js', p => { const data = JSON.parse(p.body); data.variants.pop(); p.body = JSON.stringify(data); }, /AJAX_PRODUCT/],
      ['/products/lamp.js', p => { p.headers['content-type'] = 'text/html'; }, /INCOMPLETE_STOREFRONT/],
      [path, p => { p.status = 302; p.headers.location = 'https://another.example.com/products.json'; }, /INCOMPLETE_STOREFRONT/],
      [path, () => { throw new Error('timeout'); }, /STOREFRONT_READ_FAILED/],
    ];
    for (const [match, edit, error] of malformed) {
      await assert.rejects(f.run((key, page, second) => { if (second && key === match) edit(page); }), error, String(edit));
    }
    await assert.rejects(f.run((key, page, second) => {
      if (second && (key === path || key.endsWith('.js'))) page.body = page.body.replaceAll('"S"', '"XL"');
    }), /VARIANT_CHANGED_PRODUCT_OR_OPTIONS/);
    await assert.rejects(f.run((key, page, second) => {
      if (second && (key === path || key.endsWith('.js'))) page.body = page.body.replace('"S","M","L"', '"S","M","L","XL"');
    }), /INCOMPLETE_OPTION_GRID/);
    assert.equal(f.posts.length, 0);
    assert.equal(f.client.balance(), 1000);
  });

  it('requires one explicit consent, enforces the actual time window, fails closed on direct read errors and never retries a debit', async t => {
    const f = period(t);
    for (const invalid of [
      { authorized_public_reads: false }, { authorized_public_reads: undefined }, { store_domain: '127.0.0.1' },
      { store_domain: 'user:password@lamps.example.com' }, { store_domain: domain + '/path' },
      { interval_minutes: 0 }, { interval_minutes: 10_081 }, { captured_at: at(0) },
    ]) await assert.rejects(f.run(undefined, invalid), /REQUIRE_AUTHORIZED_PLAN/);
    assert.deepEqual(f.visits, []);
    for (const lag of [-1, 60_001]) await assert.rejects(f.run(undefined, {}, lag), /MISSED_OBSERVATION_WINDOW/);
    assert.equal(f.posts.length, 0);
    assert.equal(f.baselines(), 2);
    for (const change of [
      (p: Page) => { p.status = 302; p.headers.location = 'https://elsewhere.example.com/'; },
      (p: Page) => { p.headers.age = '600'; },
      (p: Page) => { p.status = 429; },
      () => { throw new Error('timeout'); },
    ]) {
      await assert.rejects(f.run((key, p) => { if (key === direct) change(p); }), /RECONCILE_BEFORE_RETRY_shopify-/);
    }
    assert.deepEqual(f.posts.map(p => [p.status, p.charged]), Array(4).fill([503, 0]));
    assert.equal(f.client.balance(), 1000);
  });
});
