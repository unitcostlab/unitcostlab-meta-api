// Compare the delivered findings in the analysis worker. Keep business dates
// (e.g. SEC acceptance and patent publication) and omit observation clocks.
const observationFields = new Set([
  'as_of', 'observed_at', 'compared_from', 'last_complete', 'last_seen', 'repeat_reports', 'repeated_documents',
]);
// Visibility keeps the measured rates, agreement, distinct days, page identities
// and ranks. Counting another identical hit within a day adds no new finding.
const presenceFields = new Set([
  'undated_records', 'future_records', 'other_employer', 'other_region', 'at_event', 'incomplete',
  'incomplete_samples', 'organic', 'owned', 'authorized', 'unmatched_library_rows',
  'samples', 'hits', 'observed', 'pairs', 'both', 'organic_only', 'citation_only', 'neither',
  'missed_samples', 'cited_samples',
]);
type Finding = Record<string, unknown>;

export type ChangeCategory =
  | 'UNCHANGED'
  | 'FACT_CHANGE'
  | 'COLLECTION_FAILURE'
  | 'COVERAGE_RESTORED'
  | 'SAMPLE_COMPOSITION_SHIFT'
  | 'MIXED';

export interface ChangedFactItem {
  field: string;
  kind: 'judgment' | 'fact' | 'collection_coverage' | 'sample_composition';
  delta?: number;
  detail: string;
}

export interface ChangeSummary {
  changed_fields: string[];
  omitted_fields: number;
  numeric_deltas: Record<string, number>;
  previous_judgment: string | null;
  current_judgment: string | null;
  judgment_changed: boolean;
  change_category: ChangeCategory;
  changed_facts: ChangedFactItem[];
  next_verification_action: string;
}

const SAFE_JUDGMENT_CODE = /^[A-Za-z0-9_.:/-]{1,80}$/;

function safeCode(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!trimmed || !SAFE_JUDGMENT_CODE.test(trimmed)) return null;
  return trimmed;
}

function nestedCode(obj: Finding, outer: string, inner: string): string | null {
  const child = obj[outer];
  return record(child) ? safeCode(child[inner]) : null;
}

function extractJudgment(obj: Finding): string | null {
  // Recipe outputs always publish a structured enum verdict.
  const verdict = safeCode(obj.verdict);
  if (verdict) return verdict;

  // Patents monitor filing review / review action.
  const filingReview = safeCode(obj.filing_review);
  if (filingReview) return filingReview;

  // Visibility monitor nested decision actions.
  for (const key of ['release_decision', 'edit_check', 'decision', 'initial_diagnosis']) {
    const code = nestedCode(obj, key, 'action');
    if (code) return code;
  }

  // Filings monitor paid-wire decision or coverage/story status.
  const wireAction = nestedCode(obj, 'wire_purchase', 'action');
  if (wireAction) return wireAction;

  // Ads, hiring, churn top-level status / action codes.
  const status = safeCode(obj.status);
  const action = safeCode(obj.action);
  if (status && action) return `${status}:${action}`;
  if (action) return action;
  if (status) return status;

  const reviewAction = nestedCode(obj, 'review', 'action');
  if (reviewAction) return reviewAction;
  const qualAction = nestedCode(obj, 'qualification', 'action');
  if (qualAction) return qualAction;

  for (const key of ['recommendation', 'classification', 'state']) {
    const code = safeCode(obj[key]);
    if (code) return code;
  }

  if (typeof obj.coverage_gap === 'boolean') {
    const stories = Array.isArray(obj.stories) ? obj.stories.length : 0;
    return obj.coverage_gap ? `COVERAGE_GAP:stories=${stories}` : `COMPLETE:stories=${stories}`;
  }
  return null;
}

function countCoverageIssues(obj: Finding): number {
  let issues = 0;
  if (Array.isArray(obj.unavailable_sources)) issues += obj.unavailable_sources.length;
  if (Array.isArray(obj.coverage_gaps)) issues += obj.coverage_gaps.length;
  if (obj.coverage_gap === true) issues += 1;
  if (obj.coverage_complete === false) issues += 1;
  if (record(obj.excluded)) {
    const inc = obj.excluded.incomplete_samples;
    if (typeof inc === 'number' && inc > 0) issues += inc;
    else if (inc === true) issues += 1;
  }
  if (record(obj.candidate_check) && typeof obj.candidate_check.missing === 'number' && obj.candidate_check.missing > 0) {
    issues += obj.candidate_check.missing;
  }
  const status = safeCode(obj.status);
  const action = safeCode(obj.action);
  if (status === 'LAST_COMPLETE_ONLY' || status === 'INSUFFICIENT_EVIDENCE') issues += 1;
  if (action === 'RECAPTURE' || action === 'REFRESH_BOARD') issues += 1;
  const decisionAction = nestedCode(obj, 'decision', 'action');
  if (decisionAction === 'RECAPTURE' || decisionAction === 'HOLD') issues += 1;
  return issues;
}

