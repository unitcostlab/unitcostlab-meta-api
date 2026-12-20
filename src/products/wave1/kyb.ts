import { z } from 'zod';
import { boundedArray } from '../../core/bounded-array.js';
import { safePublicFetch } from '../../core/safe-http.js';
import { normName, sanctionsSnapshotCurrent } from '../../combos/tools/gleif-entity-sanctions-graph.js';
import { domainComparison } from '../../tools/entity-domain-consistency/identity.js';
import { defaultRdapFetcher, registrationDay } from '../../tools/entity-domain-consistency/live.js';
import { EntityDomainConsistencyInputBaseSchema, EntityDomainConsistencyInputSchema } from '../../tools/entity-domain-consistency/schema.js';
import { defineProduct, UnavailableError } from '../define.js';
import { publicRecord } from './public-json.js';
import { invoiceChecks, invoiceXml, lei, name, validLei, vatId } from './kyb-invoice.js';
import { checkReceiptTime, company, endpointConflicts, gleifResponse, parentEvidence, readGleif, readParent, readVat, registryPacket, stale, vatMatches, vatResponse } from './kyb-registry.js';

const ukId = z.string().trim().toUpperCase().regex(/^[A-Z0-9]{8}$/);
const day = z.string().date();
const vat = z.strictObject({
  as_of: day.optional(), vat_id: vatId, valid: z.boolean(), name: z.union([name, z.literal('---'), z.literal('')]).nullish()
    .transform(s => !s || s === '---' ? null : s),
});
const uk = z.strictObject({
  company_number: ukId, current_name: name, as_of: day.optional(),
  previous_names: boundedArray(z.strictObject({ name, changed_on: day, effective_from: day.optional() }), 15),
});
const site = EntityDomainConsistencyInputBaseSchema.shape;
const inputSchema = z.strictObject({
  invoice_xml: invoiceXml.optional(), registry_packet: registryPacket.optional(),
  payee_name: site.claimed_entity_name.optional(), lei: lei.optional(), vat_id: vatId.optional(), uk_company_number: ukId.optional(),
  expected_parent_lei: lei.optional().describe('Independent direct-parent LEI from the supplier file. Requires the claimed subsidiary LEI.'),
  website_domain: site.website_domain, contact_email: site.contact_email,
  gleif_records: boundedArray(company, 15).default([]),
  vies_record: vat.optional(), companies_house_record: uk.optional(),
  rdap_record: z.strictObject({ domain: site.website_domain.unwrap(), registration_date: day, as_of: day.optional() }).optional(),
  live: z.boolean().default(false).describe('Query supplied LEI and/or EU VAT number and optionally RDAP. No live UK registry lookup.'),
  companies_house_profile: z.strictObject({
    observed_on: day,
    profile: z.object({
      company_number: ukId, company_name: name, company_status: z.string().max(50),
      previous_company_names: boundedArray(z.object({ name, effective_from: day.optional(), ceased_on: day }), 15).default([]),
    }),
  }).optional().describe('Companies House company profile response with the UTC observation day.'),
}).transform((i, ctx) => {
  const header = i.invoice_xml;
  const profile = i.companies_house_profile;
  const payee_name = i.payee_name ?? header?.payee ?? header?.seller;
  if (!payee_name || !site.claimed_entity_name.safeParse(payee_name).success) {
    ctx.addIssue({ code: 'custom', fatal: true, path: ['payee_name'], message: 'Supply a payee name or a redacted UBL invoice with a legal seller name.' });
    return z.NEVER;
  }
  if (profile && i.companies_house_record) {
    ctx.addIssue({ code: 'custom', fatal: true, path: ['companies_house_profile'], message: 'Supply a profile or a history, not both.' });
    return z.NEVER;
  }
  return {
    ...i, payee_name, lei: i.lei ?? header?.seller_lei, vat_id: i.vat_id ?? header?.vat_id,
    companies_house_record: profile ? {
      company_number: profile.profile.company_number, current_name: profile.profile.company_name, as_of: profile.observed_on,
      previous_names: profile.profile.previous_company_names.map(r => ({
        name: r.name, changed_on: r.ceased_on, effective_from: r.effective_from,
      })),
    } : i.companies_house_record,
  };
}).superRefine((i, ctx) => {
  const issue = (field: string, message: string) => ctx.addIssue({ code: 'custom', path: [field], message });
  if (i.live && (!i.lei && !i.vat_id || i.gleif_records.length || i.vies_record || i.rdap_record)) {
    issue('live', 'For live mode supply a LEI or a VAT ID and omit GLEIF, VIES and RDAP snapshots.');
  }
  if (i.live && i.lei && !validLei(i.lei)) issue('lei', 'Invalid LEI check digits. Recheck the identifier before live lookup.');
  const packet = i.registry_packet;
  if (packet) {
    if (i.live || i.vies_record || i.gleif_records.length || !packet.gleif && !packet.vies) {
      issue('registry_packet', 'Use one non-empty packet instead of live or normalized GLEIF/VIES evidence.');
    }
    if (packet.gleif && packet.gleif.data.id !== i.lei) issue('registry_packet.gleif', 'GLEIF must match the claimed LEI.');
    if (packet.direct_parent && (!packet.gleif || packet.direct_parent.data.id === i.lei)) {
      issue('registry_packet.direct_parent', 'Supply the different child record with the direct parent.');
    }
    if (packet.vies && (!i.vat_id || !vatMatches(packet.vies, i.vat_id))) {
      issue('registry_packet.vies', 'VIES country, number or validation status mismatch.');
    }
  }
  if (i.vies_record && !i.vat_id) issue('vat_id', 'Provide the claimed VAT ID separately from the registry result.');
  if (i.companies_house_record && !i.uk_company_number) issue('uk_company_number', 'Supply the claimed company number.');
  if (i.rdap_record && !i.website_domain) issue('website_domain', 'Supply the website to check.');
  if (i.expected_parent_lei && (!i.lei || i.expected_parent_lei === i.lei)) {
    issue('expected_parent_lei', 'Provide a different LEI for the subsidiary and its direct parent.');
  }
  if (i.gleif_records.some(row => row.parent?.lei === row.lei)) issue('gleif_records', 'An entity cannot be its own direct parent.');
  if (!i.live && !packet && !i.gleif_records.length && !i.vies_record && !i.companies_house_record) {
    issue('gleif_records', 'Supply at least one company registry snapshot.');
  }
});
type Input = z.infer<typeof inputSchema>;
function packetEvidence(packet: z.infer<typeof registryPacket>, vatId?: string) {
  const record = packet.gleif && readGleif(packet.gleif);
  if (record && packet.direct_parent) record.parent = readParent(packet.direct_parent, record.lei);
  return {
    gleif_records: record ? [record] : [],
    vies_record: packet.vies && vatId ? readVat(packet.vies, vatId) : undefined,
  };
}

