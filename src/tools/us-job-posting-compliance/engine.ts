import { evaluateTemporalRule, resolveAsOfDate } from '../../core/temporal-rules.js';
import type {
  ChannelDiffReport,
  JobComplianceFinding,
  JurisdictionAssessment,
  PublishedVariantInput,
  UsJobPostingComplianceInput,
  UsJobPostingComplianceOutput,
} from './schema.js';

export interface PayTransparencyJurisdictionRule {
  code: string;
  name: string;
  level: 'state' | 'local';
  parent_state?: string;
  effective_from: string;
  effective_until: string | null;
  superseded_by: string | null;
  citation: string;
  trigger_stage: 'job_posting' | 'on_request_or_offer' | 'after_interview' | 'on_request';
  threshold_type: 'total_employees' | 'in_state_employees';
  min_employees: number;
  min_in_state: number;
  posting_requires_pay_range: boolean;
  posting_requires_benefits: boolean;
  posting_requires_deadline: boolean;
  requires_job_description: boolean;
  requires_promo_internal_notice: boolean;
  pre_interview_healthcare_notice: boolean;
  fixed_rate_allowed: boolean;
  allows_link_for_space_limited_ads: boolean;
  excludes_unauthorized_third_party_scraping: boolean;
  remote_nexus: string;
  notes: string;
}

export interface UsPayTransparencyRules {
  version: string;
  effective_as_of: string;
  source_note: string;
  jurisdictions: PayTransparencyJurisdictionRule[];
}

const GENERIC_JOB_SEARCH_URL_RE = /(?:\/jobs\/search\/?|\/careers\/?$|\/search\/?\?|\/open-roles\/?$)/i;

function hasNumericPay(min: number | null | undefined, max: number | null | undefined): boolean {
  return (min !== undefined && min !== null) || (max !== undefined && max !== null);
}

function isOpenEndedRange(
  min: number | null | undefined,
  max: number | null | undefined,
  isFixedPay: boolean,
): boolean {
  if (isFixedPay) return false;
  const hasMin = min !== undefined && min !== null;
  const hasMax = max !== undefined && max !== null;
  return hasMin !== hasMax;
}

function isSingleFixedFigure(
  min: number | null | undefined,
  max: number | null | undefined,
  isFixedPay: boolean,
): boolean {
  const hasMin = min !== undefined && min !== null;
  const hasMax = max !== undefined && max !== null;
  if (hasMin && hasMax && min === max) return true;
  if (isFixedPay && (hasMin || hasMax)) return true;
  return false;
}

