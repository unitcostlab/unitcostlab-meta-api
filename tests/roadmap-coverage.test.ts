import assert from 'node:assert/strict';
import dns from 'node:dns/promises';
import { readFileSync } from 'node:fs';
import { Socket } from 'node:net';
import { test, type TestContext } from 'node:test';
import { STRIPE_CREDIT_PACKS } from '../src/shells/stripe-webhook.js';
import { RECIPES } from '../src/recipes/index.js';
import { loadConfig } from '../src/config.js';
import { getStudioToolCatalog, type MatrixScenarioPreset, type StudioToolCatalogEntry } from '../src/core/catalog.js';
import { CREDIT_UNIT_USD } from '../src/core/credits.js';
import { createAppRuntime } from '../src/core/runtime.js';
import { monitors } from '../src/monitors/registry.js';
import { runDue } from '../src/monitors/scheduler.js';
import { MonitorStore, type Delivery } from '../src/monitors/store.js';
import { existingScenarios } from '../src/products/existing.js';
import { purchasePresets } from '../src/products/purchase-presets.js';
import { products } from '../src/products/registry.js';
import { verticalPresets } from '../src/products/vertical-presets.js';
import { createHttpApp } from '../src/shells/http-server.js';

process.env.LOG_SILENT = '1';

const payloadFor = (tool: StudioToolCatalogEntry, preset: MatrixScenarioPreset) =>
  preset.payload ?? { ...tool.inputExample, ...preset.inputOverride };

// Keep IDs independent of catalog position. Gaps are retired products.
const bases = [
  [1, 'cn-us-landed-cost', 12, ['B058']],
  [3, 'us-compliance-guard', 12, ['B075']],
  [4, 'china-supplier-audit', 24, []],
  [5, 'cert-lab-verify', 24, ['B088']],
  [10, 'entity-domain-consistency', 8, ['B061', 'B054']],
  [11, 'oss-package-health-audit', 4, ['C05', 'B055', 'B056', 'B072', 'B085', 'B011']],
  [12, 'shopify-catalog-diff', 5, []],
  [13, 'saas-pricing-diff', 5, ['B063', 'OP-A10']],
  [14, 'job-board-verify', 6, ['C07', 'B023', 'B094']],
  [17, 'citation-freshness-check', 5, ['B064']],
  [18, 'local-hours-holiday-check', 3, ['B068', 'C08', 'B030', 'B108', 'B103']],
  [23, 'academic-citation-integrity', 5, ['B035', 'C01']],
  [25, 'eu-global-entity-kyb-graph', 8, ['C04', 'B101', 'B042', 'B043']],
  [26, 'app-market-review-triage', 5, ['C02', 'B031', 'B032', 'B089']],
  [32, 'ai-site-readiness-audit', 5, ['B062']],
  [38, 'outdoor-event-weather-guard', 4, ['B025']],
] as const;
const tracked = [
  ['geo-vs-seo-visibility-monitor', 'R04', 12, ['B001', 'B073']],
  ['funded-hiring-velocity-monitor', 'R12', 8, ['B009', 'B010']],
  ['sec-rumor-earnings-clock', 'R08', 6, ['B067', 'B046', 'B098']],
  ['competitor-ad-angle-tracker', 'R03', 8, ['B016', 'B091']],
  ['saas-churn-trigger-digest', 'R07', 8, ['B008']],
  ['patent-prior-art-timeline', 'R11', 12, ['B036']],
] as const;

test('each official scenario and monitor retains its route, price and original owner', () => {
  const tools = getStudioToolCatalog();
  assert.deepEqual(tools.map(t => [t.index, t.slug, t.creditsPerCall, t.scenarios.flatMap(s => s.id ?? [])]), bases);
  assert.deepEqual(products.map(p => p.index), [23, 25, 26, 32, 38]);
  assert.deepEqual(monitors.map(m => [m.slug, m.credits, m.scenarios.map(s => s.id)]),
    tracked.map(([slug, , credits, ids]) => [slug, credits, ids]));
  assert.equal(new Set([...tools, ...RECIPES, ...monitors].map(t => t.slug)).size, 72);
  const catalog = new Map(tools.map(tool => [tool.index, tool]));
  const ids = new Set<string>();
  const existing = Object.entries(existingScenarios).map(([key, scenarios]) => ({ index: Number(key), scenarios }));
  assert.equal(existing.flatMap(e => e.scenarios).length, 22);
  assert.equal(products.flatMap(p => p.scenarios).length, 12);
  for (const { index, scenarios } of [...existing, ...products]) {
    const tool = catalog.get(index);
    assert.ok(tool, '#' + index);
    assert.equal(tool.routePath, '/v1/' + tool.slug);
    for (const scenario of scenarios) {
      const { id, payload, title } = scenario;
      assert.ok(!ids.has(id), id);
      ids.add(id);
      const preset: MatrixScenarioPreset | undefined = tool.scenarios.find(s => s.id === id);
      assert.equal(preset?.taskSlug, tool.slug + '-' + id.toLowerCase(), id);
      assert.equal(preset?.title, title, id);
      assert.deepEqual(preset?.payload, payload, id);
    }
  }
  assert.equal(ids.size, 34);
});

