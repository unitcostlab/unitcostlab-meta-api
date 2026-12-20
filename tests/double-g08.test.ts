import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { after, before, describe, it } from 'node:test';
import { AjvJsonSchemaValidator } from '@modelcontextprotocol/sdk/validation/ajv';
import type { JsonSchemaType } from '@modelcontextprotocol/sdk/validation';
import type { BodyDiscoveryExtension } from '@x402/extensions/bazaar';
import { Hono } from 'hono';
import { createAppRuntime, type AppRuntime } from '../src/core/runtime.js';
import { createHttpApp } from '../src/shells/http-server.js';
import {
  CITATION_FRESHNESS_INPUT_JSON_SCHEMA, LOCAL_HOURS_HOLIDAY_INPUT_JSON_SCHEMA,
} from '../src/shells/monid-connector.js';
import { createX402Middleware } from '../src/shells/x402-middleware.js';
import type { CitationFreshnessOutput } from '../src/tools/citation-freshness-check/schema.js';
import type { CitationPageFetcher } from '../src/tools/citation-freshness-check/service.js';
import type { LocalHoursHolidayOutput } from '../src/tools/local-hours-holiday-check/schema.js';

process.env.LOG_SILENT = '1';
const offline = async (): Promise<never> => { throw new Error('Offline test'); };
const published: Record<string, unknown> = {
  'citation-freshness-check': CITATION_FRESHNESS_INPUT_JSON_SCHEMA,
  'local-hours-holiday-check': LOCAL_HOURS_HOLIDAY_INPUT_JSON_SCHEMA,
};
async function channelCheck(runtime: AppRuntime, slug: string, first: unknown) {
  const network = 'eip155:8453', payTo = '0x2222222222222222222222222222222222222222';
  const gate = new Hono();
  gate.use('*', createX402Middleware({ ...runtime.config, publicBaseUrl: 'https://api.unitcostlab.com',
    x402: { ...runtime.config.x402, enabled: true, network, payTo } }, { facilitatorClient: {
    verify: offline, settle: offline,
    async getSupported() {
      return { kinds: [{ x402Version: 2, scheme: 'exact', network }], extensions: ['bazaar'], signers: { 'eip155:*': [payTo] } };
    },
  } }));
  const challenge = await gate.request('/v1/' + slug, { method: 'POST',
    headers: { 'content-type': 'application/json' }, body: JSON.stringify(first) });
  assert.equal(challenge.status, 402);
  const header = challenge.headers.get('payment-required');
  assert.ok(header && Buffer.byteLength(header) < 8192, slug + ' x402 header');
  const { schema, info } = JSON.parse(Buffer.from(header, 'base64').toString()).extensions.bazaar as BodyDiscoveryExtension;
  const ajv = new AjvJsonSchemaValidator();
  const full = ajv.getValidator(published[slug] as JsonSchemaType);
  const compact = ajv.getValidator(schema as JsonSchemaType);
  return (body: unknown) => {
    for (const result of [full(body), compact({ ...info, input: { ...info.input, body } })])
      assert.ok(result.valid, slug + ' ' + result.errorMessage);
  };
}
function isolatedRoute(fetcher: CitationPageFetcher = offline) {
  let runtime: AppRuntime, app: ReturnType<typeof createHttpApp>;
  let check: Awaited<ReturnType<typeof channelCheck>> | undefined;
  before(() => {
    runtime = createAppRuntime({ configOverrides: { ledgerDbPath: ':memory:', htsDbPath: ':memory:',
      rateLimit: { windowMs: 60_000, maxHits: 120, maxBuckets: 100 } },
      citationPageFetcher: fetcher, holidayApiFetcher: fetcher });
    assert.equal(runtime.config.ledgerDbPath, ':memory:');
    app = createHttpApp(runtime);
  });
  after(() => runtime.close());
  return async function post<T>(slug: string, data: unknown, status = 200) {
    const res = await app.request('/v1/' + slug, { method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify(data) });
    const body = await res.text();
    assert.equal(res.status, status, body.slice(0, 350));
    if (status === 200) {
      assert.ok(Buffer.byteLength(body) <= (slug.startsWith('local-hours') ? 8192 : 12288));
      check ??= await channelCheck(runtime, slug, data);
      check(JSON.parse(JSON.stringify(data)));
    }
    return JSON.parse(body) as T;
  };
}

