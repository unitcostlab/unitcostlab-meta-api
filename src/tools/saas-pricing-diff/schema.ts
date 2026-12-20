import { z } from 'zod';
import { SeatReviewInput, SeatReviewOutput } from './seat-review.js';
import { CREDIT_UNIT_USD } from '../../core/credits.js';

export const SAAS_PRICING_BILLING_UNITS = [
  'flat_workspace',
  'per_seat',
  'per_usage_unit',
  'tiered_hybrid',
  'custom_sales',
  'free',
  'unknown',
] as const;

export type SaasPricingBillingUnit = (typeof SAAS_PRICING_BILLING_UNITS)[number];

const Metric = z.string().trim().min(1).max(60);
const Usd = z.number().finite().min(0).max(1_000_000);
export const SaasOverageQuoteSchema = z.strictObject({
  usd: Usd.positive(),
  units: z.number().int().positive().max(1e12),
}).describe('Observed USD quote for this many additional units. The quote alone does not establish eligibility, caps, or block rounding.');
const IncludedSeats = z.number().int().min(0).max(1_000_000);
const MinimumSeats = z.number().int().min(1).max(1_000_000);
const UsageLimit = z.number().finite().min(0).max(1e12);
const ObservedTerms = z.tuple([
  Usd.nullable(), Usd.nullable(), IncludedSeats.nullable(), MinimumSeats.nullable(), UsageLimit.nullable(), Metric.nullable(),
]).describe('Replay a large page capture unchanged. In order: monthly_price_usd, annual_price_usd, included_seats, minimum_seats, included_usage_limit, usage_metric_label.');

export const SaasPlanItemSchema = z.strictObject({
  name: z.string().trim().min(1).max(80).describe('Plan tier name, e.g. Free, Starter, Pro, Enterprise.'),
  plan_id: z.string().trim().min(1).max(80).optional().describe('Stable vendor tier ID. Use on both sides to track a rename.'),
  normalized_key: z.string().max(1600).optional().describe('Accepted on replay of a compact snapshot. Recomputed from name.'),
  capture_warning: z.enum(['NON_USD_PRICE', 'AMBIGUOUS_PRICE']).optional().describe('Page extraction blocker. Supply a verified structured USD rate before clearing.'),
  observed_terms: ObservedTerms.optional(),
  monthly_price_usd: Usd.nullable().optional().describe('USD per month, per seat per month, or per usage unit as specified in billing_unit.'),
  annual_price_usd: z
    .number()
    .finite()
    .min(0)
    .max(1_000_000)
    .nullable()
    .optional()
    .describe('Effective monthly USD rate when billed annually, in the same billing unit. Never supply a full-year total.'),
  billing_unit: z.enum(SAAS_PRICING_BILLING_UNITS).optional().default('unknown'),
  included_seats: IncludedSeats.nullable().optional()
    .describe('Seats covered by a flat fee. Per-seat rates apply to every paid seat.'),
  minimum_seats: MinimumSeats.optional().describe('Minimum paid seats on a per-seat contract.'),
  extra_seat_monthly_usd: Usd.optional().describe('Flat-plan monthly charge per seat above included_seats.'),
  included_usage_limit: UsageLimit.nullable().optional().describe('Total included monthly usage for this account, across all seats.'),
  usage_metric_label: Metric.nullable().optional().describe('Monthly usage unit, e.g. API calls or events/mo.'),
  overage_quote: SaasOverageQuoteSchema.optional(),
  overage_billing: z.enum(['per_block', 'prorated']).optional()
    .describe('Requires overage_quote and uncapped terms. Per block bills each started block. Prorated bills exact fractions. Text import requires explicit email billing rules. Review unclear rounding.'),
  usage_overage_per_unit_usd: Usd.optional().describe('Linear charge per unit beyond included_usage_limit. Zero explicitly means no surcharge.'),
  usage_tiers: z.array(z.strictObject({
    through: z.number().finite().positive().max(1e12).nullable(),
    unit_usd: Usd,
  })).min(1).max(10).optional().describe('Graduated monthly rates above the included allowance. Use increasing total usage boundaries and null for the uncapped final tier.'),
  contact_sales_only: z.boolean().optional(),
  key_features: z.array(z.string().trim().min(1).max(120)).max(12).optional(),
});

