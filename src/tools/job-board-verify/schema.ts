import { z } from 'zod';
import { CREDIT_UNIT_USD } from '../../core/credits.js';
import { isValidIsoDate } from '../../core/temporal-rules.js';
import { countryName, US_STATES } from './remote.js';

export const ATS_PROVIDERS = [
  'auto',
  'greenhouse',
  'lever',
  'ashby',
  'smartrecruiters',
  'careers_page',
] as const;

export type AtsProvider = (typeof ATS_PROVIDERS)[number];
const instant = z.string().max(40).datetime({ offset: true }).refine(v => Number.isFinite(Date.parse(v)));
const region = z.string().trim().toUpperCase().refine(v => /^US-[A-Z]{2}$/.test(v)
  ? Object.hasOwn(US_STATES, v.slice(3)) : v !== 'UK' && Boolean(countryName(v)), 'Use an ISO country or US-CA style work area.');

export const OfficialJobRecordSchema = z.strictObject({
  job_id: z.string().trim().min(1).max(120).optional(),
  title: z.string().trim().min(1).max(200),
  location: z.string().trim().max(240).optional(),
  apply_url: z.string().trim().url().max(600).optional(),
  department: z.string().trim().max(120).optional(),
  description_text: z.string().max(24_000).optional(),
  updated_at: z.string().trim().max(40).optional(),
  employer_name: z.string().trim().min(1).max(160).optional(),
  valid_through: z.string().trim().max(40).refine(
    v => isValidIsoDate(v) || (isValidIsoDate(v.slice(0, 10)) && z.string().datetime({ offset: true }).safeParse(v).success),
    'Use a real date or an ISO 8601 timestamp with UTC offset',
  ).optional().describe('Last application date (inclusive) or exact closing instant with UTC offset.'),
});

export const JobBoardVerifyInputBaseSchema = z.strictObject({
  greenhouse: z.strictObject({
    board_json: z.string().min(2).max(120000), detail_json: z.string().min(2).max(60000).optional(),
    captured_at: instant, as_of_at: instant.optional(),
  }).optional().describe('Greenhouse jobs and optional detail. Deadline from exposed metadata, valid_through, application_deadline or same-capture official_page_html JobPosting.'),
  placement: z.strictObject({
    starts_at: instant, ends_at: instant, regions: z.array(region).min(1).max(32),
    budget_cents: z.number().int().positive().max(1e10).optional(),
  }).optional().describe('Greenhouse [start,end) targeting. Equal budget per region and time. Use snapshots or ats_provider=greenhouse with board token and public job ID for live checks.'),
  company_name: z.string().trim().min(1).max(160).optional().describe('Employer. May be omitted for live Greenhouse placement.'),
  claimed_title: z.string().trim().min(1).max(200).optional().describe('Listing title. May be omitted for live Greenhouse placement.'),
  claimed_location: z.string().trim().max(200).optional().describe('Location text shown on the third-party listing.'),
  claimed_remote_scope: z
    .enum(['unknown', 'onsite', 'hybrid', 'remote_country', 'remote_worldwide'])
    .optional()
    .default('unknown')
    .describe('Remote eligibility claimed by the listing/board.'),
  claimed_apply_url: z.string().trim().url().max(600).optional(),
  claimed_job_id: z.string().trim().min(1).max(120).optional()
    .describe('Official posting ID. A different ID cannot be rescued by a similar title.'),
  applicant_country: z.string().trim().toUpperCase().regex(/^[A-Z]{2}$/)
    .refine(code => Boolean(countryName(code)) && code !== 'UK', 'Use a recognized two-letter work country, e.g. GB').optional()
    .describe('Two-letter country of intended work, e.g. US or GB. No name or address.'),
  applicant_us_state: z.string().trim().toUpperCase().refine(v => Object.hasOwn(US_STATES, v), 'Use a valid US state or DC code')
    .optional().describe('Two-letter US work state. Implies US when applicant_country is absent.'),
  as_of_date: z.string().refine(isValidIsoDate, 'Use a real YYYY-MM-DD date').optional()
    .describe('UTC assessment date for offline evidence only. Same-day timestamp deadlines need an exact time.'),
  listing_excerpt: z.string().max(12_000).optional().describe('Optional listing description excerpt from job board.'),
  ats_provider: z
    .enum(ATS_PROVIDERS)
    .optional()
    .default('auto')
    .describe('Official ATS source type for live verification: greenhouse, lever, ashby, smartrecruiters, careers_page, or auto.'),
  ats_board_token: z
    .string()
    .trim()
    .regex(/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,79}$/, 'Invalid ATS board token format')
    .optional()
    .describe('Official public ATS slug/token (e.g., Greenhouse/Lever/Ashby/SmartRecruiters board token).'),
  company_careers_url: z
    .string()
    .trim()
    .url()
    .max(500)
    .optional()
    .describe('Public company careers or official job posting URL (SSRF-guarded; parses JobPosting JSON-LD).'),
  official_jobs_snapshot: z
    .array(OfficialJobRecordSchema)
    .max(100)
    .optional()
    .describe('Optional offline snapshot of official company open roles (runs deterministically with zero network I/O).'),
  previous_board: z.strictObject({
    same_employer_and_scope: z.boolean(),
    complete: z.boolean(),
    jobs: z.array(OfficialJobRecordSchema).max(100),
    reissued: z.array(z.strictObject({
      previous_id: z.string().trim().min(1).max(120), current_id: z.string().trim().min(1).max(120),
    })).max(100).optional().describe('Verified ATS migration or reposting ID pairs only. Do not infer them from titles.'),
  }).optional().describe('Compare two official snapshots by posting ID and report observed changes in location, not hiring counts.'),
  official_page_html: z
    .string()
    .min(20)
    .max(120_000)
    .optional()
    .describe('Optional offline HTML of an official company careers/job page.'),
  official_board_complete: z
    .boolean()
    .optional()
    .default(false)
    .describe('Set true only for a complete official_jobs_snapshot, including a confirmed empty board. A single HTML page never proves absence.'),
  include_live_lookup: z
    .boolean()
    .optional()
    .default(true)
    .describe('Allow live public ATS / careers page fetch when ats_board_token or company_careers_url is supplied.'),
});

