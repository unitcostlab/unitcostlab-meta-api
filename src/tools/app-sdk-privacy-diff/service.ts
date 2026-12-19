import {
  evaluateAppSdkPrivacyDiff,
  SdkRuleMatcher,
  type AppSdkPrivacyRules,
} from './engine.js';
import type {
  AppSdkPrivacyDiffInput,
  AppSdkPrivacyDiffOutput,
} from './schema.js';

export interface AppSdkPrivacyDiffExecutionResult {
  output: AppSdkPrivacyDiffOutput;
  upstreamCostUsd: number;
  responseBytes: number;
}

const DISCLAIMER =
  'Preflight only. SDK names do not prove behavior or store acceptance.';

const MAX_RESPONSE_BYTES = 4096;
const bytes = (value: unknown) => Buffer.byteLength(JSON.stringify(value), 'utf8');

// The verdict and counts always cover both complete graphs. When a response is
// large, reserve space for each kind of evidence before showing further rows.
function fitResponse(out: AppSdkPrivacyDiffOutput): number {
  const size = bytes(out);
  if (size <= MAX_RESPONSE_BYTES) return size;
  const diff = out.dependency_diff;
  const audit = out.apple_manifest_audit;
  const totals: Record<string, number> = {};
  const pools: Array<{ key: string; rows: unknown[]; shown: unknown[] }> = [];
  const reserve = (key: string, rows?: unknown[]) => {
    if (!rows?.length) return;
    totals[key] = rows.length;
    pools.push({ key, rows: rows.splice(0), shown: rows });
  };
  const urgent = (s: typeof audit.mandatory_manifest_sdks[number]) =>
    s.signature_status === 'INVALID' || s.manifest_status === 'MISSING' ? 2 : Number(s.status === 'ADDED');
  audit.mandatory_manifest_sdks.sort((a, b) => urgent(b) - urgent(a));
  diff.added_sdks.sort((a, b) => Number(b.apple_manifest_required) - Number(a.apple_manifest_required));
  out.meta.truncated_totals = totals;
  out.meta.other_finding_codes = out.findings.map((v) => v.code).filter((v) => !out.release_gate.reason_codes.includes(v));
  reserve('findings', out.findings);
  reserve('reason_repairs', audit.reason_repairs);
  reserve('sources', out.sources);
  reserve('mandatory_manifest_sdks', audit.mandatory_manifest_sdks);
  reserve('sdk_manifests', audit.sdk_manifests);
  reserve('att_tracking_review_sdks', audit.att_tracking_review_sdks);
  for (const [key, rows] of Object.entries(out.store_declaration_deltas)) reserve(key, rows);
  for (const [key, rows] of Object.entries(diff)) if (Array.isArray(rows)) reserve(key, rows);
  for (const [key, rows] of Object.entries(audit.manifest_changes ?? {})) if (Array.isArray(rows)) reserve(key, rows);
  reserve('config_verification_notes', out.config_verification_notes);
  let available = MAX_RESPONSE_BYTES - bytes(out);
  let added: boolean;
  do {
    added = false;
    for (const { key, rows, shown } of pools) {
      if (shown.length === rows.length) continue;
      const next = rows[shown.length];
      const cost = bytes(next) + Number(shown.length > 0);
      if (cost > available) continue;
      available -= cost;
      shown.push(next);
      added = true;
      if (shown.length === rows.length) delete totals[key];
    }
  } while (added);
  out.meta.other_finding_codes = out.meta.other_finding_codes.filter((code) => !out.findings.some((v) => v.code === code));
  if (!out.meta.other_finding_codes.length) delete out.meta.other_finding_codes;
  return bytes(out);
}

export class AppSdkPrivacyDiffService {
  private readonly rules: AppSdkPrivacyRules;
  private readonly matcher: SdkRuleMatcher;

  constructor(rules: AppSdkPrivacyRules) {
    this.rules = rules;
    this.matcher = new SdkRuleMatcher(rules);
  }

  evaluate(input: AppSdkPrivacyDiffInput): AppSdkPrivacyDiffExecutionResult {
    const startMs = performance.now();
    const evaluated = evaluateAppSdkPrivacyDiff(input, this.rules, this.matcher);
    const latencyMs = Math.max(1, Math.round(performance.now() - startMs));

    const output: AppSdkPrivacyDiffOutput = {
      meta: {
        schema_version: '1.0',
        rules_version: this.rules.version,
        as_of_date: evaluated.as_of_date,
        policy_checked: this.rules.effective_as_of,
        latency_ms: latencyMs,
      },
      verdict: evaluated.verdict,
      release_gate: evaluated.release_gate,
      ...(evaluated.sources ? { sources: evaluated.sources } : {}),
      risk_level: evaluated.risk_level,
      dependency_diff: evaluated.dependency_diff,
      apple_manifest_audit: evaluated.apple_manifest_audit,
      store_declaration_deltas: evaluated.store_declaration_deltas,
      config_verification_notes: evaluated.config_verification_notes,
      findings: evaluated.findings,
      disclaimer: DISCLAIMER,
    };

    const responseBytes = fitResponse(output);
    return {
      output,
      upstreamCostUsd: 0,
      responseBytes,
    };
  }
}