const COVERAGE_PATH_RE =
  /(?:^|\.)(?:unavailable_sources|coverage_gaps|coverage_gap|coverage_complete|incomplete_samples|incomplete|missing|last_complete)$/;
const SAMPLE_COMP_PATH_RE =
  /(?:^|\.)(?:excluded(?:\.|$)|omitted_|single_window_count|sample_count|samples_checked|posts_sampled|reviews_without_pair|g2_switches_without_origin|switches_without_reason|incentivized_switches|outside_window|unmatched_library_rows|additional_family_members_or_versions|unverified_feature_records|other_employer|other_region|moved_out_of_region|coverage\.)/;
const JUDGMENT_PATH_RE =
  /^(?:verdict|status|action|filing_review|recommendation|classification|state|decision|release_decision|edit_check|initial_diagnosis|qualification|wire_purchase|review)(?:\.|$)/;

function classifyField(path: string, coverageDelta: number): ChangedFactItem['kind'] {
  if (COVERAGE_PATH_RE.test(path)) return 'collection_coverage';
  if (SAMPLE_COMP_PATH_RE.test(path)) return 'sample_composition';
  if (JUDGMENT_PATH_RE.test(path)) {
    // Status/action flipping solely alongside a coverage change is still tagged judgment;
    // category logic accounts for pure collection failure/restoration.
    if (coverageDelta !== 0 && (path === 'status' || path === 'action')) return 'collection_coverage';
    return 'judgment';
  }
  return 'fact';
}

function buildNextVerificationAction(
  category: ChangeCategory,
  prevJudgment: string | null,
  currJudgment: string | null,
  judgmentChanged: boolean,
  factFields: string[],
): string {
  const topFields = factFields.slice(0, 3).join(', ');
  switch (category) {
    case 'UNCHANGED':
      return 'No material fact or coverage change detected; keep current monitoring cadence.';
    case 'COLLECTION_FAILURE':
      return 'Re-run capture or verify unavailable upstream sources before acting on this delta.';
    case 'COVERAGE_RESTORED':
      return 'Coverage was restored; re-check findings against the last complete baseline before acting.';
    case 'SAMPLE_COMPOSITION_SHIFT':
      return topFields
        ? `Sample scope or exclusion mix shifted (${topFields}); verify cohort comparability before attributing changes to business facts.`
        : 'Sample scope or exclusion mix shifted; verify cohort comparability before attributing changes to business facts.';
    case 'MIXED':
      return 'Both underlying facts and collection/sample coverage changed; verify source completeness before acting on the judgment delta.';
    case 'FACT_CHANGE':
      if (judgmentChanged && prevJudgment && currJudgment) {
        return topFields
          ? `Judgment shifted (${prevJudgment} -> ${currJudgment}) on verified fact changes (${topFields}); inspect supporting records before taking action.`
          : `Judgment shifted (${prevJudgment} -> ${currJudgment}); inspect supporting records before taking action.`;
      }
      return topFields
        ? `Verified facts changed (${topFields}) while judgment stayed steady; inspect numeric deltas to check proximity to action thresholds.`
        : 'Verified facts changed while judgment stayed steady; inspect supporting records for threshold proximity.';
  }
}

function finding(json: string): Finding {
  return JSON.parse(json, (key, value) => {
    if (observationFields.has(key)) return undefined;
    // Preserve the first occurrence and disappearance of each category.
    if (presenceFields.has(key) && typeof value === 'number') return value > 0;
    return value;
  });
}

