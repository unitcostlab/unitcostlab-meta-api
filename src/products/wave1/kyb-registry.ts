import { z } from 'zod';
import { registryTime, outsideRegistryWindow } from './citation-kyb-time.js';
import { boundedArray } from '../../core/bounded-array.js';
import { normName } from '../../combos/tools/gleif-entity-sanctions-graph.js';
import { lei, name, registrationNumber } from './kyb-invoice.js';

const day = z.string().date();
const instant = z.union([day, registryTime]);
const toDay = (s: string) => new Date(s).toISOString().slice(0, 10);
const status = z.string().trim().min(1).max(40);
const fields = {
  lei, legal_name: name, status: status.optional(), registration_status: status.optional(),
  former_names: boundedArray(name, 20).optional(), other_names: boundedArray(name, 40).optional(),
  as_of: day.optional(), next_renewal: day.optional(),
};
const direct = z.strictObject({
  ...fields, child_lei: lei.optional(), declared_parent_lei: lei.optional(), relation: z.enum(['DIRECT', 'ULTIMATE']).optional(),
  valid_from: day.optional(), valid_until: day.optional(),
});
export const company = z.strictObject({
  ...fields, status, registration_status: status, former_names: boundedArray(name, 20).default([]),
  registered_as: registrationNumber.optional(), jurisdiction: z.string().trim().toUpperCase().max(20).optional(),
  registration_authority: z.string().trim().max(32).optional(), parent: direct.optional(),
  declared_parent_lei: lei.optional().describe('Direct-parent identifier on the child LEI record, when published.'),
});
type Company = z.infer<typeof company>;

export const gleifResponse = z.object({
  links: z.object({ self: z.string().max(500).optional() }).optional(),
  meta: z.object({ goldenCopy: z.object({ publishDate: instant }).optional() }).optional(),
  data: z.object({
    id: lei, type: z.literal('lei-records').optional(),
    links: z.object({ self: z.string().max(500).optional() }).optional(),
    attributes: z.object({
      lei: lei.optional(),
      entity: z.object({
        legalName: z.object({ name }), status,
        registeredAs: z.union([registrationNumber, z.literal('')]).nullish(), jurisdiction: z.string().trim().max(20).nullish(),
        registeredAt: z.object({ id: z.string().trim().max(32).nullish() }).nullish(),
        otherNames: boundedArray(z.object({ name, type: z.string().max(80).nullish() }), 20).nullish(),
        transliteratedOtherNames: boundedArray(z.object({ name }), 20).nullish(),
      }),
      registration: z.object({ status, nextRenewalDate: instant.nullish() }),
    }),
    relationships: z.object({
      'direct-parent': z.object({
        data: z.object({ id: lei }).nullish(),
        links: z.object({ related: z.string().max(500).nullish() }).nullish(),
      }).nullish(),
    }).optional(),
  }),
}).refine(r => !r.data.attributes.lei || r.data.attributes.lei === r.data.id, 'Inconsistent GLEIF identifiers.');

export const vatResponse = z.object({
  originalVatNumber: z.string().max(20), vatNumber: z.string().max(20), isValid: z.boolean(),
  userError: z.string().max(64), name: z.string().max(180).nullish(), countryCode: z.string().max(2).optional(),
  requestDate: instant.optional(),
});

const packetFields = z.strictObject({
  observed_on: day, gleif: gleifResponse.optional(), direct_parent: gleifResponse.optional(), vies: vatResponse.optional(),
});

export const registryPacket = z.string().min(2).max(96 * 1024).transform((text, ctx) => {
  let body: unknown;
  try { body = JSON.parse(text); }
  catch {
    ctx.addIssue({ code: 'custom', message: 'Expected a JSON object encoded as text.' });
    return z.NEVER;
  }
  const parsed = packetFields.safeParse(body);
  if (!parsed.success) {
    for (const issue of parsed.error.issues.slice(0, 5)) {
      ctx.addIssue({ code: 'custom', path: issue.path, message: 'Invalid registry packet field.' });
    }
    return z.NEVER;
  }
  return parsed.data;
}).describe('JSON text {observed_on: YYYY-MM-DD, gleif?, direct_parent?, vies?}. Use raw LEI, /direct-parent and VIES bodies. Bind the parent via GLEIF direct-parent data.id.');

// Preserve sub-day precision before deriving day fields for legacy outputs.
export function checkReceiptTime(stamp: string | undefined, now: number) {
  if (!stamp || !stamp.includes('T')) return false;
  return outsideRegistryWindow(stamp, now);
}

// Offline packets have no request URL to establish the edge. When available,
// check the document and resource links independently against the record IDs.
type GleifReceipt = z.infer<typeof gleifResponse>;
export function endpointConflicts(child: GleifReceipt, parent: GleifReceipt | undefined, live: boolean) {
  const base = 'https://api.gleif.org/api/v1/lei-records/';
  const seller = base + child.data.id, requested = seller + '/direct-parent';
  const edge = child.data.relationships?.['direct-parent'];
  const related = edge?.links?.related;
  const issues: string[] = [];
  if ([child.links?.self, child.data.links?.self].some(url => url !== undefined && url !== seller)) {
    issues.push('LEI_WRONG_ENDPOINT');
  }
  if (!parent) {
    if (related && related !== requested) issues.push('PARENT_UNBOUND_PACKET');
    return issues;
  }
  const target = base + parent.data.id;
  const document = parent.links?.self;
  if ([document, related].some(url => url != null && url !== requested && url !== target) ||
      parent.data.links?.self !== undefined && parent.data.links.self !== target) issues.push('PARENT_WRONG_ENDPOINT');
  if (edge === null || edge?.data === null) issues.push('PARENT_EDGE_CONFLICT');
  if (!live && !edge?.data && document !== requested && related !== target) issues.push('PARENT_UNBOUND_PACKET');
  return issues;
}