const as_of = '2026-12-18T20:00:00Z';
const captured_at = '2026-12-18T19:55:00Z';
const invalidOffset = '2026-12-18T20:00:00+75:75';
describe('#17 Literal citation release', () => {
  let fetchPage: CitationPageFetcher = offline;
  const post = isolatedRoute(url => fetchPage(url));
  const url = 'https://shop.example.org/plans';
  const cite = (citations: unknown[], extra = {}, code = 200) =>
    post<CitationFreshnessOutput>('citation-freshness-check', { include_live_fetch: false, citations, ...extra }, code);
  it('holds a reachable link and a number on an unrelated row', async () => {
    const current_text = 'Backup plan $29.';
    const link = await cite([{ url, current_text }]);
    assert.equal(link.results[0]!.status, 'UNVERIFIED');
    assert.equal(link.results[0]!.action, 'PROVIDE_EVIDENCE');
    assert.equal(link.summary.verified_fresh, 0);
    assert.deepEqual(link.decision.priority_order, [0]);
    assert.ok(link.results[0]!.flags.includes('LINK_ONLY'));
    assert.equal(link.overall_verdict, 'UNVERIFIED');
    assert.equal(link.decision.action, 'PROVIDE_EVIDENCE');
    assert.equal(link.publication.action, 'HOLD');
    const number = await cite([{ url, current_text, captured_at, expected_numbers: ['$29'] }], { as_of });
    assert.deepEqual(number.publication.unscoped_indexes, [0]);
    assert.equal(number.publication.action, 'HOLD');
    const quote = { url, captured_at, expected_quote: 'Starter plan is $29', current_text: 'Starter plan is $29.' };
    const conflict = await cite([quote, { ...quote, current_text: 'Starter plan is $49.' }], { as_of });
    assert.ok(conflict.results.every(r => r.flags.includes('CONFLICTING_SNAPSHOTS')));
    assert.equal(conflict.summary.verified_fresh, 0);
    await cite([{ ...quote, captured_at: invalidOffset }], { as_of }, 400);
  });

  it('binds Markdown to its fragment and flags two current prices even when the exact quote survives', async () => {
    const options = { as_of, draft_markdown: 'Plans\n[Starter plan is $29](' + url + '#retail)' };
    const check = (inside: string, extra = {}, outside = '$29') => cite([{
      url: url + '#retail', captured_at, current_html: '<p>Starter plan is ' + outside + '.</p>' +
        '<section id="retail">' + inside + '</section>', ...extra,
    }], options);
    const ok = await check('Starter plan is $29.', {}, '$99');
    assert.equal(ok.results[0]!.sentence_ref, 'L2:1');
    assert.equal(ok.publication.action, 'TEXT_MATCHED_AS_OF');
    assert.equal(ok.meta.live_fetches_executed, 0);
    const changed = await check('Starter plan is $49.');
    assert.equal(changed.results[0]!.quote_match, 'MISSING');
    assert.equal(changed.results[0]!.figure_change?.observed, '$49');
    assert.equal(changed.publication.action, 'HOLD');
    const conflict = await check('Starter plan is $29. Starter plan is $49.');
    assert.equal(conflict.results[0]!.quote_match, 'FOUND');
    assert.ok(conflict.results[0]!.flags.includes('CONFLICTING_FIGURES'));
    assert.equal(conflict.decision.action, 'RECHECK_CLAIM');
    for (const extra of [{ current_html: '<p>Starter plan is $29.</p>' }, { current_final_url: url + '/archive' },
      { captured_at: undefined }, { captured_at: '2026-12-17T19:59:59Z' }, { captured_at: '2026-12-18T20:01:00Z' }]) {
      assert.equal((await check('Starter plan is $29.', extra)).publication.action, 'HOLD');
    }
    await cite([{ url: url + '#other', captured_at, current_text: 'Starter plan is $29.' }], options, 400);
  });
  it('matches the exact print draft and changes from reproof to cancelling to contacting the printer as deadlines pass', async () => {
    const draft_markdown = 'Plans\r\n[Starter plan is $29](' + url + ')\n';
    const order = {
      draft_sha256: createHash('sha256').update(draft_markdown).digest('hex'), captured_at,
      lock_at: '2026-12-18T20:30:00Z', cancel_before: '2026-12-18T20:10:00Z', proof_lead_minutes: 30,
      currency: 'USD', units: 500, unit_cost_minor: 25, setup_minor: 500, cancel_fee_minor: 300,
    };
    const ticket = (options = {}, terms = {}, evidence = {}) => cite([{
      url, captured_at, current_text: 'Starter plan is $49.', ...evidence,
    }], { as_of, draft_markdown, print_order: { ...order, ...terms }, ...options });
    const ok = await ticket({}, {}, { current_text: 'Starter plan is $29.' });
    assert.equal(ok.print_check!.action, 'CITATIONS_CLEAR_AT_LOCK');
    assert.equal(ok.print_check!.order_minor, 13000);
    assert.equal(ok.print_check!.avoidable_minor, 12700);
    for (const current_text of ['Starter plan is $29. This is false.', 'Historical pricing: Starter plan is $29.',
      'Archived prices. Starter plan is $29.', 'Starter plan is $29. That price is no longer valid.',
      'Starter plan is $29。此说法有误。', 'Starter plan is $29. This statement has been withdrawn.']) {
      const disputed = await ticket({}, {}, { current_text });
      assert.ok(disputed.results[0]!.flags.includes('QUOTE_DISPUTED'), current_text);
      assert.equal(disputed.publication.action, 'HOLD');
      assert.equal(disputed.print_check!.action, 'REPROOF');
    }
    const unrelated = await ticket({}, {}, { current_text: 'Historical pricing ended. Starter plan is $29. The tax estimate is incorrect.' });
    assert.equal(unrelated.print_check!.action, 'CITATIONS_CLEAR_AT_LOCK');
    const expires = await ticket({}, {}, { current_text: 'Starter plan is $29.', captured_at: '2026-12-17T20:29:59Z' });
    assert.equal(expires.publication.action, 'TEXT_MATCHED_AS_OF');
    assert.equal(expires.print_check!.action, 'REPROOF');
    assert.deepEqual(expires.print_check!.refresh_indexes, [0]);
    assert.equal(expires.print_check!.refresh_from_utc, '2026-12-17T20:30:00.000Z');
    const changed = await ticket();
    assert.equal(changed.print_check!.action, 'REPROOF');
    assert.equal(changed.print_check!.start_reproof_by_utc, '2026-12-18T20:00:00.000Z');
    const late = await ticket({ as_of: '2026-12-18T20:00:01Z' });
    assert.equal(late.print_check!.action, 'CANCEL_BEFORE_LOCK');
    assert.equal(late.print_check!.avoidable_minor, 12700);
    const locked = await ticket({ as_of: order.cancel_before });
    assert.equal(locked.print_check!.action, 'CONTACT_PRINTER');
    assert.equal(locked.print_check!.avoidable_minor, 0);
    assert.equal((await ticket({}, { cancel_before: captured_at })).print_check!.action, 'REPROOF');
    assert.equal((await ticket({ draft_markdown: draft_markdown.trim() })).print_check!.reason, 'DRAFT_VERSION_MISMATCH');
    for (const term of [{ cancel_fee_minor: 13001 }, { captured_at: '2026-12-17T19:59:59Z' },
      { cancel_before: '2026-12-18T20:30:01Z' }, { lock_at: as_of, cancel_before: as_of }])
      assert.equal((await ticket({}, term)).print_check!.action, 'VERIFY_ORDER');
    await cite([{ url }], { as_of, print_order: order }, 400);
  });
  it('blocks explicit rebuttals surrounding any copy of a quote inside the selected section', async () => {
    const claim = 'Starter plan is $29';
    const check = (inside: string) => cite([{ url: url + '#retail', captured_at, expected_quote: claim,
      current_html: '<p>It is false that ' + claim + '</p><section id="retail">' + inside + '</section>' }], { as_of });
    assert.equal((await check('A separate claim is incorrect. ' + claim)).publication.action, 'TEXT_MATCHED_AS_OF');
    const blocked = await Promise.all(['It is false that ' + claim, claim + ' (incorrect)',
      claim + '. It is untrue that “' + claim + '”', claim + '（不正确）'].map(check));
    assert.deepEqual(blocked.map(r => r.publication.action), blocked.map(() => 'HOLD'));
    for (const r of blocked) {
      assert.equal(r.results[0]!.quote_match, 'FOUND');
      assert.ok(r.results[0]!.flags.includes('QUOTE_DISPUTED'));
      assert.equal(r.decision.action, 'RECHECK_CLAIM');
    }
  });
  it('uses the actual page receipt at print lock and the post-fetch clock at the cancellation deadline', async t => {
    const start = Date.parse(as_of);
    t.mock.timers.enable({ apis: ['Date'], now: start });
    const draft_markdown = '[Starter plan is $29](' + url + ')';
    const print_order = { draft_sha256: createHash('sha256').update(draft_markdown).digest('hex'), captured_at,
      lock_at: '2026-12-18T20:30:00Z', cancel_before: '2026-12-18T20:10:00Z', proof_lead_minutes: 30,
      currency: 'USD', units: 500, unit_cost_minor: 25, setup_minor: 500, cancel_fee_minor: 300 };
    const live = async (ms: number, price = 29, change = {}, item = {}) => {
      t.mock.timers.setTime(start);
      fetchPage = async target => {
        assert.equal(target, url);
        t.mock.timers.setTime(start + ms);
        return { ok: true, status: 200, finalUrl: target, contentType: 'text/html',
          bodyText: '<main>Starter plan is $' + price + '.</main>', truncated: false };
      };
      const out = await cite([{ url, ...item }], { include_live_fetch: true, draft_markdown, print_order, ...change });
      assert.equal(out.meta.live_fetches_executed, 1);
      assert.equal(out.results[0]!.observed_at_utc, new Date(start + ms).toISOString());
      return out;
    };
    for (const ms of [0, 1, 1000]) {
      const ok = await live(ms);
      assert.equal(ok.publication.action, 'TEXT_MATCHED_AS_OF');
      assert.equal(ok.print_check!.action, 'CITATIONS_CLEAR_AT_LOCK');
      assert.equal(ok.print_check!.evaluated_at_utc, new Date(start + ms).toISOString());
    }
    assert.equal((await live(0, 29, { as_of })).print_check!.action, 'CITATIONS_CLEAR_AT_LOCK');
    const future = await live(1, 29, { as_of }, { captured_at });
    assert.ok(future.results[0]!.flags.includes('FUTURE_CAPTURE'));
    assert.equal(future.publication.action, 'HOLD');
    const expires = await live(1, 29, { max_age_hours: 1,
      print_order: { ...print_order, lock_at: '2026-12-18T21:00:00.002Z' } }, { captured_at: '2026-12-18T20:00:01Z' });
    assert.deepEqual(expires.print_check!.refresh_indexes, [0]);
    assert.equal((await live(0, 49)).print_check!.action, 'REPROOF');
    assert.equal((await live(1, 49)).print_check!.action, 'CANCEL_BEFORE_LOCK');
    assert.equal((await live(600000, 49)).print_check!.action, 'CONTACT_PRINTER');
    assert.equal((await live(1800000)).print_check!.reason, 'LOCK_ALREADY_REACHED');
    fetchPage = offline;
  });
});