// Expand compact page captures before billing validation, so replay uses exactly
// the same rules as a caller-authored plan. Never overwrite an explicit price.
const SnapshotPlan = SaasPlanItemSchema.transform((plan, ctx) => {
  if (!plan.observed_terms) return plan;
  const { observed_terms, ...rest } = plan;
  const [monthly_price_usd, annual_price_usd, included_seats, minimum, included_usage_limit, usage_metric_label] = observed_terms;
  const terms = { monthly_price_usd, annual_price_usd, included_seats, minimum_seats: minimum ?? undefined, included_usage_limit, usage_metric_label };
  if (Object.keys(terms).some(key => key in rest)) {
    ctx.addIssue({ code: 'custom', path: ['observed_terms'], message: 'Use observed_terms or its individual fields, never both.' });
    return z.NEVER;
  }
  return { ...rest, ...terms };
});

export const SaasPricingSnapshotSchema = z.strictObject({
  captured_at: z.string().trim().max(40).refine(v => z.string().date().safeParse(v).success ||
    z.string().datetime({ offset: true }).safeParse(v).success && Number.isFinite(Date.parse(v)), 'Use an ISO day or instant.').optional(),
  stripe_invoice_json: z.string().min(10).max(80000).optional()
    .describe('De-identified monthly USD invoice JSON with lines.data.price, quantity, period and expanded percentage discounts. Paid then draft/open, no tax.'),
  billing_text: z.string().min(10).max(16000).optional()
    .describe('USD receipt then renewal. Vendor, account, subscription, ID, dates, monthly seats or email usage and block terms, subtotal, zero tax, paid/due.'),
  pricing_url: z.string().trim().url().max(500).optional(),
  page_html: z.string().min(10).max(120_000).optional(),
  page_text: z.string().min(10).max(60_000).optional(),
  plans: z.array(SnapshotPlan).min(1).max(20).optional(),
});

export const SeatReviewResult = SeatReviewOutput.extend({
  renewal_annual_usd: z.number().nullable().describe('Same current plan after approved seat changes, null for unpriced or zero-seat cancellation.'),
  annual_savings_usd: z.number().nullable().describe('Current plan at purchased quantity less renewal cost. Negative for a required increase.'),
});
export const SaasPricingDiffInputBaseSchema = z.strictObject({
  seat_review: SeatReviewInput.optional().describe('Optional inactive seat review. Supply both plan snapshots, the purchased count, contract minimum, cutoff and anonymous candidates. Benchmark seats must equal purchased.'),
  as_of_at: z.string().datetime({ offset: true }).refine(v => Number.isFinite(Date.parse(v))).optional()
    .describe('Replay instant for invoice verification.'),
  response_detail: z.enum(['auto', 'full']).default('auto')
    .describe('Auto keeps decisions and workload amounts within 12 KiB. For very large caller snapshots meta.snapshot_ref points back to current.plans. Full includes every field.'),
  vendor_name: z.string().trim().min(1).max(120).optional().describe('Optional SaaS vendor name for report clarity.'),
  baseline: SaasPricingSnapshotSchema.optional().describe(
    'Earlier pricing snapshot. Supply the last compact_current_snapshot as baseline.plans. Omit for an initial page extraction.',
  ),
  current: SaasPricingSnapshotSchema.describe(
    'Current pricing state: pass structured plans, page_text/page_html, or a public pricing_url for live SSRF-guarded extraction.',
  ),
  workload_benchmark: z
    .strictObject({
      seats: z.number().int().min(1).max(10_000).default(1),
      billing_cycle: z.enum(['monthly', 'annual']).default('monthly'),
      target_plan_name: z.string().trim().min(1).max(80).optional(),
      target_plan_id: z.string().trim().min(1).max(80).optional().describe('Stable plan_id, useful for same-name tiers. If a name is also supplied it must identify the same tier.'),
      monthly_usage: z.number().finite().min(0).max(1e12).optional().describe('Total monthly account usage. Set usage_metric_label when comparing metered tiers.'),
      invoice: z.strictObject({
        side: z.enum(['baseline', 'current']),
        base_usd: z.number().finite().nonnegative().max(1e12).multipleOf(0.01),
        extra_seats_usd: z.number().finite().nonnegative().max(1e12).multipleOf(0.01),
        usage_usd: z.array(z.number().finite().nonnegative().max(1e12).multipleOf(0.01)).max(10),
      }).optional().describe('Pre-tax monthly receipt in USD. List usage charges in graduated order, excluding unused bands. Exclude discounts and one-time adjustments.'),
      usage_metric_label: Metric.optional(),
    })
    .optional()
    .describe('Benchmark the same seats, billing cycle and optional monthly usage. Without usage, costs cover the base subscription only.'),
  include_compact_snapshot: z
    .boolean()
    .default(true)
    .describe('Return normalized current plans array so stateless callers can store and diff next period.'),
});

