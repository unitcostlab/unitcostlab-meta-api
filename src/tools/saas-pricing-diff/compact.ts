import type {
  NormalizedSaasPlan as Plan, SaasPlanDiffEntry, SaasPlanItem, SaasPricingDiffInput as Input, SaasPricingDiffOutput as Output,
} from './schema.js';

// Keep headroom for the service's final elapsed time.
const LIMIT = 12_288 - 16;
const bytes = (value: unknown) => Buffer.byteLength(JSON.stringify(value));

// Only remove values reconstructed by normalizeStructuredPlan. A capture is never sliced.
function replayable(plan: SaasPlanItem): SaasPlanItem {
  return Object.fromEntries(Object.entries(plan).filter(([name, value]) =>
    name !== 'normalized_key' && value != null && !(name === 'contact_sales_only' && value === false))) as SaasPlanItem;
}

export function fitResponse(
  out: Output, input: Input,
  pairs: Array<{ prior?: Plan; current?: Plan }>, baseline: Plan[], chosen?: SaasPlanDiffEntry,
): Output {
  if (input.response_detail === 'full') return out;
  const full = bytes(out);
  if (full <= LIMIT) return out;
  const omitted: string[] = [];
  Object.assign(out.meta, {
    compacted: true, full_response_bytes: full, omitted_fields: omitted,
    full_response_hint: 'Set response_detail=full. #/... references the input.',
  });
  if (out.compact_current_snapshot) {
    out.compact_current_snapshot = out.compact_current_snapshot.map(replayable);
    omitted.push('snapshot defaults');
  }
  if (out.meta.current_final_url && bytes(out.meta.current_final_url) > 80) {
    out.meta.current_final_url = null;
    omitted.push('current_final_url');
  }
  if (out.meta.vendor_name && bytes(out.meta.vendor_name) > 80) {
    out.meta.vendor_name = '#/vendor_name';
    out.meta.input_references = true;
  }
  if (bytes(out) <= LIMIT) return out;

  // align() lists current plans in source order, followed by the unmatched baseline.
  // A long name points to exactly that plan, including when several names coincide.
  for (const [index, row] of out.plan_diffs.entries()) {
    const { prior, current } = pairs[index]!;
    const currentPath = '#/current/plans/' + index;
    const priorPath = '#/baseline/plans/' + (prior ? baseline.indexOf(prior) : -1);
    if (bytes(row.plan_name) > 32 && (current ? input.current.plans : input.baseline?.plans)) {
      row.plan_name = (current ? currentPath : priorPath) + '/name';
      out.meta.input_references = true;
    }
    if (row.plan_id && bytes(row.plan_id) > 32) {
      row.plan_id = (current?.plan_id ? currentPath : priorPath) + '/plan_id';
      out.meta.input_references = true;
    }
    delete row.baseline_plan_name;
    delete row.annual_delta_pct;
    delete row.monthly_delta_pct;
    delete row.usage_limit_old;
    delete row.usage_limit_new;
    delete row.usage_limit_delta_pct;
    delete row.billing_unit_old;
    delete row.billing_unit_new;
  }
  omitted.push('plan_diffs: previous name, billing unit, quotas, list price percentages');
  if (bytes(out) <= LIMIT) return out;

  for (const row of out.plan_diffs) {
    delete row.annual_price_old_usd;
    delete row.annual_price_new_usd;
    delete row.monthly_price_old_usd;
    delete row.monthly_price_new_usd;
  }
  omitted.push('plan_diffs: list rates');
  if (bytes(out) <= LIMIT) return out;

  // For large structured catalogs the exact snapshot already resides in the caller's
  // request. The pointer must never refer to a URL or an incomplete page extraction.
  if (out.compact_current_snapshot && input.current.plans) {
    delete out.compact_current_snapshot;
    out.meta.snapshot_ref = '#/current/plans';
    out.meta.input_references = true;
    omitted.push('compact_current_snapshot');
  }
  if (bytes(out) <= LIMIT) return out;

  const signals = new Map(out.detected_signals.map((flag, index) => [flag, index]));
  for (const row of out.plan_diffs) {
    if (row.effective_workload_old_usd === null) delete row.effective_workload_old_usd;
    if (row.effective_workload_new_usd === null) delete row.effective_workload_new_usd;
    if (row.effective_workload_delta_pct === null) delete row.effective_workload_delta_pct;
    if (bytes(row.flags) > 50) {
      row.signal_indexes = row.flags.map(flag => signals.get(flag)!);
      row.flags = [];
    }
  }
  omitted.push('plan_diffs: null workload fields, repeated flags (signal_indexes into detected_signals)');
  if (bytes(out) <= LIMIT) return out;

  const decision = out.decision;
  if (decision.plan_name && bytes(decision.plan_name) > 40) decision.plan_name = chosen?.plan_name ?? '#/workload_benchmark/target_plan_name';
  if (decision.plan_id && bytes(decision.plan_id) > 40) decision.plan_id = chosen?.plan_id ?? '#/workload_benchmark/target_plan_id';
  if (decision.usage_metric_label && bytes(decision.usage_metric_label) > 40) decision.usage_metric_label = '#/workload_benchmark/usage_metric_label';
  if (chosen) out.summary.benchmark_plan_name = chosen.plan_name;
  for (const [index, row] of out.plan_diffs.entries()) {
    const { prior, current } = pairs[index]!;
    if (row.plan_id) {
      if (current && input.current.plans) row.plan_name = '#/current/plans/' + index + '/name';
      if (!current && prior && input.baseline?.plans) row.plan_name = '#/baseline/plans/' + baseline.indexOf(prior) + '/name';
      delete row.plan_id;
      out.meta.input_references = true;
    }
  }
  omitted.push('plan_diffs.plan_id');
  if (bytes(out) <= LIMIT) return out;

  // Each added or unconfirmed row has the same fixed flag. Store it once.
  out.meta.status_flags = {};
  for (const row of out.plan_diffs) {
    if (row.status === 'ADDED' || row.status === 'UNCONFIRMED') {
      out.meta.status_flags[row.status] = row.flags;
      row.flags = [];
    }
  }
  omitted.push('repeated flags in meta.status_flags');
  if (bytes(out) <= LIMIT) return out;

  // A full invoice plus the widest page-derived snapshot can still exceed the
  // budget. Keep all amounts in plan_diffs order, including explicit nulls.
  out.amounts_by_plan = {
    effective_workload_old_usd: out.plan_diffs.map(row => row.effective_workload_old_usd ?? null),
    effective_workload_new_usd: out.plan_diffs.map(row => row.effective_workload_new_usd ?? null),
    effective_workload_delta_pct: out.plan_diffs.map(row => row.effective_workload_delta_pct ?? null),
  };
  for (const row of out.plan_diffs) {
    delete row.effective_workload_old_usd;
    delete row.effective_workload_new_usd;
    delete row.effective_workload_delta_pct;
  }
  omitted.push('workload fields moved to amounts_by_plan in plan_diffs order');
  if (out.meta.current_final_url) {
    out.meta.current_final_url = null;
    omitted.push('current_final_url');
  }
  if (bytes(out) <= LIMIT) return out;

  // Every current plan appears in snapshot order. A quote carried by the
  // snapshot need not be duplicated in the same row of plan_diffs.
  const snapshot = out.compact_current_snapshot;
  if (snapshot) {
    for (const [index, row] of out.plan_diffs.entries()) {
      if (snapshot[index]) delete row.overage_quote_new;
    }
    omitted.push('overage_quote_new in same-index snapshot');
    if (bytes(out) <= LIMIT) return out;

    // Only a page-derived snapshot can reach this branch. Keep names, warning
    // flags and quotes explicit, with the six standard fields in schema order.
    out.compact_current_snapshot = snapshot.map(plan => {
      const { monthly_price_usd, annual_price_usd, included_seats, minimum_seats, included_usage_limit, usage_metric_label, ...rest } = plan;
      return {
        ...rest, observed_terms: [monthly_price_usd ?? null, annual_price_usd ?? null, included_seats ?? null,
          minimum_seats ?? null, included_usage_limit ?? null, usage_metric_label ?? null],
      };
    });
    // Use the concise field list once the payload has reached its final layout.
    out.meta.omitted_fields = [
      'snapshot defaults, current_final_url',
      'plan_diffs: old name, ID, rates, units, limits, nulls',
      'status_flags, amounts_by_plan, snapshot observed_terms',
      'overage_quote_new in same-index snapshot',
    ];
    if (bytes(out) > LIMIT && out.meta.vendor_name && bytes(out.meta.vendor_name) > 16) {
      out.meta.vendor_name = '#/vendor_name';
      out.meta.input_references = true;
    }
  }
  return out;
}
