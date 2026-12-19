import { z } from 'zod';
import { isValidIsoDate } from '../../core/temporal-rules.js';

export const PAY_PERIODS = ['annual', 'hourly', 'monthly', 'unknown'] as const;
export type PayPeriod = (typeof PAY_PERIODS)[number];

export const PAY_BASES = ['base_only', 'ote_combined', 'commission_only', 'unknown'] as const;
export type PayBasis = (typeof PAY_BASES)[number];

const JurisdictionCodeSchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z]{2,3}(?:_[A-Z_]{2,20})?$/, 'Use 2-letter US state codes (e.g. CA, NY, WA, DE) or NYC / NJ_JERSEY_CITY');

const IsoDateOptionalSchema = z
  .string()
  .trim()
  .refine(isValidIsoDate, 'Use valid YYYY-MM-DD ISO date')
  .optional();

export const SourceJobPostingSchema = z.object({
  pay_min: z.number().finite().nonnegative().max(10_000_000).nullable().optional(),
  pay_max: z.number().finite().nonnegative().max(10_000_000).nullable().optional(),
  is_fixed_pay: z.boolean().default(false),
  pay_period: z.enum(PAY_PERIODS).default('annual'),
  currency: z.string().trim().toUpperCase().length(3).default('USD'),
  pay_basis: z.enum(PAY_BASES).default('base_only'),
  has_benefits_summary: z.boolean().default(false),
  has_benefits_link: z.boolean().default(false),
  has_application_deadline: z.boolean().default(false),
  has_job_description: z.boolean().default(true),
  canonical_url: z.string().trim().max(500).optional(),
});

export const PublishedVariantSchema = z.object({
  channel: z.string().trim().min(2).max(60),
  is_space_limited_ad: z.boolean().default(false),
  is_authorized_by_employer: z.boolean().default(true),
  pay_min: z.number().finite().nonnegative().max(10_000_000).nullable().optional(),
  pay_max: z.number().finite().nonnegative().max(10_000_000).nullable().optional(),
  is_fixed_pay: z.boolean().default(false),
  pay_period: z.enum(PAY_PERIODS).optional(),
  pay_basis: z.enum(PAY_BASES).optional(),
  has_benefits_summary: z.boolean().optional(),
  has_benefits_link: z.boolean().optional(),
  has_application_deadline: z.boolean().optional(),
  has_job_description: z.boolean().optional(),
  has_pay_link: z.boolean().default(false),
  url: z.string().trim().max(500).optional(),
});

export const UsJobPostingComplianceInputBaseSchema = z.object({
  as_of_date: IsoDateOptionalSchema,
  job_title: z.string().trim().min(2).max(200),
  target_jurisdictions: z.array(JurisdictionCodeSchema).min(1).max(25),
  is_remote: z.boolean().default(false),
  remote_eligible_states: z.array(JurisdictionCodeSchema).max(55).optional(),
  employer_headcount_total: z.number().int().min(1).max(10_000_000).optional(),
  employer_headcount_by_state: z.record(JurisdictionCodeSchema, z.number().int().min(0).max(10_000_000)).optional(),
  reports_to_office_state: JurisdictionCodeSchema.optional(),
  ny_presence_is_incidental_only: z.boolean().default(false),
  is_internal_promotion: z.boolean().default(false),
  is_authorized_posting: z.boolean().default(true),
  source_job: SourceJobPostingSchema,
  published_variants: z.array(PublishedVariantSchema).max(20).default([]),
});

export const UsJobPostingComplianceInputSchema = UsJobPostingComplianceInputBaseSchema.superRefine((val, ctx) => {
  if (
    val.source_job.pay_min !== undefined &&
    val.source_job.pay_min !== null &&
    val.source_job.pay_max !== undefined &&
    val.source_job.pay_max !== null &&
    val.source_job.pay_min > val.source_job.pay_max
  ) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['source_job', 'pay_min'],
      message: 'source_job.pay_min must be <= source_job.pay_max',
    });
  }
  val.published_variants.forEach((variant, idx) => {
    if (
      variant.pay_min !== undefined &&
      variant.pay_min !== null &&
      variant.pay_max !== undefined &&
      variant.pay_max !== null &&
      variant.pay_min > variant.pay_max
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['published_variants', idx, 'pay_min'],
        message: `published_variants[${idx}].pay_min must be <= pay_max`,
      });
    }
  });
});

export type UsJobPostingComplianceInput = z.infer<typeof UsJobPostingComplianceInputSchema>;
export type PublishedVariantInput = z.infer<typeof PublishedVariantSchema>;