function evaluateVariantDiff(
  input: UsJobPostingComplianceInput,
  variant: PublishedVariantInput,
  activePostingRules: PayTransparencyJurisdictionRule[],
): ChannelDiffReport {
  const drifts: ChannelDiffReport['drifts'] = [];

  if (!variant.is_authorized_by_employer) {
    const excludedCodes = activePostingRules
      .filter((r) => r.excludes_unauthorized_third_party_scraping)
      .map((r) => r.code);
    drifts.push({
      code: 'UNAUTHORIZED_THIRD_PARTY_REPOST',
      severity: 'INFO',
      message:
        excludedCodes.length > 0
          ? `Unauthorized third-party scrape/repost on ${variant.channel}; statutes in ${excludedCodes.join(', ')} expressly limit employer liability for unauthorized reposts. Keep evidence of non-authorization.`
          : `Variant on ${variant.channel} is flagged unauthorized; verify takedown/feed governance before attributing statutory liability.`,
    });
    return {
      channel: variant.channel,
      status: 'UNAUTHORIZED_REPOST_NOTE',
      drifts,
    };
  }

  const src = input.source_job;
  const srcHasPay = hasNumericPay(src.pay_min, src.pay_max);
  const varHasPay = hasNumericPay(variant.pay_min, variant.pay_max);
  const anyRequiresPay = activePostingRules.some((r) => r.posting_requires_pay_range);
  const anyRequiresBenefits = activePostingRules.some((r) => r.posting_requires_benefits);
  const anyRequiresDeadline = activePostingRules.some((r) => r.posting_requires_deadline);
  const anyRequiresJobDesc = activePostingRules.some((r) => r.requires_job_description);
  const linkBlockedCodes = activePostingRules
    .filter((r) => r.posting_requires_pay_range && !r.allows_link_for_space_limited_ads)
    .map((r) => r.code);

  if (!varHasPay && anyRequiresPay) {
    if (variant.is_space_limited_ad && variant.has_pay_link && linkBlockedCodes.length === 0) {
      drifts.push({
        code: 'SPACE_LIMITED_LINK_USED',
        severity: 'INFO',
        message: `${variant.channel} uses a space-limited pay link; permitted under covered link-friendly jurisdictions.`,
      });
    } else if (variant.is_space_limited_ad && variant.has_pay_link && linkBlockedCodes.length > 0) {
      drifts.push({
        code: 'PAY_LINK_INSUFFICIENT_IN_STRICT_STATES',
        severity: 'HIGH',
        message: `${variant.channel} replaces inline pay range with a link; ${linkBlockedCodes.join(', ')} require the pay scale directly in the posting itself.`,
      });
    } else if (srcHasPay) {
      drifts.push({
        code: 'CHANNEL_PAY_DROPPED',
        severity: 'HIGH',
        message: `${variant.channel} dropped the pay range present in source_job (${src.currency} ${src.pay_min ?? '?'}–${src.pay_max ?? '?'}). Check ATS syndication/API field mapping.`,
      });
    } else {
      drifts.push({
        code: 'CHANNEL_PAY_MISSING',
        severity: 'HIGH',
        message: `${variant.channel} omits pay range required by active covered jurisdictions.`,
      });
    }
  } else if (srcHasPay && varHasPay) {
    const minDiff = (src.pay_min ?? null) !== (variant.pay_min ?? null);
    const maxDiff = (src.pay_max ?? null) !== (variant.pay_max ?? null);
    if (minDiff || maxDiff) {
      drifts.push({
        code: 'CHANNEL_PAY_VALUE_DRIFT',
        severity: 'HIGH',
        message: `${variant.channel} pay (${variant.pay_min ?? '?'}–${variant.pay_max ?? '?'}) diverges from source_job (${src.pay_min ?? '?'}–${src.pay_max ?? '?'}).`,
      });
    }
  }

  if (variant.pay_period && variant.pay_period !== src.pay_period) {
    drifts.push({
      code: 'CHANNEL_PAY_PERIOD_DRIFT',
      severity: 'MEDIUM',
      message: `${variant.channel} pay_period (${variant.pay_period}) differs from source_job (${src.pay_period}).`,
    });
  }

  const effectiveBasis = variant.pay_basis ?? src.pay_basis;
  if (varHasPay && effectiveBasis === 'ote_combined' && anyRequiresPay) {
    drifts.push({
      code: 'CHANNEL_OTE_MIXED_WITHOUT_BASE',
      severity: 'HIGH',
      message: `${variant.channel} displays OTE/total compensation without isolating base salary or hourly wage, creating compliance risk in CA/CO/NY/NYC/WA.`,
    });
  }

  if (isOpenEndedRange(variant.pay_min, variant.pay_max, variant.is_fixed_pay) && anyRequiresPay) {
    drifts.push({
      code: 'CHANNEL_OPEN_ENDED_RANGE',
      severity: 'HIGH',
      message: `${variant.channel} publishes an open-ended pay range (missing min or max). State statutes require both endpoints unless offering a single fixed rate.`,
    });
  }

  if (anyRequiresBenefits) {
    const varHasBenefits =
      variant.has_benefits_summary ??
      (variant.has_benefits_link ? true : undefined);
    if (varHasBenefits === false) {
      drifts.push({
        code: src.has_benefits_summary ? 'CHANNEL_BENEFITS_DROPPED' : 'CHANNEL_BENEFITS_MISSING',
        severity: 'HIGH',
        message: `${variant.channel} omits general benefits/other-compensation disclosure required in covered jurisdictions (e.g. CO/WA/IL/MD/MN/NJ).`,
      });
    }
  }

  if (anyRequiresDeadline && variant.has_application_deadline === false) {
    drifts.push({
      code: 'CHANNEL_DEADLINE_MISSING',
      severity: 'MEDIUM',
      message: `${variant.channel} omits application deadline required by Colorado SB 23-105.`,
    });
  }

  if (anyRequiresJobDesc && variant.has_job_description === false) {
    drifts.push({
      code: 'CHANNEL_JOB_DESCRIPTION_MISSING',
      severity: 'MEDIUM',
      message: `${variant.channel} omits job description required when available under NYLL § 194-b.`,
    });
  }

  if (variant.url && GENERIC_JOB_SEARCH_URL_RE.test(variant.url)) {
    drifts.push({
      code: 'CHANNEL_GENERIC_OR_REDIRECTED_URL',
      severity: 'MEDIUM',
      message: `${variant.channel} URL (${variant.url}) resolves to a generic careers/search page rather than the specific job posting.`,
    });
  }

  const hasHigh = drifts.some((d) => d.severity === 'HIGH');
  const hasMedium = drifts.some((d) => d.severity === 'MEDIUM');
  const status: ChannelDiffReport['status'] = hasHigh
    ? 'COMPLIANCE_GAP'
    : hasMedium
      ? 'DRIFT_DETECTED'
      : 'ALIGNED';

  return {
    channel: variant.channel,
    status,
    drifts,
  };
}

