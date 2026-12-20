import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { BoundedTtlCache } from '../src/core/cache.js';
import { createAppRuntime } from '../src/core/runtime.js';
import { UnsafeTargetError, type SafeFetchResult } from '../src/core/safe-http.js';
import { createHttpApp } from '../src/shells/http-server.js';
import { SanctionsStore, type SanctionsSnapshotFile } from '../src/tools/china-supplier-audit/sanctions-store.js';
import {
  defaultDnsMailResolver, defaultRdapFetcher, defaultWebsiteProbeFetcher, evaluateEntityDomainConsistency,
  type LiveDomainCheckBundle, UNAVAILABLE_DNS, UNAVAILABLE_RDAP, UNAVAILABLE_SITE,
} from '../src/tools/entity-domain-consistency/engine.js';
import { mentionsEntity } from '../src/tools/entity-domain-consistency/identity.js';
import { EntityDomainConsistencyInputSchema as schema } from '../src/tools/entity-domain-consistency/schema.js';
import { EntityDomainConsistencyService, type EntityDomainServiceDeps } from '../src/tools/entity-domain-consistency/service.js';

process.env.LOG_SILENT = '1';
const now = Date.now();
const snapshot: SanctionsSnapshotFile = {
  version: 'test', synced_at: new Date(now).toISOString(),
  sources: [{ name: 'DHS UFLPA', url: '', count: 1 }, { name: 'OFAC SDN', url: '', count: 1 }],
  entries: [
    { id: 'DHS-1', list: 'DHS_UFLPA', name: 'Listed Wire Company', aliases: ['Listed Wire International'], program: 'UFLPA', effective_date: null, remarks_short: '' },
    { id: 'OFAC-1', list: 'OFAC_SDN', name: 'Cedar Warp Export', aliases: [], program: 'SDN', effective_date: null, remarks_short: '' },
  ],
};
const sanctions = new SanctionsStore(snapshot);
const base = {
  claimed_entity_name: 'Marble Sea Co., Ltd.', payee_or_beneficiary_name: 'Marble Sea Company Limited',
  website_domain: 'catalog.marblesea.co.uk', contact_email: 'treasury@marblesea.co.uk',
};
const page = {
  status: 'REACHABLE', httpStatus: 200, pageTitle: 'Marble Sea', bodySampleLower: 'marble sea', copyrightYear: null,
} as const;
const live: LiveDomainCheckBundle = {
  rdap: { status: 'OK', registrationDate: '2007-06-10', registrar: 'Test registrar' },
  dns: { status: 'OK', hasMx: true, hasSpf: true, hasDmarc: true }, website: page,
};
const evaluate = (fields = {}, liveBundle: LiveDomainCheckBundle | null = live, store = sanctions) =>
  evaluateEntityDomainConsistency({
    input: schema.parse({ ...base, ...fields }), liveBundle, sanctionsStore: store, nowMs: now, cacheHit: false, latencyMs: 1,
  });
const service = (overrides: Partial<EntityDomainServiceDeps> = {}) => new EntityDomainConsistencyService({
  sanctionsStore: sanctions, domainCache: new BoundedTtlCache({ maxEntries: 8, defaultTtlMs: 60000 }),
  rdapFetcher: async () => live.rdap, dnsResolver: async () => live.dns, websiteProbeFetcher: async () => page,
  ...overrides,
});
const response = (bodyText: string, fields = {}): SafeFetchResult => ({
  status: 200, ok: true, contentType: 'text/html', finalUrl: 'https://marblesea.co.uk/', bodyText, truncated: false, ...fields,
});

