import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import dns, { Resolver } from 'node:dns/promises';
import { after, before, test, type TestContext } from 'node:test';
import { AjvJsonSchemaValidator } from '@modelcontextprotocol/sdk/validation/ajv';
import { Agent, MockAgent } from 'undici';
import { loadConfig } from '../src/config.js';
import { createAppRuntime } from '../src/core/runtime.js';
import { createHttpApp } from '../src/shells/http-server.js';
import { readiness } from '../src/products/wave23/site.js';
import { outdoor } from '../src/products/wave23/catalog-events.js';

process.env.LOG_SILENT = '1';
const defaults = loadConfig();
const configOverrides = {
  ledgerDbPath: ':memory:', htsDbPath: ':memory:', publicBaseUrl: 'https://api.unitcostlab.test',
  auth: { ...defaults.auth, required: true }, x402: { ...defaults.x402, enabled: false },
  rateLimit: { ...defaults.rateLimit, maxHits: 250 },
};
assert.equal(configOverrides.ledgerDbPath, ':memory:');
const runtime = createAppRuntime({ configOverrides });
after(() => runtime.close());
assert.equal(runtime.config.ledgerDbPath, ':memory:');
assert.equal(runtime.config.htsDbPath, ':memory:');
const { rawKey } = runtime.creditLedger.createAccount({ label: 'g13-offline', initialCredits: 1000 });
const app = createHttpApp(runtime);
const routes = { 32: readiness, 38: outdoor };
const balance = () => runtime.creditLedger.getBalanceByRawKey(rawKey).creditsRemaining;
const checks = new Map<string, (body: unknown) => void>();
async function rpc(method: string, params: unknown) {
  const response = await app.request('/mcp', {
    method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream', authorization: 'Bearer ' + rawKey },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
  });
  assert.equal(response.status, 200);
  return JSON.parse(await response.text()).result;
}
before(async () => {
  const spec = JSON.parse(await (await app.request('/openapi.json')).text());
  const { tools } = await rpc('tools/list', {});
  const ajv = new AjvJsonSchemaValidator();
  for (const { catalog } of Object.values(routes)) {
    const validateOpen = ajv.getValidator(spec.paths[catalog.routePath].post.requestBody.content['application/json'].schema);
    const validateMcp = ajv.getValidator(tools.find((item: { name: string }) => item.name === catalog.mcpName).inputSchema);
    checks.set(catalog.slug, body => {
      for (const check of [validateOpen, validateMcp]) {
        const result = check(body);
        assert.ok(result.valid, catalog.slug + ' ' + result.errorMessage);
      }
    });
  }
});
async function post(id: keyof typeof routes, input: unknown, expected = 200) {
  const tool = routes[id], before = balance();
  const response = await app.request(tool.catalog.routePath, {
    method: 'POST', headers: { authorization: 'Bearer ' + rawKey, 'content-type': 'application/json' },
    body: JSON.stringify(input),
  });
  const text = await response.text();
  assert.equal(response.status, expected, text.slice(0, 500));
  const result = JSON.parse(text);
  assert.equal(before - balance(), expected === 200 ? id === 38 ? 4 : 5 : 0);
  if (expected === 200) {
    checks.get(tool.slug)!(JSON.parse(JSON.stringify(input)));
    assert.ok(Buffer.byteLength(text) <= 3072, 'output bytes ' + Buffer.byteLength(text));
    assert.deepEqual(tool.outputSchema.parse(result), result);
  }
  return result;
}
const observed = '2026-06-01T22:00:00Z';
const at = (seconds: number) => new Date(Date.parse(observed) + seconds * 1000).toISOString();
const clock = (t: TestContext) => t.mock.method(Date, 'now', () => Date.parse(observed));