export const JobBoardVerifyInputSchema = JobBoardVerifyInputBaseSchema.superRefine((val, ctx) => {
  if (val.previous_board && !val.official_jobs_snapshot) {
    ctx.addIssue({ code: 'custom', path: ['official_jobs_snapshot'], message: 'Board comparisons require a current official snapshot.' });
  }
  const hasOffline = Boolean(val.official_jobs_snapshot || val.official_page_html || val.greenhouse);
  if (val.greenhouse && (!val.ats_board_token || !['auto', 'greenhouse'].includes(val.ats_provider) ||
    val.official_jobs_snapshot || val.as_of_date || val.official_board_complete)) {
    ctx.addIssue({ code: 'custom', path: ['greenhouse'], message: 'Supply ats_board_token and one Greenhouse source. Completeness and assessment time come from that capture.' });
  }
  const livePlacement = val.placement && !hasOffline && val.include_live_lookup && val.ats_provider === 'greenhouse' &&
    val.ats_board_token && /^(?:gh-)?[1-9]\d{0,31}$/i.test(val.claimed_job_id ?? '') &&
    !val.company_careers_url && !val.as_of_date && !val.official_board_complete;
  if (!livePlacement && (!val.company_name || !val.claimed_title))
    ctx.addIssue({ code: 'custom', path: [!val.company_name ? 'company_name' : 'claimed_title'], message: 'Include company and title to cross-check the listing.' });
  if (val.placement && (!val.greenhouse && !livePlacement || !val.claimed_job_id || val.applicant_country || val.applicant_us_state ||
    Date.parse(val.placement.starts_at) >= Date.parse(val.placement.ends_at) ||
    new Set(val.placement.regions).size !== val.placement.regions.length)) {
    ctx.addIssue({ code: 'custom', path: ['placement'], message: 'Specify Greenhouse evidence, posting ID, an ordered interval and distinct regions without an individual applicant.' });
  }
  const hasLive = Boolean(val.include_live_lookup && ((val.ats_provider !== 'careers_page' && val.ats_board_token) || val.company_careers_url));
  if (val.applicant_country && val.applicant_country !== 'US' && val.applicant_us_state) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['applicant_us_state'], message: 'US state conflicts with applicant_country.' });
  }
  if (val.official_jobs_snapshot?.length === 0 && !val.official_board_complete) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['official_jobs_snapshot'], message: 'An empty snapshot requires explicit board completeness.' });
  }
  if (val.as_of_date && !hasOffline && hasLive) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['as_of_date'], message: 'Supply an offline snapshot to replay a date.' });
  }
  if (!hasOffline && !hasLive && !val.listing_excerpt?.trim()) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['official_jobs_snapshot'],
      message:
        'Provide official_jobs_snapshot, official_page_html, ats_board_token, company_careers_url, or listing_excerpt.',
    });
  }
  if (val.ats_provider !== 'auto' && val.ats_provider !== 'careers_page' && !val.ats_board_token && !hasOffline) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['ats_board_token'],
      message: `ats_board_token is required when ats_provider="${val.ats_provider}" and no offline snapshot is provided.`,
    });
  }
});

