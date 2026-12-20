import type { SanctionsStore } from '../china-supplier-audit/sanctions-store.js';
import { domainComparison, mentionsEntity, nameKey, payeeMatch } from './identity.js';
import { registrationDay, type LiveDomainCheckBundle } from './live.js';
import { reconcilePayment } from './payment-records.js';
import type { ConsistencyFinding, EntityDomainConsistencyInput, EntityDomainConsistencyOutput } from './schema.js';

export * from './live.js';

const DAY = 86400_000;
type Input = EntityDomainConsistencyInput;
type Output = EntityDomainConsistencyOutput;

function screenParties(input: Input, store: SanctionsStore, now: number): Output['sanctions_check'] {
  const exact: string[] = [], review: string[] = [];
  const evidence: NonNullable<Output['sanctions_check']['matches']> = [];
  let limited = false;
  const screen = (party: 'ENTITY' | 'PAYEE', name: string) => {
    if (!/\p{Script=Latin}{2}/u.test(name) || /\p{L}/u.test(name.replace(/\p{Script=Latin}/gu, ''))) limited = true;
    const matches = store.screen([name]);
    if (matches.some(hit => hit.match_type !== 'FUZZY_TOKEN_OVERLAP')) exact.push(party);
    else if (matches.length) review.push(party);
    // The store ranks exact identifiers/names above fuzzy hits. Keep one record per list and party.
    const seen = new Set<string>();
    for (const hit of matches) {
      if (seen.has(hit.list)) continue;
      seen.add(hit.list);
      evidence.push({ party, list: hit.list, record_id: hit.id, method: hit.match_type });
    }
    return matches;
  };
  const hits = screen('ENTITY', input.claimed_entity_name);
  if (input.payee_or_beneficiary_name) hits.push(...screen('PAYEE', input.payee_or_beneficiary_name));
  hits.sort((a, b) => b.match_score - a.match_score);
  const age = now - Date.parse(store.syncedAt);
  const stale = !Number.isFinite(age) || age > 7 * DAY || age < -DAY;
  const incomplete = store.totalEntries === 0 || store.totalEntries !== store.sources.reduce((n, row) => n + row.count, 0)
    || !['DHS', 'OFAC'].every(
    source => store.sources.some(row => row.name.includes(source) && row.count > 0),
  );
  const status = exact.length ? 'EXACT_HIT' : review.length ? 'REVIEW_CANDIDATE'
    : incomplete ? 'UNAVAILABLE' : stale ? 'STALE_SNAPSHOT' : limited ? 'LIMITED_COVERAGE' : 'CLEAR_IN_SNAPSHOT';
  return {
    status, synced_at: store.syncedAt, refresh_required: stale || incomplete,
    source_dates: {
      dhs: store.sources.find(s => s.name.includes('DHS'))?.as_of ?? null,
      ofac: store.sources.find(s => s.name.includes('OFAC'))?.as_of ?? null,
    },
    exact_parties: exact, review_parties: review, hit_count: new Set(hits.map(h => h.id)).size,
    matched_lists: [...new Set(hits.map(h => h.list))],
    top_match: hits[0] ? Array.from(hits[0].matched_name).slice(0, 90).join('') : null, top_record_id: hits[0]?.id ?? null,
    ...(evidence.length ? { matches: evidence } : {}),
  };
}

