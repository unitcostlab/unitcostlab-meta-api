import { z } from 'zod';
import { currencyScale, supportedCurrencies } from '../../core/currency.js';
import { ReleaseDecisionSchema, ReleaseFindingSchema, type ReleaseGate } from '../../core/release-gate.js';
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

// The per-currency cap below is 1 billion minor units (10m USD, 1bn JPY/KRW).
const amount = z.number().finite().nonnegative().max(1_000_000_000);
const cents = z.number().int().nonnegative().max(1_000_000_000);
const currency = z.string().trim().toUpperCase().regex(/^[A-Z]{3}$/)
  .refine(code => supportedCurrencies.has(code), 'Use a supported ISO 4217 currency');

const CompensationSchema = z.object({
  pay_min: amount.nullish().describe('Lower bound in major currency units, capped at 1 billion minor units (10m USD). Explicit null means observed absent.'),
  pay_max: amount.nullish().describe('Published upper bound. Use two nulls for verified absence, not an empty API response.'),
  is_fixed_pay: z.boolean().default(false).describe('A single fixed amount, not a missing endpoint.'),
  pay_period: z.enum(PAY_PERIODS).optional().describe('Use the displayed unit. Numeric source amounts default to annual.'),
  currency: currency.optional().describe('ISO 4217 currency. Numeric source amounts default to USD. No FX conversion.'),
  pay_basis: z.enum(PAY_BASES).optional().describe('Separate base salary from total on-target earnings.'),
  pay_text: z.string().trim().min(1).max(400).optional()
    .describe('One displayed salary fragment, e.g. "$130k–$160k/year", "$24.50/hour fixed" or "up to $90k". No job descriptions or PII.'),
  pay_input_ranges: z.array(z.object({
    min_cents: cents.nullable(), max_cents: cents.nullable(), currency_type: currency,
    title: z.string().trim().max(250).nullish(),
  }).passthrough()).max(30).optional().describe('Greenhouse pay_input_ranges for one location. Cents, not dollars. Empty feeds alone do not prove a public omission.'),
  ashby_components: z.array(z.object({
    compensationType: z.string().trim().min(1).max(60),
    interval: z.string().trim().max(40).nullish(),
    currencyCode: currency.nullish(),
    minValue: amount.nullish(),
    maxValue: amount.nullish(),
  }).passthrough()).max(30).optional().describe('Ashby compensation.compensationTiers[i].components for ONE market. Only Salary is base pay.'),
  commission_disclosed: z.boolean().optional().describe('The advertisement explicitly states commission-based pay.'),
  is_space_limited_ad: z.boolean().default(false),
  has_pay_link: z.boolean().default(false),
  links_verified_for_role: z.boolean().optional().describe('Caller verified the linked disclosures are public, free, complete and specific to this job in one click.'),
  has_benefits_summary: z.boolean().optional().describe('General description of benefits and other compensation, or an explicit statement that none are offered.'),
  has_benefits_link: z.boolean().optional(),
  has_application_deadline: z.boolean().optional(),
  has_job_description: z.boolean().optional(),
}).strict();

export const SourceJobPostingSchema = CompensationSchema.extend({
  has_benefits_link: z.boolean().default(false),
  canonical_url: z.string().trim().max(500).optional().describe('For local path checks only. Never fetched.'),
});

export const PublishedVariantSchema = CompensationSchema.extend({
  channel: z.string().trim().min(2).max(60),
  is_authorized_by_employer: z.boolean().default(true),
  url: z.string().trim().max(500).optional().describe('Observed job URL. Only the path is checked, no network request.'),
});