test('ten additional decisions keep distinct inputs and do not reuse scenario IDs', () => {
  const tools = getStudioToolCatalog();
  const unnumbered = (tool: StudioToolCatalogEntry) => tool.scenarios.filter(s => s.id === undefined);
  assert.equal(tools.filter(t => t.index <= 20).flatMap(unnumbered).length, 23);
  assert.equal(Object.values(purchasePresets).flat().length, 6);
  assert.equal(Object.values(verticalPresets).flat().length, 4);
  const additional = [
    [23, ['journal-corrections-and-editorial-concerns', 'bibliography-missing-registry-retry-list']],
    [25, ['vendor-merge-identical-company-names', 'invoice-vat-holder-conflicts-with-lei']],
    [26, ['mobile-release-parity-during-staged-rollout', 'regional-crash-sample-after-review-deduplication']],
    [32, ['retry-truncated-robots-before-policy-changes', 'check-storefront-migration-sitemap-and-json-ld']],
    [38, ['check-heat-advisory-by-venue-zone', 'resolve-missing-venue-zone-before-race-start']],
  ] as const;
  assert.deepEqual(tools.filter(t => t.index > 20).map(t => [t.index, unnumbered(t).map(s => s.taskSlug)]), additional);
  for (const product of products) {
    const tool = tools.find(t => t.index === product.index)!;
    const presets = unnumbered(tool);
    const source = tool.index <= 28 ? purchasePresets : verticalPresets;
    assert.deepEqual(presets, source[tool.index] ?? [], tool.slug);
    const seen = product.scenarios.map(s => product.inputSchema.parse(s.payload));
    for (const task of presets) {
      const key = task.taskSlug;
      assert.doesNotMatch(key, /(?:^|-)(?:b\d{3}|c\d{2})$/i);
      assert.ok(task.title.trim() && task.summary.trim(), key);
      const parsed = product.inputSchema.parse(payloadFor(tool, task));
      for (const previous of seen) assert.notDeepEqual(parsed, previous, 'Reused preset input: ' + key);
      seen.push(parsed);
    }
  }
});

test('the local Apify manifest preserves the 79 REST inputs, IDs and per-run prices', () => {
  type Task = { task_slug: string; scenario_id?: string; credits_per_run: number; price_usd: number; input: unknown };
  const file = new URL('../ops/apify-matrix/public-tasks.json', import.meta.url);
  const manifest = JSON.parse(readFileSync(file, 'utf8')) as { task_count: number; tasks: Task[] };
  const tasks = new Map(manifest.tasks.map(t => [t.task_slug, t]));
  assert.equal(manifest.task_count, 117);
  assert.equal(manifest.tasks.length, tasks.size);
  for (const recipe of RECIPES) {
    const slug = 'ucl-' + recipe.slug;
    const task = tasks.get(slug);
    assert.ok(task, slug);
    assert.equal(task.scenario_id, recipe.id);
    assert.equal(task.credits_per_run, recipe.creditsPerCall);
    assert.equal(task.price_usd, recipe.priceUsd);
    assert.deepEqual(task.input, { tool: recipe.mcpName, payload: recipe.inputExample });
    tasks.delete(slug);
  }
  for (const tool of getStudioToolCatalog()) {
    for (const preset of tool.scenarios) {
      const slug = 'ucl-' + preset.taskSlug;
      const task = tasks.get(slug);
      assert.ok(task, slug);
      assert.equal(task.scenario_id, preset.id, slug);
      assert.equal(task.credits_per_run, tool.creditsPerCall, slug);
      assert.equal(task.price_usd, tool.priceUsd, slug);
      assert.deepEqual(task.input, { tool: tool.mcpName, payload: payloadFor(tool, preset) }, slug);
      tasks.delete(slug);
    }
  }
  assert.equal(tasks.size, 0);
});