describe('#10 payment release review', () => {
  it('compares whole names before token stripping and never accepts partial overlap as identity', () => {
    const consistent = evaluate();
    assert.equal(consistent.verdict, 'CONSISTENT_ON_CHECKED_SIGNALS');
    assert.equal(consistent.payment_review.action, 'STANDARD_DUAL_CONTROL');
    assert.equal(consistent.payment_review.payee_match, 'NORMALIZED_MATCH');
    const short = evaluate({ claimed_entity_name: 'AB LLC', payee_or_beneficiary_name: 'AB, L.L.C.' });
    assert.equal(short.payment_review.payee_match, 'NORMALIZED_MATCH');
    assert.ok(!short.findings.some(f => f.code === 'THIRD_PARTY_PAYEE_MISMATCH'));
    for (const name of ['Marble Investments LLC', 'Marble Sea Shipping LLC', '杭州锦华工艺品有限公司']) {
      const candidate = evaluate({ payee_or_beneficiary_name: name });
      assert.ok(['INCONCLUSIVE', 'PARTIAL'].includes(candidate.payment_review.payee_match));
      assert.equal(candidate.payment_review.action, 'VERIFY_DOCUMENTS');
    }
  });

  it('holds changed bank details even for matching names, and catches simultaneous changes of site and email', () => {
    const bank = evaluate({ bank_details_changed: true, previous_verified_payee_name: base.claimed_entity_name });
    assert.equal(bank.payment_review.payee_changed, false);
    assert.equal(bank.payment_review.action, 'HOLD_AND_CALL_BACK');
    assert.match(bank.needs_verification[0]!, /previously verified/);
    const impostor = evaluate({
      website_domain: 'marb1esea.co.uk', contact_email: 'treasury@marb1esea.co.uk',
      previous_verified_domain: 'marblesea.co.uk', previous_verified_payee_name: 'Previous Company Ltd',
    });
    assert.equal(impostor.payment_review.email_alignment, 'EXACT');
    assert.equal(impostor.payment_review.domain_changed, true);
    assert.equal(impostor.payment_review.payee_changed, true);
    assert.ok(impostor.findings.some(f => f.code === 'VERIFIED_DOMAIN_LOOKALIKE'));
    assert.equal(impostor.verdict, 'HIGH_RISK_CONTRADICTION');
  });

  it('preserves public/private domain boundaries and flags lookalikes including IDN confusables', () => {
    assert.equal(evaluate().payment_review.email_alignment, 'SAME_REGISTERED_DOMAIN');
    for (const website of ['co.uk', 'com.cn', '169.254.169.254', 'example.internal', 'https://login@bad.example']) {
      assert.equal(schema.safeParse({ ...base, website_domain: website }).success, false);
    }
    for (const platform of ['github.io', 'myshopify.com', 'wordpress.com']) {
      const hosted = evaluate({ website_domain: `north.${platform}`, contact_email: `sales@south.${platform}` });
      assert.equal(hosted.payment_review.email_alignment, 'DIFFERENT');
      assert.equal(hosted.domain_evidence.shared_host, true);
      assert.equal(hosted.domain_evidence.rdap_domain, platform);
      assert.notEqual(hosted.risk_level, 'LOW');
    }
    for (const domain of ['marbleesa.co.uk', 'marb1esea.co.uk', 'marblesea.co.uk.evil.org', 'marblesea.com']) {
      assert.equal(evaluate({ contact_email: `ap@${domain}` }).payment_review.email_alignment, 'LOOKALIKE');
    }
    const idn = evaluate({ website_domain: 'apple.com', contact_email: 'ap@xn--pple-43d.com' });
    assert.equal(idn.payment_review.email_alignment, 'LOOKALIKE');
  });

  it('holds diverted Reply-To mail even when the vendor, From address, bank and payee are unchanged', async () => {
    const requests: string[] = [];
    const api = service({
      rdapFetcher: async host => { requests.push(host); return live.rdap; },
      dnsResolver: async host => { requests.push(host); return live.dns; },
      websiteProbeFetcher: async host => { requests.push(host); return page; },
    });
    const vendor = { ...base, bank_details_changed: false, previous_verified_domain: 'marblesea.co.uk' };
    const unchanged = await api.check(schema.parse({ ...vendor, reply_to_domain: 'accounts.marblesea.co.uk' }));
    assert.equal(unchanged.output.payment_review.reply_to_alignment, 'SAME_REGISTERED_DOMAIN');
    assert.equal(unchanged.output.payment_review.action, 'STANDARD_DUAL_CONTROL');
    for (const [domain, expected] of [['marb1esea.co.uk', 'LOOKALIKE'], ['billing.example', 'DIFFERENT'], ['gmail.com', 'WEBMAIL']]) {
      const { output } = await api.check(schema.parse({ ...vendor, reply_to_domain: domain }));
      assert.equal(output.meta.cache_hit, true);
      assert.equal(output.payment_review.email_alignment, 'SAME_REGISTERED_DOMAIN');
      assert.equal(output.payment_review.reply_to_alignment, expected);
      assert.equal(output.payment_review.action, 'HOLD_AND_CALL_BACK');
      assert.ok(output.findings.some(f => f.code.startsWith('REPLY_TO_')));
      assert.ok(!JSON.stringify(output).includes(domain!));
    }
    assert.deepEqual(requests, ['marblesea.co.uk', 'marblesea.co.uk', 'catalog.marblesea.co.uk']);
    const emailOnly = evaluate({ website_domain: undefined, reply_to_domain: 'marb1esea.co.uk' }, null);
    assert.equal(emailOnly.payment_review.reply_to_alignment, 'LOOKALIKE');
    assert.equal(emailOnly.payment_review.action, 'HOLD_AND_CALL_BACK');
    const tenant = evaluate({ website_domain: 'north.myshopify.com', contact_email: 'ap@north.myshopify.com',
      reply_to_domain: 'south.myshopify.com' });
    assert.equal(tenant.payment_review.reply_to_alignment, 'DIFFERENT');
    for (const value of ['billing@vendor.com', 'https://vendor.com', 'co.uk', '127.0.0.1']) {
      assert.equal(schema.safeParse({ ...vendor, reply_to_domain: value }).success, false);
    }
    assert.equal(schema.safeParse({ claimed_entity_name: 'Sample Ltd', reply_to_domain: 'vendor.com' }).success, false);
  });

  it('attributes listed aliases and fuzzy records to the correct party even if another party also hits', () => {
    const result = evaluate({ claimed_entity_name: 'Cedar Warp Export Ltd', payee_or_beneficiary_name: 'Listed Wire International' });
    assert.equal(result.verdict, 'SANCTIONS_BLOCK');
    assert.deepEqual(result.sanctions_check.exact_parties, ['PAYEE']);
    assert.deepEqual(result.sanctions_check.review_parties, ['ENTITY']);
    assert.equal(result.sanctions_check.top_record_id, 'DHS-1');
    assert.deepEqual(result.sanctions_check.matched_lists, ['DHS_UFLPA', 'OFAC_SDN']);
    assert.deepEqual(result.sanctions_check.matches, [
      { party: 'ENTITY', list: 'OFAC_SDN', record_id: 'OFAC-1', method: 'FUZZY_TOKEN_OVERLAP' },
      { party: 'PAYEE', list: 'DHS_UFLPA', record_id: 'DHS-1', method: 'EXACT_ALIAS' },
    ]);
    const fuzzy = evaluate({ payee_or_beneficiary_name: 'Cedar Warp Export Ltd' });
    assert.equal(fuzzy.payment_review.action, 'ESCALATE_SANCTIONS');
    assert.equal(fuzzy.verdict, 'VERIFY_CONTRADICTIONS');
    const same = evaluate({ claimed_entity_name: 'Cedar Warp Export', payee_or_beneficiary_name: 'Cedar Warp Export' });
    assert.deepEqual(same.sanctions_check.exact_parties, ['ENTITY', 'PAYEE']);
    assert.equal(same.sanctions_check.hit_count, 1);
  });

  it('does not issue a clear verdict with stale, incomplete, native-name-only, absent or failed evidence', () => {
    const stale = new SanctionsStore({ ...snapshot, synced_at: new Date(now - 8 * 86400000).toISOString() });
    assert.equal(evaluate({}, live, stale).sanctions_check.status, 'STALE_SNAPSHOT');
    assert.equal(evaluate({ payee_or_beneficiary_name: 'Listed Wire Company' }, live, stale).verdict, 'SANCTIONS_BLOCK');
    const incomplete = new SanctionsStore({ ...snapshot, entries: [] });
    assert.equal(evaluate({}, live, incomplete).sanctions_check.status, 'UNAVAILABLE');
    const truncated = new SanctionsStore({ ...snapshot, entries: snapshot.entries.slice(0, 1) });
    assert.equal(evaluate({}, live, truncated).sanctions_check.status, 'UNAVAILABLE');
    assert.equal(evaluate({ claimed_entity_name: '义乌海星贸易有限公司' }).sanctions_check.status, 'LIMITED_COVERAGE');
    assert.equal(evaluate({ claimed_entity_name: 'Пример LTD' }).sanctions_check.status, 'LIMITED_COVERAGE');
    const failed = evaluate({}, { rdap: UNAVAILABLE_RDAP, dns: UNAVAILABLE_DNS, website: UNAVAILABLE_SITE });
    assert.equal(failed.meta.live_checks_status, 'UNAVAILABLE');
    for (const result of [failed, evaluate({}, live, stale), evaluate({}, live, incomplete), evaluate({ include_live_checks: false }, null),
      evaluate({ payee_or_beneficiary_name: undefined }), evaluate({ contact_email: undefined })]) {
      assert.equal(result.verdict, 'INSUFFICIENT_EVIDENCE');
      assert.equal(result.risk_level, 'UNKNOWN');
      assert.equal(result.payment_review.action, 'COLLECT_EVIDENCE');
      assert.ok(result.needs_verification.length > 0);
    }
  });

  it('does not double-count one young registration or treat a missing or invalid date as a fresh domain', () => {
    const young = evaluate({ claimed_founded_year: 1995 }, { ...live, rdap: { ...live.rdap, registrationDate: new Date(now).toISOString().slice(0, 10) } });
    assert.equal(young.findings.filter(f => f.category === 'DOMAIN').length, 2);
    assert.equal(young.verdict, 'VERIFY_CONTRADICTIONS');
    assert.deepEqual(young.meta.unchecked_claims, ['claimed_founded_year']);
    assert.deepEqual(evaluate({ claimed_country: 'GB', claimed_certifications: ['ISO 9001'] }).meta.unchecked_claims,
      ['claimed_country', 'claimed_certifications']);
    for (const registrationDate of [null, '2022-02-30', '2099-10-10']) {
      const result = evaluate({}, { ...live, rdap: { ...live.rdap, registrationDate } });
      assert.equal(result.domain_evidence.domain_age_days, null);
      assert.equal(result.meta.live_checks_status, 'PARTIAL');
      assert.equal(result.risk_level, 'UNKNOWN');
    }
  });

  it('refuses inconsistent baselines, conflicting aliases and accidental banking data; honors legacy opt-out', async () => {
    const legacy = schema.parse({ claimed_entity_name: 'Sample Ltd', website_domain: 'sample.org', payee_name: 'Apex LLC', run_live_checks: false });
    assert.equal(legacy.payee_or_beneficiary_name, 'Apex LLC');
    assert.equal(legacy.include_live_checks, false);
    let calls = 0;
    await service({ rdapFetcher: async () => { calls++; return live.rdap; } }).check(legacy);
    assert.equal(calls, 0);
    for (const conflict of [
      { payee_name: 'Different' }, { run_live_checks: false, include_live_checks: true },
      { previous_verified_domain: 'example.com', website_domain: undefined },
      { previous_verified_payee_name: 'Old Ltd', payee_or_beneficiary_name: undefined },
      { require_live_evidence: true, include_live_checks: false }, { account_number: 'DO-NOT-SUBMIT' },
      { contact_email: 'a@co.uk' }, { claimed_entity_name: '??' },
    ]) assert.equal(schema.safeParse({ ...base, ...conflict }).success, false);
  });
});