export const UsJobPostingComplianceInputBaseSchema = z.object({
  as_of_date: IsoDateOptionalSchema,
  job_title: z.string().trim().min(2).max(200),
  target_jurisdictions: z.array(JurisdictionCodeSchema).min(1).max(25)
    .describe('Work locations, not ad audiences. NYC and NJ_JERSEY_CITY include the parent state. US_ALL screens tracked states only.'),
  is_remote: z.boolean().default(false),
  remote_eligible_states: z.array(JurisdictionCodeSchema).max(55).optional()
    .describe('Additional eligible work locations. ALL or US_ALL expands to tracked states, not every municipality.'),
  employer_headcount_total: z.number().int().min(1).max(10_000_000).optional(),
  employer_headcount_by_state: z.record(JurisdictionCodeSchema, z.number().int().min(0).max(10_000_000)).optional()
    .describe('Local counts use distinct city keys, e.g. NYC. MA uses prior calendar year average payroll headcount at a MA primary worksite.'),
  reports_to_office_state: JurisdictionCodeSchema.nullish().describe('Actual reporting worksite/supervisor state. Null confirms no US reporting nexus.'),
  recruiting_context: z.enum(['direct_hire', 'employment_agency', 'temp_client_assignment']).default('direct_hire')
    .describe('NY/NYC: a temporary assignment with a client differs from hiring staff for the agency itself.'),
  nyc_domestic_worker: z.boolean().optional().describe('NYC employer has at least one domestic worker in the city.'),
  ny_presence_is_incidental_only: z.boolean().default(false),
  ny_job_description_exists: z.boolean().optional().describe('Whether a job description exists independently of whether the ad included it.'),
  wa_does_business: z.boolean().optional().describe('Employer engages in business in WA. Zero local employees alone does not settle this.'),
  ma_prior_year_average: z.number().finite().min(0).max(10_000_000).optional()
    .describe('Average prior-year MA primary-workplace headcount across all pay periods, without rounding. Overrides the MA dictionary value.'),
  nj_weeks_with_10_employees: z.number().int().min(0).max(53).optional().describe('Calendar weeks the employer met the 10-employee threshold for NJ coverage.'),
  nj_employer_nexus: z.boolean().optional().describe('Employer does business, employs people, or takes qualifying applications within NJ.'),
  nj_staffing_context: z.enum(['ordinary', 'registered_future_pool', 'specific_temp_opening']).default('ordinary')
    .describe('NJ staffing exception: a registered temp/consulting firm advertising future opportunities only, or recruiting a specific temporary vacancy.'),
  nj_direct_package_disclosed: z.boolean().optional().describe('NJ staffing firm provided pay, benefits and other compensation directly at interview or hire.'),
  jersey_city_principal_place: z.boolean().optional().describe('The employer has its principal place of business in Jersey City.'),
  dc_or_federal_government: z.boolean().optional().describe('DC coverage excludes the District and federal governments as employers.'),
  hi_public_collective_bargaining: z.boolean().optional().describe('HI public employment with compensation determined by collective bargaining.'),
  vt_predominant_remote_work: z.boolean().optional().describe('Remote position predominantly serves an office or worksite physically in Vermont.'),
  de_remote_qualifies: z.boolean().optional().describe('Noninternational remote job offered by a Delaware-based employer under §709C(h).'),
  is_internal_promotion: z.boolean().default(false).describe('Internal-only promotion or transfer. Excludes externally published jobs.'),
  internal_application_submitted: z.boolean().optional().describe('NV: employee applied for the internal transfer or promotion.'),
  is_authorized_posting: z.boolean().default(true),
  hiring_stage: z.enum(['posting', 'before_first_interview', 'interview_completed', 'offer', 'hired']).default('posting')
    .describe('Measure disclosure obligations at this recruiting milestone. Never include candidate details.'),
  wage_range_requested: z.boolean().optional().describe('The applicant or employee requested the wage range.'),
  wage_range_disclosed: z.boolean().optional().describe('Wage range or rate was provided directly by the relevant statutory trigger.'),
  healthcare_disclosed_before_interview: z.boolean().optional().describe('DC: existence of healthcare benefits disclosed before first interview.'),
  external_posting_date: IsoDateOptionalSchema.describe('IL: first external publication date, YYYY-MM-DD. Used for the 14-calendar-day clock.'),
  internal_notice_date: IsoDateOptionalSchema.describe('IL: date the opportunity was communicated to employees.'),
  include_source_links: z.boolean().default(false).describe('Expand each tracked jurisdiction with an official source URL.'),
  source_job: SourceJobPostingSchema,
  published_variants: z.array(PublishedVariantSchema).max(20).default([]),
}).strict();

