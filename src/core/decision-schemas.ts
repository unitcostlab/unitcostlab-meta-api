import { z } from 'zod';

// These are the routing fields a client can rely on. Preserve the detailed
// evidence alongside them, including future additions, in every transport.
const text = z.string().min(1);
const number = z.number().finite();
const count = number.int().nonnegative();
const observed = z.boolean().nullable();
const codes = z.array(text);
const meta = z.object({ rules_version: text, latency_ms: count }).passthrough();

export const MaxFobDecisionSchema = z.object({
  meta: meta.extend({
    tariff_schedule_version: text, status: z.enum(['estimate', 'review', 'illustrative']), warnings: codes,
  }),
  verdict: z.enum(['FEASIBLE', 'UNFEASIBLE_NEGATIVE_HEADROOM']),
  decision: z.object({
    action: z.enum(['VERIFY_INPUTS', 'VERIFY_SUBCENT', 'REQUEST_QUOTES', 'REWORK_COSTS', 'SHORTLIST', 'COUNTER', 'REPRICE', 'CHECK_DEMAND']),
    quote_index: count.max(5).optional().describe('Zero-based index in supplier_quotes.'),
    counter_fob_usd: number.optional(), max_acos_pct: number.nullable().optional(),
    max_freight_usd: number.nullable().optional(), budget_left_usd: number.optional(),
    extra_units: count.optional(), trim_can_meet_target: z.boolean().optional(),
  }).passthrough(),
  max_fob_result: z.object({
    max_unit_fob_usd: number.nonnegative().describe('Whole-cent ceiling per imported unit. Zero if no positive cent bid fits.'),
    max_order_fob_usd: number.nonnegative(), landed_budget_usd: number,
    total_landed_cost_at_max_fob_usd: number.nonnegative(), margin_at_max_pct: number.nullable(),
    next_cent_over_budget_usd: number.positive().describe('Order-level excess if the unit bid rises one cent.'),
    subcent_order_cap_usd: number.positive().optional(),
  }).passthrough(),
  quote_tier_comparisons: z.array(z.object({
    label: text, moq: count.positive(), quoted_fob_usd: number, max_fob_usd: number,
    required_fob_discount_pct: number, projected_net_margin_pct: number,
    verdict: z.enum(['PASS', 'NEGOTIATE', 'REJECT']),
  }).passthrough()).max(6),
}).passthrough();