function record(value: unknown): value is Finding {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

// Lists are compared as a whole. An index shift must not be reported as
// changes to unrelated entities. Never copy either version's values into paths.
export function reportChanges(previous: string, current: string, recipe = false): ChangeSummary {
  const changed_fields: string[] = [];
  const numeric_deltas: Record<string, number> = {};
  let omitted_fields = 0;
  function compare(before: Finding, after: Finding, prefix = '') {
    for (const key of [...new Set([...Object.keys(before), ...Object.keys(after)])].sort()) {
      const left = before[key], right = after[key];
      if (left === right) continue;
      const path = prefix + key;
      if (record(left) && record(right)) {
        compare(left, right, path + '.');
        continue;
      }
      if (Array.isArray(left) && Array.isArray(right) && JSON.stringify(left) === JSON.stringify(right)) continue;
      if (changed_fields.length >= 12) { omitted_fields++; continue; }
      changed_fields.push(path);
      if (typeof left === 'number' && typeof right === 'number' && Number.isFinite(right - left)) {
        numeric_deltas[path] = Number((right - left).toPrecision(12));
      }
    }
  }
  function comparable(json: string): Finding {
    if (!recipe) return finding(json);
    // Preserve business dates, rankings and exact counts. Receipt clocks,
    // latency, costs, cache hits and parallel completion order are incidental.
    const { meta, sources, data_freshness, ...facts } = JSON.parse(json);
    facts.unavailable_sources = Array.isArray(sources)
      ? sources.filter((s: Finding) => s.status === 'UNAVAILABLE').map((s: Finding) => s.source).sort()
      : [];
    return facts;
  }
  const before = comparable(previous);
  const after = comparable(current);
  compare(before, after);

  const previous_judgment = extractJudgment(before);
  const current_judgment = extractJudgment(after);
  const judgment_changed = previous_judgment !== current_judgment;

  const prevIssues = countCoverageIssues(before);
  const currIssues = countCoverageIssues(after);
  const coverageDelta = currIssues - prevIssues;

  let hasCoverageFailure = coverageDelta > 0;
  let hasCoverageRestored = coverageDelta < 0;
  let hasCoverageChange = coverageDelta !== 0;
  let hasSampleShift = false;
  let hasFactChange = false;

  const changed_facts: ChangedFactItem[] = [];
  if (judgment_changed && (previous_judgment || current_judgment)) {
    changed_facts.push({
      field: 'judgment',
      kind: 'judgment',
      detail: `${previous_judgment ?? 'NONE'} -> ${current_judgment ?? 'NONE'}`,
    });
  }

  for (const field of changed_fields) {
    const kind = classifyField(field, coverageDelta);
    if (kind === 'collection_coverage') {
      hasCoverageChange = true;
    } else if (kind === 'sample_composition') {
      hasSampleShift = true;
    } else if (kind === 'fact') {
      hasFactChange = true;
    } else if (kind === 'judgment' && !hasCoverageChange) {
      hasFactChange = true;
    }

    if (changed_facts.length < 8) {
      const delta = numeric_deltas[field];
      const detail =
        kind === 'collection_coverage'
          ? coverageDelta > 0
            ? `collection gap increased (${prevIssues} -> ${currIssues})`
            : coverageDelta < 0
              ? `coverage restored (${prevIssues} -> ${currIssues})`
              : 'collection coverage state changed'
          : typeof delta === 'number'
            ? `delta ${delta >= 0 ? '+' : ''}${delta}`
            : kind === 'sample_composition'
              ? 'sample scope or exclusion count changed'
              : 'value changed';
      changed_facts.push({
        field,
        kind,
        ...(typeof delta === 'number' ? { delta } : {}),
        detail,
      });
    }
  }

  if (judgment_changed && !hasCoverageChange && !hasSampleShift) {
    hasFactChange = true;
  }
  if (!hasCoverageFailure && !hasCoverageRestored && hasCoverageChange) {
    // e.g. same count of unavailable sources, but a different source failed/recovered
    hasCoverageFailure = true;
    hasCoverageRestored = true;
  }

  let change_category: ChangeCategory;
  if (changed_fields.length === 0 && !judgment_changed) {
    change_category = 'UNCHANGED';
  } else if (hasFactChange && (hasCoverageChange || hasSampleShift)) {
    change_category = 'MIXED';
  } else if (hasCoverageChange && hasSampleShift) {
    change_category = 'MIXED';
  } else if (hasCoverageChange) {
    change_category =
      hasCoverageFailure && hasCoverageRestored
        ? 'MIXED'
        : hasCoverageFailure
          ? 'COLLECTION_FAILURE'
          : 'COVERAGE_RESTORED';
  } else if (hasSampleShift) {
    change_category = 'SAMPLE_COMPOSITION_SHIFT';
  } else {
    change_category = 'FACT_CHANGE';
  }

  const factFields = changed_fields.filter(f => classifyField(f, coverageDelta) === 'fact' || classifyField(f, coverageDelta) === 'sample_composition');
  const next_verification_action = buildNextVerificationAction(
    change_category,
    previous_judgment,
    current_judgment,
    judgment_changed,
    factFields,
  );

  return {
    changed_fields,
    omitted_fields,
    numeric_deltas,
    previous_judgment,
    current_judgment,
    judgment_changed,
    change_category,
    changed_facts,
    next_verification_action,
  };
}
