import { z } from 'zod';
import { boundedArray } from '../../core/bounded-array.js';
import { checkedInput } from '../internal/evidence-csv.js';
import { domainParts, nameKey, payeeMatch, domainComparison } from './identity.js';
import { paymentRecordsSchema, type reconcilePayment } from './payment-records.js';
import { apExportsSchema } from './ap-exports.js';

const partyName = z.string().trim().min(2).max(200).refine(v => nameKey(v).length >= 2 && /\p{L}/u.test(v), {
  message: 'Supply an organization name with at least two meaningful characters.',
});
const publicDomain = z.string().trim().min(3).max(253).refine(v => domainParts(v) !== null, {
  message: 'Provide a registrable public domain. IP literals, local hosts and bare public suffixes are invalid.',
});
const records = paymentRecordsSchema(partyName, publicDomain);
const exportsInput = apExportsSchema(records);

export const EntityDomainConsistencyInputBaseSchema = z.object({
  spf_snapshot: boundedArray(z.strictObject({
    domain: publicDomain, record: z.string().trim().min(1).max(1600),
  }), 16, 1).optional().describe('One SPF policy per domain including dependencies. Replay the maximum DNS term count for the sender without querying DNS.'),
  brand_watch: z.strictObject({
    authorized: boundedArray(publicDomain, 16),
    observed: boundedArray(z.strictObject({ domain: publicDomain, certificate_observed: z.boolean().optional() }), 10, 1),
  }).optional().describe('Screen supplied domain observations. An authorized host must match exactly. Omit unavailable certificate observations.'),
  claimed_entity_name: partyName,
  website_domain: publicDomain.optional(),
  contact_email: z.string().trim().email().max(160).refine(v => !!domainParts(v.split('@')[1], true), {
    message: 'Contact email must use a registrable public domain.',
  }).optional(),
  reply_to_domain: z.string().trim().min(3).max(253).regex(/^[^@:/?#%\s]+$/)
    .refine(v => !!domainParts(v, true), 'Use the Reply-To domain only.').optional()
    .describe('Domain from the Reply-To header. Compared locally with the website or sender. Do not send the message or mailbox.'),
  payee_or_beneficiary_name: partyName.optional(),
  payee_name: partyName.optional().describe('Legacy alias for payee_or_beneficiary_name.'),
  previous_verified_payee_name: partyName.optional().describe('Payee in the independently verified vendor record.'),
  previous_verified_domain: publicDomain.optional().describe('Previously verified vendor domain, independent of the latest message.'),
  bank_details_changed: z.boolean().optional().describe('Change flag only. Never submit account numbers or banking credentials.'),
  payment_records: records.optional(),
  ap_exports: z.record(z.unknown()).optional().describe('One authorized ledger, opaque IDs. Supply order_ref, as_of and CSV/TSV files. vendors: vendor_id,vendor_name,domain,destination_id,contact_id,verified_at. bills: vendor_id,invoice_id,currency,open_balance and pending_count or pending_total if no matching orders. pending: vendor_id,invoice_id,payment_id,currency,amount. instructions: pending columns plus beneficiary_name,destination_id,requested_at. Optional callbacks: instruction columns plus contact_id,confirmed_at. Bills before pending and complete pending file at as_of, unique IDs. No bank details or personal contacts.'),
  require_live_evidence: z.boolean().default(false).describe('Bypass cached lookups and return 503 if RDAP age, mail DNS or the requested website check is unavailable.'),
  claimed_country: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z]{2}$/, { message: 'claimed_country must be a 2-letter ISO code' })
    .optional(),
  claimed_founded_year: z.number().int().min(1850).max(2030).optional(),
  claimed_certifications: boundedArray(z.string().trim().min(1).max(60), 10).default([]),
  include_live_checks: z.boolean().optional().describe('Run public lookups if website_domain is provided. Defaults to true.'),
  run_live_checks: z.boolean().optional().describe('Legacy alias for include_live_checks.'),
  include_website_probe: z.boolean().default(true),
}).strict();