function hasSnapshotSource(snap: z.infer<typeof SaasPricingSnapshotSchema>): boolean {
  return Boolean(snap.plans?.length || snap.page_text || snap.page_html || snap.pricing_url);
}

export const SaasPricingDiffInputSchema = SaasPricingDiffInputBaseSchema.superRefine((val, ctx) => {
  const invoices = val.baseline?.stripe_invoice_json || val.current.stripe_invoice_json;
  const texts = val.baseline?.billing_text || val.current.billing_text;
  if (val.seat_review) {
    const r = val.seat_review;
    if (!val.baseline || invoices || texts || r.purchased > 10000 || r.minimum > 10000 ||
        (val.workload_benchmark && val.workload_benchmark.seats !== r.purchased)) {
      ctx.addIssue({ code: 'custom', path: ['seat_review'], message: 'Compare two plan snapshots for the purchased quantity, up to 10000 seats. Invoice exports are a separate review.' });
    }
  }
  if (invoices || texts) {
    for (const side of ['baseline', 'current'] as const) {
      const snap = val[side];
      const kind = invoices ? 'stripe_invoice_json' : 'billing_text';
      if (!snap?.[kind] || invoices && texts || hasSnapshotSource(snap) || snap.captured_at || val.workload_benchmark)
        ctx.addIssue({ code: 'custom', path: [side, kind], message: 'Use two standalone invoices of the same format. Times and workload come from their lines.' });
    }
    return;
  }
  if (val.as_of_at) ctx.addIssue({ code: 'custom', path: ['as_of_at'], message: 'Only invoice comparisons support dated renewal verification.' });
  if (val.baseline?.pricing_url && val.current.pricing_url) {
    const provider = (url: string) => URL.parse(url)?.hostname.replace(/^www\./, '');
    if (provider(val.baseline.pricing_url) !== provider(val.current.pricing_url))
      ctx.addIssue({ code: 'custom', path: ['current', 'pricing_url'], message: 'Check that both pricing sources belong to the same provider.' });
  }
  const benchmark = val.workload_benchmark;
  if (benchmark?.invoice && (benchmark.billing_cycle !== 'monthly' || benchmark.monthly_usage === undefined || !(benchmark.target_plan_name || benchmark.target_plan_id))) {
    ctx.addIssue({ code: 'custom', path: ['workload_benchmark', 'invoice'], message: 'A monthly receipt requires a target plan and monthly_usage.' });
  }
  if (!hasSnapshotSource(val.current)) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['current'],
      message: 'current must supply at least one of: plans, page_text, page_html, or pricing_url.',
    });
  }
  if (val.baseline && !hasSnapshotSource(val.baseline)) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['baseline'],
      message: 'baseline, when provided, must supply plans, page_text, page_html, or pricing_url.',
    });
  }
  if (val.baseline?.captured_at && val.current.captured_at &&
      Date.parse(val.baseline.captured_at) > Date.parse(val.current.captured_at)) {
    ctx.addIssue({ code: 'custom', path: ['baseline', 'captured_at'], message: 'Baseline must not be newer than the current capture.' });
  }
  if (val.baseline?.pricing_url && val.current.pricing_url && !val.baseline.page_html && !val.baseline.page_text &&
      !val.baseline.plans && !val.current.plans && !val.current.page_html && !val.current.page_text) {
    const earlier = URL.parse(val.baseline.pricing_url);
    const now = URL.parse(val.current.pricing_url);
    if (earlier && now && earlier.href.split('#')[0] === now.href.split('#')[0]) {
      ctx.addIssue({ code: 'custom', path: ['baseline', 'pricing_url'], message: 'The same live URL cannot supply historical prices. Provide a saved baseline.' });
    }
  }
  if (!val.baseline && !val.current.pricing_url && !val.current.page_html && !val.current.page_text) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['baseline'],
      message: 'Provide baseline to diff against current.plans, or pass current.pricing_url / page_html / page_text for baseline extraction.',
    });
  }
  for (const side of ['baseline', 'current'] as const) {
    const ids = new Set<string>();
    val[side]?.plans?.forEach((plan, i) => {
      const issue = (field: string, message: string) =>
        ctx.addIssue({ code: 'custom', path: [side, 'plans', i, field], message });
      if (plan.plan_id && ids.has(plan.plan_id)) issue('plan_id', 'Duplicate vendor plan ID in the same snapshot.');
      if (plan.plan_id) ids.add(plan.plan_id);
      if (plan.usage_tiers) {
        if (plan.billing_unit !== 'tiered_hybrid' || plan.included_usage_limit == null || plan.usage_overage_per_unit_usd !== undefined)
          issue('usage_tiers', 'Specify tiered_hybrid, an included allowance and only one overage schedule.');
        let last = plan.included_usage_limit ?? 0;
        for (const tier of plan.usage_tiers) {
          if (last === Infinity || (tier.through !== null && tier.through <= last)) {
            issue('usage_tiers', 'Usage boundaries must increase above the included allowance. Only the last may be uncapped.');
            break;
          }
          last = tier.through ?? Infinity;
        }
      }
      if (plan.billing_unit === 'free' && (plan.monthly_price_usd || plan.annual_price_usd)) issue('billing_unit', 'Free tiers cannot have a positive base rate.');
      if (plan.minimum_seats !== undefined && plan.billing_unit !== 'per_seat') issue('minimum_seats', 'Minimum paid seats require per_seat billing.');
      if (plan.extra_seat_monthly_usd !== undefined && (plan.included_seats == null || plan.billing_unit === 'per_seat')) {
        issue('extra_seat_monthly_usd', 'Extra-seat charges require an included seat allowance on a flat fee.');
      }
      if (plan.usage_overage_per_unit_usd !== undefined && (plan.included_usage_limit == null || plan.billing_unit === 'per_usage_unit')) {
        issue('usage_overage_per_unit_usd', 'Provide a monthly allowance for overages. For per_usage_unit supply only the quoted unit rate.');
      }
      if (plan.overage_billing && (!plan.overage_quote || plan.included_usage_limit == null || !plan.usage_metric_label ||
          plan.usage_overage_per_unit_usd !== undefined || plan.usage_tiers || plan.contact_sales_only ||
          ['unknown', 'custom_sales', 'per_usage_unit'].includes(plan.billing_unit))) {
        issue('overage_billing', 'Confirm one quote with its monthly allowance, usage metric and base billing model. Do not combine with another usage schedule.');
      }
    });
  }
});