export async function fetchKybEvidence(input: Input, load = publicRecord) {
  const base = 'https://api.gleif.org/api/v1/lei-records/' + input.lei;
  // The member-state check can take several seconds even for a definitive
  // INVALID response. Give only VIES that budget and never retry it here.
  const vat = input.vat_id;
  const [record, parent, vies] = await Promise.all([
    input.lei ? load(base) : null, input.lei ? load(base + '/direct-parent') : null,
    vat ? load(`https://ec.europa.eu/taxation_customs/vies/rest-api/ms/${vat.slice(0, 2)}/vat/${vat.slice(2)}`,
      (url, options) => safePublicFetch(url, { ...options, timeoutMs: 4000 })) : null,
  ]);
  let vies_record: Input['vies_record'];
  if (input.vat_id) {
    const parsed = vatResponse.safeParse(vies?.data);
    if (vies?.status !== 'FOUND' || !parsed.success || !vatMatches(parsed.data, input.vat_id)) {
      throw new UnavailableError('VIES returned no definitive response matching the requested tax number.');
    }
    if (checkReceiptTime(parsed.data.requestDate, Date.now())) throw new UnavailableError('VIES timestamp is outside the verification window.');
    vies_record = readVat(parsed.data, input.vat_id, new Date(Date.now()).toISOString().slice(0, 10));
  }
  const gleif_records: Input['gleif_records'] = [];
  if (input.lei && record?.status !== 'NOT_FOUND') {
    const parsed = gleifResponse.safeParse(record?.data);
    if (record?.status !== 'FOUND' || !parsed.success || parsed.data.data.id !== input.lei) throw new UnavailableError('GLEIF did not return the requested LEI.');
    const entity = readGleif(parsed.data);
    const p = gleifResponse.safeParse(parent?.data);
    if ((parent?.status !== 'NOT_FOUND' && (!p.success || parent?.status !== 'FOUND')) || p.data?.data.id === input.lei) {
      throw new UnavailableError('GLEIF direct parent could not be verified.');
    }
    if (endpointConflicts(parsed.data, p.data, true).length) {
      throw new UnavailableError('GLEIF links or identifiers do not match the requested entity relationship.');
    }
    if (checkReceiptTime(parsed.data.meta?.goldenCopy?.publishDate, Date.now()) ||
        checkReceiptTime(p.data?.meta?.goldenCopy?.publishDate, Date.now())) {
      throw new UnavailableError('GLEIF timestamp is outside the verification window.');
    }
    if (p.success && parent?.status === 'FOUND') entity.parent = readParent(p.data, input.lei);
    gleif_records.push(entity);
  }
  return { gleif_records, vies_record };
}