export const EntityDomainConsistencyInputSchema = EntityDomainConsistencyInputBaseSchema.transform(
  ({ run_live_checks, payee_name, ap_exports, ...v }, ctx) => checkedInput(ctx, () => {
    if (ap_exports) {
      if (v.payment_records) {
        ctx.addIssue({ code: 'custom', path: ['ap_exports'], message: 'Choose payment_records or ap_exports.' });
        return z.NEVER;
      }
      v.payment_records = exportsInput.parse(ap_exports);
    }
    if (run_live_checks !== undefined && v.include_live_checks !== undefined && v.include_live_checks !== run_live_checks) {
      ctx.addIssue({ code: 'custom', path: ['include_live_checks'], message: 'Conflicting run_live_checks value.' });
    }
    if (payee_name && v.payee_or_beneficiary_name && nameKey(payee_name) !== nameKey(v.payee_or_beneficiary_name)) {
      ctx.addIssue({ code: 'custom', path: ['payee_or_beneficiary_name'], message: 'Conflicting payee_name value.' });
    }
    const { vendor, instruction } = v.payment_records ?? {};
    const payee = v.payee_or_beneficiary_name ?? payee_name;
    if (instruction && payee && nameKey(payee) !== nameKey(instruction.payee)) {
      ctx.addIssue({ code: 'custom', path: ['payment_records', 'instruction', 'payee'], message: 'Conflicting current payees.' });
    }
    if (vendor && v.previous_verified_payee_name && nameKey(vendor.payee) !== nameKey(v.previous_verified_payee_name)) {
      ctx.addIssue({ code: 'custom', path: ['previous_verified_payee_name'], message: 'Conflicting vendor records.' });
    }
    if (vendor && v.previous_verified_domain && domainParts(vendor.domain)?.host !== domainParts(v.previous_verified_domain)?.host) {
      ctx.addIssue({ code: 'custom', path: ['previous_verified_domain'], message: 'Conflicting vendor domains.' });
    }
    return {
      ...v, include_live_checks: v.include_live_checks ?? run_live_checks ?? true,
      payee_or_beneficiary_name: payee ?? instruction?.payee,
      previous_verified_payee_name: v.previous_verified_payee_name ?? vendor?.payee,
      previous_verified_domain: v.previous_verified_domain ?? (v.website_domain ? vendor?.domain : undefined),
    };
  }),
).superRefine((v, ctx) => {
  if (v.previous_verified_payee_name && !v.payee_or_beneficiary_name) {
    ctx.addIssue({ code: 'custom', path: ['payee_or_beneficiary_name'], message: 'Provide the current payee for comparison.' });
  }
  if (v.reply_to_domain && !v.website_domain && !v.contact_email) {
    ctx.addIssue({ code: 'custom', path: ['reply_to_domain'], message: 'Supply a website or sender email to compare Reply-To.' });
  }
  if ((v.previous_verified_domain || v.require_live_evidence || v.brand_watch || v.spf_snapshot) && !v.website_domain) {
    ctx.addIssue({ code: 'custom', path: ['website_domain'], message: 'A current website domain is required.' });
  }
  if (v.require_live_evidence && !v.include_live_checks) {
    ctx.addIssue({ code: 'custom', path: ['include_live_checks'], message: 'Required live checks cannot be disabled.' });
  }
  if (v.claimed_founded_year && v.claimed_founded_year > new Date().getUTCFullYear()) {
    ctx.addIssue({ code: 'custom', path: ['claimed_founded_year'], message: 'Founding year cannot be in the future.' });
  }
});

export type EntityDomainConsistencyInput = z.infer<typeof EntityDomainConsistencyInputSchema>;

export interface ConsistencyFinding {
  code: string;
  severity: 'INFO' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  category: 'SANCTIONS' | 'PAYMENT' | 'EMAIL' | 'DOMAIN' | 'WEBSITE';
  summary: string;
}