export const EntityDomainDecisionSchema = z.object({
  meta: meta.extend({
    sanctions_snapshot_version: text,
    live_checks_status: z.enum(['DISABLED', 'COMPLETE', 'PARTIAL', 'UNAVAILABLE']),
    cache_hit: z.boolean(), live_checked_at: text.nullable(),
  }),
  verdict: z.enum(['CONSISTENT_ON_CHECKED_SIGNALS', 'VERIFY_CONTRADICTIONS', 'HIGH_RISK_CONTRADICTION', 'SANCTIONS_BLOCK', 'INSUFFICIENT_EVIDENCE']),
  risk_level: z.enum(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL', 'UNKNOWN']),
  payment_review: z.object({
    action: z.enum(['ESCALATE_SANCTIONS', 'HOLD_AND_CALL_BACK', 'VERIFY_DOCUMENTS', 'COLLECT_EVIDENCE', 'STANDARD_DUAL_CONTROL'])
      .describe('Routing recommendation only. No value verifies a bank account or authorizes payment.'),
    payee_match: text, email_alignment: text, payee_changed: observed, domain_changed: observed, bank_details_changed: observed,
  }).passthrough(),
  sanctions_check: z.object({ status: text, refresh_required: z.boolean(), hit_count: count, matched_lists: codes }).passthrough(),
  findings: z.array(z.object({ code: text, severity: text, category: text, summary: text }).passthrough()),
  additional_finding_codes: codes.optional(),
  needs_verification: codes,
}).passthrough();

const packageGate = z.enum(['APPROVED', 'REVIEW_REQUIRED', 'BLOCK_RECOMMENDED', 'UNVERIFIED']);
export const OssPackageDecisionSchema = z.object({
  meta: meta.extend({ live_lookup_enabled: z.boolean(), cache_hits: count }),
  overall_verdict: packageGate,
  summary: z.object({
    total_packages: count.min(1).max(10), approved: count, blocked: count, review_required: count,
    unverified: count, total_vulns_found: count, copyleft_violations: count,
  }).passthrough(),
  packages: z.array(z.object({
    ecosystem: z.enum(['npm', 'pypi']), name: text, verdict: packageGate,
    requested_version: text.nullable(), resolved_version: text.nullable(), latest_version: text.nullable(),
    next_action: z.enum(['PIN', 'VERIFY_PACKAGE', 'VERIFY_VERSION', 'REPLACE', 'TEST_LATEST', 'REVIEW_ADVISORIES',
      'RESOLVE_LICENSE', 'COMPLETE_EVIDENCE', 'REVIEW_MAINTENANCE'])
      .describe('TEST_LATEST is a candidate for a new check. PIN refers to resolved_version.'),
    license: z.object({ tier: text, commercial_safe: z.boolean(), selected_expression: text.optional() }).passthrough(),
    security: z.object({
      osv_status: z.enum(['CHECKED', 'PROVIDED', 'UNAVAILABLE', 'SKIPPED']),
      vuln_count: count, critical_or_high_count: count, top_vuln_ids: codes, latest_vuln_count: count.optional(),
    }).passthrough(),
    flags: codes,
  }).passthrough()).min(1).max(10),
  action_checklist: codes,
}).passthrough();

export const ShopifyDecisionSchema = z.object({
  meta: meta.extend({
    mode: z.enum(['SNAPSHOT_DIFF', 'SNAPSHOT_BASELINE', 'LIVE_STORE_DIFF', 'LIVE_SNAPSHOT_BASELINE']),
    store_domain: text.nullable(), cache_hit: z.boolean(),
  }),
  verdict: z.enum(['BASELINE_READY', 'PARTIAL_COVERAGE', 'CHANGES_DETECTED', 'NO_CHANGES']),
  next_action: text,
  current_context: z.object({
    complete: z.boolean(), currency: text.optional(), market: text.optional(), captured_at: text.optional(),
  }).passthrough().describe('Store with compact_current_snapshot and replay as baseline_context.'),
  coverage: z.object({
    comparable_assortment: z.boolean(), matched_variants: count, unknown_availability: count,
    baseline_only_unconfirmed: count, current_only_unconfirmed: count, omitted_events: count, snapshot_omitted_products: count,
  }).passthrough(),
  summary: z.object({
    new_products_count: count, removed_products_count: count, price_cuts_count: count,
    price_increases_count: count, in_stock_price_cuts_count: count, discount_changes_count: count,
    stockouts_count: count, restocks_count: count, handle_changes_count: count, added_variants_count: count,
    removed_variants_count: count, matched_basket_change_pct: number.nullable()
      .describe('One unit of every matched variant, excluding additions and removals. Null when the starting basket costs zero.'),
  }).passthrough(),
  price_changes: z.array(z.object({
    handle: text, variant_key: text, old_price: number, new_price: number, delta_pct: number.nullable(),
    direction: z.enum(['INCREASE', 'CUT']), available: observed,
  }).passthrough()),
  discount_changes: z.array(z.object({
    handle: text, variant_key: text, event: text, basis: z.enum(['REFERENCE_ONLY', 'PRICE_ONLY', 'PRICE_AND_REFERENCE']),
  }).passthrough()),
  availability_changes: z.array(z.object({ handle: text, variant_key: text, event: z.enum(['STOCKOUT', 'RESTOCK']) }).passthrough()),
  compact_current_snapshot: z.array(z.object({ handle: text, title: text, variants: z.array(z.object({ price: number }).passthrough()) }).passthrough()).optional(),
}).passthrough();