export type SaasPlanItem = z.infer<typeof SaasPlanItemSchema>;
export type SaasPricingSnapshotInput = z.infer<typeof SaasPricingSnapshotSchema>;
export type SaasPricingDiffInput = z.infer<typeof SaasPricingDiffInputSchema>;

export interface NormalizedSaasPlan {
  name: string;
  plan_id?: string;
  capture_warning?: 'NON_USD_PRICE' | 'AMBIGUOUS_PRICE';
  normalized_key: string;
  monthly_price_usd: number | null;
  annual_price_usd: number | null;
  billing_unit: SaasPricingBillingUnit;
  included_seats: number | null;
  minimum_seats?: number;
  extra_seat_monthly_usd?: number;
  included_usage_limit: number | null;
  usage_metric_label: string | null;
  overage_quote?: SaasPlanItem['overage_quote'];
  overage_billing?: SaasPlanItem['overage_billing'];
  usage_overage_per_unit_usd?: number;
  usage_tiers?: SaasPlanItem['usage_tiers'];
  contact_sales_only: boolean;
  key_features?: string[];
}

export const SaasRenewalDecisionSchema = z.object({
  action: z.enum(['SAVE_BASELINE', 'SELECT_PLAN', 'VERIFY_TERMS', 'NEGOTIATE', 'REVIEW_CHANGE', 'CHECK_SAVINGS', 'NO_CHANGE']),
  plan_name: z.string().nullable().describe('Workload target. The top-level verdict covers the catalog.'),
  plan_id: z.string().optional(),
  cost_scope: z.enum(['SUBSCRIPTION_ONLY', 'SUBSCRIPTION_AND_USAGE']).optional()
    .describe('Subscription includes the seat count. Usage overages are priced only when monthly_usage is supplied.'),
  reasons: z.array(z.string()),
  old_annual_usd: z.number().finite().nullable(),
  new_annual_usd: z.number().finite().nullable(),
  annual_delta_usd: z.number().finite().nullable().describe('12 workload months. Invoices include renewal one-offs and dated discounts relative to the prior recurring budget.'),
  first_invoice_usd: z.number().optional(),
  one_time_usd: z.number().optional(),
  month_12_usd: z.number().optional(),
  year_discount_usd: z.number().optional(),
  required_credit_usd: z.number().optional(),
  break_even_seats: z.number().int().nonnegative().optional().describe('Maximum seats at the new per-seat terms without exceeding the old flat monthly budget.'),
  break_even_monthly_usage: z.number().int().nonnegative().optional()
    .describe('On a price increase, maximum whole monthly usage at the new rates and same seats within the prior annual budget. Omitted if even zero usage cannot fit or the limit is uncertain.'),
  old_billed_blocks: z.number().int().nonnegative().optional().describe('Started monthly overage blocks charged at the confirmed previous quote.'),
  new_billed_blocks: z.number().int().nonnegative().optional().describe('Started monthly overage blocks charged at the confirmed current quote.'),
  required_discount_pct: z.number().finite().min(0).max(100).optional().describe('Minimum all-in discount on the new bill to restore the old budget, rounded up to 0.01 percentage point.'),
  monthly_usage: z.number().finite().optional(),
  usage_metric_label: z.string().optional(),
  old_monthly_surcharges_usd: z.number().finite().optional(),
  new_monthly_surcharges_usd: z.number().finite().optional(),
  billed_seats: z.number().int().positive().optional(),
});