function publication() {
  const file = (path: string, body: string, type: string, headers = '') => ({
    url: 'https://example.com' + path, status: 200, body, observed_at: observed,
    headers: 'HTTP/2 200\r\nContent-Type: ' + type + '\r\n' + headers,
  });
  const html = '<html><head><link rel="canonical" href="/guides/new"></head><body>Guide</body></html>';
  const rules = 'User-agent: GPTBot\nDisallow: /\nUser-agent: OAI-SearchBot\nDisallow: /guides/\nAllow: /guides/new$';
  return { domain: 'example.com', publish: { bot: 'OAI-SearchBot', path: '/launch', keep_blocked: ['GPTBot'], require_rendered: true },
    snapshot: {
      dns_public: true, rdap: 'OK', llms: null, home: null, robots: file('/robots.txt', rules, 'text/plain'),
      sitemap: file('/sitemap.xml', '<urlset><url><loc>https://example.com/guides/new</loc></url></urlset>', 'application/xml'),
      pages: [
        { url: 'https://example.com/launch', status: 301, observed_at: observed, headers: 'Location: /guides/new', body: '' },
        { ...file('/guides/new', html, 'text/html', 'X-Robots-Tag: OtherBot: noindex'), rendered_html: html },
      ],
    } };
}

test('#32 preflight joins redirects, a bot exception and preserved training exclusion. Replay the exact edit', async t => {
  clock(t);
  const p = publication(), rules = p.snapshot.robots;
  const ready = await post(32, p);
  assert.equal(ready.publication.action, 'PASS_SCOPED_PREFLIGHT');
  assert.equal(ready.publication.hops, 2);
  rules.body = rules.body.split('\n').slice(0, 4).join('\n');
  const blocked = await post(32, p);
  assert.equal(blocked.root_access[1].signal, 'NO_ROOT_BLOCK_OBSERVED');
  assert.deepEqual(blocked.publication.edit, { bot: 'OAI-SearchBot', hop: 1, line: 4, group: 'BOT_ONLY', directive: 'Allow: /guides/new$' });
  rules.body += '\n' + blocked.publication.edit.directive;
  assert.deepEqual((await post(32, p)).publication, ready.publication);
  rules.body = rules.body.replace('Disallow: /\n', 'Allow: /\n');
  const training = await post(32, p);
  assert.equal(training.publication.action, 'HOLD_FIX');
  assert.equal(training.publication.edit.directive, 'Disallow: /launch$');
  assert.ok(training.publication.blockers.includes('H1_EXCLUSION_GAP:GPTBot'));
});

test('#32 X-Robots-Tag and rendered canonical veto a clean static page, missing or stale sources cannot pass', async t => {
  clock(t);
  const p = publication(), target = p.snapshot.pages[1]!;
  assert.ok('rendered_html' in target);
  target.headers += '\r\nX-Robots-Tag: OAI-SearchBot: follow, noindex';
  assert.deepEqual((await post(32, p)).publication.blockers, ['H1_X_ROBOTS_NOINDEX']);
  target.headers = 'Content-Type: text/html';
  target.rendered_html = '<link rel="canonical" href="/other">';
  assert.deepEqual((await post(32, p)).publication.blockers, ['H1_DOM_SELF_CANONICAL']);
  target.rendered_html = target.body;
  assert.equal((await post(32, p)).publication.action, 'PASS_SCOPED_PREFLIGHT');
  for (const [patch, reason] of [
    [{ headers: undefined }, 'H1_HEADERS'], [{ observed_at: at(-901) }, 'H1_TIME'], [{ observed_at: at(-121) }, 'MIXED_CAPTURE_TIMES'],
    [{ url: 'https://wrong.test/guides/new' }, 'H1_RESPONSE'], [{ rendered_html: undefined }, 'H1_DOM'],
    [{ truncated: true }, 'H1_INCOMPLETE'], [{ headers: 'HTTP/2 404\nContent-Type: text/html' }, 'H1_HEADERS'],
  ] as const) {
    const copy = structuredClone(p);
    Object.assign(copy.snapshot.pages[1]!, patch);
    const out = await post(32, copy);
    assert.equal(out.publication.action, 'HOLD_RECAPTURE');
    assert.ok(out.publication.missing.includes(reason), reason);
  }
  p.snapshot.pages.push(target);
  assert.deepEqual((await post(32, p)).publication.missing, ['H1_DUPLICATE_RESPONSE']);
  p.snapshot.pages.pop();
  p.snapshot.pages[0]!.headers = 'Location: https://other.test/guides/new';
  assert.deepEqual((await post(32, p)).publication.missing, ['H1_UNSUPPORTED_REDIRECT']);
  p.snapshot.pages[0]!.headers = 'Location: /launch';
  assert.ok((await post(32, p)).publication.blockers.includes('REDIRECT_LOOP'));
});