export type OfficialJobRecord = z.infer<typeof OfficialJobRecordSchema>;
export type JobBoardVerifyInput = z.infer<typeof JobBoardVerifyInputSchema>;

export const JobApplicationDecisionSchema = z.strictObject({
  placement: z.strictObject({
    status: z.enum(['RELEASE', 'RESTRICT', 'BLOCK', 'HOLD']),
    allowed: z.array(z.string()), excluded: z.array(z.string()), unresolved: z.array(z.string()),
    stop_at: z.string().nullable(), recheck_at: z.string().nullable(),
    captured_at: z.string().optional(),
    max_spend_cents: z.number().int().nonnegative().optional(),
    held_cents: z.number().int().nonnegative().optional(),
  }).optional(),
  action: z.enum(['USE_OFFICIAL_LINK', 'VERIFY_ELIGIBILITY', 'VERIFY_ROLE', 'CHECK_SOURCE', 'CHECK_REMOVAL', 'SKIP_EXPIRED', 'SKIP_LOCATION'])
    .describe('Advisory routing only. Confirm the employer controls the board before applying.'),
  match_basis: z.enum(['JOB_ID', 'APPLY_URL', 'TITLE_AND_LOCATION', 'UNIQUE_TITLE', 'AMBIGUOUS', 'NONE']),
  location_fit: z.enum(['WITHIN_LISTED_AREA', 'OUTSIDE_LISTED_AREA', 'UNKNOWN', 'NOT_REQUESTED'])
    .describe('Work geography only. Does not establish visa or scheduling eligibility.'),
  as_of_date: z.string(),
  valid_through: z.string().nullable(),
  reasons: z.array(z.string()),
});

const rowIndex = z.number().int().min(0).max(99);
export const BoardChangesSchema = z.strictObject({
  status: z.enum(['COMPARABLE', 'INCOMPLETE', 'IDENTITY_CONFLICT']),
  added: z.number().int().nonnegative().nullable(),
  removed: z.number().int().nonnegative().nullable(),
  net_postings: z.number().int().nullable(),
  location_changes: z.array(z.strictObject({ job_id: z.string(), from: z.string(), to: z.string() })).max(100),
  location_unknown: z.number().int().nonnegative(),
  omitted_location_changes: z.number().int().positive().max(100).optional(),
  omitted_location_change_indexes: z.array(z.tuple([rowIndex, rowIndex])).max(100).optional()
    .describe('For changes omitted to stay within 12 KiB, zero-based [previous_board.jobs, official_jobs_snapshot] row pairs.'),
});