export interface JurisdictionAssessment {
  code: string;
  name: string;
  citation: string | null;
  temporal_status: 'ACTIVE' | 'UPCOMING' | 'EXPIRED' | 'NO_STATUTORY_POSTING_MANDATE';
  effective_from: string | null;
  days_until_effective: number | null;
  coverage_status:
    | 'COVERED'
    | 'BELOW_THRESHOLD'
    | 'THRESHOLD_UNVERIFIED'
    | 'STAGE_TRIGGER_ONLY'
    | 'INCIDENTAL_NEXUS_REVIEW'
    | 'UPCOMING_NOT_YET_IN_FORCE'
    | 'NO_POSTING_MANDATE';
  required_in_posting: {
    pay_range: boolean;
    benefits: boolean;
    deadline: boolean;
    job_description: boolean;
    internal_promo_notice: boolean;
    pre_interview_healthcare: boolean;
  };
  notes: string;
}

export interface JobComplianceFinding {
  code: string;
  severity: 'INFO' | 'MEDIUM' | 'HIGH';
  jurisdictions: string[];
  message: string;
}

export interface ChannelDiffReport {
  channel: string;
  status: 'ALIGNED' | 'DRIFT_DETECTED' | 'COMPLIANCE_GAP' | 'UNAUTHORIZED_REPOST_NOTE';
  drifts: Array<{
    code: string;
    severity: 'INFO' | 'MEDIUM' | 'HIGH';
    message: string;
  }>;
}

export interface UsJobPostingComplianceOutput {
  meta: {
    schema_version: '1.0';
    rules_version: string;
    as_of_date: string;
    latency_ms: number;
  };
  verdict:
    | 'COMPLIANT_ON_SUPPLIED_FACTS'
    | 'NEEDS_FACTS_VERIFICATION'
    | 'DRIFT_OR_GAP_DETECTED'
    | 'HIGH_RISK_OMISSION';
  risk_level: 'LOW' | 'MEDIUM' | 'HIGH';
  jurisdiction_matrix: JurisdictionAssessment[];
  source_findings: JobComplianceFinding[];
  channel_diffs: ChannelDiffReport[];
  missing_facts: string[];
  action_checklist: string[];
  disclaimer: string;
}

export const US_JOB_POSTING_SEO_METADATA = {
  mcpName: 'check_us_job_posting_compliance',
  routePath: '/v1/us-job-posting-compliance',
  creditsPerCall: 12,
  priceUsd: 0.12,
  title: '2026 US Multi-State Job Posting Pay Transparency & Cross-Channel Drift Checker',
  description:
    'Deterministic pre-release compliance and cross-channel diff checker for US state & local pay transparency laws (CA, CO, NY, NYC, WA, IL, MD, MA, MN, NJ, VT, DC, HI, upcoming DE 2027-09-26, plus CT/NV/RI stage triggers). Detects ATS-to-job-board pay/benefits drift, OTE-vs-base mixing, WA fixed-rate exceptions, NY incidental remote nexus, and missing employer facts without falsely labeling postings illegal.',
  tags: [
    'hr-compliance',
    'pay-transparency',
    'us-employment-law',
    'ats-audit',
    'job-board-diff',
    'recruiting-automation',
  ],
  inputExample: {
    as_of_date: '2026-12-20',
    job_title: 'Senior Backend Engineer (Remote US)',
    target_jurisdictions: ['CA', 'CO', 'NY', 'WA', 'DE'],
    is_remote: true,
    employer_headcount_total: 120,
    employer_headcount_by_state: { CA: 35, CO: 4, NY: 18, WA: 12, DE: 2 },
    source_job: {
      pay_min: 180000,
      pay_max: 225000,
      pay_period: 'annual',
      pay_basis: 'base_only',
      has_benefits_summary: true,
      has_application_deadline: true,
      has_job_description: true,
      canonical_url: 'https://careers.example.com/jobs/senior-backend-engineer-4821',
    },
    published_variants: [
      {
        channel: 'greenhouse_api',
        pay_min: null,
        pay_max: null,
        has_benefits_summary: false,
        url: 'https://boards.greenhouse.io/example/jobs/4821',
      },
      {
        channel: 'linkedin',
        pay_min: 180000,
        pay_max: 260000,
        pay_basis: 'ote_combined',
        has_benefits_summary: true,
        url: 'https://www.linkedin.com/jobs/search/',
      },
    ],
  },
} as const;