test('#32 homepage false positive, mismatched origin, invalid input, outage and large reports', async t => {
  clock(t);
  const s = readiness.inputSchema.parse(readiness.inputExample);
  assert.ok(s.snapshot?.robots && s.snapshot.home);
  s.snapshot.robots.body = 'User-agent: *\nAllow: /';
  s.snapshot.home.body += '<meta name="OAI-SearchBot" content="noindex"><link rel="canonical" href="https://other.test/">';
  s.snapshot.sitemap = { status: 200, body: '<urlset><url><loc>https://example.com/</loc></url></urlset>', truncated: false };
  const audit = await post(32, { ...s, bots: ['OAI-SearchBot'] });
  assert.notEqual(audit.decision.action, 'NO_GAP_OBSERVED');
  assert.ok(audit.publication.blockers.includes('H0_HTML_NOINDEX'));
  const p = publication();
  const map = p.snapshot.sitemap;
  map.body = '<urlset xmlns:image="urn:photo"><url><image:loc>https://example.com/guides/new</image:loc></url></urlset>';
  assert.deepEqual((await post(32, p)).publication.blockers, ['ADD_FINAL_SITEMAP_LOC']);
  p.snapshot.robots.url = 'https://wrong.test/robots.txt';
  assert.equal((await post(32, p)).root_access[0].signal, 'UNKNOWN');
  await post(32, { ...p, publish: { bot: 'GPTBot', path: '//other.test/' } }, 400);
  await post(32, { ...p, snapshot: { ...p.snapshot, robots: null, sitemap: null, pages: [] } }, 503);
  s.snapshot.home.body = Array.from({ length: 100 }, (_, i) =>
    '<script type="application/ld+json">{"@type":"' + '字'.repeat(90) + i + '"}</script>').join('');
  assert.ok((await post(32, s)).omitted_types > 0);
});

test('#32 mock HTTPS chain retains final X-Robots-Tag and never requests the external redirect target', async t => {
  const mock = new MockAgent();
  mock.disableNetConnect();
  t.after(() => mock.close());
  const site = mock.get('https://example.com');
  const lookup = async () => [{ address: '1.1.1.1', family: 4 }];
  t.mock.method(dns, 'lookup', lookup);
  t.mock.method(Resolver.prototype, 'resolve4', async () => ['1.1.1.1']);
  t.mock.method(Resolver.prototype, 'resolve6', async () => []);
  const requests = t.mock.method(Agent.prototype, 'dispatch', (...[opts, handler]: Parameters<Agent['dispatch']>) =>
    mock.get(String(opts.origin)).dispatch(opts, handler));
  const p = publication();
  for (const location of ['/guides/new', 'https://other.test/blocked']) {
    mock.get('https://rdap.org').intercept({ path: '/domain/example.com' }).reply(200, { ldhName: 'example.com' });
    site.intercept({ path: '/' }).reply(200, 'home');
    site.intercept({ path: '/llms.txt' }).reply(404, '');
    site.intercept({ path: '/robots.txt' }).reply(200, p.snapshot.robots.body, { headers: { 'content-type': 'text/plain' } });
    site.intercept({ path: '/sitemap.xml' }).reply(200, p.snapshot.sitemap.body, { headers: { 'content-type': 'text/xml' } });
    site.intercept({ path: '/launch' }).reply(301, '', { headers: { location } });
    if (location.startsWith('/')) site.intercept({ path: location }).reply(200, p.snapshot.pages[1]!.body, {
      headers: { 'content-type': 'text/html', 'x-robots-tag': 'OAI-SearchBot: noindex' },
    });
    const out = await post(32, { domain: p.domain, publish: { ...p.publish, require_rendered: false }, live: true });
    assert.equal(out.source, 'LIVE');
    if (location.startsWith('/')) assert.deepEqual(out.publication.blockers, ['H1_X_ROBOTS_NOINDEX']);
    else assert.deepEqual(out.publication.missing, ['H1_UNSUPPORTED_REDIRECT']);
  }
  assert.equal(requests.mock.callCount(), 13);
  mock.assertNoPendingInterceptors();
});

const hash = 'a'.repeat(64);

