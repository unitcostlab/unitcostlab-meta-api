import { evaluateTemporalRule } from '../../core/temporal-rules.js';
import type { JurisdictionAssessment as Assessment, UsJobPostingComplianceInput as Input } from './schema.js';
import type { PayTransparencyJurisdictionRule as Rule, UsPayTransparencyRules } from './engine.js';

const noDuties: Assessment['required_in_posting'] = {
  pay_range: false, benefits: false, deadline: false, job_description: false,
  internal_promo_notice: false, pre_interview_healthcare: false,
};

function jurisdictions(input: Input, map: Map<string, Rule>, missing: Set<string>): Set<string> {
  const requested = new Set<string>();
  function add(code: string) {
    if (code === 'ALL' || code === 'US_ALL') {
      for (const r of map.values()) if (r.level === 'state') requested.add(r.code);
      missing.add('target_jurisdictions: Nationwide screening covers tracked states only. Check local rules separately.');
      return;
    }
    requested.add(code);
    const parent = map.get(code)?.parent_state;
    if (parent) requested.add(parent);
  }
  input.target_jurisdictions.forEach(add);
  input.remote_eligible_states?.forEach(add);
  // Reporting alone is a trigger here only for NY/IL. Do not import every HQ state's laws.
  const reporting = input.reports_to_office_state;
  if (reporting === 'NY' || reporting === 'NYC') requested.add('NY');
  if (reporting === 'IL') requested.add('IL');
  if (input.is_remote && reporting === undefined)
    missing.add('reports_to_office_state: Check NY or IL supervisory nexus.');
  if (input.is_remote && !input.remote_eligible_states?.length && !input.target_jurisdictions.some(c => c === 'ALL' || c === 'US_ALL'))
    missing.add('remote_eligible_states: Supply the actual eligible work locations.');
  return requested;
}

function scope(rule: Rule, input: Input, missing: Set<string>): Assessment['coverage_status'] {
  const code = rule.code;
  const total = input.employer_headcount_total;
  const counts = input.employer_headcount_by_state;
  const local = code === 'MA' ? input.ma_prior_year_average ?? counts?.MA : counts?.[code];
  if (code === 'HI' && (input.is_internal_promotion || input.hi_public_collective_bargaining)) return 'OUT_OF_SCOPE';
  if (code === 'DC' && input.dc_or_federal_government) return 'OUT_OF_SCOPE';
  if ((code === 'NY' || code === 'NYC') && input.recruiting_context === 'temp_client_assignment') return 'OUT_OF_SCOPE';
  if (code === 'NY' && input.is_remote && input.ny_presence_is_incidental_only &&
    input.reports_to_office_state !== 'NY' && input.reports_to_office_state !== 'NYC') {
    missing.add('NY nexus confirmation: Verify physical work and actual NY reporting chain.');
    return 'INCIDENTAL_NEXUS_REVIEW';
  }
  if ((code === 'NY' || code === 'NYC') && input.recruiting_context === 'employment_agency') return 'COVERED';
  if (code === 'NYC' && input.nyc_domestic_worker) return 'COVERED';
  if (code === 'NJ_JERSEY_CITY' && input.jersey_city_principal_place === false) return 'OUT_OF_SCOPE';
  if (code === 'WA' && input.wa_does_business === false && !local) return 'OUT_OF_SCOPE';
  if (code === 'NJ' && input.nj_employer_nexus === false && !local && !input.jersey_city_principal_place) return 'OUT_OF_SCOPE';
  if (input.is_remote && ((code === 'VT' && input.vt_predominant_remote_work === false)
    || (code === 'DE' && input.de_remote_qualifies === false))) return 'OUT_OF_SCOPE';

  // No state count is ever substituted for a city count. Known local counts can establish a lower bound on total.
  if (code === 'NJ') {
    if (input.nj_weeks_with_10_employees !== undefined && input.nj_weeks_with_10_employees < 20) return 'BELOW_THRESHOLD';
    if (input.nj_weeks_with_10_employees === undefined) {
      missing.add('nj_weeks_with_10_employees: Verify at least 20 weeks.');
      return 'THRESHOLD_UNVERIFIED';
    }
  } else if (rule.threshold_type === 'in_state_employees') {
    if (local !== undefined) return local >= rule.min_in_state ? 'COVERED' : 'BELOW_THRESHOLD';
    if (code !== 'MA' && total !== undefined && total < rule.min_in_state) return 'BELOW_THRESHOLD';
    missing.add(`employer_headcount_by_state.${code}: Check the ${rule.min_in_state}-worker threshold.`);
    return 'THRESHOLD_UNVERIFIED';
  } else {
    if (total !== undefined && total < rule.min_employees || local !== undefined && local < rule.min_in_state)
      return 'BELOW_THRESHOLD';
    const needsTotal = total === undefined && (local ?? 0) < rule.min_employees;
    const needsLocal = rule.min_in_state > 0 && local === undefined;
    if (needsTotal) missing.add('employer_headcount_total: Verify total workforce.');
    if (needsLocal) missing.add(`employer_headcount_by_state.${code}: Verify local presence.`);
    if (needsTotal || needsLocal) return 'THRESHOLD_UNVERIFIED';
  }

  let required: string | undefined;
  if (code === 'WA' && !local && input.wa_does_business === undefined) required = 'wa_does_business';
  if (code === 'NJ' && !local && !input.jersey_city_principal_place && input.nj_employer_nexus === undefined)
    required = 'nj_employer_nexus';
  if (code === 'NJ_JERSEY_CITY' && input.jersey_city_principal_place === undefined) required = 'jersey_city_principal_place';
  if (code === 'VT' && input.is_remote && input.vt_predominant_remote_work === undefined) required = 'vt_predominant_remote_work';
  if (code === 'DE' && input.is_remote && input.de_remote_qualifies === undefined) required = 'de_remote_qualifies';
  if (required) {
    missing.add(`${required}: Verify ${code} nexus.`);
    return 'NEXUS_UNVERIFIED';
  }
  if (code === 'NJ' && input.nj_staffing_context === 'registered_future_pool') return 'STAGE_TRIGGER_ONLY';
  if (code === 'NJ' && input.nj_staffing_context === 'specific_temp_opening') {
    missing.add('NJ staffing scope: Confirm the specific-opening exception under P.L. 2024 c.91 §1(d) against NJDOL guidance.');
    return 'NEXUS_UNVERIFIED';
  }
  return 'COVERED';
}

