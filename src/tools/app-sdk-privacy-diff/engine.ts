import { releaseGate } from '../../core/release-gate.js';
import { resolveAsOfDate } from '../../core/temporal-rules.js';
import { AppleAudit } from './apple.js';
import { classifyVersion } from './dependencies.js';
import { Findings, type AppSdkPrivacyRules, type SdkRuleMatcher } from './rules.js';
import { auditStores, StoreSignals } from './stores.js';
import type { AppSdkPrivacyDiffInput, AppSdkPrivacyDiffOutput, Change, VersionChange } from './schema.js';

export { SdkRuleMatcher } from './rules.js';
export type { AppSdkPrivacyRules, SdkPrivacyRule, AppleRequiredReasonApiRule } from './rules.js';
export type { NormalizedSdkMap } from './dependencies.js';

export function evaluateAppSdkPrivacyDiff(
  input: AppSdkPrivacyDiffInput,
  rules: AppSdkPrivacyRules,
  matcher: SdkRuleMatcher,
): Omit<AppSdkPrivacyDiffOutput, 'meta' | 'disclaimer'> & { as_of_date: string } {
  const asOfDate = resolveAsOfDate(input.as_of_date);
  const { before, after } = input.audit;
  const findings = new Findings(asOfDate >= rules.apple_enforcement_from, asOfDate >= rules.apple_manifest_validation_from);
  if (input.platform !== 'android' && !findings.enforceApple) {
    findings.add('IOS_HISTORICAL_SCOPE_UNSUPPORTED', 'MEDIUM', 'This snapshot cannot establish pre-May 2024 Apple obligations.');
  }
  const apple = new AppleAudit(input, matcher, findings);
  const previous = new StoreSignals();
  const active = new StoreSignals();
  const notes = new Map<string, string>();
  const diff: AppSdkPrivacyDiffOutput['dependency_diff'] = {
    detected_format: after.format,
    ...(before.format === 'none' ? { baseline_missing: true } : {}),
    old_count: before.entries.size, new_count: after.entries.size, unchanged_count: 0,
    added_sdks: [], upgraded_sdks: [], removed_sdks: [], unrecognized_added_sdks: [],
    ...(after.non_release_count ? { non_release_skipped: after.non_release_count } : {}),
  };

  for (const [key, entry] of after.entries) {
    const old = before.entries.get(key);
    const status: Change = old ? classifyVersion(old, entry) : 'ADDED';
    const rule = matcher.match(entry);
    const listedName = apple.inspect(entry, status, rule);
    const listed = listedName !== undefined;
    const matched = rule?.canonical_id ?? (matcher.listedSdk(entry) ? 'apple_listed_sdk' : null);
    if (!matched && !old) diff.unrecognized_added_sdks.push(entry.name);
    if (!matched && old) (diff.unrecognized_active_sdks ??= []).push(entry.name);
    if (entry.unresolved) (diff.unresolved_versions ??= []).push(entry.name);
    if (!old) {
      diff.added_sdks.push({
        name: entry.name, version: entry.version, matched_rule_id: matched,
        category: rule?.category ?? (listed ? 'apple_listed' : null),
        apple_manifest_required: listed && findings.enforceApple,
        tracking_risk: rule?.tracking_risk ?? 'UNKNOWN',
      });
    } else if (status === 'EXISTING_ACTIVE') {
      if (entry.unresolved) diff.unresolved_comparisons = (diff.unresolved_comparisons ?? 0) + 1;
      else diff.unchanged_count++;
    } else {
      const version: VersionChange = {
        name: entry.name, old_version: old.version, new_version: entry.version,
        matched_rule_id: matched, apple_manifest_required: listed && findings.enforceApple,
      };
      if (status === 'UPGRADED') diff.upgraded_sdks.push(version);
      else if (status === 'DOWNGRADED') (diff.downgraded_sdks ??= []).push(version);
      else (diff.changed_sdks ??= []).push({
        ...version, change: old.platform !== entry.platform ? 'PLATFORM' : old.version !== entry.version ? 'VERSION' : 'REVISION',
      });
    }
    active.observe(entry, rule, Boolean(input.audit.bundles.get(key)?.manifest));
    if (rule && status !== 'EXISTING_ACTIVE') notes.set(rule.canonical_id, rule.config_caveat);
  }

  for (const [key, old] of before.entries) {
    const rule = matcher.match(old);
    previous.observe(old, rule, Boolean(input.audit.bundles.get(key)?.oldManifest));
    if (!after.entries.has(key)) {
      diff.removed_sdks.push({
        name: old.name, version: old.version, matched_rule_id: rule?.canonical_id ?? (matcher.listedSdk(old) ? 'apple_listed_sdk' : null),
      });
    }
  }

  if (diff.baseline_missing && !(input.platform === 'ios' && input.ios_submission === 'new_app')) {
    findings.add('RELEASE_BASELINE_MISSING', 'MEDIUM', 'Supply the previous shipped inventory. Use [] only for a verified empty baseline.', 'old_sdks');
  }
  if (diff.unrecognized_added_sdks.length) findings.add('UNRECOGNIZED_ADDED_SDKS_MANUAL_REVIEW', 'MEDIUM', 'Check unknown SDKs and selected products against vendor disclosures.');
  if (diff.unrecognized_active_sdks) findings.add('UNRECOGNIZED_ACTIVE_SDKS', 'MEDIUM', 'Resolve unknown active SDKs before release.');
  if (diff.unresolved_versions) findings.add('UNRESOLVED_SDK_VERSIONS', 'MEDIUM', 'Replace missing pins or ranges with exact release versions.');
  if (diff.downgraded_sdks || diff.changed_sdks) findings.add('SDK_REVISION_REVIEW', 'MEDIUM', 'Review changed or downgraded releases against the archived build.');
  if (diff.removed_sdks.length) findings.add('REMOVED_SDKS_DECLARATION_PRUNE_OPPORTUNITY', 'INFO', 'Confirm retirement across shipped versions before removing declarations.');

  const audit = apple.finish();
  const deltas = auditStores(input, matcher, findings, previous, active, apple.signals);
  const issues = findings.list();
  const critical = issues.some((f) => f.severity === 'CRITICAL');
  const high = issues.some((f) => f.severity === 'HIGH');
  const review = issues.filter((f) => critical ? f.severity === 'CRITICAL' : f.severity !== 'INFO');
  return {
    as_of_date: asOfDate,
    verdict: critical ? 'APPLE_MANIFEST_OR_STORE_BLOCKER' : review.length ? 'DECLARATION_REVIEW_REQUIRED' : 'NO_PRIVACY_DELTA',
    risk_level: critical ? 'CRITICAL' : high ? 'HIGH' : review.length ? 'MEDIUM' : 'LOW',
    ...(input.include_source_links ? {
      sources: Object.entries(rules.sources)
        .filter(([id]) => id.startsWith('APPLE_') ? input.platform !== 'android' : input.platform !== 'ios')
        .map(([id, url]) => ({ id, url })),
    } : {}),
    release_gate: releaseGate(critical ? 'BLOCK' : review.length ? 'REVIEW' : 'PASS', review.map((f) => f.code)),
    dependency_diff: diff,
    apple_manifest_audit: audit,
    store_declaration_deltas: deltas,
    config_verification_notes: [...notes].map(([sdk, caveat]) => ({ sdk, caveat })),
    findings: issues,
  };
}