export const UsJobPostingComplianceInputSchema = UsJobPostingComplianceInputBaseSchema.superRefine((val, ctx) => {
  function issue(path: (string | number)[], message: string) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path, message });
  }
  const scales = new Map<string, number>([['USD', 100]]);
  function checkAmount(value: number | null | undefined, code: string, path: (string | number)[]) {
    if (value == null || !supportedCurrencies.has(code)) return;
    let scale = scales.get(code);
    if (!scale) {
      scale = currencyScale(code);
      scales.set(code, scale);
    }
    if (value > 1_000_000_000 / scale) issue(path, 'Amount exceeds 1 billion minor units');
    else if (Math.round(value * scale) / scale !== value) issue(path, `Use whole ${code} minor units`);
  }
  const sourceCurrency = val.source_job.currency ?? val.source_job.ashby_components?.find(c => c.compensationType === 'Salary')?.currencyCode
    ?? val.source_job.pay_input_ranges?.[0]?.currency_type ?? 'USD';
  function checkPay(pay: z.infer<typeof CompensationSchema>, path: (string | number)[]) {
    checkAmount(pay.pay_min, pay.currency ?? sourceCurrency, [...path, 'pay_min']);
    checkAmount(pay.pay_max, pay.currency ?? sourceCurrency, [...path, 'pay_max']);
    if (pay.pay_min != null && pay.pay_max != null) {
      if (pay.pay_min > pay.pay_max) issue([...path, 'pay_min'], 'pay_min must be <= pay_max');
      if (pay.is_fixed_pay && pay.pay_min !== pay.pay_max) issue([...path, 'is_fixed_pay'], 'A fixed rate cannot have two different endpoints');
    }
    pay.pay_input_ranges?.forEach(({ min_cents, max_cents }, index) => {
      if (min_cents != null && max_cents != null && min_cents > max_cents)
        issue([...path, 'pay_input_ranges', index, 'min_cents'], 'min_cents must be <= max_cents');
    });
    pay.ashby_components?.forEach(({ compensationType, currencyCode, minValue, maxValue }, index) => {
      if (compensationType !== 'Salary') return;
      checkAmount(minValue, currencyCode ?? 'USD', [...path, 'ashby_components', index, 'minValue']);
      checkAmount(maxValue, currencyCode ?? 'USD', [...path, 'ashby_components', index, 'maxValue']);
      if (minValue != null && maxValue != null && minValue > maxValue)
        issue([...path, 'ashby_components', index, 'minValue'], 'minValue must be <= maxValue');
    });
  }
  checkPay(val.source_job, ['source_job']);
  val.published_variants.forEach((variant, i) => checkPay(variant, ['published_variants', i]));
  const counts = Object.entries(val.employer_headcount_by_state ?? {});
  if (counts.length > 60) issue(['employer_headcount_by_state'], 'At most 60 state or local counts');
  for (const [code, count] of counts) {
    // MA is a historical payroll average. City worker counts may include contractors.
    if (code.length === 2 && code !== 'MA' && val.employer_headcount_total != null && count > val.employer_headcount_total)
      issue(['employer_headcount_by_state', code], 'State headcount exceeds employer_headcount_total');
  }
  if (val.is_internal_promotion && val.external_posting_date)
    issue(['external_posting_date'], 'An internal-only posting cannot also be external');
  if (val.internal_notice_date && !val.external_posting_date)
    issue(['external_posting_date'], 'An external publication date is needed to check the notice window');
  for (const key of ['external_posting_date', 'internal_notice_date'] as const) {
    if (val.as_of_date && val[key] && val[key] > val.as_of_date) issue([key], 'Event cannot be later than as_of_date');
  }
});

export type UsJobPostingComplianceInput = z.infer<typeof UsJobPostingComplianceInputSchema>;
export type PublishedVariantInput = z.infer<typeof PublishedVariantSchema>;

export interface JurisdictionAssessment {
  code: string;
  name: string;
  citation: string | null;
  source_url?: string;
  temporal_status: 'ACTIVE' | 'UPCOMING' | 'EXPIRED' | 'NO_STATUTORY_POSTING_MANDATE' | 'UNTRACKED';
  effective_from: string | null;
  days_until_effective: number | null;
  coverage_status:
    | 'COVERED'
    | 'BELOW_THRESHOLD'
    | 'THRESHOLD_UNVERIFIED'
    | 'STAGE_TRIGGER_ONLY'
    | 'INCIDENTAL_NEXUS_REVIEW'
    | 'UPCOMING_NOT_YET_IN_FORCE'
    | 'NO_POSTING_MANDATE'
    | 'OUT_OF_SCOPE'
    | 'NEXUS_UNVERIFIED'
    | 'UNTRACKED';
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
  path?: string;
}

export interface NormalizedPay {
  from: 'pay_text' | 'pay_input_ranges' | 'ashby_components' | 'numeric';
  pay_min: number | null;
  pay_max: number | null;
  currency: string;
  pay_period: PayPeriod;
  pay_basis: PayBasis;
}

export interface ChannelDiffReport {
  channel: string;
  input_index?: number;
  status: 'ALIGNED' | 'DRIFT_DETECTED' | 'COMPLIANCE_GAP' | 'UNAUTHORIZED_REPOST_NOTE' | 'REVIEW_REQUIRED';
  normalized_pay?: NormalizedPay;
  drifts: JobComplianceFinding[];
  suggested_pay?: Omit<NormalizedPay, 'from'>;
}

export interface CompactPostingIndex {
  details_folded: true;
  totals: {
    jurisdictions: number; channels: number; source_findings: number; channel_findings: number; missing_facts: number;
    high: number; medium: number; info: number;
  };
  coverage: Record<string, string[]>;
  untracked_input_indices?: { target_jurisdictions: number[]; remote_eligible_states: number[] };
  channels: Record<string, number[]>;
  channel_reason_indices: number[][];
}