export interface EntityDomainConsistencyOutput {
  spf_budget?: { status: 'WITHIN_LIMIT' | 'LIMIT_EXCEEDED' | 'CYCLE' | 'INCOMPLETE'; dns_terms: number };
  brand_screen?: { index: number; authorized: boolean; lookalike: boolean; certificate_observed: boolean | null }[];
  meta: {
    schema_version: '1.0';
    rules_version: string;
    sanctions_snapshot_version: string;
    live_checks_status: 'DISABLED' | 'COMPLETE' | 'PARTIAL' | 'UNAVAILABLE';
    live_checked_at: string | null;
    compacted?: boolean;
    unchecked_claims?: string[];
    cache_hit: boolean;
    latency_ms: number;
  };
  verdict: 'CONSISTENT_ON_CHECKED_SIGNALS' | 'VERIFY_CONTRADICTIONS' | 'HIGH_RISK_CONTRADICTION' | 'SANCTIONS_BLOCK' | 'INSUFFICIENT_EVIDENCE';
  risk_level: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL' | 'UNKNOWN';
  normalized_domain: string | null;
  payment_review: {
    action: 'ESCALATE_SANCTIONS' | 'HOLD_AND_CALL_BACK' | 'VERIFY_DOCUMENTS' | 'COLLECT_EVIDENCE' | 'STANDARD_DUAL_CONTROL';
    payee_match: ReturnType<typeof payeeMatch>;
    email_alignment: ReturnType<typeof domainComparison>['alignment'];
    reply_to_alignment?: 'EXACT' | 'SAME_REGISTERED_DOMAIN' | 'LOOKALIKE' | 'DIFFERENT' | 'WEBMAIL';
    payee_changed: boolean | null;
    domain_changed: boolean | null;
    bank_details_changed: boolean | null;
    reconciliation?: ReturnType<typeof reconcilePayment>;
  };
  sanctions_check: {
    status: 'CLEAR_IN_SNAPSHOT' | 'EXACT_HIT' | 'REVIEW_CANDIDATE' | 'LIMITED_COVERAGE' | 'STALE_SNAPSHOT' | 'UNAVAILABLE';
    synced_at: string;
    source_dates: { dhs: string | null; ofac: string | null };
    refresh_required: boolean;
    exact_parties: string[];
    review_parties: string[];
    hit_count: number;
    matched_lists: string[];
    top_match: string | null;
    top_record_id: string | null;
    matches?: Array<{
      party: 'ENTITY' | 'PAYEE';
      list: 'DHS_UFLPA' | 'OFAC_SDN';
      record_id: string;
      method: 'EXACT_NAME' | 'EXACT_ALIAS' | 'EXACT_USCC' | 'FUZZY_TOKEN_OVERLAP';
    }>;
  };
  domain_evidence: {
    checked: boolean;
    rdap_domain: string | null;
    shared_host: boolean;
    dns_domain: string | null;
    rdap_status: 'OK' | 'NOT_FOUND' | 'UNAVAILABLE' | 'SKIPPED';
    registration_date: string | null;
    domain_age_days: number | null;
    registrar: string | null;
    dns_status: 'OK' | 'UNAVAILABLE' | 'SKIPPED';
    has_mx: boolean | null;
    has_spf: boolean | null;
    has_dmarc: boolean | null;
    null_mx: boolean | null;
    spf_minus_all_only: boolean | null;
    dmarc_policy: 'none' | 'quarantine' | 'reject' | null;
  };
  website_probe: {
    checked: boolean;
    status: 'REACHABLE' | 'HTTP_ERROR' | 'UNAVAILABLE' | 'SKIPPED';
    redirected_off_domain: boolean | null;
    http_status: number | null;
    page_title: string | null;
    entity_mentioned_on_home: boolean | null;
    copyright_year: number | null;
  };
  findings: ConsistencyFinding[];
  additional_finding_codes?: string[];
  needs_verification: string[];
  disclaimer: string;
}

export const ENTITY_DOMAIN_CONSISTENCY_SEO_METADATA = {
  mcpName: 'check_entity_domain_consistency',
  routePath: '/v1/entity-domain-consistency',
  slug: 'entity-domain-consistency',
  creditsPerCall: 8,
  priceUsd: 0.08,
  title: 'B2B Vendor Payee, Email Domain, RDAP Age & Sanctions Check',
  description:
    'Screen B2B vendor claims and changed payment instructions before a wire. Compare the company, payee, sender, Reply-To domain and website to verified records. Check for business email compromise (BEC), lookalikes, RDAP age, MX/SPF/DMARC issues and possible DHS UFLPA or OFAC SDN matches. Read payment_review.action and evidence gaps. Set require_live_evidence=true to reject incomplete public checks. Use audit_china_supplier for USCC and BIS screening. Never send account numbers. No payment authorization.',
  tags: [
    'vendor-verification',
    'counterparty-due-diligence',
    'bec-fraud',
    'wire-verification',
    'rdap-domain-age',
    'email-domain-check',
    'dns-dmarc',
    'payee-mismatch',
    'ofac-sanctions',
    'kyb',
    'b2b-risk',
  ],
  inputExample: {
    claimed_entity_name: 'Shenzhen BrightCore Precision Co., Ltd.',
    website_domain: 'brightcore-precision.com',
    contact_email: 'sales.brightcore@gmail.com',
    payee_or_beneficiary_name: 'Hong Kong Apex Universal Trading Limited',
    claimed_country: 'CN',
    claimed_founded_year: 2009,
    include_live_checks: false,
    include_website_probe: false,
  },
} as const;