// Independent business expectations for the published examples. Check the
// decision and the evidence that changes it, leaving explanations free to evolve.
// A roadmap ID survives renames. Unnumbered examples use the public task slug.
type Evidence = string | number | boolean | null | { [key: string]: Evidence } | Evidence[];
const action = (value: string) => ({ decision: { action: value } });
const verdict = (value: string) => ({ verdict: value });
const payee = (value: string) => ({ payment_review: { action: value } });
const outcomes: Record<string, Evidence> = {
  // #1 cn-us-landed-cost
  'cn-us-tariff-plush-toy-hts-9503': { classification: { hts_code: '9503.00.00.90' }, pricing: { meets_target: true } },
  'cn-us-playing-cards-freight-margin': { classification: { hts_code: '9504.40.00.00' }, pricing: { meets_target: false } },
  'cn-us-lithium-electronics-tariff-adcvd': { classification: { hts_code: '8507.60.00.90' }, duty_stack: { section_301_list_pct: 25 } },
  B058: { classification: { hts_code: '9504.40.00.00' }, landed_cost_summary: { freight_usd: 310 } },
  // #3 us-compliance-guard
  'cpsc-efiling-pga-readiness-audit': action('HOLD_CERTIFICATE'),
  'amazon-listing-epa-fda-prop65-linter': action('FIX_LISTING'),
  B075: action('REVIEW'),
  // #4 china-supplier-audit
  'dhs-uflpa-ofac-supplier-sanctions-screen': payee('STOP'),
  'china-uscc-factory-vs-trader-verification': payee('VERIFY_BEFORE_PAYMENT'),
  // #5 cert-lab-verify
  'ul-fcc-powerbank-cert-scope-fraud-check': verdict('HIGH_RISK_SCOPE_OR_MISMATCH'),
  'openfda-510k-establishment-cross-check': verdict('MANUAL_VERIFY_REQUIRED'),
  B088: verdict('MANUAL_VERIFY_REQUIRED'),
  // #10 entity-domain-consistency
  'b2b-payee-email-rdap-domain-age-audit': payee('HOLD_AND_CALL_BACK'),
  'vendor-dns-spf-dmarc-sanctions-precheck': payee('COLLECT_EVIDENCE'),
  B061: payee('COLLECT_EVIDENCE'),
  B054: payee('COLLECT_EVIDENCE'),
  // #11 oss-package-health-audit
  'coding-agent-npm-slopsquat-osv-license-gate': { overall_verdict: 'BLOCK_RECOMMENDED' },
  'pypi-dependency-cve-copyleft-ci-audit': { overall_verdict: 'UNVERIFIED' },
  C05: { overall_verdict: 'REVIEW_REQUIRED' },
  B055: { overall_verdict: 'BLOCK_RECOMMENDED' },
  B056: { overall_verdict: 'REVIEW_REQUIRED' },
  B072: { overall_verdict: 'REVIEW_REQUIRED' },
  B085: { overall_verdict: 'REVIEW_REQUIRED' },
  B011: { overall_verdict: 'APPROVED' },
  // #12 shopify-catalog-diff
  'shopify-competitor-price-promo-stockout-diff': verdict('CHANGES_DETECTED'),
  'shopify-live-catalog-snapshot-extractor': verdict('BASELINE_READY'),
  // #13 saas-pricing-diff
  'saas-flat-to-per-seat-hike-shrinkflation-diff': action('NEGOTIATE'),
  'saas-html-pricing-table-baseline-extractor': action('SAVE_BASELINE'),
  B063: { ...action('NEGOTIATE'), verdict: 'MATERIAL_PRICE_OR_PACKAGING_SHIFT' },
  'OP-A10': { seat_review: { renewal_quantity: 99, annual_savings_usd: 264 } },
  // #14 job-board-verify
  'job-board-remote-worldwide-vs-us-state-drift': { decision: { action: 'SKIP_LOCATION', location_fit: 'OUTSIDE_LISTED_AREA' } },
  'ghost-job-official-board-absence-audit': { ...action('CHECK_REMOVAL'), verdict: 'NOT_FOUND_ON_VERIFIED_BOARD' },
  C07: { ...action('VERIFY_ROLE'), verdict: 'CONFIRMED_ACTIVE_MATCH' },
  B023: action('SKIP_LOCATION'),
  B094: verdict('CONFIRMED_ACTIVE_MATCH'),
  // #17 citation-freshness-check
  'rag-citation-link-rot-quote-number-drift-batch': action('REPLACE_SOURCE'),
  'editorial-canonical-redirect-paywall-audit': action('RECHECK_CLAIM'),
  B064: action('RECHECK_CLAIM'),
  // #18 local-hours-holiday-check
  'store-hours-google-maps-christmas-holiday-audit': action('CALL_FIRST'),
  'localbusiness-jsonld-schedule-consistency-check': action('PLAN_VISIT'),
  B068: { ...action('PLAN_VISIT'), verdict: 'SCHEDULE_CONFLICT_DETECTED' },
  C08: action('DO_NOT_VISIT'),
  B030: { decision: { action: 'PLAN_VISIT', basis: 'DATED_NOTICE' } },
  B108: action('CALL_FIRST'),
  B103: action('CALL_FIRST'),
  // #23 academic-citation-integrity
  B035: { ...action('VERIFY_REFERENCE'), linked_versions: [{ dois: ['10.1234/article', '10.1234/preprint'] }],
    shared_trials: [{ trial_id: 'NCT00000001', endpoints: ['primary', 'follow-up'] }] },
  C01: { ...action('REVIEW_RETRACTION'), unmatched_records: 1, citations: [verdict('CONFLICT_REVIEW')] },
  'journal-corrections-and-editorial-concerns': { citations: [verdict('CHECK_UPDATE'), verdict('CONCERN')] },
  'bibliography-missing-registry-retry-list': { duplicate_dois: 1, citations: [verdict('UNVERIFIED'), verdict('NO_FLAG_SEEN')] },
  // #25 eu-global-entity-kyb-graph
  C04: { ...action('VERIFY_ACCOUNT_SEPARATELY'), mode: 'SNAPSHOT', lei_status: 'NAME_MATCH' },
  B101: { ...action('VERIFY_ACCOUNT_SEPARATELY'), vat_status: 'VALID_NAME_MATCH' },
  B042: { ...action('CHECK_VAT_HOLDER'), vat_status: 'VALID_NAME_UNAVAILABLE' },
  B043: { ...action('VERIFY_UK_HISTORY'), uk_status: 'FORMER_NAME' },
  'vendor-merge-identical-company-names': { verdict: 'REVIEW', lei_status: 'AMBIGUOUS', lei: null },
  'invoice-vat-holder-conflicts-with-lei': { ...action('CHECK_VAT_HOLDER'), vat_status: 'VALID_NAME_MISMATCH' },
  // #26 app-market-review-triage
  C02: { ...action('MONITOR'), comparison: 'COMPARABLE', higher_low_star_share: 'ios-JP', gap_pp: 40 },
  B031: { ...action('CHECK_FEATURES'), comparison: 'COMPARABLE', gap_pp: 0 },
  B032: { ...action('TRIAGE_COMPLAINTS'), comparison: 'SINGLE_STORE', gap_pp: null },
  B089: { ...action('TRIAGE_COMPLAINTS'), comparison: 'SINGLE_STORE', gap_pp: null },
  'mobile-release-parity-during-staged-rollout': { ...action('ALIGN_RELEASES'), gap_pp: null },
  'regional-crash-sample-after-review-deduplication': { ...action('COLLECT_REVIEWS'), gap_pp: null },
  // #32 ai-site-readiness-audit
  B062: { root_access: { 0: { bot: 'GPTBot', signal: 'ROOT_BLOCKED' }, 1: { bot: 'OAI-SearchBot', signal: 'NO_ROOT_BLOCK_OBSERVED' } } },
  'retry-truncated-robots-before-policy-changes': { review: ['robots/UNKNOWN'] },
  'check-storefront-migration-sitemap-and-json-ld': { review: ['sitemap/REDIRECT', 'home_json_ld/INVALID_OR_EMPTY'] },
  // #38 outdoor-event-weather-guard
  B025: verdict('URGENT_REVIEW'),
  'check-heat-advisory-by-venue-zone': verdict('REVIEW_ALERTS'),
  'resolve-missing-venue-zone-before-race-start': verdict('UNKNOWN'),
  // Six monitors, including the upload-only baselines.
  B001: { groups: [
    { query_id: 'carry-on', visible: { hits: 0 }, background: { hits: 3 }, cross_day: { status: 'CONSISTENTLY_UNCITED' } },
    { query_id: 'daypack', cross_day: { status: 'INSUFFICIENT_DAYS' } },
  ] },
  B073: { backlinks: [{ retested_queries: 3, three_queries_retested: true }] },
  B009: { status: 'COMPARABLE', added: 2, removed: 1, net_postings: 1, excluded: { other_employer: 1, incomplete: 1 } },
  B010: { status: 'COMPARABLE', added: 1, removed: 0, net_postings: 1, excluded: { other_employer: 1, other_region: 1 } },
  B067: { reposts: 1, unverified: 1, stories: [{ disclosure: 'CORRECTED' }, { disclosure: 'UNVERIFIED' }] },
  B046: { stories: [{ timing: 'FRESH_FILING' }, { timing: 'STALE_REHASH' }, { timing: 'UNKNOWN' }] },
  B098: { calendar: { rescheduled_quarters: 1, date_hits: 2, elapsed_unverified: 1 } },
  B016: { status: 'COMPARABLE', changes: { first_observed: 1, confirmed_new: 0, creative_changed: 1, confirmed_stopped: 0 } },
  B091: { status: 'REVIEW', repeated: { count: 1 }, single_window_count: 1, excluded: { owned: 1, authorized: 3 } },
  B008: { unique_cases: 4, repeat_reports: 1, reported_switches: 2, excluded: { complaints_only: 1, considering: 1 } },
  B036: { earliest_public_on: '2026-02-03', unique_disclosures: 3, review: { action: 'COMPARE_EARLIER_DISCLOSURE' } },
};

