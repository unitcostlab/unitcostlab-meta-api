import type {
  CompactPostingIndex, JobComplianceFinding as Finding, UsJobPostingComplianceInput as Input,
  UsJobPostingComplianceOutput as Output,
} from './schema.js';

export const RESPONSE_LIMIT = 4096;
export const bytes = (value: unknown) => Buffer.byteLength(JSON.stringify(value), 'utf8');
const priority = { HIGH: 0, MEDIUM: 1, INFO: 2 };
const rank = (a: Finding, b: Finding) => priority[a.severity] - priority[b.severity];

/** Build the index from every finding before choosing detailed rows. No decision depends on the byte budget. */
function indexOf(input: Input, out: Output): CompactPostingIndex {
  const coverage: CompactPostingIndex['coverage'] = {};
  const channels: CompactPostingIndex['channels'] = {};
  const codes = new Map(out.release_gate.reason_codes.map((code, i) => [code, i]));
  const channelFindings = out.channel_diffs.flatMap(channel => channel.drifts);
  const findings = [...out.source_findings, ...channelFindings];
  const unresolved = new Set<number>();
  for (const fact of out.missing_facts) {
    const match = /^\/published_variants\/(\d+)\//.exec(fact);
    if (match) unresolved.add(Number(match[1]));
  }
  const channel_reason_indices = out.channel_diffs.map((channel, i) => {
    (channels[channel.status] ??= []).push(i);
    const present = new Set(channel.drifts.map(d => d.code));
    if (unresolved.has(i)) present.add('MISSING_FACTS');
    return [...present].map(code => codes.get(code)).filter((n): n is number => n !== undefined);
  });
  for (const row of out.jurisdiction_matrix) {
    (coverage[`${row.temporal_status}.${row.coverage_status}`] ??= []).push(row.code);
  }
  const compact: CompactPostingIndex = {
    details_folded: true, coverage, channels, channel_reason_indices,
    totals: {
      jurisdictions: out.jurisdiction_matrix.length, channels: out.channel_diffs.length,
      source_findings: out.source_findings.length, channel_findings: channelFindings.length,
      missing_facts: out.missing_facts.length,
      high: findings.filter(f => f.severity === 'HIGH').length,
      medium: findings.filter(f => f.severity === 'MEDIUM').length,
      info: findings.filter(f => f.severity === 'INFO').length,
    },
  };
  // A request can carry many long custom municipal codes. Reference them by input position instead of echoing them.
  const untracked = coverage['UNTRACKED.UNTRACKED'];
  if (untracked && bytes(untracked) > 380) {
    const unknown = new Set(untracked);
    const indices = (items: string[]) => items.flatMap((code, i) => unknown.has(code) ? [i] : []);
    compact.untracked_input_indices = {
      target_jurisdictions: indices(input.target_jurisdictions),
      remote_eligible_states: indices(input.remote_eligible_states ?? []),
    };
    delete coverage['UNTRACKED.UNTRACKED'];
  }
  return compact;
}

export function compactPosting(input: Input, out: Output): Output {
  const result: Output = { ...out, compact: indexOf(input, out), jurisdiction_matrix: [],
    channel_diffs: [], source_findings: [], missing_facts: [] };
  // Array brackets already exist. The only extra cost for a row is its UTF-8 JSON and the optional comma.
  let remaining = RESPONSE_LIMIT - bytes(result);
  function append<T>(list: T[], item: T) {
    const cost = bytes(item) + Number(list.length > 0);
    if (cost > remaining) return false;
    remaining -= cost;
    list.push(item);
    return true;
  }
  const source = [...out.source_findings].sort(rank);
  const boards = out.channel_diffs.map((channel, input_index) => ({
    ...channel, input_index, drifts: [...channel.drifts].sort(rank),
  })).sort((a, b) => priority[a.drifts[0]?.severity ?? 'INFO'] - priority[b.drifts[0]?.severity ?? 'INFO']);
  for (const issue of source) if (issue.severity === 'HIGH') append(result.source_findings, issue);
  for (const board of boards) {
    if (!board.drifts.length) continue;
    if (!append(result.channel_diffs, board)) {
      const { input_index, channel, status } = board;
      append(result.channel_diffs, { input_index, channel, status, drifts: board.drifts.slice(0, 1) });
    }
  }
  for (const issue of source) if (issue.severity === 'MEDIUM') append(result.source_findings, issue);
  for (const fact of out.missing_facts) append(result.missing_facts, fact);
  for (const row of out.jurisdiction_matrix) append(result.jurisdiction_matrix, row);
  for (const issue of source) if (issue.severity === 'INFO') append(result.source_findings, issue);
  for (const board of boards) if (!board.drifts.length) append(result.channel_diffs, board);
  return result;
}
