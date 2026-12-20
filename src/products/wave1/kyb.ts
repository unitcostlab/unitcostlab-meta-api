import { z } from 'zod';
import { boundedArray } from '../../core/bounded-array.js';
import { safePublicFetch } from '../../core/safe-http.js';
import { normName, sanctionsSnapshotCurrent } from '../../combos/tools/gleif-entity-sanctions-graph.js';
import { domainComparison } from '../../tools/entity-domain-consistency/identity.js';
import { defaultRdapFetcher, registrationDay } from '../../tools/entity-domain-consistency/live.js';
import { EntityDomainConsistencyInputBaseSchema, EntityDomainConsistencyInputSchema } from '../../tools/entity-domain-consistency/schema.js';
import { defineProduct, UnavailableError } from '../define.js';
import { publicRecord } from './public-json.js';

const name = z.string().trim().min(2).max(180).refine(s => /\p{L}/u.test(s));
const lei = z.string().trim().toUpperCase().regex(/^[A-Z0-9]{18}[0-9]{2}$/);
const vatId = z.string().trim().toUpperCase().regex(/^(AT|BE|BG|CY|CZ|DE|DK|EE|EL|ES|FI|FR|HR|HU|IE|IT|LT|LU|LV|MT|NL|PL|PT|RO|SE|SI|SK|XI)[A-Z0-9]{2,14}$/);
const ukId = z.string().trim().toUpperCase().regex(/^[A-Z0-9]{8}$/);
const day = z.string().date();
const company = z.strictObject({
  lei, legal_name: name, status: z.string().trim().min(1).max(40), registration_status: z.string().trim().min(1).max(40),
  former_names: boundedArray(name, 20).default([]).describe('Previous legal names only.'),
  other_names: boundedArray(name, 40).optional().describe('Trading names, transliterations and other aliases for screening.'),
  parent: z.strictObject({ lei, legal_name: name }).optional(),
});
const vat = z.strictObject({
  vat_id: vatId, valid: z.boolean(), name: z.union([name, z.literal('---'), z.literal('')]).nullish()
    .transform(s => !s || s === '---' ? null : s),
});
const uk = z.strictObject({
  company_number: ukId, current_name: name,
  previous_names: boundedArray(z.strictObject({ name, changed_on: day }), 15, 1),
});
const site = EntityDomainConsistencyInputBaseSchema.shape;
const inputSchema = z.strictObject({
  payee_name: site.claimed_entity_name, lei: lei.optional(), vat_id: vatId.optional(), uk_company_number: ukId.optional(),
  expected_parent_lei: lei.optional().describe('Independent direct-parent LEI from the supplier file. Requires the claimed subsidiary LEI.'),
  website_domain: site.website_domain, contact_email: site.contact_email,
  gleif_records: boundedArray(company, 15).default([]),
  vies_record: vat.optional(), companies_house_record: uk.optional(),
  rdap_record: z.strictObject({ domain: site.website_domain.unwrap(), registration_date: day }).optional(),
  live: z.boolean().default(false).describe('Query supplied LEI and/or EU VAT number and optionally RDAP. No live UK registry lookup.'),
}).superRefine((i, ctx) => {
  const issue = (field: string, message: string) => ctx.addIssue({ code: 'custom', path: [field], message });
  if (i.live && (!i.lei && !i.vat_id || i.gleif_records.length || i.vies_record || i.rdap_record)) {
    issue('live', 'For live mode supply a LEI or a VAT ID and omit GLEIF, VIES and RDAP snapshots.');
  }
  if (i.vies_record && !i.vat_id) issue('vat_id', 'Provide the claimed VAT ID separately from the registry result.');
  if (i.companies_house_record && !i.uk_company_number) issue('uk_company_number', 'Supply the claimed company number.');
  if (i.rdap_record && !i.website_domain) issue('website_domain', 'Supply the website to check.');
  if (i.expected_parent_lei && (!i.lei || i.expected_parent_lei === i.lei)) {
    issue('expected_parent_lei', 'Provide a different LEI for the subsidiary and its direct parent.');
  }
  if (i.gleif_records.some(row => row.parent?.lei === row.lei)) issue('gleif_records', 'An entity cannot be its own direct parent.');
  if (!i.live && !i.gleif_records.length && !i.vies_record && !i.companies_house_record) {
    issue('gleif_records', 'Supply at least one company registry snapshot.');
  }
});
type Input = z.infer<typeof inputSchema>;
const gleifResponse = z.object({ data: z.object({
  id: lei, attributes: z.object({
    entity: z.object({
      legalName: z.object({ name }), status: z.string().min(1).max(40),
      otherNames: boundedArray(z.object({ name, type: z.string().max(80).nullish() }), 20).optional(),
      transliteratedOtherNames: boundedArray(z.object({ name }), 20).optional(),
    }),
    registration: z.object({ status: z.string().min(1).max(40) }),
  }),
}) });
const vatResponse = z.object({
  originalVatNumber: z.string(), vatNumber: z.string(), isValid: z.boolean(),
  userError: z.string(), name: z.string().max(180).nullish(), countryCode: z.string().optional(),
});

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
    if (!parsed.success || parsed.data.originalVatNumber !== input.vat_id.slice(2) ||
        parsed.data.vatNumber !== input.vat_id.slice(2) ||
        parsed.data.countryCode && parsed.data.countryCode !== input.vat_id.slice(0, 2) ||
        parsed.data.userError !== (parsed.data.isValid ? 'VALID' : 'INVALID')) {
      throw new UnavailableError('VIES returned no definitive response matching the requested tax number.');
    }
    const v = parsed.data;
    vies_record = { vat_id: input.vat_id, valid: v.isValid, name: name.safeParse(v.name).data ?? null };
  }
  const gleif_records: Input['gleif_records'] = [];
  if (input.lei && record?.status !== 'NOT_FOUND') {
    const parsed = gleifResponse.safeParse(record?.data);
    if (!parsed.success || parsed.data.data.id !== input.lei) throw new UnavailableError('GLEIF did not return the requested LEI.');
    const { entity, registration } = parsed.data.data.attributes;
    const p = gleifResponse.safeParse(parent?.data);
    if ((!p.success && parent?.status !== 'NOT_FOUND') || p.data?.data.id === input.lei) {
      throw new UnavailableError('GLEIF direct parent could not be verified.');
    }
    const former = new Set<string>(), aliases = new Set<string>();
    for (const row of entity.otherNames ?? []) {
      (row.type === 'PREVIOUS_LEGAL_NAME' ? former : aliases).add(row.name);
    }
    for (const row of entity.transliteratedOtherNames ?? []) aliases.add(row.name);
    gleif_records.push({ lei: input.lei, legal_name: entity.legalName.name, status: entity.status,
      registration_status: registration.status, former_names: [...former],
      ...(aliases.size && { other_names: [...aliases] }),
      parent: p.success ? { lei: p.data.data.id, legal_name: p.data.data.attributes.entity.legalName.name } : undefined });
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
  description: 'Check a payee and claimed direct parent against LEIs, VAT holder, UK history, domain and local sanctions data. Read decision.action for the next verification. A name alone cannot confirm identity. Stale or incomplete sanctions data stops the check.',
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
        'VERIFY_UK_HISTORY', 'VERIFY_DOMAIN', 'REVIEW_NAMES', 'VERIFY_ACCOUNT_SEPARATELY']),
      parent_check: z.enum(['NOT_REQUESTED', 'UNVERIFIED', 'ID_MISMATCH', 'ID_MATCH']),
    }),
    verdict: z.enum(['SANCTIONS_REVIEW', 'REVIEW', 'NO_CONFLICT_IN_EVIDENCE']), mode: z.enum(['LIVE', 'SNAPSHOT']),
    lei_status: z.string(), lei: lei.nullable(), legal_name: name.nullable(), former_names: z.array(name),
    other_names: company.shape.other_names,
    parent: company.shape.parent.unwrap().nullable(), vat_status: z.string(), uk_status: z.string(), uk_changed_on: day.nullable(),
    domain_alignment: z.string(), domain_age_days: z.number().int().nullable(), review_reasons: z.array(z.string()),
    sanctions: z.object({
      synced_at: z.string(), entries: z.number(), names_screened: z.array(z.string()),
      matches: z.array(z.object({ id: z.string(), list: z.string(), matched_name: z.string(), match_type: z.string() })),
    }),
    limitation: z.string(),
  }),
  async run(input, runtime) {
    const now = Date.now(), store = runtime.sanctionsStore;
    if (!sanctionsSnapshotCurrent(store, now)) throw new UnavailableError('Missing, incomplete or stale DHS/OFAC data. Refresh before screening.');
    const domain = domainComparison(EntityDomainConsistencyInputSchema.parse({
      claimed_entity_name: input.payee_name, contact_email: input.contact_email,
      website_domain: input.website_domain, include_live_checks: false,
    }));
    const site = domain.site?.registry;
    const [{ gleif_records, vies_record }, rdap] = await Promise.all([
      input.live ? fetchKybEvidence(input) : input,
      input.live && site ? defaultRdapFetcher(site, (url, opts) => safePublicFetch(url, { ...opts, timeoutMs: 1500 })) : null,
    ]);
    const normalized = normName(input.payee_name);
    const isPayee = (s: string) => normName(s) === normalized;
    const exact = gleif_records.filter(r => input.lei ? r.lei === input.lei : isPayee(r.legal_name));
    const entity = input.lei && exact.length === 1 ? exact[0] : undefined;
    const names = new Set([input.payee_name]);
    const reasons: string[] = [];
    let lei_status = 'NOT_PROVIDED';
    if (entity) {
      names.add(entity.legal_name);
      entity.former_names.forEach(n => names.add(n));
      entity.other_names?.forEach(n => names.add(n));
      if (entity.parent) names.add(entity.parent.legal_name);
      lei_status = entity.status !== 'ACTIVE' || entity.registration_status !== 'ISSUED' ? 'INACTIVE_OR_LAPSED' :
        isPayee(entity.legal_name) ? 'NAME_MATCH' : entity.former_names.some(isPayee) ? 'FORMER_NAME' :
          entity.other_names?.some(isPayee) ? 'OTHER_NAME' : 'NAME_MISMATCH';
    } else if (input.lei || gleif_records.length) {
      lei_status = exact.length > 1 ? 'AMBIGUOUS' : exact.length === 1 ? 'CANDIDATE_ONLY' : 'NO_EXACT_MATCH';
    }
    if (lei_status !== 'NAME_MATCH') reasons.push('LEI_' + lei_status);
    const parent_check = !input.expected_parent_lei ? 'NOT_REQUESTED' : !entity?.parent ? 'UNVERIFIED'
      : entity.parent.lei === input.expected_parent_lei ? 'ID_MATCH' : 'ID_MISMATCH';
    if (parent_check === 'UNVERIFIED' || parent_check === 'ID_MISMATCH') reasons.push('PARENT_' + parent_check);
    let vat_status = 'NOT_PROVIDED';
    if (input.vat_id) {
      vat_status = !vies_record ? 'UNVERIFIED' : input.vat_id !== vies_record.vat_id ? 'ID_MISMATCH' :
        !vies_record.valid ? 'INVALID' : !vies_record.name ? 'VALID_NAME_UNAVAILABLE' :
        isPayee(vies_record.name) ? 'VALID_NAME_MATCH' : 'VALID_NAME_MISMATCH';
      if (vies_record?.valid && vies_record.vat_id === input.vat_id && vies_record.name) names.add(vies_record.name);
      if (vat_status !== 'VALID_NAME_MATCH') reasons.push('VAT_' + vat_status);
    }
    let uk_status = 'NOT_PROVIDED', uk_changed_on: string | null = null;
    if (input.uk_company_number) {
      const history = input.companies_house_record;
      if (!history || history.company_number !== input.uk_company_number) uk_status = history ? 'ID_MISMATCH' : 'UNVERIFIED';
      else {
        names.add(history.current_name);
        const past = history.previous_names.filter(r => Date.parse(r.changed_on) <= now)
          .sort((a, b) => b.changed_on.localeCompare(a.changed_on));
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
    if (input.contact_email && !['EXACT', 'SAME_REGISTERED_DOMAIN'].includes(domain.alignment)) reasons.push('EMAIL_' + domain.alignment);
    if ([...names].some(n => !/\p{Script=Latin}{2}/u.test(n))) reasons.push('LIMITED_NAME_COVERAGE');
    const matches = store.screen([...names]);
    const action = matches.length ? 'ESCALATE_SANCTIONS'
      : input.lei && lei_status !== 'NAME_MATCH' ? 'VERIFY_ENTITY'
      : parent_check === 'UNVERIFIED' || parent_check === 'ID_MISMATCH' ? 'VERIFY_PARENT'
      : input.vat_id && vat_status !== 'VALID_NAME_MATCH' ? 'CHECK_VAT_HOLDER'
      : input.uk_company_number && uk_status !== 'CURRENT_NAME' ? 'VERIFY_UK_HISTORY'
      : !input.lei ? 'REQUEST_LEI'
      : reasons.some(r => r.startsWith('EMAIL_') || r.startsWith('DOMAIN_')) ? 'VERIFY_DOMAIN'
      : reasons.length ? 'REVIEW_NAMES' : 'VERIFY_ACCOUNT_SEPARATELY';
    return {
      decision: { action, parent_check },
      verdict: matches.length ? 'SANCTIONS_REVIEW' : reasons.length ? 'REVIEW' : 'NO_CONFLICT_IN_EVIDENCE',
      mode: input.live ? 'LIVE' : 'SNAPSHOT', lei_status, lei: entity?.lei ?? null, legal_name: entity?.legal_name ?? null,
      ...(entity?.other_names?.length && { other_names: entity.other_names }),
      former_names: entity?.former_names ?? [], parent: entity?.parent ?? null, vat_status, uk_status, uk_changed_on,
      domain_alignment: domain.alignment, domain_age_days, review_reasons: reasons,
      sanctions: { synced_at: store.syncedAt, entries: store.totalEntries, names_screened: [...names], matches },
      limitation: 'Snapshot claims are caller supplied. UK history is snapshot-only. Review up to five ranked sanctions candidates manually. No finding proves ownership of a bank account or payment safety.',
    };
  },
});