// Compatible with Node 22.12. Only fields named above are contractual here.
// An array requires every row in order. An object may select just one index.
function checkEvidence(actual: unknown, expected: Evidence, path: string) {
  if (expected === null || typeof expected !== 'object') {
    assert.equal(actual, expected, path);
    return;
  }
  assert.ok(actual && typeof actual === 'object', path);
  if (Array.isArray(expected)) {
    assert.ok(Array.isArray(actual), path);
    assert.equal(actual.length, expected.length, path + '.length');
  }
  for (const [key, value] of Object.entries(expected)) {
    const child = path + '.' + key;
    assert.ok(Object.hasOwn(actual, key), child);
    checkEvidence((actual as Record<string, unknown>)[key], value, child);
  }
}

function checkOutcome(id: string, actual: unknown) {
  const expected = outcomes[id];
  assert.ok(expected && Object.hasOwn(outcomes, id), 'Missing decision expectation for ' + id);
  checkEvidence(actual, expected, id);
}

const realizedPriceRatio = Math.min(1, ...Object.values(STRIPE_CREDIT_PACKS)
  .map(pack => pack.priceUsd / (pack.credits * CREDIT_UNIT_USD)));
const ceilingMicros = (priceUsd: number) =>
  Math.floor(priceUsd * realizedPriceRatio * 0.25 * 1e6);