function liveEvidence(input: Input, domains: ReturnType<typeof domainComparison>, bundle: LiveDomainCheckBundle | null, now: number) {
  const enabled = input.include_live_checks && !!domains.site;
  const webEnabled = enabled && input.include_website_probe;
  const { rdap, dns, website } = (enabled && bundle) || {};
  const registration = rdap?.status === 'OK' ? registrationDay(rdap.registrationDate, now) : null;
  const domain: Output['domain_evidence'] = {
    checked: enabled, rdap_domain: domains.site?.registry ?? null, shared_host: domains.site?.shared ?? false,
    rdap_status: rdap?.status ?? (enabled ? 'UNAVAILABLE' : 'SKIPPED'), registration_date: registration,
    domain_age_days: registration ? Math.floor((now - Date.parse(registration)) / DAY) : null,
    registrar: rdap?.status === 'OK' ? rdap.registrar : null,
    dns_domain: domains.dnsDomain, dns_status: dns?.status ?? (enabled ? 'UNAVAILABLE' : 'SKIPPED'),
    has_mx: dns?.status === 'OK' ? dns.hasMx : null, has_spf: dns?.status === 'OK' ? dns.hasSpf : null,
    has_dmarc: dns?.status === 'OK' ? dns.hasDmarc : null,
    null_mx: dns?.status === 'OK' ? dns.nullMx ?? null : null,
    spf_minus_all_only: dns?.status === 'OK' ? dns.spfMinusAllOnly ?? null : null,
    dmarc_policy: dns?.status === 'OK' ? dns.dmarcPolicy ?? null : null,
  };
  const page = webEnabled ? website : null;
  const usable = page?.status === 'REACHABLE' && !page.redirectedOffDomain;
  const text = usable ? `${page.pageTitle ?? ''} ${page.bodySampleLower}`.trim() : '';
  const web: Output['website_probe'] = {
    checked: webEnabled, status: page?.status ?? (webEnabled ? 'UNAVAILABLE' : 'SKIPPED'),
    http_status: page?.httpStatus ?? null, page_title: usable ? page.pageTitle : null,
    entity_mentioned_on_home: text ? mentionsEntity(input.claimed_entity_name, text) : null,
    copyright_year: usable ? page.copyrightYear : null,
    redirected_off_domain: page && page.httpStatus !== null ? !!page.redirectedOffDomain : null,
  };
  const mail = [domain.has_mx, domain.has_spf, domain.has_dmarc];
  const complete = !!registration && mail.every(v => v !== null) && (!webEnabled || !!text);
  const observed = domain.rdap_status === 'NOT_FOUND' || domain.rdap_status === 'OK'
    || mail.some(v => v !== null) || web.http_status !== null;
  const status: Output['meta']['live_checks_status'] = !enabled ? 'DISABLED'
    : complete ? 'COMPLETE' : observed ? 'PARTIAL' : 'UNAVAILABLE';
  return { domain, web, status };
}