export function assessCoverage(input: Input, book: UsPayTransparencyRules, date: string, missing: Set<string>): Assessment[] {
  const map = new Map(book.jurisdictions.map(rule => [rule.code, rule]));
  const matrix: Assessment[] = [];
  for (const code of jurisdictions(input, map, missing)) {
    const rule = map.get(code);
    const row: Assessment = {
      code, name: rule?.name ?? code, citation: rule?.citation ?? null,
      ...(input.include_source_links && rule ? { source_url: rule.source_url } : {}),
      effective_from: rule?.effective_from ?? null, days_until_effective: null,
      temporal_status: 'UNTRACKED', coverage_status: 'UNTRACKED', required_in_posting: { ...noDuties },
      notes: rule?.notes ?? 'No rule loaded. Check state and municipal law.',
    };
    matrix.push(row);
    if (!rule) {
      missing.add(`target_jurisdictions.${code}: Untracked jurisdiction.`);
      continue;
    }
    const time = evaluateTemporalRule(rule, date);
    row.temporal_status = time.status === 'VACATED_OR_REPEALED' ? 'EXPIRED' : time.status;
    if (!time.is_active) {
      row.days_until_effective = time.days_until_effective;
      row.coverage_status = time.status === 'UPCOMING' ? 'UPCOMING_NOT_YET_IN_FORCE' : 'NO_POSTING_MANDATE';
      continue;
    }
    if (rule.trigger_stage !== 'job_posting') {
      row.coverage_status = 'STAGE_TRIGGER_ONLY';
      continue;
    }
    row.coverage_status = scope(rule, input, missing);
    if (code === 'NJ' && input.nj_staffing_context === 'registered_future_pool') {
      row.notes = 'Future pool only. Recheck the specific opening and disclose the package at interview or hire.';
      continue;
    }
    if (row.coverage_status !== 'COVERED' && row.coverage_status !== 'NEXUS_UNVERIFIED'
      && row.coverage_status !== 'THRESHOLD_UNVERIFIED') continue;
    const commission = input.source_job.pay_basis === 'commission_only' && ['NY', 'VT', 'DE'].includes(code);
    row.required_in_posting = {
      pay_range: rule.posting_requires_pay_range && !commission,
      benefits: rule.posting_requires_benefits,
      deadline: rule.posting_requires_deadline && (!rule.deadline_from || date >= rule.deadline_from),
      job_description: rule.requires_job_description && input.ny_job_description_exists !== false,
      internal_promo_notice: rule.requires_promo_internal_notice && !(code === 'IL' && input.is_internal_promotion),
      pre_interview_healthcare: rule.pre_interview_healthcare_notice,
    };
  }
  return matrix;
}