test('all 78 offline presets have distinct decision checks and capped acquisition costs', () => {
  const tools = getStudioToolCatalog();
  const keys = [
    ...tools.flatMap(tool => tool.scenarios.map(p => p.id ?? p.taskSlug)),
    ...monitors.flatMap(m => m.scenarios.map(p => p.id)),
  ];
  assert.equal(keys.length, 78);
  assert.equal(new Set(keys).size, keys.length);
  assert.deepEqual(Object.keys(outcomes).sort(), keys.sort());
  for (const tool of tools) {
    const ceiling = ceilingMicros(tool.priceUsd) / 1e6;
    const contract = tool.index === 1 ? 0.005 : tool.index === 4 ? 0.04 : 0;
    assert.ok(tool.upstreamCostCapUsd >= 0 && tool.upstreamCostCapUsd <= Math.min(ceiling, contract), tool.slug);
  }
  for (const recipe of RECIPES) {
    assert.ok(recipe.upstreamCostCapUsd > 0 && recipe.upstreamCostCapUsd <= recipe.priceUsd * 0.25, recipe.id);
  }
});

function offlineApp(t: TestContext) {
  const blocked: string[] = [];
  function deny(source: string): never {
    blocked.push(source);
    throw new Error('Unexpected upstream in offline preset: ' + source);
  }
  t.after(() => assert.deepEqual(blocked, []));
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-12-20T00:00:00Z') });
  t.mock.method(Socket.prototype, 'connect', () => deny('socket'));
  t.mock.method(dns, 'lookup', () => deny('DNS'));
  t.mock.method(globalThis, 'fetch', async (url: string) => {
    if (!/^https:\/\/api\.fda\.gov\/device\/(registrationlisting|510k|udi|recall)\.json\?/.test(url)) {
      deny('fetch');
    }
    return Response.json({ error: { code: 'NOT_FOUND', message: 'No matches found!' } }, { status: 404 });
  });
  const config = loadConfig();
  const runtime = createAppRuntime({
    configOverrides: {
      ledgerDbPath: ':memory:', htsDbPath: ':memory:',
      llm: { ...config.llm, apiKey: '' },
      x402: { ...config.x402, enabled: false },
      auth: { required: true, adminApiToken: '', stripeWebhookSecret: '' },
      supplierAudit: { ...config.supplierAudit, tradeApiKey: '', tradeApiUrl: '', monidGatewayPath: '', monidApiKey: '' },
      rateLimit: { ...config.rateLimit, maxHits: 300 },
    },
    rdapFetcher: async () => ({ status: 'OK', registrationDate: '2000-01-01', registrar: 'Fixture' }),
    dnsResolver: async () => ({ status: 'OK', hasMx: true, hasSpf: true, hasDmarc: true }),
    ossRegistryFetcher: async (_, name, version) => ({
      status: 'FOUND', latestVersion: name === 'requests' ? '2.33.0' : '2.10.0', resolvedVersion: version,
      license: 'MIT', lastPublishedDate: '2026-10-10', deprecated: false, maintainerCount: 3, openssfScore: null,
    }),
    osvBatchFetcher: async queries => ({ status: 'CHECKED', vulnsByIndex: queries.map(() => []) }),
  });
  t.after(() => runtime.close());
  const app = createHttpApp(runtime);
  const ledger = runtime.creditLedger;
  const key = ledger.createAccount({ label: 'roadmap-offline', initialCredits: 5000 }).rawKey;
  const balance = () => ledger.getBalanceByRawKey(key).creditsRemaining;
  const headers = { authorization: 'Bearer ' + key, 'content-type': 'application/json' };
  const post = (path: string, data: unknown) => app.request(path, { method: 'POST', headers, body: JSON.stringify(data) });
  async function verify(index: number, input: unknown, expected: Evidence) {
    const tool = getStudioToolCatalog(runtime.config).find(t => t.index === index)!;
    const before = balance();
    const response = await post(tool.routePath, input);
    const body = await response.json();
    assert.equal(response.status, 200, tool.slug + ' ' + JSON.stringify(body).slice(0, 500));
    checkEvidence(body, expected, tool.slug);
    assert.equal(response.headers.get('x-upstream-cost-usd'), '0.000000', tool.slug);
    assert.equal(balance(), before - tool.creditsPerCall, tool.slug);
  }
  return { app, headers, post, balance, runtime, verify };
}