describe('#18 Branch and appointment', () => {
  let fetchPage: CitationPageFetcher = offline;
  const post = isolatedRoute(url => fetchPage(url));
  const day = '2026-12-18';
  const store = { name: 'Harbor', branchCode: 'ny', address: { addressCountry: 'US', addressRegion: 'NY' },
    openingHours: 'Mo-Fr 09:00-18:00', specialOpeningHoursSpecification: {
      validFrom: day, validThrough: day, opens: '09:00', closes: '16:00',
    } };
  const html = (...rows: unknown[]) => '<script type="application/ld+json">' + JSON.stringify(rows) + '</script>';
  const base = { business_name: 'Harbor', branch_id: 'ny', country_code: 'US', subdivision_code: 'US-NY',
    time_zone: 'America/New_York', target_date: day, target_time: '15:20', visit_minutes: 30,
    official_page_html: html({ ...store, branchCode: 'ca' }, store) };
  const slot = { start: day + 'T15:30:00-05:00', end: day + 'T16:30:00-05:00', remaining: 1 };
  const availability = { branch_id: 'ny', service_id: 'desk', country_code: 'US', time_zone: base.time_zone, date: day,
    captured_at, slots: [slot] };
  const appointment = { service_id: 'desk', as_of, travel_minutes: 20, check_in_minutes: 10, official_captured_at: captured_at, availability };
  const visit = (overrides = {}) => post<LocalHoursHolidayOutput>('local-hours-holiday-check', { ...base, appointment, ...overrides });
  it('allows live notice latency and recalculates the last trip and free cancellation at response time', async t => {
    const start = Date.parse(as_of), official_url = 'https://shop.example.org/branch';
    t.mock.timers.enable({ apis: ['Date'], now: start });
    const confirmation = { booking_id: 'B-1', ...availability, status: 'confirmed', start: slot.start, end: slot.end,
      free_cancel_before: '2026-12-18T20:05:00Z', prepaid_minor: 5000, late_nonrefundable_minor: 3500, currency: 'USD',
      date: undefined, slots: undefined };
    const live = async (ms: number, travel_minutes = 19, change = {}) => {
      t.mock.timers.setTime(start);
      fetchPage = async target => {
        assert.equal(target, official_url);
        t.mock.timers.setTime(start + ms);
        return { ok: true, status: 200, finalUrl: target, contentType: 'text/html',
          bodyText: base.official_page_html, truncated: false };
      };
      const result = await visit({ official_page_html: undefined, official_url,
        appointment: { service_id: 'desk', check_in_minutes: 10, travel_minutes, confirmation, ...change } });
      const decision = result.decision.appointment!;
      assert.equal(decision.notice_observed_at_utc, new Date(start + ms).toISOString());
      return decision;
    };
    for (const ms of [0, 1, 1000]) {
      const ok = await live(ms);
      assert.equal(ok.action, 'KEEP_BOOKING');
      assert.equal(ok.evaluated_at_utc, new Date(start + ms).toISOString());
    }
    assert.equal((await live(0, 20)).action, 'KEEP_BOOKING');
    assert.equal((await live(1, 20)).cancellation!.action, 'CANCEL_WHILE_FREE');
    assert.equal((await live(299999)).cancellation!.avoidable_minor, 3500);
    assert.equal((await live(300000)).cancellation!.action, 'REQUEST_WAIVER');
    assert.equal((await live(1, 19, { as_of, official_captured_at: captured_at })).action, 'CHECK_SOURCE');
    assert.equal((await live(1, 19, { confirmation: { ...confirmation, captured_at: '2026-12-18T20:00:01Z' } })).action, 'CHECK_SOURCE');
    assert.equal((await live(1, 19, { confirmation: { ...confirmation, captured_at: '2026-12-17T20:00:00Z' } })).action, 'CHECK_SOURCE');
    fetchPage = offline;
  });
  it('fits at equality, prevents a one-minute overrun or late check-in and identifies the replacement slot', async () => {
    const result = await visit();
    assert.equal(result.decision.appointment!.action, 'REQUEST_SLOT');
    assert.equal(result.decision.appointment!.latest_departure_utc, '2026-12-18T20:00:00.000Z');
    assert.equal(result.decision.visit_plan!.finish_local, '16:00');
    const late = await visit({ appointment: { ...appointment, travel_minutes: 21 } });
    assert.equal(late.decision.appointment!.arrive_earlier_minutes, 1);
    assert.equal(late.decision.action, 'DO_NOT_VISIT');
    const short = await visit({ visit_minutes: 31 });
    assert.equal(short.decision.appointment!.minutes_short, 1);
    assert.ok(!short.decision.visit_plan);
    const next = await visit({ visit_minutes: 20, appointment: { ...appointment, availability: { ...availability,
      slots: [{ ...slot, remaining: 0 }, { ...slot, start: day + 'T20:40:00Z' }] } } });
    assert.equal(next.decision.action, 'CHANGE_TIME');
    assert.equal(next.decision.appointment!.slot_index, 1);
    assert.deepEqual(next.decision.appointment!.rejected?.FULL, [0]);
    assert.equal((await visit({ map_hours: { mon: 'closed' } })).decision.appointment!.slot_index, 0);
  });
  it('does not borrow another branch, a stale or missing feed, conflicting slots or undated regular hours', async () => {
    for (const feed of [undefined, { ...availability, branch_id: 'ca' }, { ...availability, date: '2026-12-19' },
      { ...availability, service_id: 'lab' }, { ...availability, time_zone: 'America/Los_Angeles' },
      { ...availability, slots: [{ ...slot, start: day + 'T14:30:00-06:00' }] },
      { ...availability, captured_at: '2026-12-18T19:44:59Z' }, { ...availability, slots: [slot, { ...slot, remaining: 0 }] }]) {
      const result = await visit({ appointment: { ...appointment, availability: feed } });
      assert.equal(result.decision.appointment!.action, 'CHECK_SOURCE');
      assert.ok(!result.decision.visit_plan);
    }
    for (const row of [{ ...store, specialOpeningHoursSpecification: undefined }, { ...store, branchCode: 'ca' },
      { ...store, address: { addressCountry: 'US', addressRegion: 'CA' } }]) {
      assert.equal((await visit({ official_page_html: html(row) })).decision.action, 'CALL_FIRST');
    }
    const wrong = await visit({ appointment: undefined, branch_id: undefined, official_page_html: html({
      ...store, address: { addressCountry: 'US', addressRegion: 'CA' } }) });
    assert.ok(wrong.flags.includes('BRANCH_REGION_MISMATCH'));
    assert.notEqual(wrong.decision.action, 'PLAN_VISIT');
    const closure = await visit({ official_page_html: html({ ...store,
      specialOpeningHoursSpecification: { ...store.specialOpeningHoursSpecification, opens: '00:00', closes: '00:00' } }) });
    assert.equal(closure.decision.action, 'DO_NOT_VISIT');
    await post('local-hours-holiday-check', { ...base, appointment: { ...appointment, as_of: invalidOffset } }, 400);
  });
  it('uses confirmed start, travel and exclusive free-cancellation terms to bound the deposit at risk', async () => {
    const confirmation = {
      booking_id: 'B-1', branch_id: 'ny', service_id: 'desk', status: 'confirmed', country_code: 'US',
      time_zone: base.time_zone, captured_at, start: slot.start, end: slot.end, free_cancel_before: '2026-12-18T20:05:00Z',
      prepaid_minor: 5000, late_nonrefundable_minor: 3500, currency: 'USD',
    };
    const booked = (now: string, minutes: number, fields = {}, overrides = {}) =>
      visit({ visit_minutes: minutes, appointment: { ...appointment, as_of: now, availability: undefined,
        confirmation: { ...confirmation, ...fields } }, ...overrides });
    const fits = (await booked(as_of, 30)).decision.appointment!;
    assert.equal(fits.action, 'KEEP_BOOKING');
    assert.equal(fits.cancellation!.last_choice_utc, '2026-12-18T20:00:00.000Z');
    assert.equal(fits.cancellation!.loss_if_cancel_now_minor, 0);
    const short = (await booked(as_of, 31)).decision.appointment!;
    assert.equal(short.minutes_short, 1);
    assert.equal(short.cancellation!.action, 'CANCEL_WHILE_FREE');
    assert.equal(short.cancellation!.last_choice_utc, '2026-12-18T20:04:59.999Z');
    assert.equal(short.cancellation!.avoidable_minor, 3500);
    const before = (await booked('2026-12-18T20:04:59Z', 30)).decision.appointment!;
    assert.equal(before.cancellation!.action, 'CANCEL_WHILE_FREE');
    assert.equal(before.cancellation!.loss_if_cancel_now_minor, 0);
    const at = (await booked(confirmation.free_cancel_before, 30)).decision.appointment!;
    assert.equal(at.cancellation!.action, 'REQUEST_WAIVER');
    assert.equal(at.cancellation!.loss_if_cancel_now_minor, 3500);
    assert.equal(at.cancellation!.avoidable_minor, 0);
    const closed = await booked(as_of, 30, {}, { official_page_html: html({ ...store,
      specialOpeningHoursSpecification: { ...store.specialOpeningHoursSpecification, opens: '00:00', closes: '00:00' } }) });
    assert.equal(closed.decision.appointment!.cancellation!.action, 'CANCEL_WHILE_FREE');
    for (const bad of [{ branch_id: 'ca' }, { status: 'pending' }, { late_nonrefundable_minor: 5001 },
      { captured_at: '2026-12-17T19:59:59Z' }, { free_cancel_before: slot.end }]) {
      const mismatched = (await booked(as_of, 30, bad)).decision.appointment!;
      assert.equal(mismatched.action, 'CHECK_SOURCE');
      assert.ok(!mismatched.cancellation);
    }
    await post('local-hours-holiday-check', { ...base, appointment: { ...appointment, confirmation } }, 400);
    const badOffset = day + 'T15:30:00+99:99';
    for (const field of ['captured_at', 'start', 'end', 'free_cancel_before']) {
      await post('local-hours-holiday-check', { ...base,
        appointment: { ...appointment, availability: undefined, confirmation: { ...confirmation, [field]: badOffset } } }, 400);
    }
    for (const field of ['start', 'end', 'book_until'])
      await post('local-hours-holiday-check', { ...base, appointment: { ...appointment,
        availability: { ...availability, slots: [{ ...slot, [field]: badOffset }] } } }, 400);
    await post('local-hours-holiday-check', { ...base, appointment: { ...appointment, official_captured_at: badOffset } }, 400);
    await post('local-hours-holiday-check', { ...base, appointment: { ...appointment,
      availability: { ...availability, captured_at: badOffset } } }, 400);
  });
});