function notice(id: string, from: number, to: number) {
  return { type: 'Feature', geometry: null, properties: { id, event: 'Storm', status: 'Actual', messageType: 'Alert',
    severity: 'Severe', effective: at(-60), onset: at(from * 60), expires: at(to * 60) } };
}
function event() {
  return {
    venue: [-97.75, 30.25], time_zone: 'America/Chicago', country: 'US', starts: at(3600), ends: at(7200),
    observed_at: observed, operations: { ingress_minutes: 15, clearance_minutes: 15, egress_minutes: 10,
      post_alert_minutes: 10, site_closes: at(14400) },
    nws_alerts: { request_url: 'https://api.weather.gov/alerts/active?status=actual&point=30.25,-97.75',
      response: { type: 'FeatureCollection', updated: observed, features: [notice('ingress', 20, 50), notice('later', 150, 170)] } },
  };
}

test('#38 two warnings outside public hours eliminate the entire slot. Only one more second at the venue changes feasibility', async t => {
  clock(t);
  const d = event();
  const out = await post(38, d);
  assert.equal(out.hit_count, 0);
  assert.equal(out.verdict, 'URGENT_REVIEW');
  assert.equal(out.plan.action, 'NO_FULL_SLOT_BEFORE_CLOSE');
  assert.equal(out.plan.overrun_seconds, 1500);
  assert.deepEqual(out.plan.blocking_rows, [0, 1]);
  assert.equal(out.plan.start_clearance_by, at(300));
  assert.equal(out.plan.clearance, false);
  d.operations.site_closes = at(15899);
  assert.equal((await post(38, d)).plan.overrun_seconds, 1);
  d.operations.site_closes = at(15900);
  const slot = (await post(38, d)).plan;
  assert.equal(slot.action, 'HOLD_REVIEW_DELAY');
  assert.equal(slot.delay_seconds, 8100);
  assert.equal(slot.candidate_start, at(11700));
  assert.equal(slot.candidate_end, at(15300));
  d.nws_alerts.response.features[0]!.properties.id = 'new display id';
  assert.deepEqual((await post(38, d)).plan, slot);
  const replay = await post(38, { ...d, starts: slot.candidate_start, ends: slot.candidate_end });
  assert.equal(replay.plan.delay_seconds, 0);
  assert.equal(replay.plan.clearance, false);
  d.nws_alerts.response.features.shift();
  assert.equal((await post(38, d)).plan.delay_seconds, 0);
});

test('#38 stale, missing, wrong-point, duplicate, partial and filtered evidence never grants clearance', async t => {
  clock(t);
  const d = event(), raw = d.nws_alerts;
  const alert = outdoor.inputSchema.parse(outdoor.inputExample).nws_alerts![0]!;
  for (const patch of [
    { nws_alerts: null }, { nws_alerts: [] }, { observed_at: at(-301) }, { observed_at: at(1) },
    { nws_alerts: { ...raw, request_url: raw.request_url + '&severity=severe' } },
    { venue: [-97.76, 30.25] },
    { nws_alerts: { ...raw, response: { ...raw.response, updated: at(-301) } } },
    { nws_alerts: { ...raw, response: { ...raw.response, features: [notice('same', 20, 50), notice('same', 90, 95)] } } },
    { nws_alerts: [{ ...alert, geometry: null }] },
  ]) {
    const out = await post(38, { ...d, ...patch });
    assert.equal(out.plan.clearance, false);
    assert.equal(out.plan.candidate_start, null);
    assert.notEqual(out.plan.issue, '');
    assert.notEqual(out.verdict, 'NO_OVERLAP_IN_SNAPSHOT');
  }
  await post(38, { ...d, nws_alerts: { ...raw, response: { ...raw.response, pagination: { next: 'partial' } } } }, 400);
  await post(38, { ...d, nws_alerts: { ...raw, response: { ...raw.response, truncated: true } } }, 400);
  const conflict = await post(38, { ...d, venue: [-98.75, 30.25], ugc: ['TXC453'], nws_alerts: [{ ...alert, ugc: ['TXC453'] }] });
  assert.equal(conflict.plan.issue, 'GEOGRAPHY_CONFLICT:0');
  assert.equal(conflict.hit_count, 0);
  assert.equal(conflict.unresolved_count, 1);
  const missing = await post(38, { ...d, nws_alerts: [{ ...alert, geometry: undefined }] }, 400);
  assert.equal(missing.issues[0].path, 'nws_alerts.0.geometry');
});