export interface SaasPlanDiffEntry {
  plan_name: string;
  plan_id?: string;
  baseline_plan_name?: string | null;
  status: 'ADDED' | 'REMOVED' | 'UNCHANGED' | 'MODIFIED' | 'UNCONFIRMED';
  monthly_price_old_usd?: number | null;
  monthly_price_new_usd?: number | null;
  monthly_delta_pct?: number | null;
  annual_price_old_usd?: number | null;
  annual_price_new_usd?: number | null;
  annual_delta_pct?: number | null;
  billing_unit_old?: SaasPricingBillingUnit | null;
  billing_unit_new?: SaasPricingBillingUnit | null;
  usage_limit_old?: number | null;
  usage_limit_new?: number | null;
  usage_limit_delta_pct?: number | null;
  overage_quote_old?: SaasPlanItem['overage_quote'] | null;
  overage_quote_new?: SaasPlanItem['overage_quote'] | null;
  effective_workload_old_usd?: number | null;
  effective_workload_new_usd?: number | null;
  effective_workload_delta_pct?: number | null;
  flags: string[];
  signal_indexes?: number[];
}

export interface SaasPricingDiffOutput {
  amounts_by_plan?: {
    effective_workload_old_usd: (number | null)[];
    effective_workload_new_usd: (number | null)[];
    effective_workload_delta_pct: (number | null)[];
  };
  invoice_check?: {
    side: 'baseline' | 'current';
    status: 'MATCH' | 'MISMATCH' | 'UNVERIFIED';
    lines: { item: string; expected_usd: number; billed_usd: number; variance_usd: number }[];
  };
  meta: {
    rules_version: string;
    latency_ms: number;
    mode: 'SNAPSHOT_DIFF' | 'LIVE_DIFF' | 'LIVE_BASELINE_SNAPSHOT';
    vendor_name: string | null;
    baseline_source: 'plans' | 'text' | 'html' | 'live_url' | 'none';
    current_source: 'plans' | 'text' | 'html' | 'live_url';
    current_final_url: string | null;
    cache_hit: boolean;
    compacted?: boolean;
    full_response_bytes?: number;
    input_references?: boolean;
    snapshot_ref?: '#/current/plans';
    status_flags?: Record<string, string[]>;
    omitted_fields?: string[];
    full_response_hint?: string;
  };
  verdict:
    | 'BASELINE_READY'
    | 'INSUFFICIENT_EVIDENCE'
    | 'NO_MATERIAL_CHANGE'
    | 'PRICE_DECREASE_OR_EXPANDED'
    | 'MATERIAL_PRICE_OR_PACKAGING_SHIFT'
    | 'SIGNIFICANT_EFFECTIVE_HIKE';
  next_action: string;
  seat_review?: z.infer<typeof SeatReviewResult>;
  decision: z.infer<typeof SaasRenewalDecisionSchema>;
  summary: {
    baseline_plan_count: number;
    current_plan_count: number;
    added_plans_count: number;
    removed_plans_count: number;
    unconfirmed_plan_count?: number;
    price_increases_count: number;
    price_decreases_count: number;
    billing_unit_shifts_count: number;
    limit_cuts_count: number;
    max_effective_hike_pct: number | null;
    benchmark_seats: number;
    benchmark_billing_cycle: 'monthly' | 'annual';
    benchmark_plan_name: string | null;
    benchmark_old_monthly_usd: number | null;
    benchmark_new_monthly_usd: number | null;
    benchmark_delta_usd: number | null;
    benchmark_delta_pct: number | null;
  };
  detected_signals: string[];
  plan_diffs: SaasPlanDiffEntry[];
  compact_current_snapshot?: SaasPlanItem[];
}