test('the same LEI cannot clear a different payee or a change of bank instructions', async t => {
  const { verify, post, balance } = offlineApp(t);
  // Minimal GLEIF identity fields only. The payee and change request are synthetic.
  const lei = '5493001KJTIIGC8Y1R12';
  const legal_name = 'Bloomberg Finance L.P.';
  const evidence = { lei, gleif_records: [{ lei, legal_name, status: 'ACTIVE', registration_status: 'ISSUED' }] };
  await verify(25, { ...evidence, payee_name: 'Example Paper GmbH' }, {
    ...action('VERIFY_ENTITY'), verdict: 'REVIEW', lei_status: 'NAME_MISMATCH',
  });
  await verify(25, { ...evidence, payee_name: legal_name }, {
    ...action('VERIFY_ACCOUNT_SEPARATELY'), lei_status: 'NAME_MATCH',
  });
  await verify(10, {
    claimed_entity_name: legal_name, payee_or_beneficiary_name: legal_name, bank_details_changed: true, include_live_checks: false,
  }, payee('HOLD_AND_CALL_BACK'));
  t.mock.timers.setTime(Date.parse('2028-01-01T00:00:00Z'));
  const before = balance();
  const stale = await post('/v1/eu-global-entity-kyb-graph', { ...evidence, payee_name: legal_name });
  assert.equal(stale.status, 503);
  assert.equal(balance(), before);
});

