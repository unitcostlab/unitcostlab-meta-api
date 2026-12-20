import { z } from 'zod';
import { SeatReviewResult, SaasOverageQuoteSchema, SaasPlanItemSchema, SaasRenewalDecisionSchema } from '../tools/saas-pricing-diff/schema.js';
import { BoardChangesSchema, JobApplicationDecisionSchema } from '../tools/job-board-verify/schema.js';
import { CitationActionSchema, CitationDecisionSchema, DoiCheckSchema } from '../tools/citation-freshness-check/schema.js';
import { BranchChecksSchema, DispatchCheckSchema, HolidaySourceSchema, VisitDecisionSchema } from '../tools/local-hours-holiday-check/schema.js';

// These are the routing fields a client can rely on. Preserve the detailed
// evidence alongside them, including future additions, in every transport.
const text = z.string().min(1);
const number = z.number().finite();
const count = number.int().nonnegative();
const observed = z.boolean().nullable();
const codes = z.array(text);
const meta = z.object({ rules_version: text, latency_ms: count }).passthrough();

export const EntityDomainDecisionSchema = z.object({
  spf_budget: z.object({
    status: z.enum(['WITHIN_LIMIT', 'LIMIT_EXCEEDED', 'CYCLE', 'INCOMPLETE']), dns_terms: count.max(11),
  }).optional().describe('Upper-bound SPF DNS terms from supplied records. Stops at the first unresolved path or term 11.'),
  brand_screen: z.array(z.object({
    index: count, authorized: z.boolean(), lookalike: z.boolean(), certificate_observed: observed,
  })).max(10).optional().describe('Zero-based references to domain observations. A lookalike is a review signal.'),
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
    reply_to_alignment: z.enum(['EXACT', 'SAME_REGISTERED_DOMAIN', 'LOOKALIKE', 'DIFFERENT', 'WEBMAIL']).optional()
      .describe('Reply-To compared to the vendor site or, if absent, the sender domain. No mailbox verification.'),
  }).passthrough(),
  sanctions_check: z.object({ status: text, refresh_required: z.boolean(), hit_count: count, matched_lists: codes }).passthrough(),
  findings: z.array(z.object({ code: text, severity: text, category: text, summary: text }).passthrough()),
  additional_finding_codes: codes.optional(),
  needs_verification: codes,
}).passthrough();