export function vatMatches(v: z.infer<typeof vatResponse>, id: string) {
  return v.originalVatNumber === id.slice(2) && v.vatNumber === id.slice(2) &&
    (v.countryCode ? v.countryCode === id.slice(0, 2) : !v.isValid) &&
    v.userError === (v.isValid ? 'VALID' : 'INVALID');
}

export function readVat(v: z.infer<typeof vatResponse>, id: string, liveQueryDay?: string) {
  return { vat_id: id, valid: v.isValid, name: name.safeParse(v.name).data ?? null,
    as_of: v.requestDate ? toDay(v.requestDate) : liveQueryDay };
}

export function readGleif(r: z.infer<typeof gleifResponse>): Company {
  const { entity, registration } = r.data.attributes;
  const former = new Set<string>(), aliases = new Set<string>();
  for (const row of entity.otherNames ?? []) {
    (row.type === 'PREVIOUS_LEGAL_NAME' ? former : aliases).add(row.name);
  }
  for (const row of entity.transliteratedOtherNames ?? []) aliases.add(row.name);
  const parent = r.data.relationships?.['direct-parent'];
  return {
    lei: r.data.id, legal_name: entity.legalName.name, status: entity.status,
    registration_status: registration.status, former_names: [...former],
    ...(aliases.size && { other_names: [...aliases] }),
    ...(entity.registeredAs && { registered_as: entity.registeredAs.toUpperCase() }),
    ...(entity.registeredAt?.id && { registration_authority: entity.registeredAt.id }),
    ...(entity.jurisdiction && { jurisdiction: entity.jurisdiction.toUpperCase() }),
    ...(r.meta?.goldenCopy && { as_of: toDay(r.meta.goldenCopy.publishDate) }),
    ...(registration.nextRenewalDate && { next_renewal: toDay(registration.nextRenewalDate) }),
    ...(parent?.data && { declared_parent_lei: parent.data.id }),
  };
}

export function readParent(r: z.infer<typeof gleifResponse>, child: string) {
  const { lei, legal_name, status, registration_status, former_names, other_names, as_of, next_renewal, declared_parent_lei } = readGleif(r);
  return { lei, legal_name, status, registration_status, former_names, other_names, as_of, next_renewal,
    declared_parent_lei, child_lei: child, relation: 'DIRECT' as const };
}

export const stale = outsideRegistryWindow;

// Check only the component reachable from the exact seller. Related records
// can veto a direct edge, but a grandparent never substitutes for the parent.
export function parentEvidence(entity: Company, rows: Company[], now: string, requireCurrent: boolean) {
  const reasons = new Set<string>();
  const p = entity.parent;
  if (entity.declared_parent_lei && entity.declared_parent_lei !== p?.lei) reasons.add('PARENT_EDGE_CONFLICT');
  if (!p) return { reasons: [...reasons], record: undefined };
  if (p.child_lei && p.child_lei !== entity.lei || p.relation === 'ULTIMATE') reasons.add('PARENT_WRONG_EDGE');
  if (p.valid_from && p.valid_from > now || p.valid_until && p.valid_until <= now) reasons.add('PARENT_OUTSIDE_PERIOD');
  const seen = new Set([entity.lei]);
  let id: string | undefined = p.lei;
  let record: Company | undefined;
  while (id) {
    if (seen.has(id)) { reasons.add('PARENT_CYCLE'); break; }
    seen.add(id);
    const matches = rows.filter(row => row.lei === id);
    if (matches.length > 1) { reasons.add('PARENT_DUPLICATE_LEI'); break; }
    const row = matches[0];
    const fromParent: string | undefined = id === p.lei ? p.declared_parent_lei : undefined;
    if (id === p.lei) record = row;
    const pointers: Set<string> = new Set([row?.parent?.lei, row?.declared_parent_lei, fromParent].filter((v): v is string => !!v));
    if (pointers.size > 1) reasons.add('PARENT_EDGE_CONFLICT');
    if ([...pointers].some(link => seen.has(link))) { reasons.add('PARENT_CYCLE'); break; }
    id = pointers.values().next().value;
  }
  if (record && normName(record.legal_name) !== normName(p.legal_name)) reasons.add('PARENT_NAME_CONFLICT');
  for (const row of [p, record]) {
    if (!row) continue;
    if (row.status && row.status !== 'ACTIVE' || row.registration_status && row.registration_status !== 'ISSUED' ||
        row.next_renewal && row.next_renewal <= now) reasons.add('PARENT_INACTIVE_OR_LAPSED');
    if (row.as_of && stale(row.as_of, now)) reasons.add('PARENT_STALE_OR_FUTURE');
  }
  if (requireCurrent && (!(p.status ?? record?.status) || !(p.registration_status ?? record?.registration_status) ||
    !(p.next_renewal ?? record?.next_renewal) || !(p.as_of ?? record?.as_of))) reasons.add('PARENT_STATUS_UNVERIFIED');
  return { reasons: [...reasons], record };
}