test('partial boards and unrelated registry hits cannot establish closure or retraction', async t => {
  const { verify } = offlineApp(t);
  const jobs = getStudioToolCatalog().find(p => p.index === 14)!;
  const absence = jobs.scenarios.find(s => s.taskSlug === 'ghost-job-official-board-absence-audit')!;
  await verify(14, { ...payloadFor(jobs, absence), official_board_complete: false }, {
    ...action('CHECK_SOURCE'), verdict: 'UNCONFIRMED_SOURCE',
  });
  const doi = '10.1234/study';
  const unrelated = { doi: '10.1234/notice', source: 'europepmc', signal: 'RETRACTED' };
  const miss = { doi, source: 'crossref', signal: 'UNAVAILABLE' };
  await verify(23, { works: [{ doi }], registry_records: [unrelated, miss] }, {
    ...action('VERIFY_REFERENCE'), unmatched_records: 1, citations: [verdict('UNVERIFIED')],
  });
  await verify(23, { works: [{ doi }], registry_records: [unrelated, miss, { ...unrelated, doi }] }, {
    ...action('REVIEW_RETRACTION'), unmatched_records: 1, citations: [verdict('RETRACTION_REVIEW')],
  });
  await verify(23, { works: [{ doi }], registry_records: [
    { doi, source: 'crossref', signal: 'NO_FLAG' }, { doi, source: 'openalex', signal: 'UNAVAILABLE' },
    { doi, source: 'europepmc', signal: 'NO_FLAG' },
  ] }, { ...action('CHECK_COVERAGE'), citations: [verdict('NO_FLAG_SEEN')] });
});

test('every catalog preset parses and executes offline through its paid REST route', async t => {
  const { post, balance, runtime } = offlineApp(t);
  const tasks = new Set<string>();
  for (const tool of getStudioToolCatalog(runtime.config)) {
    assert.ok(Number.isSafeInteger(tool.creditsPerCall) && tool.creditsPerCall > 0, tool.slug);
    assert.equal(tool.priceUsd, Number((tool.creditsPerCall * CREDIT_UNIT_USD).toFixed(2)), tool.slug);
    const initial = balance();
    const invalid = await post(tool.routePath, null);
    assert.equal(invalid.status, 400, tool.slug);
    assert.equal(balance(), initial, tool.slug + ' charged a rejected request');
    for (const task of tool.scenarios) {
      const label = task.taskSlug;
      assert.ok(label && !tasks.has(label), 'Duplicate or empty task: ' + label);
      tasks.add(label);
      const payload = payloadFor(tool, task);
      const before = balance();
      const res = await post(tool.routePath, payload);
      const output = await res.json();
      assert.equal(res.status, 200, label + ' ' + JSON.stringify(output).slice(0, 500));
      assert.ok(output && typeof output === 'object' && !Array.isArray(output) && Object.keys(output).length, label);
      checkOutcome(task.id ?? label, output);
      assert.equal(res.headers.get('x-upstream-cost-usd'), '0.000000', label);
      assert.equal(res.headers.get('x-credits-charged'), String(tool.creditsPerCall), label);
      assert.equal(balance(), before - tool.creditsPerCall, label);
    }
  }
  assert.equal(tasks.size, 67);
});