describe('G08 validation, transport and debit', () => {
  it('returns 400 or 503 before debit for both tools and charges the original 5 credits once for a Markdown MCP check', async () => {
    const runtime = createAppRuntime({
      configOverrides: { ledgerDbPath: ':memory:', htsDbPath: ':memory:',
        auth: { required: true, adminApiToken: '', stripeWebhookSecret: '' } },
      citationPageFetcher: offline, holidayApiFetcher: offline,
    });
    try {
      assert.equal(runtime.config.ledgerDbPath, ':memory:');
      const { rawKey } = runtime.creditLedger.createAccount({ label: 'g08-local', initialCredits: 16 });
      const app = createHttpApp(runtime);
      const headers = { 'Content-Type': 'application/json', Authorization: 'Bearer ' + rawKey };
      const balance = () => runtime.creditLedger.getBalanceByRawKey(rawKey).creditsRemaining;
      const url = 'https://store.example.org/test';
      const cases = [
        ['citation-freshness-check', { citations: [{ url }] }],
        ['local-hours-holiday-check', { business_name: 'A', target_date: '2026-12-18', official_url: url }],
      ] as const;
      for (const [tool, body] of cases) {
        for (const [data, code] of [[{}, 400], [body, 503]] as const) {
          const r = await app.request('/v1/' + tool, { method: 'POST', headers, body: JSON.stringify(data) });
          assert.equal(r.status, code, tool);
          assert.equal(balance(), 16);
        }
      }
      const response = await app.request('/mcp', {
        method: 'POST', headers: { ...headers, Accept: 'application/json, text/event-stream' },
        body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'check_citation_freshness',
          arguments: { include_live_fetch: false, as_of, draft_markdown: '[Starter costs $29](' + url + ')',
            citations: [{ url, captured_at, current_text: 'Starter costs $29.' }] } } }),
      });
      assert.equal(response.status, 200);
      const result = await response.json() as { result: { structuredContent: CitationFreshnessOutput } };
      assert.equal(result.result.structuredContent.publication.action, 'TEXT_MATCHED_AS_OF');
      assert.equal(balance(), 11);
    } finally { runtime.close(); }
  });
});