const packageGate = z.enum(['APPROVED', 'REVIEW_REQUIRED', 'BLOCK_RECOMMENDED', 'UNVERIFIED']);
export const OssPackageDecisionSchema = z.object({
  release_checks: z.object({
    source: z.literal('CALLER_SNAPSHOT'), as_of: text, review: z.boolean(),
    runtimes: z.array(z.object({
      name: text, eol: text.nullable(), extended_through: text.nullable(),
      status: z.enum(['STANDARD', 'EXTENDED', 'END_OF_SUPPORT', 'UNKNOWN']),
    })).max(8).optional(),
    cargo_locks: z.array(z.object({
      crate: text, locked: text, status: z.enum(['UNKNOWN', 'YANKED', 'NOT_YANKED']), advisories: count.nullable(),
    })).max(10).optional(),
    repositories: z.array(z.object({
      package_index: count, status: z.enum(['VERIFY_LINK', 'MIGRATED', 'UNKNOWN', 'ARCHIVED', 'NOT_ARCHIVED']), successor: text.nullable(),
    })).max(10).optional(),
    feature: z.object({ feature: text, status: z.enum(['UNKNOWN', 'ALIGNED', 'FEATURE_GAP']), missing: codes }).optional(),
    attention: z.object({
      package_index: count, days_per_window: count.positive(), status: z.enum(['OBSERVED', 'INCOMPARABLE']),
      mention_delta: number.optional(), download_delta: number.optional(),
    }).optional(),
  }).optional(),
  meta: meta.extend({ live_lookup_enabled: z.boolean(), cache_hits: count }),
  overall_verdict: packageGate,
  summary: z.object({
    total_packages: count.min(1).max(10), approved: count, blocked: count, review_required: count,
    unverified: count, total_vulns_found: count, copyleft_violations: count,
  }).passthrough(),
  packages: z.array(z.object({
    ecosystem: z.enum(['npm', 'pypi']), name: text, verdict: packageGate,
    requested_version: text.nullable(), resolved_version: text.nullable(), latest_version: text.nullable(),
    next_action: z.enum(['PIN', 'VERIFY_PACKAGE', 'VERIFY_VERSION', 'REPLACE', 'TEST_LATEST', 'TEST_VERSION', 'REVIEW_ADVISORIES',
      'RESOLVE_LICENSE', 'COMPLETE_EVIDENCE', 'REVIEW_MAINTENANCE'])
      .describe('TEST_LATEST requires a new check. TEST_VERSION refers to an audited batch candidate. PIN refers to resolved_version.'),
    upgrade_path: z.object({ target_version: text, package_index: count.max(9) }).optional()
      .describe('Nearest higher stable release approved in this batch, with zero-based package index. Test compatibility first.'),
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
    in_stock_basket: z.object({
      variants: count.positive(), before: number.nonnegative(), after: number.nonnegative(), change_pct: number.nullable(),
    }).nullable().describe('One unit of each matched variant available at both observations. Null if no pair qualifies.'),
  }).passthrough(),
  price_changes: z.array(z.object({
    handle: text, variant_key: text, old_price: number, new_price: number, delta_pct: number.nullable(),
    direction: z.enum(['INCREASE', 'CUT']), was_available: observed, available: observed,
  }).passthrough()),
  discount_changes: z.array(z.object({
    handle: text, variant_key: text, event: text, basis: z.enum(['REFERENCE_ONLY', 'PRICE_ONLY', 'PRICE_AND_REFERENCE']),
  }).passthrough()),
  availability_changes: z.array(z.object({ handle: text, variant_key: text, event: z.enum(['STOCKOUT', 'RESTOCK']) }).passthrough()),
  compact_current_snapshot: z.array(z.object({ handle: text, title: text, variants: z.array(z.object({ price: number }).passthrough()) }).passthrough()).optional(),
}).passthrough();

const compactMeta = {
  compacted: z.boolean().optional(),
  full_response_bytes: count.optional(),
  input_references: z.boolean().optional().describe('JSON Pointers starting with #/ refer to fields in the request.'),
  omitted_fields: codes.optional(),
  full_response_hint: text.optional(),
};
const workload = number.nullable().optional().describe('If omitted, read amounts_by_plan at the same index when present, otherwise null.');
export const SaasPricingDiffDecisionSchema = z.object({
  seat_review: SeatReviewResult.optional(),
  decision: SaasRenewalDecisionSchema,
  amounts_by_plan: z.object({
    effective_workload_old_usd: z.array(number.nullable()),
    effective_workload_new_usd: z.array(number.nullable()),
    effective_workload_delta_pct: z.array(number.nullable()),
  }).optional().describe('Workload amounts and rates in plan_diffs order.'),
  compact_current_snapshot: z.array(SaasPlanItemSchema).max(20).optional(),
  invoice_check: z.object({
    side: z.enum(['baseline', 'current']),
    status: z.enum(['MATCH', 'MISMATCH', 'UNVERIFIED']),
    lines: z.array(z.object({ item: text, expected_usd: number, billed_usd: number, variance_usd: number })),
  }).optional(),
  meta: meta.extend({
    ...compactMeta,
    snapshot_ref: z.literal('#/current/plans').optional(),
    status_flags: z.record(codes).optional(),
    mode: z.enum(['SNAPSHOT_DIFF', 'LIVE_DIFF', 'LIVE_BASELINE_SNAPSHOT']),
    baseline_source: z.enum(['plans', 'text', 'html', 'live_url', 'none']),
    current_source: z.enum(['plans', 'text', 'html', 'live_url']),
    cache_hit: z.boolean(),
  }),
  verdict: z.enum([
    'BASELINE_READY',
    'NO_MATERIAL_CHANGE',
    'PRICE_DECREASE_OR_EXPANDED',
    'MATERIAL_PRICE_OR_PACKAGING_SHIFT',
    'SIGNIFICANT_EFFECTIVE_HIKE',
    'INSUFFICIENT_EVIDENCE',
  ]),
  next_action: text,
  summary: z.object({
    baseline_plan_count: count,
    current_plan_count: count,
    added_plans_count: count,
    removed_plans_count: count,
    unconfirmed_plan_count: count.optional(),
    price_increases_count: count,
    price_decreases_count: count,
    billing_unit_shifts_count: count,
    limit_cuts_count: count,
    max_effective_hike_pct: number.nullable(),
    benchmark_plan_name: text.nullable(),
    benchmark_delta_usd: number.nullable(),
    benchmark_delta_pct: number.nullable(),
  }).passthrough(),
  detected_signals: codes,
  plan_diffs: z.array(z.object({
    plan_name: text,
    plan_id: text.optional(),
    baseline_plan_name: text.nullable().optional(),
    overage_quote_old: SaasOverageQuoteSchema.nullable().optional(),
    overage_quote_new: SaasOverageQuoteSchema.nullable().optional(),
    status: z.enum(['ADDED', 'REMOVED', 'UNCHANGED', 'MODIFIED', 'UNCONFIRMED']),
    effective_workload_old_usd: workload,
    effective_workload_new_usd: workload,
    effective_workload_delta_pct: workload,
    signal_indexes: z.array(count).optional().describe('Zero-based indexes into detected_signals.'),
    flags: codes,
  }).passthrough()),
}).passthrough();

export const JobBoardVerifyDecisionSchema = z.object({
  decision: JobApplicationDecisionSchema,
  board_changes: BoardChangesSchema.optional(),
  meta: meta.extend({
    verification_source: z.enum([
      'offline_snapshot',
      'offline_html',
      'greenhouse_api',
      'lever_api',
      'ashby_api',
      'smartrecruiters_api',
      'careers_jsonld',
      'listing_only',
    ]),
    board_complete: z.boolean(),
    official_jobs_scanned: count,
    cache_hit: z.boolean(),
  }),
  verdict: z.enum([
    'CONFIRMED_ACTIVE_MATCH',
    'ACTIVE_WITH_SCOPE_DRIFT',
    'NOT_FOUND_ON_VERIFIED_BOARD',
    'UNCONFIRMED_SOURCE',
  ]),
  listing_status: z.enum(['ACTIVE_CONFIRMED', 'NOT_PRESENT_ON_VERIFIED_BOARD', 'UNCONFIRMED']),
  next_action: text,
  matched_official_job: z.object({
    job_id: z.string().nullable(), title: text, match_score: number, canonical_apply_url: z.string().nullable(),
  }).passthrough().nullable(),
  remote_boundaries: z.object({
    work_mode: z.enum([
      'ONSITE',
      'HYBRID',
      'REMOTE_GLOBAL',
      'REMOTE_COUNTRY_RESTRICTED',
      'REMOTE_STATE_RESTRICTED',
      'REMOTE_TIMEZONE_RESTRICTED',
      'UNSPECIFIED',
    ]),
    allowed_countries: codes,
    excluded_countries: codes,
    allowed_us_states: codes,
    excluded_us_states: codes,
    timezone_constraints: codes,
    work_authorization_required: z.boolean(),
  }).passthrough(),
  drift_flags: codes,
}).passthrough();

export const CitationFreshnessDecisionSchema = z.object({
  decision: CitationDecisionSchema,
  meta: meta.extend({
    live_fetches_executed: count,
    cache_hits: count,
    registry_requests: count.max(2),
    compacted: z.boolean().optional(),
    input_references: compactMeta.input_references,
  }),
  overall_verdict: z.enum(['ALL_FRESH', 'PARTIAL_STALE_CITATIONS', 'BROKEN_CITATIONS_DETECTED', 'UNVERIFIED']),
  next_action: text,
  summary: z.object({
    total_citations: count,
    verified_fresh: count,
    drift_detected: count,
    link_broken: count,
    access_blocked: count,
    unverified: count,
  }).passthrough(),
  results: z.array(z.object({
    id: text,
    sentence_ref: text.optional(),
    url: text,
    status: z.enum(['VERIFIED_FRESH', 'DRIFT_DETECTED', 'LINK_BROKEN', 'ACCESS_BLOCKED', 'UNVERIFIED']),
    quote_match: z.enum(['FOUND', 'MISSING', 'NOT_CHECKED']),
    action: CitationActionSchema,
    failed_figure_indexes: z.array(count.max(9)),
    missing_numbers: codes,
    missing_number_indexes: z.array(count.max(9)).optional().describe('Zero-based indexes into the citation’s expected_numbers.'),
    doi_check: DoiCheckSchema.optional(),
    flags: codes,
  }).passthrough()),
}).passthrough();

export const LocalHoursHolidayDecisionSchema = z.object({
  decision: VisitDecisionSchema,
  branch_checks: BranchChecksSchema.optional(),
  dispatch_check: DispatchCheckSchema.optional(),
  meta: meta.extend({
    country_code: text,
    target_date: text,
    target_weekday: z.enum(['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun']),
    official_source: z.enum(['structured', 'html_jsonld', 'live_url', 'none']),
    holiday_source: HolidaySourceSchema,
    calendar_url: z.string().url().optional(),
    calendar_attribution: text.optional(),
    cache_hit: z.boolean(),
  }),
  verdict: z.enum([
    'HOURS_CONSISTENT',
    'HOLIDAY_VERIFICATION_REQUIRED',
    'SCHEDULE_CONFLICT_DETECTED',
    'CLOSED_ON_TARGET_DATE',
    'INSUFFICIENT_EVIDENCE',
  ]),
  open_status_note: text,
  target_date_check: z.object({
    is_public_holiday: z.boolean(),
    is_makeup_workday: z.boolean(),
    holiday_name: text.nullable(),
    official_window: text.nullable(),
    map_window: text.nullable(),
    target_day_conflict: z.boolean(),
  }).passthrough(),
  summary: z.object({
    days_compared: count,
    conflict_days_count: count,
    holiday_risk: z.boolean(),
  }).passthrough(),
  flags: codes,
}).passthrough();