const vendor = {
  lei: '5493001KJTIIGC8Y1R12', legal_name: 'Harbor Paper GmbH', status: 'ACTIVE', registration_status: 'ISSUED',
  former_names: ['Harbor Stationery GmbH'], parent: { lei: '549300PARENT00000001', legal_name: 'Harbor Office Group AG' },
};
const sample = { payee_name: vendor.legal_name, lei: vendor.lei, gleif_records: [vendor] };
const onboarding = {
  ...sample, vat_id: 'DE000000001', vies_record: { vat_id: 'DE000000001', valid: true, name: 'Harbor Paper GmbH' },
  website_domain: 'example.org', contact_email: 'accounts@example.org',
  rdap_record: { domain: 'example.org', registration_date: '2010-01-01' },
};
export const kyb = defineProduct({
  index: 25, slug: 'eu-global-entity-kyb-graph', shortLabel: '#25 Entity KYB', title: 'LEI, EU VAT & Corporate Lineage Screening',
  domain: 'Business identity and compliance', audience: 'Supplier onboarding and accounts payable teams',
  matrixGroup: 'compliance-legal', creditsPerCall: 8, openWorldHint: true, tags: ['kyb', 'gleif', 'vies', 'vat', 'sanctions', 'invoice'],
  description: 'Screen a payee or redacted UBL invoice against LEIs, direct parent, VAT holder, UK history, domain and local sanctions. Read payment_review for holds and required evidence. Stale sanctions stop the check. Never authorizes payment.',
  inputSchema, inputExample: sample,
  scenarios: [
    { id: 'C04', title: 'Screen former names and a direct parent', summary: 'Trace names linked to an exact LEI through the local DHS and OFAC lists.', payload: sample },
    { id: 'B101', title: 'Screen a European vendor', summary: 'Compare LEI, VAT, sender domain and supplied RDAP evidence in one packet.', payload: onboarding },
    { id: 'B042', title: 'Check an EU invoice with a hidden trader name', summary: 'Separate tax number validity from a missing public company name.', payload: {
      payee_name: vendor.legal_name, vat_id: 'DE000000001', vies_record: { vat_id: 'DE000000001', valid: true, name: null },
    } },
    { id: 'B043', title: 'Verify a UK company rename', summary: 'Trace an old invoice name through dated filings under the same registration number.', payload: {
      payee_name: 'Harbor Stationery Ltd', uk_company_number: '00000001', companies_house_record: {
        company_number: '00000001', current_name: 'Harbor Paper Ltd', previous_names: [{ name: 'Harbor Stationery Ltd', changed_on: '2026-04-01' }],
      },
    } },
  ],
  outputSchema: z.object({
    decision: z.object({
      action: z.enum(['ESCALATE_SANCTIONS', 'REQUEST_LEI', 'VERIFY_ENTITY', 'VERIFY_PARENT', 'CHECK_VAT_HOLDER',
        'VERIFY_UK_HISTORY', 'VERIFY_DOMAIN', 'REVIEW_NAMES', 'VERIFY_ACCOUNT_SEPARATELY', 'HOLD_PAYEE_CHANGE', 'VERIFY_INVOICE']),
      parent_check: z.enum(['NOT_REQUESTED', 'UNVERIFIED', 'ID_MISMATCH', 'ID_MATCH']),
    }),
    verdict: z.enum(['SANCTIONS_REVIEW', 'REVIEW', 'NO_CONFLICT_IN_EVIDENCE']), mode: z.enum(['LIVE', 'SNAPSHOT']),
    lei_status: z.string(), lei: lei.nullable(), legal_name: name.nullable(), former_names: z.array(name),
    other_names: company.shape.other_names,
    parent: z.object({ lei, legal_name: name }).nullable(), vat_status: z.string(), uk_status: z.string(), uk_changed_on: day.nullable(),
    domain_alignment: z.string(), domain_age_days: z.number().int().nullable(), review_reasons: z.array(z.string()),
    sanctions: z.object({
      synced_at: z.string(), entries: z.number(), names_screened: z.array(z.string()),
      ofac_data_as_of: day.optional(), dhs_updated_on: day.optional(),
      matches: z.array(z.object({ id: z.string(), list: z.string(), matched_name: z.string(), match_type: z.string() })),
    }),
    payment_review: z.object({
      action: z.enum(['HOLD', 'INDEPENDENT_ACCOUNT_CHECK']),
      requires: z.array(z.string()), invoice_date: day.optional(), issuer_lei: lei.optional(), payee_lei: lei.optional(),
      registered_as: z.string().optional(), invoice_registration: z.string().optional(),
      gleif_as_of: day.optional(), next_renewal: day.optional(), vat_as_of: day.optional(), history_as_of: day.optional(),
      invoice_name_at_issue: z.enum(['CURRENT', 'FORMER_AT_ISSUE', 'EXPIRED_AT_ISSUE', 'UNKNOWN']).optional(),
      omitted_names: z.number().optional(), omitted_matches: z.number().optional(),
    }),
    limitation: z.string(),
  }),
  async run(input, runtime) {
    const now = Date.now(), store = runtime.sanctionsStore;
    const today = new Date(now).toISOString().slice(0, 10);
    const header = input.invoice_xml, packet = input.registry_packet;
    const strict = !!(header || packet || input.live);
    if (!sanctionsSnapshotCurrent(store, now)) throw new UnavailableError('Missing, incomplete or stale DHS/OFAC data. Refresh before screening.');
    const domain = domainComparison(EntityDomainConsistencyInputSchema.parse({
      claimed_entity_name: input.payee_name, contact_email: input.contact_email,
      website_domain: input.website_domain, include_live_checks: false,
    }));
    const site = domain.site?.registry;
    const [{ gleif_records, vies_record }, rdap] = await Promise.all([
      input.live ? fetchKybEvidence(input) : packet ? packetEvidence(packet, input.vat_id) : input,
      input.live && site ? defaultRdapFetcher(site, (url, opts) => safePublicFetch(url, { ...opts, timeoutMs: 1500 })) : null,
    ]);
    const normalized = normName(input.payee_name);
    const isPayee = (s: string) => normName(s) === normalized;
    const exact = gleif_records.filter(r => input.lei ? r.lei === input.lei : isPayee(r.legal_name));
    const entity = input.lei && exact.length === 1 ? exact[0] : undefined;
    const names = new Set([input.payee_name]);
    const reasons: string[] = [];
    const requires = new Set<string>();
    const ofac_data_as_of = store.sources.find(s => s.name.startsWith('OFAC'))?.as_of;
    const dhs_updated_on = store.sources.find(s => s.name.startsWith('DHS'))?.as_of;
    if (!ofac_data_as_of || !dhs_updated_on) {
      requires.add('GET_DATED_LIST_PUBLICATIONS');
      if (strict) reasons.push('SANCTIONS_PUBLICATIONS_UNDATED');
    }
    if (header) {
      [header.seller, header.payee, header.account_name].forEach(n => { if (n) names.add(n); });
      reasons.push(...invoiceChecks(header, input, entity, today));
    }
    if (packet && stale(packet.observed_on, today)) reasons.push('REGISTRY_PACKET_STALE_OR_FUTURE');
    if (checkReceiptTime(packet?.gleif?.meta?.goldenCopy?.publishDate, now)) reasons.push('LEI_RECEIPT_TIME_CONFLICT');
    if (checkReceiptTime(packet?.direct_parent?.meta?.goldenCopy?.publishDate, now)) reasons.push('PARENT_RECEIPT_TIME_CONFLICT');
    if (checkReceiptTime(packet?.vies?.requestDate, now)) reasons.push('VAT_RECEIPT_TIME_CONFLICT');
    if (input.lei && !validLei(input.lei)) {
      requires.add('RECHECK_LEI_DIGITS');
      if (strict || entity?.as_of) reasons.push('LEI_CHECK_DIGITS');
    }
    if (entity?.as_of && (stale(entity.as_of, today) || packet && entity.as_of > packet.observed_on)) {
      reasons.push('LEI_STALE_OR_FUTURE');
    }
    if (entity?.next_renewal && entity.next_renewal <= today) reasons.push('LEI_RENEWAL_DUE');
    if (entity && (!entity.as_of || !entity.next_renewal)) {
      requires.add('GET_DATED_LEI_AND_RENEWAL');
      if (strict) reasons.push('LEI_DATES_MISSING');
    }
    if (header && entity?.as_of && entity.as_of < header.issue_date) reasons.push('LEI_PREDATES_INVOICE');
    const lineage = entity ? parentEvidence(entity, gleif_records, today, strict) : undefined;
    if (lineage) reasons.push(...lineage.reasons);
    if (entity?.parent && !validLei(entity.parent.lei)) {
      requires.add('RECHECK_PARENT_DIGITS');
      if (strict || entity.parent.as_of) reasons.push('PARENT_CHECK_DIGITS');
    }
    if (packet?.gleif) reasons.push(...endpointConflicts(packet.gleif, packet.direct_parent, false));
    if (header && entity?.parent?.as_of && entity.parent.as_of < header.issue_date) reasons.push('PARENT_PREDATES_INVOICE');
    if (entity?.parent && !strict && (!entity.parent.as_of || !entity.parent.next_renewal || !entity.parent.status ||
      !entity.parent.registration_status)) requires.add('GET_CURRENT_DIRECT_EDGE_AND_PARENT_LEI');
    if (entity?.parent && packet && entity.parent.as_of && entity.parent.as_of > packet.observed_on) reasons.push('PARENT_AFTER_PACKET');
    let lei_status = 'NOT_PROVIDED';
    if (entity) {
      names.add(entity.legal_name);
      entity.former_names.forEach(n => names.add(n));
      entity.other_names?.forEach(n => names.add(n));
      if (entity.parent && !lineage?.reasons.includes('PARENT_WRONG_EDGE')) {
        for (const parent of [entity.parent, lineage?.record]) {
          if (!parent) continue;
          names.add(parent.legal_name);
          parent.former_names?.forEach(n => names.add(n));
          parent.other_names?.forEach(n => names.add(n));
        }
      }
      lei_status = entity.status !== 'ACTIVE' || entity.registration_status !== 'ISSUED' ? 'INACTIVE_OR_LAPSED' :
        isPayee(entity.legal_name) ? 'NAME_MATCH' : entity.former_names.some(isPayee) ? 'FORMER_NAME' :
          entity.other_names?.some(isPayee) ? 'OTHER_NAME' : 'NAME_MISMATCH';
    } else if (input.lei || gleif_records.length) {
      lei_status = exact.length > 1 ? 'AMBIGUOUS' : exact.length === 1 ? 'CANDIDATE_ONLY' : 'NO_EXACT_MATCH';
    }
    if (lei_status !== 'NAME_MATCH') reasons.push('LEI_' + lei_status);
    const parent_check = !input.expected_parent_lei ? 'NOT_REQUESTED' : !entity?.parent ? 'UNVERIFIED'
      : entity.parent.lei !== input.expected_parent_lei ? 'ID_MISMATCH'
      : reasons.some(r => r === 'LEI_WRONG_ENDPOINT' || r.startsWith('PARENT_') && r !== 'PARENT_AS_PAYEE') ? 'UNVERIFIED' : 'ID_MATCH';
    if (parent_check === 'UNVERIFIED' || parent_check === 'ID_MISMATCH') reasons.push('PARENT_' + parent_check);
    let vat_status = 'NOT_PROVIDED';
    if (input.vat_id) {
      vat_status = !vies_record ? 'UNVERIFIED' : input.vat_id !== vies_record.vat_id ? 'ID_MISMATCH' :
        !vies_record.valid ? 'INVALID' : !vies_record.name ? 'VALID_NAME_UNAVAILABLE' :
        isPayee(vies_record.name) ? 'VALID_NAME_MATCH' : 'VALID_NAME_MISMATCH';
      if (vies_record?.valid && vies_record.vat_id === input.vat_id && vies_record.name) names.add(vies_record.name);
      if (vat_status !== 'VALID_NAME_MATCH') reasons.push('VAT_' + vat_status);
      if (!vies_record?.as_of) {
        requires.add('GET_DATED_VIES');
        if (strict) reasons.push('VAT_DATE_MISSING');
      } else if (stale(vies_record.as_of, today) || packet && vies_record.as_of > packet.observed_on ||
          header && vies_record.as_of < header.issue_date) reasons.push('VAT_OUTSIDE_WINDOW');
    }
    let invoice_name_at_issue: 'CURRENT' | 'FORMER_AT_ISSUE' | 'EXPIRED_AT_ISSUE' | 'UNKNOWN' | undefined;
    let uk_status = 'NOT_PROVIDED', uk_changed_on: string | null = null;
    if (input.uk_company_number) {
      const history = input.companies_house_record;
      if (!history || history.company_number !== input.uk_company_number) uk_status = history ? 'ID_MISMATCH' : 'UNVERIFIED';
      else {
        names.add(history.current_name);
        if (entity && (entity.registered_as !== history.company_number || !/^GB(?:-|$)/.test(entity.jurisdiction ?? ''))) {
          reasons.push('UK_LEI_REGISTRATION_UNLINKED');
        }
        if (input.companies_house_profile && input.companies_house_profile.profile.company_status !== 'active') reasons.push('UK_NOT_ACTIVE');
        if (!history.as_of) {
          requires.add('GET_DATED_COMPANY_PROFILE');
          if (strict) reasons.push('UK_DATE_MISSING');
        } else if (stale(history.as_of, today) || header && history.as_of < header.issue_date) reasons.push('UK_OUTSIDE_WINDOW');
        if (history.previous_names.some(r => r.changed_on > (history.as_of ?? today) ||
          r.effective_from && r.effective_from >= r.changed_on)) reasons.push('UK_CHANGE_DATE_CONFLICT');
        const past = history.previous_names.filter(r => Date.parse(r.changed_on) <= now)
          .sort((a, b) => b.changed_on.localeCompare(a.changed_on));
        if (past.some((r, i) => i && (past[i - 1]!.changed_on === r.changed_on ||
          (past[i - 1]!.effective_from ?? r.changed_on) < r.changed_on))) reasons.push('UK_OVERLAPPING_HISTORY');
        if (header) {
          const matches = past.filter(r => normName(r.name) === normName(header.seller));
          const issued = header.issue_date;
          invoice_name_at_issue = normName(header.seller) === normName(history.current_name) &&
            (!past.length || issued >= past[0]!.changed_on) ? 'CURRENT'
            : matches.some(r => r.effective_from && r.effective_from <= issued && issued < r.changed_on) ? 'FORMER_AT_ISSUE'
            : matches.length && matches[0]!.changed_on <= issued ? 'EXPIRED_AT_ISSUE' : 'UNKNOWN';
          if (invoice_name_at_issue !== 'CURRENT') reasons.push('UK_INVOICE_' + invoice_name_at_issue);
        }
        past.forEach(r => names.add(r.name));
        uk_changed_on = past.find(r => isPayee(r.name))?.changed_on ?? null;
        uk_status = isPayee(history.current_name) ? 'CURRENT_NAME' : uk_changed_on ? 'FORMER_NAME' : 'NAME_MISMATCH';
      }
      if (uk_status !== 'CURRENT_NAME') reasons.push('UK_' + uk_status);
    }
    const registered = rdap?.registrationDate ?? (input.rdap_record?.domain.toLowerCase() === site ? input.rdap_record?.registration_date : null);
    const registeredDay = registrationDay(registered ?? null, now);
    const domain_age_days = registeredDay ? Math.floor((now - Date.parse(registeredDay)) / 86_400_000) : null;
    if (site && domain_age_days === null) reasons.push('DOMAIN_AGE_UNVERIFIED');
    if (input.rdap_record?.as_of && (stale(input.rdap_record.as_of, today) ||
      input.rdap_record.registration_date > input.rdap_record.as_of)) reasons.push('DOMAIN_STALE_OR_FUTURE');
    if (strict && input.rdap_record && !input.rdap_record.as_of) reasons.push('DOMAIN_DATE_MISSING');
    if (header && registeredDay && registeredDay > header.issue_date) reasons.push('DOMAIN_POSTDATES_INVOICE');
    if (input.contact_email && !['EXACT', 'SAME_REGISTERED_DOMAIN'].includes(domain.alignment)) reasons.push('EMAIL_' + domain.alignment);
    if ([...names].some(n => !/\p{Script=Latin}{2}/u.test(n))) reasons.push('LIMITED_NAME_COVERAGE');
    const matches = store.screen([...names]);
    const has = (prefix: string) => reasons.some(r => r.startsWith(prefix));
    const redirect = reasons.some(r => !r.startsWith('VAT_') && /PAYEE|ACCOUNT_NAME/.test(r));
    const documentedRename = invoice_name_at_issue === 'FORMER_AT_ISSUE' && !reasons.some(r =>
      ['UK_LEI_REGISTRATION_UNLINKED', 'UK_CHANGE_DATE_CONFLICT', 'UK_OVERLAPPING_HISTORY', 'UK_OUTSIDE_WINDOW', 'UK_DATE_MISSING'].includes(r));
    const disputedInvoice = reasons.some(r => /^(SELLER_|MISSING_SELLER|MISSING_INVOICE|REGISTRATION_ID|FUTURE_INVOICE)/.test(r) &&
      !(r === 'SELLER_LEGAL_NAME_CONFLICT' && documentedRename));
    const documentHold = reasons.includes('NONPOSITIVE_PAYABLE') || reasons.includes('UNSUPPORTED_INVOICE_TYPE');
    if (matches.length) requires.add('RESOLVE_LIST_IDS_WITH_COMPLIANCE');
    if (documentHold) requires.add('RECONCILE_DOCUMENT_BEFORE_PAYMENT');
    if (redirect) requires.add('GET_SIGNED_ASSIGNMENT_AND_CALL_VENDOR_ON_FILE');
    if (disputedInvoice) requires.add('REISSUE_WITH_REGISTERED_SELLER_IDS');
    if (!input.lei) requires.add('GET_SELLER_LEI');
    else if (has('LEI_') || has('REGISTRY_')) requires.add('REFETCH_ACTIVE_EXACT_LEI');
    if (reasons.some(r => r.startsWith('PARENT_') && r !== 'PARENT_AS_PAYEE')) requires.add('GET_CURRENT_DIRECT_EDGE_AND_PARENT_LEI');
    if (has('VAT_')) requires.add('VERIFY_DATED_VAT_HOLDER');
    if (has('VAT_PAYEE_')) requires.add('RECONCILE_PAYEE_AND_SELLER_VAT');
    if (has('UK_')) requires.add(documentedRename ? 'CONFIRM_RENAME_WITH_CURRENT_PAYEE'
      : invoice_name_at_issue === 'EXPIRED_AT_ISSUE' ? 'REISSUE_UNDER_CURRENT_NAME' : 'GET_DATED_RENAME_FILING');
    if (has('DOMAIN_') || has('EMAIL_')) requires.add('CALL_VENDOR_ON_FILE_TO_CHECK_DOMAIN');
    if (has('LIMITED_')) requires.add('SCREEN_TRANSLITERATED_NAMES');
    const action = matches.length ? 'ESCALATE_SANCTIONS'
      : redirect ? 'HOLD_PAYEE_CHANGE'
      : disputedInvoice || documentHold ? 'VERIFY_INVOICE'
      : input.lei && (has('LEI_') || has('REGISTRY_')) ? 'VERIFY_ENTITY'
      : has('PARENT_') ? 'VERIFY_PARENT'
      : has('VAT_') ? 'CHECK_VAT_HOLDER'
      : has('UK_') ? 'VERIFY_UK_HISTORY'
      : !input.lei ? 'REQUEST_LEI'
      : has('EMAIL_') || has('DOMAIN_') ? 'VERIFY_DOMAIN'
      : has('SANCTIONS_') ? 'VERIFY_ENTITY'
      : reasons.length ? 'REVIEW_NAMES' : 'VERIFY_ACCOUNT_SEPARATELY';
    const hold = requires.size > 0 || reasons.length > 0;
    if (!documentHold) requires.add('CONFIRM_ACCOUNT_VIA_INDEPENDENT_CHANNEL');
    const result = {
      decision: { action, parent_check },
      verdict: matches.length ? 'SANCTIONS_REVIEW' : reasons.length ? 'REVIEW' : 'NO_CONFLICT_IN_EVIDENCE',
      mode: input.live ? 'LIVE' : 'SNAPSHOT', lei_status, lei: entity?.lei ?? null, legal_name: entity?.legal_name ?? null,
      ...(entity?.other_names?.length && { other_names: entity.other_names }),
      former_names: entity?.former_names ?? [],
      parent: entity?.parent && !lineage?.reasons.includes('PARENT_WRONG_EDGE') ? { lei: entity.parent.lei, legal_name: entity.parent.legal_name } : null,
      vat_status, uk_status, uk_changed_on, domain_alignment: domain.alignment, domain_age_days, review_reasons: reasons,
      sanctions: { synced_at: store.syncedAt, ofac_data_as_of, dhs_updated_on, entries: store.totalEntries, names_screened: [...names],
        matches: matches.map(({ id, list, matched_name, match_type }) => ({ id, list, matched_name, match_type })) },
      payment_review: {
        action: hold ? 'HOLD' : 'INDEPENDENT_ACCOUNT_CHECK', requires: [...requires],
        invoice_date: header?.issue_date, issuer_lei: header?.seller_lei, payee_lei: header?.payee_lei,
        invoice_registration: header?.registered_as, registered_as: entity?.registered_as,
        gleif_as_of: entity?.as_of, next_renewal: entity?.next_renewal, vat_as_of: vies_record?.as_of,
        history_as_of: input.companies_house_record?.as_of, invoice_name_at_issue,
      },
      limitation: 'Identity only. No balance validation or payment authority. UK history offline only. Review up to five candidates. A direct parent has no inferred collection authority.',
    };
    if (Buffer.byteLength(JSON.stringify(result)) <= 3072) return result;
    // Screen the full name set before reducing evidence detail for transport.
    const compact = { ...result, former_names: [], other_names: undefined,
      sanctions: { ...result.sanctions, names_screened: [] as string[] },
      payment_review: { ...result.payment_review, omitted_names: names.size, omitted_matches: 0 } };
    while (Buffer.byteLength(JSON.stringify(compact)) > 3072 && compact.sanctions.matches.length > 1) {
      compact.sanctions.matches.pop();
      compact.payment_review.omitted_matches++;
    }
    if (Buffer.byteLength(JSON.stringify(compact)) > 3072) {
      compact.sanctions.matches = compact.sanctions.matches.map(m => ({ ...m, matched_name: m.matched_name.slice(0, 50) + '…' }));
      compact.legal_name = null;
      compact.parent = null;
      compact.limitation = 'Detail reduced. Recheck full names and list IDs manually. No payment authorization.';
    }
    if (Buffer.byteLength(JSON.stringify(compact)) > 3072) {
      delete compact.payment_review.invoice_registration;
      delete compact.payment_review.registered_as;
      compact.sanctions.matches = compact.sanctions.matches.map(m => ({ ...m, matched_name: 'See list ID' }));
    }
    return compact;
  },
});
