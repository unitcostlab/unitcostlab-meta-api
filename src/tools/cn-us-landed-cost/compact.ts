import type { CnUsLandedCostOutput } from './schema.js';

const MAX_BYTES = 3072;

// Keep every quoted amount, tariff heading, compliance code and pricing field.
// Compact only request-owned data, never objects still held by a shared cache.
export function compactQuote(out: CnUsLandedCostOutput): number {
  const bytes = () => Buffer.byteLength(JSON.stringify(out), 'utf8');
  let size = bytes();
  if (size <= MAX_BYTES) return size;

  out.meta.compacted = true;
  const { classification: c, compliance_red_flags: risk } = out;
  const question = c.disambiguation;
  if (question.needed) {
    if ((question.question?.length ?? 0) > 110) question.question = 'Confirm material, use and age grade.';
    question.impact_summary = question.max_duty_delta_pct
      ? `Duty spread $${(question.max_duty_delta_pct * out.landed_cost_summary.customs_value_fob_usd / 100).toFixed(2)}`
      : null;
  }
  c.description_short = c.description_short.slice(0, 46);
  for (const alt of c.alternatives) alt.description_short = alt.description_short.slice(0, 30);
  risk.top_recall_hazards = risk.top_recall_hazards.slice(0, 1);
  size = bytes();
  if (size <= MAX_BYTES) return size;

  risk.top_recall_hazards = [];
  // Group lower-priority flags by code. The aggregate agencies, risk level
  // and full set of codes are invariant under compaction.
  while (risk.flags.length > 1 && size > MAX_BYTES) {
    const f = risk.flags.pop()!;
    risk.additional_flag_codes = [f.code, ...(risk.additional_flag_codes ?? [])];
    size = bytes();
  }
  if (size <= MAX_BYTES) return size;

  c.alternatives.sort((a, b) =>
    Math.abs(b.effective_total_duty_pct - out.duty_stack.effective_total_duty_pct) -
    Math.abs(a.effective_total_duty_pct - out.duty_stack.effective_total_duty_pct));
  c.alternatives = c.alternatives.slice(0, 1);
  for (const alert of out.transit_tariff_risk?.window_alerts ?? []) {
    alert.summary = 'Verify entry date.';
  }
  size = bytes();
  if (size <= MAX_BYTES) return size;

  const transit = out.transit_tariff_risk;
  const radar = out.trade_remedy_radar;
  if (radar) {
    delete radar.transshipment_note;
    if (!radar.uflpa_priority_sector) delete radar.uflpa_priority_sector;
    for (const item of radar.matched_cases) delete item.circumvention_countries;
  }
  if (transit && transit.window_alerts.length > 1) {
    transit.additional_alert_codes = transit.window_alerts.splice(1).map((alert) => alert.code);
  }
  delete out.logistics.packaging_optimization_hint;
  c.alternatives = [];
  if (risk.flags[0]) risk.flags[0].summary = 'Verify before import.';
  size = bytes();
  if (size <= MAX_BYTES) return size;
  c.description_short = c.description_short.slice(0, 20);
  question.impact_summary = null;
  out.disclaimer = 'Estimate only. Verify with a broker. AD/CVD excluded.';
  // Keep the first actionable flag and alert visible. Rates and billable
  // weight diagnostics are lower priority than a misleading empty flags list.
  const fees = out.customs_clearance;
  delete fees.mpf_effective_pct;
  delete fees.mpf_max_cap_triggered;
  delete fees.mpf_min_floor_triggered;
  delete fees.mpf_rate_pct;
  size = bytes();
  if (size <= MAX_BYTES) return size;
  const duty = out.duty_stack;
  if (!duty.section_232_heading) delete duty.section_232_heading;
  if (!duty.section_301_list_heading) delete duty.section_301_list_heading;
  if (!duty.section_301_forced_labor_heading) delete duty.section_301_forced_labor_heading;
  if (!duty.specific_duty_note) delete duty.specific_duty_note;
  if (!question.question) delete question.question;
  if (!question.impact_summary) delete question.impact_summary;
  if (transit?.estimated_transit_days === null) delete transit.estimated_transit_days;
  if (radar) {
    for (const item of radar.matched_cases) {
      delete item.product;
      delete item.duty_range_pct;
    }
  }
  size = bytes();
  if (size <= MAX_BYTES) return size;
  delete out.logistics.volumetric_divisor;
  delete out.logistics.volumetric_weight_kg;
  delete out.logistics.is_volumetric_penalized;
  delete out.logistics.chargeable_weight_kg;
  size = bytes();
  if (size <= MAX_BYTES) return size;
  if (transit?.window_alerts.length) {
    transit.additional_alert_codes = [
      ...transit.window_alerts.map((alert) => alert.code), ...(transit.additional_alert_codes ?? []),
    ];
    transit.window_alerts = [];
  }
  size = bytes();
  if (size > MAX_BYTES) {
    delete risk.recall_keyword;
    delete out.logistics.volume_cbm;
    delete fees.de_minimis_reason;
    delete fees.entry_type_triggers;
    if (radar) for (const item of radar.matched_cases) delete item.match_basis;
    size = bytes();
  }
  if (size > MAX_BYTES) {
    // Worst case: an exclusion, multiple alerts and per-kg duty on the
    // same line. These diagnostics duplicate the input or quoted amounts.
    delete out.landed_cost_summary.duty_and_fee_pct_of_fob;
    delete duty.specific_duty_note;
    delete out.logistics.containers;
    delete out.logistics.actual_weight_kg;
    if (transit) {
      delete transit.estimated_transit_days;
      delete transit.etd_date;
    }
    if (question.question) question.question = 'Verify HTS.';
    size = bytes();
  }
  if (size > MAX_BYTES) {
    // The expired program and the printed wording duplicate the dated
    // rules and computed MFN. Never drop a live rate, amount or heading.
    delete duty.ieepa_status;
    delete duty.mfn_raw;
    out.disclaimer = 'Estimate. AD/CVD excluded.';
    size = bytes();
  }
  if (size > MAX_BYTES && out.booking?.action === 'VERIFY' && !out.booking.row &&
      !out.booking.customs_limits?.at_caps && !out.booking.offer_row && !out.booking.unpriced_dates) {
    // Legacy numeric totals already expose the winning mode and snapshot
    // price. Never truncate the source rows of a dated carrier sheet.
    out.booking = { action: 'VERIFY', without_claim: out.booking.without_claim, customs_limits: out.booking.customs_limits };
    size = bytes();
    if (size > MAX_BYTES) {
      delete out.booking.without_claim;
      size = bytes();
    }
    if (size > MAX_BYTES) {
      delete out.booking.customs_limits;
      size = bytes();
    }
  }
  if (size > MAX_BYTES) throw new Error('QUOTE_RESPONSE_LIMIT');
  return size;
}