export function evaluateUsJobPostingCompliance(
  input: UsJobPostingComplianceInput,
  rules: UsPayTransparencyRules,
): Omit<UsJobPostingComplianceOutput, 'meta' | 'disclaimer'> & { as_of_date: string } {
  const asOfDate = resolveAsOfDate(input.as_of_date);
  const ruleMap = new Map<string, PayTransparencyJurisdictionRule>(
    rules.jurisdictions.map((r) => [r.code, r]),
  );

  // Merge explicitly targeted jurisdictions + reporting office state (NY/IL reporting nexus!)
  const requestedCodes = new Set<string>(input.target_jurisdictions);
  if (input.reports_to_office_state) {
    requestedCodes.add(input.reports_to_office_state);
  }
  if (input.remote_eligible_states) {
    for (const st of input.remote_eligible_states) {
      if (st === 'US_ALL' || st === 'ALL') {
        for (const r of rules.jurisdictions) {
          if (r.level === 'state') requestedCodes.add(r.code);
        }
      } else {
        requestedCodes.add(st);
      }
    }
  }

  const missingFacts = new Set<string>();
  const jurisdictionMatrix: JurisdictionAssessment[] = [];
  const activeCoveredPostingRules: PayTransparencyJurisdictionRule[] = [];
  const activeUnverifiedPostingRules: PayTransparencyJurisdictionRule[] = [];

  if (input.employer_headcount_total === undefined) {
    missingFacts.add(
      'employer_headcount_total: Required to determine statutory coverage thresholds (ranges from 1 in CO/MD/DC to 50 in HI).',
    );
  }
  if (input.is_remote && !input.reports_to_office_state) {
    missingFacts.add(
      'reports_to_office_state: Required for remote roles to check NY (NYLL § 194-b) and IL (HB 3129) supervisor/office reporting nexus.',
    );
  }

  for (const code of requestedCodes) {
    const rule = ruleMap.get(code);
    if (!rule) {
      jurisdictionMatrix.push({
        code,
        name: code,
        citation: null,
        temporal_status: 'NO_STATUTORY_POSTING_MANDATE',
        effective_from: null,
        days_until_effective: null,
        coverage_status: 'NO_POSTING_MANDATE',
        required_in_posting: {
          pay_range: false,
          benefits: false,
          deadline: false,
          job_description: false,
          internal_promo_notice: false,
          pre_interview_healthcare: false,
        },
        notes: 'No statewide public job-posting pay range mandate tracked in current 2026 rulebook; verify municipal ordinances if applicable.',
      });
      continue;
    }

    const temporal = evaluateTemporalRule(rule, asOfDate);
    if (temporal.status === 'UPCOMING') {
      jurisdictionMatrix.push({
        code: rule.code,
        name: rule.name,
        citation: rule.citation,
        temporal_status: 'UPCOMING',
        effective_from: rule.effective_from,
        days_until_effective: temporal.days_until_effective,
        coverage_status: 'UPCOMING_NOT_YET_IN_FORCE',
        required_in_posting: {
          pay_range: false,
          benefits: false,
          deadline: false,
          job_description: false,
          internal_promo_notice: false,
          pre_interview_healthcare: false,
        },
        notes: `Not yet in force as of ${asOfDate}; takes effect on ${rule.effective_from} (${temporal.days_until_effective} days away). ${rule.notes}`,
      });
      continue;
    }

    if (rule.trigger_stage !== 'job_posting') {
      jurisdictionMatrix.push({
        code: rule.code,
        name: rule.name,
        citation: rule.citation,
        temporal_status: 'ACTIVE',
        effective_from: rule.effective_from,
        days_until_effective: null,
        coverage_status: 'STAGE_TRIGGER_ONLY',
        required_in_posting: {
          pay_range: false,
          benefits: false,
          deadline: false,
          job_description: false,
          internal_promo_notice: false,
          pre_interview_healthcare: false,
        },
        notes: `Stage-triggered (${rule.trigger_stage}) rather than public posting mandate. ${rule.notes}`,
      });
      continue;
    }

    // NY incidental remote nexus nuance
    if (
      rule.code === 'NY' &&
      input.is_remote &&
      input.ny_presence_is_incidental_only &&
      input.reports_to_office_state !== 'NY'
    ) {
      jurisdictionMatrix.push({
        code: rule.code,
        name: rule.name,
        citation: rule.citation,
        temporal_status: 'ACTIVE',
        effective_from: rule.effective_from,
        days_until_effective: null,
        coverage_status: 'INCIDENTAL_NEXUS_REVIEW',
        required_in_posting: {
          pay_range: false,
          benefits: false,
          deadline: false,
          job_description: false,
          internal_promo_notice: false,
          pre_interview_healthcare: false,
        },
        notes:
          'Incidental/occasional NY presence alone does not automatically trigger NYLL § 194-b unless the role is physically performed in NY or reports to a NY supervisor/office/work site. Verify actual reporting chain.',
      });
      missingFacts.add(
        'NY nexus confirmation: Confirm whether the remote role reports to a NY supervisor/office or only has incidental NY presence.',
      );
      continue;
    }

    // Evaluate employee threshold deterministically
    const stateCountKey = rule.code;
    const parentStateCount = rule.parent_state ? input.employer_headcount_by_state?.[rule.parent_state] : undefined;
    const inStateCount =
      input.employer_headcount_by_state?.[stateCountKey] ??
      (rule.level === 'state' ? undefined : parentStateCount);

    let coverageStatus: JurisdictionAssessment['coverage_status'] = 'THRESHOLD_UNVERIFIED';
    if (rule.threshold_type === 'in_state_employees') {
      if (inStateCount !== undefined) {
        coverageStatus = inStateCount >= rule.min_in_state ? 'COVERED' : 'BELOW_THRESHOLD';
      } else if (input.employer_headcount_total !== undefined && input.employer_headcount_total < rule.min_in_state) {
        coverageStatus = 'BELOW_THRESHOLD';
      } else {
        missingFacts.add(
          `employer_headcount_by_state.${rule.code}: Required to check ${rule.name} in-state threshold (>=${rule.min_in_state} employees in ${rule.code}).`,
        );
      }
    } else {
      const totalOk =
        input.employer_headcount_total !== undefined
          ? input.employer_headcount_total >= rule.min_employees
          : null;
      const inStateOk =
        rule.min_in_state === 0
          ? true
          : inStateCount !== undefined
            ? inStateCount >= rule.min_in_state
            : null;

      if (totalOk === false || inStateOk === false) {
        coverageStatus = 'BELOW_THRESHOLD';
      } else if (totalOk === true && inStateOk === true) {
        coverageStatus = 'COVERED';
      } else {
        coverageStatus = 'THRESHOLD_UNVERIFIED';
        if (rule.min_in_state > 0 && inStateCount === undefined) {
          missingFacts.add(
            `employer_headcount_by_state.${rule.code}: Required to verify whether employer has >=${rule.min_in_state} employee(s) in ${rule.code}.`,
          );
        }
      }
    }

    const isApplicable = coverageStatus === 'COVERED' || coverageStatus === 'THRESHOLD_UNVERIFIED';
    if (coverageStatus === 'COVERED') activeCoveredPostingRules.push(rule);
    if (coverageStatus === 'THRESHOLD_UNVERIFIED') activeUnverifiedPostingRules.push(rule);

    jurisdictionMatrix.push({
      code: rule.code,
      name: rule.name,
      citation: rule.citation,
      temporal_status: 'ACTIVE',
      effective_from: rule.effective_from,
      days_until_effective: null,
      coverage_status: coverageStatus,
      required_in_posting: {
        pay_range: isApplicable && rule.posting_requires_pay_range,
        benefits: isApplicable && rule.posting_requires_benefits,
        deadline: isApplicable && rule.posting_requires_deadline,
        job_description: isApplicable && rule.requires_job_description,
        internal_promo_notice: isApplicable && rule.requires_promo_internal_notice,
        pre_interview_healthcare: isApplicable && rule.pre_interview_healthcare_notice,
      },
      notes: rule.notes,
    });
  }

  // Evaluate source_job against active applicable rules
  const effectiveRules = [...activeCoveredPostingRules, ...activeUnverifiedPostingRules];
  const payRuleCodes = effectiveRules.filter((r) => r.posting_requires_pay_range).map((r) => r.code);
  const benefitRuleCodes = effectiveRules.filter((r) => r.posting_requires_benefits).map((r) => r.code);
  const deadlineRuleCodes = effectiveRules.filter((r) => r.posting_requires_deadline).map((r) => r.code);
  const jobDescRuleCodes = effectiveRules.filter((r) => r.requires_job_description).map((r) => r.code);
  const promoRuleCodes = effectiveRules.filter((r) => r.requires_promo_internal_notice).map((r) => r.code);
  const dcHealthcareCodes = effectiveRules.filter((r) => r.pre_interview_healthcare_notice).map((r) => r.code);

  const sourceFindings: JobComplianceFinding[] = [];
  const src = input.source_job;
  const srcHasPay = hasNumericPay(src.pay_min, src.pay_max);
  const srcFixed = isSingleFixedFigure(src.pay_min, src.pay_max, src.is_fixed_pay);
  const srcOpenEnded = isOpenEndedRange(src.pay_min, src.pay_max, src.is_fixed_pay);

  if (!input.is_authorized_posting) {
    sourceFindings.push({
      code: 'UNAUTHORIZED_POSTING_EXCLUSION_REVIEW',
      severity: 'INFO',
      jurisdictions: effectiveRules.filter((r) => r.excludes_unauthorized_third_party_scraping).map((r) => r.code),
      message:
        'Posting marked as unauthorized by employer; NY, IL, and WA exclude employer liability for unauthorized third-party scraping/reposting.',
    });
  }

  if (payRuleCodes.length > 0 && !srcHasPay) {
    sourceFindings.push({
      code: 'SOURCE_PAY_RANGE_MISSING',
      severity: activeCoveredPostingRules.length > 0 ? 'HIGH' : 'MEDIUM',
      jurisdictions: payRuleCodes,
      message:
        activeCoveredPostingRules.length > 0
          ? `source_job omits pay range required by active covered jurisdictions (${payRuleCodes.join(', ')}).`
          : `source_job omits pay range; would violate ${payRuleCodes.join(', ')} if employer meets headcount thresholds (verify missing_facts).`,
    });
  }

  if (payRuleCodes.length > 0 && srcOpenEnded) {
    sourceFindings.push({
      code: 'OPEN_ENDED_PAY_RANGE',
      severity: 'HIGH',
      jurisdictions: payRuleCodes,
      message:
        'source_job lists only one side of a pay range without declaring a single fixed wage (open-ended ranges like "$100k+" or "up to $120k" fail NYC/CO/MN/CA rules).',
    });
  }

  if (payRuleCodes.length > 0 && srcHasPay && srcFixed) {
    sourceFindings.push({
      code: 'FIXED_RATE_DISCLOSURE_ACCEPTED',
      severity: 'INFO',
      jurisdictions: payRuleCodes,
      message:
        'Single fixed wage/salary figure detected (min === max or is_fixed_pay=true); expressly permitted (e.g., WA SB 5408, CA DLSE, MN § 181.173) when no pay range exists.',
    });
  }

  if (payRuleCodes.length > 0 && srcHasPay && src.pay_basis === 'ote_combined') {
    sourceFindings.push({
      code: 'OTE_WITHOUT_BASE_SEPARATION',
      severity: 'HIGH',
      jurisdictions: payRuleCodes,
      message:
        'source_job states OTE/combined comp without isolating base salary or hourly wage; separate base wage from variable bonus/commission/equity.',
    });
  }

  if (
    payRuleCodes.length > 0 &&
    src.pay_min !== undefined &&
    src.pay_min !== null &&
    src.pay_max !== undefined &&
    src.pay_max !== null &&
    src.pay_min > 0 &&
    src.pay_max / src.pay_min >= 2.5
  ) {
    sourceFindings.push({
      code: 'WIDE_PAY_RANGE_GOOD_FAITH_RISK',
      severity: 'MEDIUM',
      jurisdictions: payRuleCodes,
      message: `Pay spread (${src.pay_min}–${src.pay_max}, ${(src.pay_max / src.pay_min).toFixed(2)}x) is unusually wide and may invite good-faith scrutiny under CA/CO/NY/NYC/WA.`,
    });
  }

  if (benefitRuleCodes.length > 0 && !src.has_benefits_summary && !src.has_benefits_link) {
    sourceFindings.push({
      code: 'BENEFITS_SUMMARY_MISSING',
      severity: activeCoveredPostingRules.some((r) => r.posting_requires_benefits) ? 'HIGH' : 'MEDIUM',
      jurisdictions: benefitRuleCodes,
      message: `General description of benefits and other compensation is required in ${benefitRuleCodes.join(', ')}.`,
    });
  }

  if (deadlineRuleCodes.length > 0 && !src.has_application_deadline) {
    sourceFindings.push({
      code: 'CO_APPLICATION_DEADLINE_MISSING',
      severity: 'MEDIUM',
      jurisdictions: deadlineRuleCodes,
      message: 'Colorado SB 23-105 requires disclosing the anticipated application deadline in the job posting.',
    });
  }

  if (jobDescRuleCodes.length > 0 && !src.has_job_description) {
    sourceFindings.push({
      code: 'NY_JOB_DESCRIPTION_MISSING',
      severity: 'MEDIUM',
      jurisdictions: jobDescRuleCodes,
      message: 'New York NYLL § 194-b requires including the job description in the posting if one exists.',
    });
  }

  if (dcHealthcareCodes.length > 0) {
    sourceFindings.push({
      code: 'DC_PRE_INTERVIEW_HEALTHCARE_REMINDER',
      severity: 'INFO',
      jurisdictions: dcHealthcareCodes,
      message: 'D.C. Law 25-138 requires disclosing the existence of healthcare benefits before the first interview.',
    });
  }

  if (input.is_internal_promotion && promoRuleCodes.length > 0) {
    sourceFindings.push({
      code: 'INTERNAL_PROMO_NOTICE_REQUIRED',
      severity: 'INFO',
      jurisdictions: promoRuleCodes,
      message: `Covered jurisdictions (${promoRuleCodes.join(', ')}) impose internal promotion notice rules (e.g., IL 14-calendar-day notice window after external posting).`,
    });
  }

  if (input.is_remote && (!input.remote_eligible_states || input.remote_eligible_states.length === 0)) {
    sourceFindings.push({
      code: 'REMOTE_GEOGRAPHY_UNRESTRICTED_WARNING',
      severity: 'MEDIUM',
      jurisdictions: payRuleCodes,
      message:
        'Remote job without explicit remote_eligible_states restriction can trigger all active US pay transparency states where the employer has headcount nexus.',
    });
  }

  // Evaluate cross-channel diffs
  const channelDiffs = input.published_variants.map((v) =>
    evaluateVariantDiff(input, v, effectiveRules),
  );

  // Determine verdict & risk level
  const hasHighSource = sourceFindings.some((f) => f.severity === 'HIGH');
  const hasMediumSource = sourceFindings.some((f) => f.severity === 'MEDIUM');
  const hasHighChannel = channelDiffs.some((c) => c.status === 'COMPLIANCE_GAP');
  const hasMediumChannel = channelDiffs.some((c) => c.status === 'DRIFT_DETECTED');
  const hasUnverifiedThresholds = activeUnverifiedPostingRules.length > 0;

  let verdict: UsJobPostingComplianceOutput['verdict'];
  let riskLevel: UsJobPostingComplianceOutput['risk_level'];

  if (hasHighSource || hasHighChannel) {
    verdict = activeCoveredPostingRules.length > 0 ? 'HIGH_RISK_OMISSION' : 'DRIFT_OR_GAP_DETECTED';
    riskLevel = 'HIGH';
  } else if (hasMediumSource || hasMediumChannel) {
    verdict = 'DRIFT_OR_GAP_DETECTED';
    riskLevel = 'MEDIUM';
  } else if (hasUnverifiedThresholds) {
    verdict = 'NEEDS_FACTS_VERIFICATION';
    riskLevel = 'MEDIUM';
  } else {
    verdict = 'COMPLIANT_ON_SUPPLIED_FACTS';
    riskLevel = 'LOW';
  }

  const actionChecklist: string[] = [];
  if (sourceFindings.some((f) => f.code === 'SOURCE_PAY_RANGE_MISSING' || f.code === 'OPEN_ENDED_PAY_RANGE')) {
    actionChecklist.push('Add good-faith minimum and maximum base wage/salary (or explicit single fixed rate) to canonical ATS source_job.');
  }
  if (sourceFindings.some((f) => f.code === 'OTE_WITHOUT_BASE_SEPARATION') || channelDiffs.some((c) => c.drifts.some((d) => d.code === 'CHANNEL_OTE_MIXED_WITHOUT_BASE'))) {
    actionChecklist.push('Separate base salary/hourly range from variable bonus, commission, or equity OTE across all boards.');
  }
  if (channelDiffs.some((c) => c.drifts.some((d) => d.code === 'CHANNEL_PAY_DROPPED' || d.code === 'CHANNEL_PAY_VALUE_DRIFT'))) {
    actionChecklist.push('Fix ATS-to-board syndication mapping (e.g., Greenhouse/Lever/LinkedIn fields) so published variants match canonical source_job pay range.');
  }
  if (sourceFindings.some((f) => f.code === 'BENEFITS_SUMMARY_MISSING') || channelDiffs.some((c) => c.drifts.some((d) => d.code === 'CHANNEL_BENEFITS_DROPPED' || d.code === 'CHANNEL_BENEFITS_MISSING'))) {
    actionChecklist.push('Include a general description of benefits and other compensation (health, retirement, bonus/equity eligibility) for CO/WA/IL/MD/MN/NJ.');
  }
  if (missingFacts.size > 0) {
    actionChecklist.push('Supply missing employer headcount and reporting-nexus facts before finalizing legal sign-off.');
  }
  if (actionChecklist.length === 0) {
    actionChecklist.push('All evaluated channels align with canonical ATS compensation fields on supplied facts; archive timestamped snapshot for audit trail.');
  }

  return {
    as_of_date: asOfDate,
    verdict,
    risk_level: riskLevel,
    jurisdiction_matrix: jurisdictionMatrix,
    source_findings: sourceFindings,
    channel_diffs: channelDiffs,
    missing_facts: [...missingFacts],
    action_checklist: actionChecklist,
  };
}