export const SAAS_PRICING_DIFF_SEO_METADATA = {
  slug: 'saas-pricing-diff',
  routePath: '/v1/saas-pricing-diff',
  mcpName: 'diff_saas_pricing',
  title: 'SaaS Pricing Hike, Per-Seat Shift & Shrinkflation Detector',
  creditsPerCall: 5,
  priceUsd: Number((5 * CREDIT_UNIT_USD).toFixed(2)),
  description:
    'Check SaaS renewals at the same seats, cycle and monthly usage. Compare USD plans, HTML/text or pricing pages for rate changes, flat-to-seat shifts, quota cuts, paywalls and removed tiers. Confirm graduated, per-block or prorated overages to reconcile an invoice. Get the annual delta, discount or seat and usage limits to keep the budget. Reuse compact_current_snapshot as baseline.plans. For Shopify catalogs use diff_shopify_catalog.',
  tags: [
    'saas-pricing',
    'pricing-diff',
    'saas-renewal',
    'seat-pricing',
    'pricing-monitor',
    'b2b-software',
    'procurement',
    'finops',
    'competitive-intelligence',
    'shrinkflation',
  ],
  inputExample: {
    vendor_name: 'CloudMetrics AI',
    workload_benchmark: {
      seats: 4,
      billing_cycle: 'monthly',
      target_plan_name: 'Starter',
    },
    baseline: {
      captured_at: '2026-09-01',
      plans: [
        {
          name: 'Free',
          monthly_price_usd: 0,
          billing_unit: 'free',
          included_usage_limit: 5000,
          usage_metric_label: 'events/mo',
        },
        {
          name: 'Starter',
          monthly_price_usd: 29,
          annual_price_usd: 24,
          billing_unit: 'flat_workspace',
          included_seats: 5,
          included_usage_limit: 100000,
          usage_metric_label: 'events/mo',
        },
        {
          name: 'Pro',
          monthly_price_usd: 99,
          annual_price_usd: 82,
          billing_unit: 'flat_workspace',
          included_usage_limit: 500000,
          usage_metric_label: 'events/mo',
        },
      ],
    },
    current: {
      captured_at: '2026-12-18',
      plans: [
        {
          name: 'Starter',
          monthly_price_usd: 25,
          annual_price_usd: 21,
          billing_unit: 'per_seat',
          included_seats: 1,
          included_usage_limit: 50000,
          usage_metric_label: 'events/mo',
        },
        {
          name: 'Pro',
          monthly_price_usd: 129,
          annual_price_usd: 115,
          billing_unit: 'flat_workspace',
          included_usage_limit: 400000,
          usage_metric_label: 'events/mo',
        },
        {
          name: 'Enterprise',
          monthly_price_usd: null,
          billing_unit: 'custom_sales',
          contact_sales_only: true,
        },
      ],
    },
    include_compact_snapshot: true,
  },
} as const;