export interface UsJobPostingComplianceOutput {
  meta: {
    schema_version: '1.0';
    rules_version: string;
    as_of_date: string;
    latency_ms: number;
  };
  release_gate: ReleaseGate;
  compact?: CompactPostingIndex;
  normalized_source_pay?: NormalizedPay;
  il_notice?: { due_date: string; status: 'PENDING' | 'ON_TIME' | 'LATE' | 'VERIFY_OVERDUE' };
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

const payResult = z.object({
  pay_min: z.number().nullable(), pay_max: z.number().nullable(), currency: z.string(),
  pay_period: z.enum(PAY_PERIODS), pay_basis: z.enum(PAY_BASES),
}).passthrough();
const postingFinding = ReleaseFindingSchema.extend({
  path: z.string().optional().describe('JSON Pointer into the original request.'),
  jurisdictions: z.array(z.string()).optional(),
});
const indices = z.array(z.number().int().nonnegative());

export const JobPostingDecisionSchema = ReleaseDecisionSchema.extend({
  verdict: z.enum(['COMPLIANT_ON_SUPPLIED_FACTS', 'NEEDS_FACTS_VERIFICATION', 'DRIFT_OR_GAP_DETECTED', 'HIGH_RISK_OMISSION']),
  normalized_source_pay: payResult.optional(),
  jurisdiction_matrix: z.array(z.object({
    code: z.string(), temporal_status: z.string(), coverage_status: z.string(),
    citation: z.string().nullable().optional(), source_url: z.string().optional(),
  }).passthrough()),
  source_findings: z.array(postingFinding),
  channel_diffs: z.array(z.object({
    channel: z.string(), input_index: z.number().int().nonnegative().optional(),
    status: z.enum(['ALIGNED', 'DRIFT_DETECTED', 'COMPLIANCE_GAP', 'UNAUTHORIZED_REPOST_NOTE', 'REVIEW_REQUIRED']),
    drifts: z.array(postingFinding), normalized_pay: payResult.optional(),
    suggested_pay: payResult.optional().describe('Verify against the original pay band before correcting this channel.'),
  }).passthrough()),
  missing_facts: z.array(z.string()),
  action_checklist: z.array(z.string()),
  compact: z.object({
    details_folded: z.literal(true), totals: z.record(z.number().int().nonnegative()),
    coverage: z.record(z.array(z.string())), channels: z.record(indices),
    channel_reason_indices: z.array(indices).describe('For input channel i, look up these indices in release_gate.reason_codes.'),
  }).passthrough().optional(),
});

export const US_JOB_POSTING_SEO_METADATA = {
  mcpName: 'check_us_job_posting_compliance',
  routePath: '/v1/us-job-posting-compliance',
  creditsPerCall: 12,
  priceUsd: 0.12,
  title: 'US Pay Transparency & ATS-to-Job-Board Salary Compliance Gate',
  description:
    'Audit US job postings against 18 state/local pay-transparency laws (CA, CO, NY, WA, IL, MA, MD, NJ, MN, VT, DE eff. 2027-09-26, CT/NV/RI stages) and detect salary-range drift between your ATS and syndicated boards. Use when employers or HR/ATS agents validate Greenhouse pay_input_ranges, Ashby salary components, benefits/deadline disclosures, or board copy before publishing. Returns BLOCK/REVIEW/PASS release gate, exact field paths, and statutory citations. To verify whether a third-party job listing is live on a company’s official ATS or hides remote geo limits, use verify_job_board_listing. No URL fetching or legal certification.',
  tags: [
    'hr-compliance',
    'pay-transparency',
    'salary-transparency',
    'us-employment-law',
    'ats-audit',
    'greenhouse-api',
    'ashby',
    'job-board-diff',
    'remote-hiring-compliance',
    'recruiting-automation',
  ],
  inputExample: {
    as_of_date: '2026-12-20',
    job_title: 'Senior Backend Engineer (Remote US)',
    target_jurisdictions: ['CA', 'CO', 'NY', 'WA', 'DE'],
    is_remote: true,
    remote_eligible_states: ['CA', 'CO', 'NY', 'WA', 'DE'],
    reports_to_office_state: 'CA',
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
        has_application_deadline: true,
        has_job_description: true,
        url: 'https://boards.greenhouse.io/example/jobs/4821',
      },
      {
        channel: 'linkedin',
        pay_min: 180000,
        pay_max: 260000,
        pay_basis: 'ote_combined',
        has_benefits_summary: true,
        has_application_deadline: true,
        has_job_description: true,
        url: 'https://www.linkedin.com/jobs/search/',
      },
    ],
  },
} as const;