test('#38 mocked official point request matches offline planning. Timeout and cutoff bodies fail without a debit', async t => {
  clock(t);
  const { nws_alerts, observed_at, ...d } = event();
  const live = { ...d, live_nws: true };
  let respond = async () => Response.json(nws_alerts.response);
  const calls = t.mock.method(globalThis, 'fetch', async (url: string, init: RequestInit) => {
    assert.equal(url, nws_alerts.request_url);
    assert.equal(init.redirect, 'error');
    assert.ok(init.signal);
    return respond();
  });
  const out = await post(38, live);
  assert.equal(out.source, 'NWS_POINT');
  assert.equal(out.observed_at, new Date(observed_at).toISOString());
  assert.equal(out.plan.overrun_seconds, 1500);
  respond = async () => { throw new DOMException('timeout', 'TimeoutError'); };
  await post(38, live, 503);
  respond = async () => new Response(' '.repeat(524289));
  await post(38, live, 503);
  assert.equal(calls.mock.callCount(), 3);
});

test('REST and MCP agree on #32 and #38 provider files with unrelated fields. Strict outer options stay closed', async t => {
  clock(t);
  const d = event();
  const feature = d.nws_alerts.response.features[0]!;
  Object.assign(d.nws_alerts.response, { '@context': [], title: 'Active alerts' });
  Object.assign(feature, { id: 'https://api.weather.gov/alerts/ingress' });
  Object.assign(feature.properties, { description: 'extra', geocode: { UGC: ['TXC453'] } });
  for (const [id, body] of [[32, publication()], [38, d]] as const) {
    const output = await post(id, body);
    const before = balance();
    const result = await rpc('tools/call', { name: routes[id].catalog.mcpName, arguments: body });
    assert.ok(!result.isError, result.content[0]?.text);
    assert.deepEqual(result.structuredContent, output);
    assert.equal(before - balance(), id === 38 ? 4 : 5);
    await post(id, { ...body, additional_control: true }, 400);
  }
});

test('#32 expired unavailable_after is policy evidence, bot support remains unknown. Test header, DOM, future and unrelated scopes', async t => {
  clock(t);
  const p = publication(), target = p.snapshot.pages[1]!;
  const directive = 'unavailable_after: 25 Dec 2025 15:00:00 GMT';
  const check = async (value: string) => {
    target.headers = 'Content-Type: text/html\r\nX-Robots-Tag: ' + value;
    return (await post(32, p)).publication;
  };
  const expired = await check(directive);
  assert.equal(expired.action, 'HOLD_VERIFY_DIRECTIVE');
  assert.deepEqual(expired.unavailable_after, {
    state: 'EXPIRED', source: 'H1_X_ROBOTS', at: '2025-12-25T15:00:00.000Z', applicability: 'UNCONFIRMED_FOR_BOT',
  });
  assert.equal((await check('OtherBot: ' + directive)).action, 'PASS_SCOPED_PREFLIGHT');
  assert.equal((await check('OAI-SearchBot: unavailable_after: Thu, 25 Dec 2025 15:00:00 GMT')).unavailable_after.state, 'EXPIRED');
  assert.ok((await check(directive + ', noindex')).blockers.includes('H1_X_ROBOTS_NOINDEX'));
  assert.equal((await check('unavailable_after: 31 Feb 2026 20:00 GMT')).unavailable_after.state, 'UNPARSEABLE');
  assert.equal((await check('unavailable_after: ' + observed)).unavailable_after.state, 'EXPIRED');
  const future = await check('unavailable_after: ' + at(300));
  assert.equal(future.action, 'PASS_SCOPED_PREFLIGHT');
  assert.equal(future.evidence_until, at(300));
  assert.equal(future.unavailable_after.state, 'FUTURE');
  assert.ok('rendered_html' in target);
  target.rendered_html += '<meta name="robots" content="' + directive + '">';
  assert.equal((await check('index')).unavailable_after.source, 'H1_DOM');
});