export function evaluateEntityDomainConsistency(params: {
  input: Input;
  sanctionsStore: SanctionsStore;
  liveBundle: LiveDomainCheckBundle | null;
  cacheHit: boolean;
  latencyMs: number;
  nowMs?: number;
}): Output {
  const { input, sanctionsStore, liveBundle, cacheHit, latencyMs } = params;
  const now = params.nowMs ?? Date.now();
  const domains = domainComparison(input);
  const { domain, web, status } = liveEvidence(input, domains, liveBundle, now);
  const sanctions = screenParties(input, sanctionsStore, now);
  const payee = payeeMatch(input.claimed_entity_name, input.payee_or_beneficiary_name);
  const reconciliation = input.payment_records && reconcilePayment(input.payment_records, now, input.bank_details_changed);
  const bankChanged = input.bank_details_changed || (reconciliation?.destination_changed ?? input.bank_details_changed ?? null);
  const missingDestination = bankChanged === null && !!(input.previous_verified_domain || input.previous_verified_payee_name);
  const changed = input.previous_verified_payee_name && input.payee_or_beneficiary_name
    ? nameKey(input.previous_verified_payee_name) !== nameKey(input.payee_or_beneficiary_name) : null;

  const findings: ConsistencyFinding[] = [];
  const needs: string[] = [];
  const flag = (category: ConsistencyFinding['category'], severity: ConsistencyFinding['severity'], code: string, summary: string) =>
    findings.push({ code, severity, category, summary });

  if (sanctions.status === 'EXACT_HIT') {
    flag('SANCTIONS', 'CRITICAL', 'SANCTIONS_EXACT_MATCH', 'Listed name or alias. Confirm identity and applicable restrictions.');
  } else if (sanctions.status === 'REVIEW_CANDIDATE') {
    flag('SANCTIONS', 'HIGH', 'SANCTIONS_REVIEW_CANDIDATE', 'Name similarity only. Compare registration IDs.');
  }
  if (sanctions.refresh_required) needs.push('Refresh both DHS and OFAC feeds before reliance.');
  if (sanctions.status === 'LIMITED_COVERAGE') needs.push('Check the English legal names against both lists.');
  if (missingDestination) needs.push('Compare the verified and proposed destination references, or confirm the change flag independently.');

  if (reconciliation?.status === 'HOLD') {
    flag('PAYMENT', 'HIGH', 'PAYMENT_RECORD_CONFLICT', 'Resolve reconciliation.issues before resubmitting this order.');
    needs.push('Reconcile the invoice, pending orders and exact instruction. Reconfirm any correction.');
  }
  if (bankChanged) {
    const proof = reconciliation?.status === 'VERIFY_BANK_PROOF';
    flag('PAYMENT', proof ? 'MEDIUM' : 'HIGH', 'BANK_DETAILS_CHANGED',
      proof ? 'Callback record aligns. Verify bank ownership separately.' : 'Changed destination or reported account change.');
    if (proof) needs.push('Verify destination ownership and obtain independent approval for this invoice.');
  }
  if (changed) flag('PAYMENT', 'HIGH', 'VERIFIED_PAYEE_CHANGED', 'Payee differs from the verified vendor record.');
  if (domains.changed) {
    flag('DOMAIN', 'HIGH', domains.similarToPrevious ? 'VERIFIED_DOMAIN_LOOKALIKE' : 'VERIFIED_DOMAIN_CHANGED',
      'Current site falls outside the previously verified domain or tenant.');
  }
  if (payee === 'DIFFERENT') {
    flag('PAYMENT', 'HIGH', 'THIRD_PARTY_PAYEE_MISMATCH', 'Seller and payee share no distinctive name tokens.');
    needs.push('Require signed authorization linking the payee to this invoice and bank ownership proof.');
  } else if (payee === 'PARTIAL' || payee === 'INCONCLUSIVE') {
    flag('PAYMENT', 'MEDIUM', 'PAYEE_NAME_UNRESOLVED', 'A partial or ambiguous name cannot establish identity.');
    needs.push('Compare legal names, registration IDs and bank proof.');
  } else if (payee === 'NOT_PROVIDED') {
    needs.push('Obtain the beneficiary name on the bank record.');
  }

  if (domains.replyDiverted) {
    flag('EMAIL', 'HIGH', domains.replyAlignment === 'LOOKALIKE' ? 'REPLY_TO_LOOKALIKE' : 'REPLY_TO_DOMAIN_MISMATCH',
      'Replies leave the expected domain or tenant. Confirm the intended recipient independently.');
    needs.push('Do not reply to the payment message. Verify the destination through an existing vendor contact.');
  }
  if (domains.alignment === 'WEBMAIL') {
    flag('EMAIL', 'MEDIUM', 'FREE_WEBMAIL_B2B_CONTACT', 'Consumer mailbox does not establish corporate affiliation.');
  } else if (domains.alignment === 'LOOKALIKE') {
    flag('EMAIL', 'HIGH', 'EMAIL_DOMAIN_LOOKALIKE', 'Similar spelling across distinct domains. Verify the address independently.');
  } else if (domains.alignment === 'DIFFERENT') {
    flag('EMAIL', 'HIGH', 'EMAIL_WEBSITE_DOMAIN_MISMATCH', 'Email and website belong to distinct domains or tenants.');
  } else if (domains.alignment === 'NOT_PROVIDED') {
    needs.push('Obtain a verified business email.');
  }
  if (!domains.site) needs.push('Obtain the vendor website from an independent source.');
  else if (!input.include_live_checks) needs.push('Run live domain checks before relying on the site.');
  else {
    const age = domain.domain_age_days;
    if (domain.shared_host) needs.push('Registry age belongs to a hosting platform. Verify tenant ownership separately.');
    if (domain.rdap_status === 'NOT_FOUND') {
      flag('DOMAIN', 'INFO', 'RDAP_NO_RECORD', 'No RDAP record. Registration is unresolved.');
    }
    if (age === null) needs.push('Check the registration date directly with the registry.');
    if (age !== null && !domain.shared_host) {
      if (age < 90) flag('DOMAIN', 'HIGH', 'NEWLY_REGISTERED_DOMAIN', 'Registered within 90 days.');
      const years = input.claimed_founded_year ? new Date(now).getUTCFullYear() - input.claimed_founded_year : 0;
      if (years >= 5 && age < 365) {
        flag('DOMAIN', 'HIGH', 'DOMAIN_AGE_VS_FOUNDED_YEAR_GAP', 'Recent registration for an established business claim.');
      } else if (years >= 8 && age < 731) {
        flag('DOMAIN', 'MEDIUM', 'DOMAIN_NEWER_THAN_CLAIMED_HISTORY', 'Domain is much newer than claimed business history.');
      }
    }
    if ([domain.has_mx, domain.has_dmarc, domain.has_spf].includes(null)) needs.push('Retry unresolved mail DNS queries.');
    if (domain.null_mx) {
      flag('EMAIL', 'MEDIUM', 'NULL_MX_DECLINES_MAIL', 'Mail host explicitly declines incoming mail.');
    } else if (domain.has_mx === false) {
      flag('EMAIL', 'MEDIUM', 'NO_CORPORATE_MX_RECORDS', 'No usable MX on the queried mail host.');
    } else if (domain.has_spf === false && domain.has_dmarc === false) {
      flag('EMAIL', 'INFO', 'MISSING_SPF_AND_DMARC', 'No direct SPF or DMARC records on the queried host.');
    }
    if (domain.spf_minus_all_only && input.contact_email && domains.alignment !== 'WEBMAIL') {
      flag('EMAIL', 'MEDIUM', 'SPF_MINUS_ALL_ONLY', 'SPF authorizes no envelope senders. Verify the actual message headers.');
    }
    if (web.redirected_off_domain) {
      flag('WEBSITE', 'MEDIUM', 'WEBSITE_CROSS_DOMAIN_REDIRECT', 'Final site belongs to a different domain or tenant.');
    } else if (web.status === 'HTTP_ERROR') {
      flag('WEBSITE', 'MEDIUM', 'WEBSITE_HTTP_ERROR', 'The homepage returned an HTTP error.');
    } else if (web.entity_mentioned_on_home === false) {
      flag('WEBSITE', 'MEDIUM', 'ENTITY_NOT_FOUND_ON_HOMEPAGE', 'No full name or distinctive token set in the homepage sample.');
    }
    if (web.checked && !web.entity_mentioned_on_home) needs.push('Confirm ownership via the legal imprint or registry.');
  }

  // A new domain and the founding-year gap share one source. Never count one fact twice.
  const conflicts = findings.filter(f => f.severity !== 'INFO');
  const high = conflicts.filter(f => f.severity === 'HIGH');
  const stopPayment = changed || input.bank_details_changed || reconciliation?.status === 'HOLD'
    || domains.changed || domains.replyDiverted || payee === 'DIFFERENT'
    || domains.alignment === 'LOOKALIKE' || domains.alignment === 'DIFFERENT';
  const insufficient = missingDestination || status !== 'COMPLETE' || sanctions.status !== 'CLEAR_IN_SNAPSHOT'
    || !input.payee_or_beneficiary_name || !input.contact_email || domain.shared_host
    || (web.checked && web.entity_mentioned_on_home === null);
  let risk: Output['risk_level'], verdict: Output['verdict'], action: Output['payment_review']['action'];
  if (sanctions.status === 'EXACT_HIT') {
    risk = 'CRITICAL'; verdict = 'SANCTIONS_BLOCK'; action = 'ESCALATE_SANCTIONS';
    needs.unshift('Hold. Resolve listed parties and identifiers with a sanctions specialist.');
  } else if (sanctions.status === 'REVIEW_CANDIDATE') {
    risk = 'HIGH'; verdict = 'VERIFY_CONTRADICTIONS'; action = 'ESCALATE_SANCTIONS';
    needs.unshift('Hold. Check possible matches with a sanctions specialist before payment.');
  } else if (stopPayment || (high.length && new Set(conflicts.map(f => f.category)).size >= 2)) {
    risk = 'HIGH'; verdict = 'HIGH_RISK_CONTRADICTION'; action = 'HOLD_AND_CALL_BACK';
    needs.unshift('Hold payment. Call a previously verified number, never a number from the change request.');
  } else if (conflicts.length) {
    risk = 'MEDIUM'; verdict = 'VERIFY_CONTRADICTIONS'; action = 'VERIFY_DOCUMENTS';
    needs.unshift('Resolve conflicts through independent corporate records before payment.');
  } else if (insufficient) {
    risk = 'UNKNOWN'; verdict = 'INSUFFICIENT_EVIDENCE'; action = 'COLLECT_EVIDENCE';
  } else {
    risk = 'LOW'; verdict = 'CONSISTENT_ON_CHECKED_SIGNALS'; action = 'STANDARD_DUAL_CONTROL';
  }

  const unchecked = [];
  if (input.claimed_country) unchecked.push('claimed_country');
  if (input.claimed_certifications.length) unchecked.push('claimed_certifications');
  if (input.claimed_founded_year) unchecked.push('claimed_founded_year');
  return {
    meta: {
      schema_version: '1.0', rules_version: '2026-entity-domain-consistency-v2',
      sanctions_snapshot_version: sanctionsStore.version, live_checks_status: status,
      live_checked_at: liveBundle?.checkedAt ?? null, cache_hit: cacheHit, latency_ms: latencyMs,
      ...(unchecked.length ? { unchecked_claims: unchecked } : {}),
    },
    verdict, risk_level: risk, normalized_domain: domains.site?.host ?? null,
    payment_review: {
      action, payee_match: payee, email_alignment: domains.alignment, payee_changed: changed,
      ...(domains.replyAlignment && { reply_to_alignment: domains.replyAlignment }),
      domain_changed: domains.changed, bank_details_changed: bankChanged,
      ...(reconciliation && { reconciliation }),
    },
    sanctions_check: sanctions, domain_evidence: domain, website_probe: web, findings,
    needs_verification: needs,
    disclaimer: 'Organization screening only. No bank ownership, individual, ownership-chain or fraud determination. Never authorizes payment.',
  };
}
