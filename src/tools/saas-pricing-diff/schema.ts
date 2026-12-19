import { z } from 'zod';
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

export const SaasPlanItemSchema = z.strictObject({
  name: z.string().trim().min(1).max(80).describe('Plan tier name, e.g. Free, Starter, Pro, Enterprise.'),
  monthly_price_usd: z.number().finite().min(0).max(1_000_000).nullable().optional(),
  annual_price_usd: z
    .number()
    .finite()
    .min(0)
    .max(1_000_000)
    .nullable()
    .optional()
    .describe('Effective monthly USD price when billed annually.'),
  billing_unit: z.enum(SAAS_PRICING_BILLING_UNITS).optional().default('unknown'),
  included_seats: z.number().int().min(0).max(1_000_000).nullable().optional(),
  included_usage_limit: z.number().finite().min(0).max(1e12).nullable().optional(),
  usage_metric_label: z.string().trim().min(1).max(60).optional(),
  contact_sales_only: z.boolean().optional(),
  key_features: z.array(z.string().trim().min(1).max(120)).max(12).optional(),
});

export const SaasPricingSnapshotSchema = z.strictObject({
  captured_at: z.string().trim().max(40).optional(),
  pricing_url: z.string().trim().url().max(500).optional(),
  page_html: z.string().min(10).max(120_000).optional(),
  page_text: z.string().min(10).max(60_000).optional(),
  plans: z.array(SaasPlanItemSchema).min(1).max(20).optional(),
});

export const SaasPricingDiffInputBaseSchema = z.strictObject({
  vendor_name: z.string().trim().min(1).max(120).optional().describe('Optional SaaS vendor name for report clarity.'),
  baseline: SaasPricingSnapshotSchema.optional().describe(
    'Earlier pricing snapshot (structured plans, page_text, or page_html). Omit only when taking a live baseline snapshot via current.pricing_url.',
  ),
  current: SaasPricingSnapshotSchema.describe(
    'Current pricing state: pass structured plans, page_text/page_html, or a public pricing_url for live SSRF-guarded extraction.',
  ),
  workload_benchmark: z
    .strictObject({
      seats: z.number().int().min(1).max(10_000).default(1),
      billing_cycle: z.enum(['monthly', 'annual']).default('monthly'),
      target_plan_name: z.string().trim().min(1).max(80).optional(),
    })
    .optional()
    .describe('Optional buyer workload used to compute real effective monthly spend change across flat-to-seat shifts.'),
  include_compact_snapshot: z
    .boolean()
    .default(true)
    .describe('Return normalized current plans array so stateless callers can store and diff next period.'),
});

function hasSnapshotSource(snap: z.infer<typeof SaasPricingSnapshotSchema>): boolean {
  return Boolean(snap.plans?.length || snap.page_text || snap.page_html || snap.pricing_url);
}

export const SaasPricingDiffInputSchema = SaasPricingDiffInputBaseSchema.superRefine((val, ctx) => {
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
  if (!val.baseline && !val.current.pricing_url && !val.current.page_html && !val.current.page_text) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['baseline'],
      message: 'Provide baseline to diff against current.plans, or pass current.pricing_url / page_html / page_text for baseline extraction.',
    });
  }
});

export type SaasPlanItem = z.infer<typeof SaasPlanItemSchema>;
export type SaasPricingSnapshotInput = z.infer<typeof SaasPricingSnapshotSchema>;
export type SaasPricingDiffInput = z.infer<typeof SaasPricingDiffInputSchema>;

export interface NormalizedSaasPlan {
  name: string;
  normalized_key: string;
  monthly_price_usd: number | null;
  annual_price_usd: number | null;
  billing_unit: SaasPricingBillingUnit;
  included_seats: number | null;
  included_usage_limit: number | null;
  usage_metric_label: string | null;
  contact_sales_only: boolean;
}

export interface SaasPlanDiffEntry {
  plan_name: string;
  baseline_plan_name: string | null;
  status: 'ADDED' | 'REMOVED' | 'UNCHANGED' | 'MODIFIED';
  monthly_price_old_usd: number | null;
  monthly_price_new_usd: number | null;
  monthly_delta_pct: number | null;
  annual_price_old_usd: number | null;
  annual_price_new_usd: number | null;
  annual_delta_pct: number | null;
  billing_unit_old: SaasPricingBillingUnit | null;
  billing_unit_new: SaasPricingBillingUnit | null;
  usage_limit_old: number | null;
  usage_limit_new: number | null;
  usage_limit_delta_pct: number | null;
  effective_workload_old_usd: number | null;
  effective_workload_new_usd: number | null;
  effective_workload_delta_pct: number | null;
  flags: string[];
}

export interface SaasPricingDiffOutput {
  meta: {
    rules_version: string;
    latency_ms: number;
    mode: 'SNAPSHOT_DIFF' | 'LIVE_DIFF' | 'LIVE_BASELINE_SNAPSHOT';
    vendor_name: string | null;
    baseline_source: 'plans' | 'text' | 'html' | 'live_url' | 'none';
    current_source: 'plans' | 'text' | 'html' | 'live_url';
    current_final_url: string | null;
    cache_hit: boolean;
  };
  verdict:
    | 'BASELINE_READY'
    | 'NO_MATERIAL_CHANGE'
    | 'PRICE_DECREASE_OR_EXPANDED'
    | 'MATERIAL_PRICE_OR_PACKAGING_SHIFT'
    | 'SIGNIFICANT_EFFECTIVE_HIKE';
  next_action: string;
  summary: {
    baseline_plan_count: number;
    current_plan_count: number;
    added_plans_count: number;
    removed_plans_count: number;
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
  compact_current_snapshot?: NormalizedSaasPlan[];
}

export const SAAS_PRICING_DIFF_SEO_METADATA = {
  slug: 'saas-pricing-diff',
  routePath: '/v1/saas-pricing-diff',
  mcpName: 'diff_saas_pricing',
  title: 'SaaS Pricing & Plan Packaging Change Detector',
  creditsPerCall: 5,
  priceUsd: Number((5 * CREDIT_UNIT_USD).toFixed(2)),
  description:
    'Detect SaaS pricing hikes, hidden flat-to-per-seat billing unit shifts, quota shrinkflation, removed free tiers, and workload-adjusted monthly cost deltas across structured snapshots, HTML/text dumps, or live public pricing pages.',
  tags: [
    'saas-pricing',
    'pricing-diff',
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