export interface RemoteBoundaryProfile {
  work_mode:
    | 'ONSITE'
    | 'HYBRID'
    | 'REMOTE_GLOBAL'
    | 'REMOTE_COUNTRY_RESTRICTED'
    | 'REMOTE_STATE_RESTRICTED'
    | 'REMOTE_TIMEZONE_RESTRICTED'
    | 'UNSPECIFIED';
  allowed_countries: string[];
  excluded_countries: string[];
  allowed_us_states: string[];
  excluded_us_states: string[];
  timezone_constraints: string[];
  hybrid_days_per_week: number | null;
  work_authorization_required: boolean;
  evidence_snippets: string[];
}

export interface JobBoardVerifyOutput {
  board_changes?: z.infer<typeof BoardChangesSchema>;
  decision: z.infer<typeof JobApplicationDecisionSchema>;
  meta: {
    rules_version: string;
    latency_ms: number;
    verification_source:
      | 'offline_snapshot'
      | 'offline_html'
      | 'greenhouse_api'
      | 'lever_api'
      | 'ashby_api'
      | 'smartrecruiters_api'
      | 'careers_jsonld'
      | 'listing_only';
    board_complete: boolean;
    official_jobs_scanned: number;
    cache_hit: boolean;
  };
  verdict:
    | 'CONFIRMED_ACTIVE_MATCH'
    | 'ACTIVE_WITH_SCOPE_DRIFT'
    | 'NOT_FOUND_ON_VERIFIED_BOARD'
    | 'UNCONFIRMED_SOURCE';
  listing_status: 'ACTIVE_CONFIRMED' | 'NOT_PRESENT_ON_VERIFIED_BOARD' | 'UNCONFIRMED';
  next_action: string;
  matched_official_job: {
    job_id: string | null;
    title: string;
    location: string | null;
    canonical_apply_url: string | null;
    match_score: number;
    updated_at: string | null;
  } | null;
  remote_boundaries: RemoteBoundaryProfile;
  drift_flags: string[];
  closest_open_roles: Array<{
    title: string;
    location: string | null;
    apply_url: string | null;
    match_score: number;
  }>;
}

export const JOB_BOARD_VERIFY_SEO_METADATA = {
  slug: 'job-board-verify',
  routePath: '/v1/job-board-verify',
  mcpName: 'verify_job_board_listing',
  title: 'Job Listing Official ATS & Remote Geo-Limit Verifier',
  creditsPerCall: 6,
  priceUsd: Number((6 * CREDIT_UNIT_USD).toFixed(2)),
  description:
    'Check a job against Greenhouse, Lever, Ashby, SmartRecruiters, JobPosting JSON-LD or an official snapshot. Resolve posting IDs, competing titles and deadlines. Compare applicant work country or US state with official remote, hybrid, authorization and timezone limits. Returns decision.action, match basis, geographic fit and a public application link when available. Verify employer ownership of the supplied board separately. Partial sources cannot prove absence.',
  tags: [
    'job-verification',
    'ghost-jobs',
    'job-scam-check',
    'ats',
    'greenhouse',
    'lever',
    'ashby',
    'smartrecruiters',
    'careers-page',
    'remote-work',
    'remote-eligibility',
    'recruiting',
  ],
  inputExample: {
    as_of_date: '2026-12-19',
    company_name: 'Northstar Data Systems',
    claimed_title: 'Senior Backend Engineer',
    claimed_job_id: 'gh-78412',
    applicant_us_state: 'CO',
    claimed_location: 'Remote (Worldwide)',
    claimed_remote_scope: 'remote_worldwide',
    official_board_complete: true,
    official_jobs_snapshot: [
      {
        job_id: 'gh-78412',
        title: 'Senior Backend Engineer',
        location: 'Remote - US Only (CA, WA, NY)',
        apply_url: 'https://boards.greenhouse.io/northstardata/jobs/78412',
        description_text:
          'This role is remote within the United States only (eligible states: CA, WA, NY; excluding CO). Candidates must hold active US work authorization and overlap EST/PST core hours.',
        updated_at: '2026-12-15',
      },
      {
        job_id: 'gh-78490',
        title: 'Product Designer',
        location: 'Hybrid - Austin, TX (3 days/week)',
        apply_url: 'https://boards.greenhouse.io/northstardata/jobs/78490',
        updated_at: '2026-12-12',
      },
    ],
  },
} as const;
