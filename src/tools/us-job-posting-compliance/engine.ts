import { releaseGate } from '../../core/release-gate.js';
import { resolveAsOfDate } from '../../core/temporal-rules.js';
import { assessCoverage } from './coverage.js';
import { checkMilestones } from './milestones.js';
import { readPay, type PayEvidence, type Posting } from './pay-evidence.js';
import type {
  ChannelDiffReport, JobComplianceFinding as Finding, JurisdictionAssessment as Row, NormalizedPay,
  UsJobPostingComplianceInput as Input, UsJobPostingComplianceOutput as Output,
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
  source_url: string;
  deadline_from?: string;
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

function isGenericUrl(url: string): boolean {
  // Path heuristic only. Never resolve a customer URL or echo query strings into the report.
  try {
    const path = new URL(url, 'https://example.invalid').pathname;
    return /\/(?:jobs\/search|careers(?:\/search)?|search|open-roles)\/?$/i.test(path);
  } catch {
    return true;
  }
}

function checkPosting(
  input: Input, post: Posting, evidence: PayEvidence, rows: Row[], path: string,
  missing: Set<string>, sourcePay?: NormalizedPay,
): Finding[] {
  const findings: Finding[] = [];
  const channel = 'channel' in post;
  // Legacy structured source_job is a complete posting. A provider feed or pay fragment alone is not.
  const partial = channel || !!(post.pay_input_ranges || post.ashby_components || post.pay_text);
  const supplied = evidence.kind === 'observed' ? evidence.pay : undefined;
  const payPath = supplied && supplied.from !== 'numeric' ? supplied.from : 'pay_min';
  const key = (source: string, board: string) => channel ? board : source;
  function add(code: string, severity: Finding['severity'], field: string, message: string, jurisdictions: string[] = []) {
    findings.push({ code, severity, jurisdictions, path: `${path}/${field}`, message });
  }
  function obligation(scope: Row[], code: string, field: string, message: string, severity: Finding['severity'] = 'HIGH') {
    if (!scope.length) return;
    const confirmed = scope.filter(r => r.coverage_status === 'COVERED');
    const conditional = scope.filter(r => r.coverage_status !== 'COVERED');
    // A covered state can never turn another state's unresolved duty into a confirmed omission.
    if (confirmed.length) add(code, severity, field, message, confirmed.map(r => r.code));
    if (conditional.length) add(code, 'MEDIUM', field, 'If covered: ' + message, conditional.map(r => r.code));
  }
  const pay = rows.filter(r => r.required_in_posting.pay_range);
  const benefits = rows.filter(r => r.required_in_posting.benefits);
  const basis = supplied?.pay_basis ?? post.pay_basis ?? sourcePay?.pay_basis;
  const commission = rows.filter(r => ['NY', 'DE', 'VT'].includes(r.code) && !r.required_in_posting.pay_range);
  const describedCommission = basis === 'commission_only' && post.commission_disclosed;
  if (commission.length && !describedCommission) {
    if (post.commission_disclosed === undefined) missing.add(`${path}/commission_disclosed: Confirm the commission statement.`);
    obligation(commission, 'COMMISSION_STATEMENT_REQUIRED', 'commission_disclosed', 'State commission-based compensation.',
      post.commission_disclosed === false ? 'HIGH' : 'MEDIUM');
  }
  if (evidence.kind === 'review') {
    add(evidence.code, 'MEDIUM', evidence.field, evidence.message);
  } else if (evidence.kind === 'absent' && pay.length) {
    if (post.has_pay_link) {
      const strict = pay.filter(r => r.code === 'CA' || r.code === 'WA' || r.code === 'NY' && !post.is_space_limited_ad);
      const allowed = pay.filter(r => r.code === 'IL' || r.code === 'NY' && post.is_space_limited_ad);
      const other = pay.filter(r => !strict.includes(r) && !allowed.includes(r));
      obligation(strict, 'PAY_LINK_INSUFFICIENT_IN_STRICT_STATES', 'has_pay_link', 'Put pay directly in the ad.');
      if (post.links_verified_for_role !== true) obligation(allowed, 'PAY_LINK_REVIEW', 'links_verified_for_role',
        'Verify one-click, public, role-specific pay.', post.links_verified_for_role === false ? 'HIGH' : 'MEDIUM');
      obligation(other, 'PAY_LINK_REVIEW', 'has_pay_link', 'Check local link rules or show pay inline.', 'MEDIUM');
    } else {
      obligation(pay, key('SOURCE_PAY_RANGE_MISSING', sourcePay ? 'CHANNEL_PAY_DROPPED' : 'CHANNEL_PAY_MISSING'),
        'pay_min', 'Supply both pay endpoints or a fixed rate.');
    }
  } else if (supplied) {
    const { pay_min: min, pay_max: max } = supplied;
    if (supplied.currency !== 'USD' && !sourcePay)
      add('PAY_CURRENCY_REVIEW', 'MEDIUM', supplied.from === 'numeric' ? 'currency' : payPath,
        `Verify ${supplied.currency} matches this US market. No FX conversion applied.`);
    if (min === 0 && supplied.pay_basis === 'base_only')
      add('ZERO_BASE_REVIEW', 'MEDIUM', payPath, 'Check unpaid status or a placeholder zero.');
    if (min == null || max == null) obligation(pay, key('OPEN_ENDED_PAY_RANGE', 'CHANNEL_OPEN_ENDED_RANGE'),
      supplied.from === 'numeric' && min != null ? 'pay_max' : payPath, 'Close the open-ended range.');
    else if (supplied.pay_basis === 'ote_combined') obligation(pay, key('OTE_WITHOUT_BASE_SEPARATION', 'CHANNEL_OTE_MIXED_WITHOUT_BASE'),
      supplied.from === 'numeric' ? 'pay_basis' : payPath, 'Separate base pay from OTE.');
    else if (supplied.pay_basis === 'unknown' || supplied.pay_period === 'unknown' || supplied.pay_period === 'monthly')
      obligation(pay, 'PAY_UNIT_OR_BASIS_REVIEW', supplied.pay_basis === 'unknown' ? 'pay_basis' : 'pay_period',
        'Verify the wage basis and required local pay period.', 'MEDIUM');
    else if (min === max && min > 0 && !channel) {
      obligation(pay.filter(r => r.coverage_status === 'COVERED'), 'FIXED_RATE_DISCLOSURE_ACCEPTED', payPath,
        'Fixed rate accepted if only this amount is offered.', 'INFO');
    } else if (min > 0 && max / min >= 2.5) {
      obligation(pay, 'WIDE_PAY_RANGE_GOOD_FAITH_RISK', payPath, 'Review the wide spread. 2.5× is a heuristic, not a statutory limit.', 'MEDIUM');
    }
  }

  if (benefits.length && !post.has_benefits_summary) {
    const code = key('BENEFITS_SUMMARY_MISSING',
      input.source_job.has_benefits_summary ? 'CHANNEL_BENEFITS_DROPPED' : 'CHANNEL_BENEFITS_MISSING');
    if (post.has_benefits_link) {
      obligation(benefits.filter(r => r.code === 'WA'), code, 'has_benefits_summary', 'Summarize benefits inline even with a link.');
      const linked = benefits.filter(r => r.code !== 'WA' && !(r.code === 'IL' && post.links_verified_for_role));
      obligation(linked, 'BENEFITS_LINK_REVIEW', 'has_benefits_link', 'Check link coverage or include benefits inline.', 'MEDIUM');
    } else if (partial && post.has_benefits_summary === undefined) {
      missing.add(`${path}/has_benefits_summary: Verify benefits and other pay.`);
    } else {
      obligation(benefits, code, 'has_benefits_summary', 'Include benefits and other pay.');
    }
  }

  const deadline = rows.filter(r => r.required_in_posting.deadline);
  if (deadline.length && !post.has_application_deadline) {
    if (partial && post.has_application_deadline === undefined) missing.add(`${path}/has_application_deadline: Verify CO closing date.`);
    else obligation(deadline, key('CO_APPLICATION_DEADLINE_MISSING', 'CHANNEL_DEADLINE_MISSING'),
      'has_application_deadline', 'Add the anticipated closing date or verify an exception.', 'MEDIUM');
  }
  const description = rows.filter(r => r.required_in_posting.job_description);
  if (description.length && (post.has_job_description === false || partial && !post.has_job_description)) {
    if (post.has_job_description === undefined) missing.add(`${path}/has_job_description: Verify NY description.`);
    else obligation(description, key('NY_JOB_DESCRIPTION_MISSING', 'CHANNEL_JOB_DESCRIPTION_MISSING'),
      'has_job_description', 'Include the existing job description.', input.ny_job_description_exists ? 'HIGH' : 'MEDIUM');
  }
  const url = channel ? post.url : post.canonical_url;
  if (url && isGenericUrl(url)) add(key('SOURCE_GENERIC_URL', 'CHANNEL_GENERIC_OR_REDIRECTED_URL'), 'MEDIUM',
    key('canonical_url', 'url'), 'Verify the job-specific URL. Path looks generic.');
  return findings;
}

/** Raw ATS differences are evidence of a mapping problem, not in themselves a statutory finding. */
function compareChannel(source: NormalizedPay, candidate: NormalizedPay, path: string, findings: Finding[]) {
  function diff(code: string, field: string, message: string) {
    findings.push({ code, path: path + '/' + (candidate.from === 'numeric' ? field : candidate.from),
      message, severity: 'HIGH', jurisdictions: [] });
  }
  if (source.currency !== candidate.currency)
    diff('CHANNEL_CURRENCY_DRIFT', 'currency', `Restore ${source.currency}. Observed ${candidate.currency}.`);
  if (source.pay_period !== candidate.pay_period)
    diff('CHANNEL_PAY_PERIOD_DRIFT', 'pay_period', `Check ${source.pay_period} vs ${candidate.pay_period}.`);
  if (source.pay_basis !== candidate.pay_basis && !findings.some(f => f.code === 'CHANNEL_OTE_MIXED_WITHOUT_BASE'))
    diff('CHANNEL_PAY_BASIS_DRIFT', 'pay_basis', `Check ${source.pay_basis} vs ${candidate.pay_basis}.`);
  if (source.pay_min !== candidate.pay_min || source.pay_max !== candidate.pay_max)
    diff('CHANNEL_PAY_VALUE_DRIFT', source.pay_min === candidate.pay_min ? 'pay_max' : 'pay_min',
      `ATS ${source.pay_min ?? '?'}–${source.pay_max ?? '?'}, observed ${candidate.pay_min ?? '?'}–${candidate.pay_max ?? '?'}.`);
}

export function evaluateUsJobPostingCompliance(
  input: Input, rules: UsPayTransparencyRules,
): Omit<Output, 'meta' | 'disclaimer'> & { as_of_date: string } {
  const asOfDate = resolveAsOfDate(input.as_of_date);
  const missing = new Set<string>();
  const matrix = assessCoverage(input, rules, asOfDate, missing);
  const active = matrix.filter(r => ['COVERED', 'THRESHOLD_UNVERIFIED', 'NEXUS_UNVERIFIED'].includes(r.coverage_status));
  const evidence = readPay(input.source_job);
  const sourcePay = evidence.kind === 'observed' && input.is_authorized_posting ? evidence.pay : undefined;
  const findings = input.is_authorized_posting
    ? checkPosting(input, input.source_job, evidence, active, '/source_job', missing)
    : [{
      code: 'UNAUTHORIZED_POSTING_EXCLUSION_REVIEW', severity: 'MEDIUM' as const, jurisdictions: [],
      path: '/is_authorized_posting', message: 'Verify the original employer-authorized ad before attribution.',
    }];
  const ilNotice = checkMilestones(input, matrix, asOfDate, findings, missing);
  const channels = input.published_variants.map((post, index): ChannelDiffReport => {
    const path = `/published_variants/${index}`;
    if (!post.is_authorized_by_employer) {
      missing.add(path + '/is_authorized_by_employer: Confirm repost evidence.');
      return {
        channel: post.channel, status: 'UNAUTHORIZED_REPOST_NOTE',
        drifts: [{ code: 'UNAUTHORIZED_THIRD_PARTY_REPOST', severity: 'INFO', jurisdictions: [],
          path: path + '/is_authorized_by_employer', message: 'Preserve non-authorization evidence. Verify local exclusions.' }],
      };
    }
    const previousMissing = missing.size;
    const observed = readPay(post, sourcePay);
    const drifts = checkPosting(input, post, observed, active, path, missing, sourcePay);
    if (observed.kind === 'observed' && sourcePay) compareChannel(sourcePay, observed.pay, path, drifts);
    if (observed.kind === 'absent' && sourcePay && !post.has_pay_link && !active.some(r => r.required_in_posting.pay_range)) {
      drifts.push({ code: 'CHANNEL_PAY_DROPPED', severity: 'MEDIUM', jurisdictions: [],
        path: path + '/pay_min', message: 'Pay shown by the ATS is absent in this copy.' });
    }
    const report: ChannelDiffReport = {
      channel: post.channel, drifts,
      status: drifts.some(d => d.severity === 'HIGH' && d.jurisdictions.length) ? 'COMPLIANCE_GAP'
        : drifts.some(d => d.severity === 'HIGH') ? 'DRIFT_DETECTED'
          : missing.size > previousMissing || observed.kind === 'review' ? 'REVIEW_REQUIRED'
            : drifts.some(d => d.severity === 'MEDIUM') ? 'DRIFT_DETECTED' : 'ALIGNED',
    };
    if (observed.kind === 'observed' && observed.pay.from !== 'numeric') report.normalized_pay = observed.pay;
    if (sourcePay && sourcePay.pay_min != null && sourcePay.pay_max != null && sourcePay.pay_basis === 'base_only'
      && sourcePay.currency === 'USD' && sourcePay.pay_period !== 'unknown'
      && drifts.some(d => d.code === 'CHANNEL_PAY_DROPPED' || d.code === 'CHANNEL_PAY_VALUE_DRIFT')) {
      const { from: _, ...suggestion } = sourcePay;
      report.suggested_pay = suggestion;
    }
    return report;
  });

  const issues = [...findings, ...channels.flatMap(c => c.drifts)].filter(f => f.severity !== 'INFO');
  const high = issues.some(f => f.severity === 'HIGH');
  const confirmed = issues.some(f => f.severity === 'HIGH' && f.jurisdictions.length);
  const untracked = matrix.some(row => row.coverage_status === 'UNTRACKED');
  const reasons = issues.map(f => f.code);
  if (channels.some(c => c.status === 'UNAUTHORIZED_REPOST_NOTE')) reasons.push('UNAUTHORIZED_THIRD_PARTY_REPOST');
  if (untracked) reasons.push('UNTRACKED_JURISDICTION');
  if (missing.size) reasons.push('MISSING_FACTS');
  const gate = releaseGate(high ? 'BLOCK' : reasons.length ? 'REVIEW' : 'PASS', reasons);
  const incomplete = matrix.some(r => ['THRESHOLD_UNVERIFIED', 'NEXUS_UNVERIFIED', 'UNTRACKED'].includes(r.coverage_status));
  // Keep the v1 verdict limited to supplied facts. The release gate additionally covers unresolved nexus.
  const verdict: Output['verdict'] = confirmed ? 'HIGH_RISK_OMISSION' : issues.length ? 'DRIFT_OR_GAP_DETECTED'
    : incomplete ? 'NEEDS_FACTS_VERIFICATION' : 'COMPLIANT_ON_SUPPLIED_FACTS';
  const actions: string[] = [];
  if (issues.length) actions.push('Resolve flagged paths and recheck every authorized copy.');
  if (missing.size) actions.push('Verify missing facts before release.');
  if (!actions.length) actions.push('Archive the reviewed posting and keep track of follow-up duties.');
  return {
    as_of_date: asOfDate, release_gate: gate, verdict,
    risk_level: high ? 'HIGH' : gate.decision === 'REVIEW' ? 'MEDIUM' : 'LOW',
    jurisdiction_matrix: matrix, source_findings: findings, channel_diffs: channels,
    ...(sourcePay && sourcePay.from !== 'numeric' ? { normalized_source_pay: sourcePay } : {}),
    ...(ilNotice ? { il_notice: ilNotice } : {}),
    missing_facts: [...missing], action_checklist: actions,
  };
}
