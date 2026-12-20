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

export interface ChangeSummary {
  changed_fields: string[];
  omitted_fields: number;
  numeric_deltas: Record<string, number>;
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
    facts.unavailable_sources = sources.filter((s: Finding) => s.status === 'UNAVAILABLE')
      .map((s: Finding) => s.source).sort();
    return facts;
  }
  compare(comparable(previous), comparable(current));
  return { changed_fields, omitted_fields, numeric_deltas };
}