test('#32 technical commitment requires exact deployed artifact, redirect type, target and evidence through the cutoff', async t => {
  clock(t);
  const p = publication(), [entry, page] = p.snapshot.pages;
  assert.ok(entry && page);
  const commitment = { kind: 'MIGRATION', entry_url: entry.url, final_url: page.url,
    body_sha256: createHash('sha256').update(page.body).digest('hex'), commit_at: at(300) };
  const check = async (delta = {}) => (await post(32, { ...p, publish: { ...p.publish, commitment: { ...commitment, ...delta } } })).publication;
  const pass = await check();
  assert.equal(pass.commitment.action, 'TECHNICAL_MATCH');
  assert.equal(pass.commitment.artifact_match, true);
  assert.equal(pass.evidence_until, at(900));
  assert.equal((await check({ commit_at: observed })).commitment.action, 'HOLD_COMMITMENT');
  assert.equal((await check({ commit_at: at(900) })).commitment.recapture_after, at(0));
  assert.ok((await check({ final_url: 'https://example.com/other' })).blockers.includes('FINAL_URL_MISMATCH'));
  entry.status = 302;
  assert.ok((await check()).blockers.includes('H0_TEMPORARY_REDIRECT'));
  assert.equal((await check({ kind: 'PAID_LAUNCH' })).commitment.action, 'TECHNICAL_MATCH');
  entry.status = 301;
  page.body += '<!-- old build -->';
  assert.equal((await check()).commitment.artifact_match, false);
  page.body = page.body.replace('<!-- old build -->', '');
  page.headers += '\r\nX-Robots-Tag: unavailable_after: ' + at(300);
  assert.equal((await check()).unavailable_after.state, 'EXPIRES_BY_COMMIT');
  assert.equal((await check({ commit_at: at(299) })).commitment.action, 'TECHNICAL_MATCH');
  p.snapshot.robots.headers += 'Age: 601';
  assert.ok((await check({ commit_at: at(299) })).missing.includes('EVIDENCE_EXPIRES_BEFORE_COMMIT'));
});

test('#38 current correction replaces the old interval. Cancellation triggers a fresh point query and never authorizes reopening', async t => {
  clock(t);
  const d = event(), source = d.nws_alerts.response;
  const warning = source.features[0]!;
  source.features = [warning];
  assert.equal((await post(38, d)).plan.delay_seconds, 900);
  const revised = notice('revision', 20, 30);
  const ref = { identifier: 'ingress', sent: at(-90), sender: 'office' };
  Object.assign(revised.properties, { messageType: 'Update', sent: at(-30), sender: 'office', references: [ref] });
  source.features = [revised];
  assert.equal((await post(38, d)).plan.delay_seconds, 0);
  ref.sent = at(-20);
  assert.equal((await post(38, d)).plan.issue, 'VERIFY_UPDATE_CHAIN:0');
  ref.sent = at(-90);
  source.features.push(warning);
  assert.equal((await post(38, d)).plan.issue, 'SUPERSEDED_ALERT:0');
  source.features = [revised];
  revised.properties.messageType = 'Cancel';
  const cancelled = await post(38, d);
  assert.equal(cancelled.verdict, 'UNKNOWN');
  assert.equal(cancelled.plan.action, 'REQUERY_AFTER_CANCELLATION');
  assert.equal(cancelled.plan.candidate_start, null);
  assert.equal(cancelled.plan.clearance, false);
  source.features = [];
  source.updated = at(-300);
  assert.equal((await post(38, d)).plan.candidate_start, null);
  source.updated = observed;
  const recaptured = await post(38, d);
  assert.equal(recaptured.plan.action, 'RECHECK_BEFORE_ADMISSION');
  assert.equal(recaptured.plan.clearance, false);
});

test('#32 #38 invalid zone offsets never bypass a cutoff or contaminate the recheck clock', async t => {
  clock(t);
  const invalid = '2026-06-01T22:00:00+99:99', p = publication();
  p.snapshot.robots.observed_at = invalid;
  await post(32, p, 400);
  p.snapshot.robots.observed_at = observed;
  await post(32, { ...p, publish: { ...p.publish, commitment: { kind: 'PAID_LAUNCH', commit_at: invalid, body_sha256: hash,
    entry_url: p.snapshot.pages[0]!.url, final_url: p.snapshot.pages[1]!.url } } }, 400);
  const w = event();
  w.nws_alerts.response.updated = invalid;
  await post(38, w, 400);
  await post(38, { ...event(), observed_at: '2026-06-01T22:00:00.' + '1'.repeat(4096) + 'Z' }, 400);
});
