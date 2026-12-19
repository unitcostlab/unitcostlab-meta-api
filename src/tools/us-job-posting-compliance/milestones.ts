import { subtractDaysFromIsoDate } from '../../core/temporal-rules.js';
import type {
  JurisdictionAssessment, JobComplianceFinding, UsJobPostingComplianceInput as Input, UsJobPostingComplianceOutput as Output,
} from './schema.js';

/** Candidate milestones are distinct from omissions in the published ad. */
export function checkMilestones(
  input: Input, matrix: JurisdictionAssessment[], date: string, findings: JobComplianceFinding[], missing: Set<string>,
): Output['il_notice'] {
  const stage = input.hiring_stage;
  const afterInterview = stage === 'interview_completed';
  const offer = stage === 'offer' || stage === 'hired';
  const internal = input.is_internal_promotion;
  const requested = input.wage_range_requested;
  const rangeDue: string[] = [];
  let ilNotice: Output['il_notice'];

  for (const row of matrix) {
    const { code } = row;
    if (code === 'NJ' && input.nj_staffing_context === 'specific_temp_opening'
      && ['COVERED', 'NEXUS_UNVERIFIED', 'THRESHOLD_UNVERIFIED'].includes(row.coverage_status)
      && (afterInterview || stage === 'hired') && input.nj_direct_package_disclosed !== true) {
      if (input.nj_direct_package_disclosed === undefined)
        missing.add('nj_direct_package_disclosed: Verify pay and benefit disclosure at interview or hire.');
      const inScope = input.nj_weeks_with_10_employees !== undefined && input.nj_weeks_with_10_employees >= 20
        && !!(input.nj_employer_nexus || input.jersey_city_principal_place || input.employer_headcount_by_state?.NJ);
      findings.push({ code: 'NJ_STAFFING_PACKAGE_DUE',
        severity: inScope && input.nj_direct_package_disclosed === false ? 'HIGH' : 'MEDIUM',
        jurisdictions: ['NJ'], path: '/nj_direct_package_disclosed', message: 'Disclose pay, benefits and other compensation at interview or hire.' });
    }
    if (row.coverage_status === 'STAGE_TRIGGER_ONLY') {
      if (code === 'CT' && (requested || (!internal && offer) || stage === 'hired')) rangeDue.push(code);
      if (code === 'RI' && (requested || stage === 'hired')) rangeDue.push(code);
      if (code === 'NV') {
        const internalTrigger = internal && requested && (afterInterview || offer);
        if (!internal && afterInterview || internalTrigger && input.internal_application_submitted) rangeDue.push(code);
        if (internalTrigger && input.internal_application_submitted === undefined && input.wage_range_disclosed !== true)
          missing.add('internal_application_submitted: Confirm NV application for promotion or transfer.');
        if (!internal && offer && input.wage_range_disclosed !== true) {
          // An offer alone does not prove that an interview occurred.
          missing.add('NV: Verify whether the candidate completed an interview before the offer.');
        }
      }
      continue;
    }
    if (row.coverage_status !== 'COVERED') continue;
    if (code === 'DC') {
      const due = stage === 'before_first_interview' || afterInterview;
      const disclosed = input.healthcare_disclosed_before_interview;
      if (due && disclosed === undefined || offer && disclosed !== true)
        missing.add('healthcare_disclosed_before_interview: Verify DC notice timing.');
      if (disclosed !== true) findings.push({
        code: due && disclosed === false ? 'DC_HEALTHCARE_DISCLOSURE_DUE' : 'DC_PRE_INTERVIEW_HEALTHCARE_REMINDER',
        severity: due && disclosed === false ? 'HIGH' : 'INFO', jurisdictions: [code],
        path: '/healthcare_disclosed_before_interview', message: 'Disclose healthcare availability before first interview.',
      });
    }
    if (code === 'IL' && !internal) {
      const posted = input.external_posting_date;
      if (posted && row.effective_from && posted < row.effective_from) {
        missing.add('external_posting_date: Verify whether the Illinois role was republished after the law took effect.');
        continue;
      }
      if (!posted) {
        findings.push({ code: 'IL_PROMOTION_NOTICE_REMINDER', severity: 'INFO', jurisdictions: ['IL'],
          path: '/external_posting_date', message: 'Notify employees within 14 calendar days of external posting.' });
        continue;
      }
      const due = subtractDaysFromIsoDate(posted, -14);
      const notice = input.internal_notice_date;
      const status = notice ? notice <= due ? 'ON_TIME' : 'LATE' : date > due ? 'VERIFY_OVERDUE' : 'PENDING';
      ilNotice = { due_date: due, status };
      if (status === 'VERIFY_OVERDUE') missing.add(`internal_notice_date: Verify employee notice by ${due}.`);
      if (status !== 'ON_TIME') findings.push({
        code: `IL_NOTICE_${status}`, severity: status === 'PENDING' ? 'INFO' : 'MEDIUM',
        jurisdictions: ['IL'], path: '/internal_notice_date',
        message: status === 'LATE' ? `Document late notice. Deadline was ${due}.` : `Employee notice due by ${due}.`,
      });
    }
    if (internal && (code === 'NJ' || code === 'CO')) findings.push({
      code: 'INTERNAL_PROMO_NOTICE_REQUIRED', severity: 'INFO', jurisdictions: [code],
      message: 'Check employee notice obligations for this opportunity.',
    });
  }

  if (rangeDue.length && input.wage_range_disclosed !== true) {
    if (input.wage_range_disclosed === undefined)
      missing.add(`wage_range_disclosed: Verify direct timely disclosure for ${rangeDue.join(', ')}.`);
    findings.push({
      code: 'STAGE_WAGE_RANGE_DUE', severity: input.wage_range_disclosed === false ? 'HIGH' : 'MEDIUM',
      jurisdictions: rangeDue, path: '/wage_range_disclosed', message: 'Provide the wage range directly and record the disclosure.',
    });
  }
  return ilNotice;
}