test('all 11 monitor presets deliver the same report via preview and a single paid claim', async t => {
  const { app, headers, post, balance, runtime } = offlineApp(t);
  const store = runtime.creditLedger.getMonitorStore(MonitorStore);
  const path = '/v1/monitors';
  const res = await app.request(path);
  assert.equal(res.status, 200);
  const catalog = await res.json() as {
    source: string;
    limits: { max_pages_per_run: number; max_cost_per_run_usd: number; max_monthly_cost_usd: number };
    products: { slug: string; credits: number; price_usd: number; scenarios: unknown[];
      recipe: { id: string; route: string; credits_per_run: number; price_usd: number; max_cost_per_run_usd: number;
        job_example: { input: unknown; source: string; product: string; confirm_credits: number } } }[];
  };
  assert.equal(catalog.source, 'recipe_or_authorized_deidentified_uploads');
  assert.equal(catalog.limits.max_pages_per_run, 0);
  assert.equal(catalog.limits.max_cost_per_run_usd, 0);
  assert.equal(catalog.limits.max_monthly_cost_usd, 0);
  assert.equal(catalog.products.length, 6);
  for (const monitor of monitors) {
    const product = monitor.slug;
    const entry = catalog.products.find(p => p.slug === product);
    assert.ok(entry, product);
    assert.equal(entry.credits, monitor.credits, product);
    assert.equal(entry.price_usd, Number((monitor.credits * CREDIT_UNIT_USD).toFixed(2)), product);
    assert.deepEqual(entry.scenarios, JSON.parse(JSON.stringify(monitor.scenarios)), product);
    const mapping = tracked.find(([slug]) => slug === product)!;
    const recipe = RECIPES.find(r => r.id === mapping[1])!;
    assert.equal(entry.recipe.id, recipe.id, product);
    assert.equal(entry.recipe.route, recipe.routePath);
    assert.equal(entry.recipe.credits_per_run, recipe.creditsPerCall);
    assert.equal(entry.recipe.price_usd, recipe.priceUsd);
    assert.equal(entry.recipe.max_cost_per_run_usd, recipe.upstreamCostCapUsd);
    assert.equal(entry.recipe.job_example.source, 'recipe');
    assert.equal(entry.recipe.job_example.product, product);
    assert.equal(entry.recipe.job_example.confirm_credits, recipe.creditsPerCall);
    assert.deepEqual(entry.recipe.job_example.input, recipe.inputExample);
    recipe.inputSchema.parse(entry.recipe.job_example.input);
    for (const { id, input } of monitor.scenarios) {
      const { samples } = input;
      assert.ok(Array.isArray(samples), id);
      assert.ok(new Set(samples.map(s => s.observed_at.slice(0, 10))).size >= 2, id);
      const parsed = monitor.schema.parse(input);
      const expected = monitor.analyze(parsed);
      assert.ok(Object.keys(expected).length, id);
      const invalid = [
        { ...input, samples: [] },
        { ...input, samples: Array(65).fill(samples[0]) },
        { ...input, samples: [{ ...samples[0], observed_at: '2026-06-01T12:00:00' }] },
        { ...input, unexpected: true },
      ];
      for (const bad of invalid) assert.equal(monitor.schema.safeParse(bad).success, false, id);
      const before = balance();
      const failed = await post(path + '/preview', { product, input: invalid[0] });
      assert.equal(failed.status, 400, id);
      assert.equal(balance(), before, id);
      const preview = await post(path + '/preview', { product, input });
      const report = await preview.json() as Delivery;
      assert.equal(preview.status, 200, id + ' ' + JSON.stringify(report).slice(0, 500));
      assert.equal(report.product, product, id);
      checkOutcome(id, report.result);
      assert.deepEqual(report.result, JSON.parse(JSON.stringify(expected)), id);
      assert.equal(report.credits_charged, monitor.credits, id);
      assert.equal(preview.headers.get('x-credits-charged'), String(monitor.credits), id);
      assert.equal(balance(), before - monitor.credits, id);

      const afterPreview = balance();
      const created = await post(path + '/jobs', { product, input, max_credits: monitor.credits });
      assert.equal(created.status, 201, id);
      const job = await created.json() as { job_id: string; credits_per_report: number };
      assert.equal(job.credits_per_report, monitor.credits, id);
      const jobPath = path + '/jobs/' + job.job_id;
      assert.equal((await runDue(store)).reported, 1, id);
      assert.equal(balance(), afterPreview, id + ' charged before claim');
      for (const price of [monitor.credits, 0]) {
        const claim = await post(jobPath + '/reports/1/claim', {});
        assert.equal(claim.status, 200, id);
        const delivery = await claim.json() as Delivery;
        assert.deepEqual(delivery.result, report.result, id);
        assert.equal(delivery.credits_charged, price, id);
        assert.equal(balance(), afterPreview - monitor.credits, id);
      }
      // Release the in-memory job slot before the next preset.
      assert.equal((await app.request(jobPath, { method: 'DELETE', headers })).status, 200, id);
    }
  }
});