describe('#10 source integrity, privacy and billing', () => {
  it('queries RDAP at the registry boundary, mail at its exact host and HTTP at the actual site; recomputes private facts', async () => {
    const calls: string[] = [];
    const api = service({
      rdapFetcher: async host => { calls.push('rdap:' + host); return live.rdap; },
      dnsResolver: async host => { calls.push('dns:' + host); return live.dns; },
      websiteProbeFetcher: async host => { calls.push('site:' + host); return page; },
    });
    const input = { ...base, contact_email: 'sensitive@mail.marblesea.co.uk' };
    const first = await api.check(schema.parse(input));
    assert.deepEqual(calls, ['rdap:marblesea.co.uk', 'dns:mail.marblesea.co.uk', 'site:catalog.marblesea.co.uk']);
    const second = await api.check(schema.parse({ ...input, payee_or_beneficiary_name: 'Private Beneficiary', bank_details_changed: true }));
    assert.equal(second.output.meta.cache_hit, true);
    assert.equal(first.output.meta.live_checked_at, second.output.meta.live_checked_at);
    assert.equal(second.output.payment_review.action, 'HOLD_AND_CALL_BACK');
    assert.doesNotMatch(JSON.stringify(second.output), /sensitive|Private Beneficiary/);
    const third = await api.check(schema.parse({ ...input, contact_email: 'sales@unrelated.org' }));
    assert.equal(third.output.meta.cache_hit, false);
    assert.equal(third.output.domain_evidence.dns_domain, 'unrelated.org');
    assert.equal(calls.length, 6);
    const strict = await api.check(schema.parse({ ...input, require_live_evidence: true }));
    assert.equal(strict.output.meta.cache_hit, false);
    assert.equal(calls.length, 9);
  });

  it('keeps DNS errors independent from absent records, rejects Null MX and ignores misleading TXT substrings', async () => {
    const result = await defaultDnsMailResolver('mail.example.com', {
      resolveMx: async () => [{ exchange: '.', priority: 0 }],
      resolveTxt: async host => {
        if (host.startsWith('_dmarc')) throw Object.assign(new Error('timeout'), { code: 'ETIMEOUT' });
        return [['unrelated v=spf1'], ['v=spf10 -all']];
      },
      cancel: () => undefined,
    });
    assert.deepEqual(result, { status: 'OK', hasMx: false, hasSpf: false, hasDmarc: null,
      nullMx: true, spfMinusAllOnly: false, dmarcPolicy: null });
    assert.equal(evaluate({}, { ...live, dns: result }).meta.live_checks_status, 'PARTIAL');
    assert.ok(evaluate({}, { ...live, dns: result }).findings.some(f => f.code === 'NULL_MX_DECLINES_MAIL'));
    const split = await defaultDnsMailResolver('mail.example.com', {
      resolveMx: async () => { throw Object.assign(new Error('absent'), { code: 'ENODATA' }); },
      resolveTxt: async host => host.startsWith('_dmarc') ? [['v=DM', 'ARC1; p=none']] : [['v=sp', 'f1 -all']],
      cancel: () => undefined,
    });
    assert.deepEqual(split, { status: 'OK', hasMx: false, hasSpf: true, hasDmarc: true,
      nullMx: false, spfMinusAllOnly: true, dmarcPolicy: 'none' });
    assert.ok(evaluate({}, { ...live, dns: split }).findings.some(f => f.code === 'SPF_MINUS_ALL_ONLY'));
  });

  it('requires the correct RDAP object and never equates an HTML 404 to an authoritative negative', async () => {
    const fetch = (body: string, fields = {}) => defaultRdapFetcher('marblesea.co.uk', async () => response(body, fields));
    const valid = JSON.stringify({ ldhName: 'MARBLESEA.CO.UK', events: [{ eventAction: 'registration', eventDate: '2019-02-04T13:58:00Z' }] });
    assert.equal((await fetch(valid)).registrationDate, '2019-02-04');
    assert.equal((await fetch(valid, { truncated: true })).status, 'UNAVAILABLE');
    assert.equal((await fetch('{"ldhName":"wrong.org"}')).status, 'UNAVAILABLE');
    assert.equal((await fetch('404 HTML', { ok: false, status: 404 })).status, 'UNAVAILABLE');
    assert.equal((await fetch('{"errorCode":404}', { ok: false, status: 404 })).status, 'NOT_FOUND');
  });

  it('does not credit a substring, hidden text, HTTP error or cross-tenant redirect as identity evidence', async () => {
    assert.equal(mentionsEntity('Marble Sea LLC', 'Our seafood is premium'), false);
    assert.equal(mentionsEntity('Marble Sea LLC', 'Marble seafood is premium'), false);
    assert.equal(mentionsEntity('Marble Sea LLC', 'Marble floors in a house overlooking the sea'), false);
    const probe = (body: string, fields = {}) => defaultWebsiteProbeFetcher('marblesea.co.uk', async () => response(body, fields));
    const hidden = await probe('<title>Catalog</title><!-- Marble Sea --><script>Marble Sea</script><style>Marble Sea</style>');
    assert.equal(evaluate({}, { ...live, website: hidden }).website_probe.entity_mentioned_on_home, false);
    const redirected = await probe('<title>Marble Sea</title>', { finalUrl: 'https://unrelated.org' });
    const off = evaluate({}, { ...live, website: redirected });
    assert.equal(off.website_probe.entity_mentioned_on_home, null);
    assert.equal(off.website_probe.redirected_off_domain, true);
    assert.equal(off.meta.live_checks_status, 'PARTIAL');
    const bad = await probe('<title>Marble Sea</title>', { ok: false, status: 403 });
    assert.equal(bad.status, 'HTTP_ERROR');
    assert.equal(bad.pageTitle, null);
    const privatePage = await probe('<title>Marble Sea private@my.org +1 225 555 1234</title>');
    assert.doesNotMatch(JSON.stringify(privatePage), /private@|225/);
  });

  it('never caches an outage, isolates recoverable failures and preserves SSRF rejection', async () => {
    let retry = false;
    const api = service({ rdapFetcher: async () => { if (!retry) throw new Error('network outage'); return live.rdap; } });
    const input = schema.parse(base);
    const partial = await api.check(input);
    assert.equal(partial.output.meta.live_checks_status, 'PARTIAL');
    assert.equal(partial.output.risk_level, 'UNKNOWN');
    retry = true;
    const recovered = await api.check(input);
    assert.equal(recovered.output.meta.cache_hit, false);
    assert.equal(recovered.output.meta.live_checks_status, 'COMPLETE');
    const unsafe = service({ websiteProbeFetcher: async () => { throw new UnsafeTargetError('unsafe host'); } });
    await assert.rejects(unsafe.check(input), { code: 'UNSAFE_TARGET_HOST', httpStatus: 400 });
  });

  it('keeps the report within 3 KiB even with maximal fields and compound contradictions', async () => {
    const longHost = ['a'.repeat(63), 'b'.repeat(63), 'c'.repeat(63), 'd'.repeat(56), 'com'].join('.');
    const api = service({
      rdapFetcher: async () => ({ status: 'OK', registrationDate: new Date(now).toISOString().slice(0, 10), registrar: '核'.repeat(80) }),
      dnsResolver: async () => ({ status: 'OK', hasMx: false, hasSpf: false, hasDmarc: false }),
      websiteProbeFetcher: async () => ({ ...page, pageTitle: '核'.repeat(100), bodySampleLower: 'other' }),
    });
    const { output, responseBytes } = await api.check(schema.parse({
      ...base, website_domain: longHost, previous_verified_domain: 'old.org',
      bank_details_changed: true, previous_verified_payee_name: 'Previous Company Ltd',
      payee_or_beneficiary_name: 'Listed Wire Company', claimed_founded_year: 1995,
      contact_email: `ap@${'m'.repeat(61)}.${'q'.repeat(62)}.com`,
    }));
    assert.ok(responseBytes <= 3072);
    assert.equal(responseBytes, Buffer.byteLength(JSON.stringify(output)));
    assert.equal(output.meta.compacted, true);
    assert.equal(output.payment_review.action, 'ESCALATE_SANCTIONS');
    const codes = [...output.findings.map(f => f.code), ...output.additional_finding_codes ?? []];
    for (const code of ['BANK_DETAILS_CHANGED', 'VERIFIED_DOMAIN_CHANGED', 'SANCTIONS_EXACT_MATCH', 'NO_CORPORATE_MX_RECORDS']) {
      assert.ok(codes.includes(code));
    }
  });

  it('retains every party and list record when long native names, hostnames and four hits coincide', async () => {
    const seller = '档'.repeat(194) + '有限责任公司', payee = '新'.repeat(189) + '电子有限公司';
    const api = service({
      sanctionsStore: new SanctionsStore({
        ...snapshot, version: 'us-gov-sanctions-test-snapshot',
        entries: snapshot.entries.map(row => ({ ...row, name: seller, aliases: [payee], id: row.list + '-123456789012' })),
      }),
      rdapFetcher: async () => ({ status: 'OK', registrationDate: new Date(now).toISOString().slice(0, 10), registrar: '核'.repeat(80) }),
      dnsResolver: async () => ({ status: 'OK', hasMx: false, hasSpf: true, hasDmarc: true, nullMx: true, spfMinusAllOnly: true, dmarcPolicy: 'quarantine' }),
    });
    const { output, responseBytes } = await api.check(schema.parse({
      claimed_entity_name: seller, payee_or_beneficiary_name: payee,
      previous_verified_payee_name: 'Earlier Company', previous_verified_domain: 'earlier.example',
      claimed_country: 'CN', claimed_certifications: ['ISO'], bank_details_changed: true, claimed_founded_year: 1995,
      contact_email: `ap@${'q'.repeat(63)}.${'s'.repeat(63)}.${'d'.repeat(23)}.com`,
      website_domain: ['a'.repeat(63), 'b'.repeat(63), 'c'.repeat(63), 'd'.repeat(57), 'com'].join('.'),
    }));
    assert.equal(output.sanctions_check.matches?.length, 4);
    assert.equal(output.payment_review.action, 'ESCALATE_SANCTIONS');
    assert.equal(output.meta.compacted, true);
    assert.ok(responseBytes <= 3072);
  });

  it('rejects failed strict lookups before a debit, then charges 8 once on recovery with the same request key', async t => {
    let offline = true;
    const rt = createAppRuntime({
      configOverrides: { ledgerDbPath: ':memory:', htsDbPath: ':memory:' },
      rdapFetcher: async () => offline ? UNAVAILABLE_RDAP : live.rdap,
      dnsResolver: async () => live.dns, websiteProbeFetcher: async () => page,
    });
    t.after(() => rt.close());
    const app = createHttpApp(rt);
    const account = rt.creditLedger.createAccount({ label: 'vendor-review', initialCredits: 16 });
    const post = (fields = {}) => app.request('/v1/entity-domain-consistency', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + account.rawKey, 'Idempotency-Key': 'vendor-review' },
      body: JSON.stringify({ ...base, require_live_evidence: true, ...fields }),
    });
    const balance = () => rt.creditLedger.getBalanceByRawKey(account.rawKey).creditsRemaining;
    assert.equal((await post({ website_domain: 'co.uk' })).status, 400);
    const failed = await post();
    assert.equal(failed.status, 503);
    assert.equal((await failed.json() as { error: string }).error, 'LIVE_EVIDENCE_INCOMPLETE');
    assert.equal(balance(), 16);
    offline = false;
    assert.equal((await post()).status, 200);
    assert.equal(balance(), 8);
    assert.equal((await post()).status, 409);
    const duplicate = await app.request('/mcp', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json', Accept: 'application/json, text/event-stream',
        Authorization: 'Bearer ' + account.rawKey, 'Idempotency-Key': 'vendor-review',
      },
      body: JSON.stringify({
        jsonrpc: '2.0', id: 10, method: 'tools/call',
        params: { name: 'check_entity_domain_consistency', arguments: { ...base, require_live_evidence: true } },
      }),
    });
    const rpc = await duplicate.json() as { result: { isError?: boolean; content: { text: string }[] } };
    assert.equal(rpc.result.isError, true);
    assert.equal(JSON.parse(rpc.result.content[0]!.text).error, 'DUPLICATE_IDEMPOTENCY_KEY');
    assert.equal(balance(), 8);
  });
});
