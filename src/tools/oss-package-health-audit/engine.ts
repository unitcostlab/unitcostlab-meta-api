import { classifyCommercialLicense } from './license.js';
import { checkRelease } from './release.js';
import { checkInstall } from './npm-project.js';
import { distinctFindings, severityRank, type OsvBatchResult } from './osv.js';
import type { RegistryPackageEvidence } from './registry.js';
import {
  canonicalName, equivalentRelease, isDateOnly, isNewerRelease, stableCandidate,
  type OssPackageHealthInput, type OssPackageHealthOutput, type PackageAuditReport,
} from './schema.js';

export { classifyCommercialLicense } from './license.js';
export { defaultOsvBatchFetcher, type OsvBatchFetcher, type OsvBatchResult, type OsvVulnItem } from './osv.js';
export { defaultRegistryPackageFetcher, type RegistryPackageEvidence, type RegistryPackageFetcher } from './registry.js';

const RULES_VERSION = '2026-oss-package-health-v2';
const DAY = 86_400_000;

function ageDays(date: string | null, now: number) {
  if (!date || !isDateOnly(date)) return null;
  const days = Math.floor((now - Date.parse(date)) / DAY);
  return days >= 0 ? days : null;
}

function checklistItem(report: PackageAuditReport): string {
  const ref = report.ecosystem + ':' + report.name + '@' + (report.resolved_version ?? report.requested_version ?? '?');
  switch (report.next_action) {
    case 'PIN': return 'Pin ' + ref + ' in the lockfile.';
    case 'VERIFY_VERSION': return ref + ' not found. Check the release and lockfile.';
    case 'VERIFY_PACKAGE': return 'Verify the registry and spelling of ' + ref + ' before installing.';
    case 'TEST_LATEST': return 'Test registry default ' + report.latest_version + ' for ' + ref + ' and rerun the gate before pinning.';
    case 'TEST_VERSION': return 'Test ' + ref + ' against ' + report.upgrade_path!.target_version +
      ', the nearest approved stable upgrade in this batch. Check compatibility before pinning.';
    case 'RESOLVE_LICENSE': return 'Check the license terms for ' + ref + ' or select a compatible alternative.';
    case 'REVIEW_ADVISORIES': return 'Review advisories for ' + ref + ' and rescan a patched release.';
    case 'REVIEW_MAINTENANCE': return 'Check maintainership and support for ' + ref + '.';
    case 'REPLACE': return report.install_check?.status === 'INCOMPATIBLE'
      ? 'Resolve install_check.problems or choose a compatible version of ' + ref + '.'
      : 'Replace the deprecated or yanked release ' + ref + '.';
    case 'COMPLETE_EVIDENCE': return report.flags.includes('CONFLICTING_RELEASE_EVIDENCE')
      ? 'Reconcile conflicting evidence for ' + ref + ' before pinning.'
      : 'Supply the missing evidence for ' + ref + ' and rerun the gate.';
  }
}

export function ossResponseLimit(input: Pick<OssPackageHealthInput, 'extended_report'>) {
  return input.extended_report ? 16 * 1024 : 6 * 1024;
}

// Use the evaluations already paid for in this batch (max 10). Never issue an
// extra registry call or turn an advisory's untested fixed version into a pin.
function compareCheckedReleases(reports: PackageAuditReport[], fixFloors: (string | undefined)[]) {
  const rows = reports.map((report, index) => ({
    report, index, version: report.resolved_version,
    key: report.ecosystem + ':' + canonicalName(report.ecosystem, report.name),
  }));
  // Collect conflicts before selecting any candidates. A clean duplicate
  // cannot override a failed check, nor an explicit, still-open fix interval.
  const conflicts = (key: string, target: string) => rows.some(({ key: other, version, report, index }) => {
    if (other !== key || report.verdict === 'APPROVED') return false;
    // A fresh missing pin must veto an older cached recommendation too.
    const checked = version ?? report.requested_version;
    if (checked && equivalentRelease(report.ecosystem, checked, target)) return true;
    const fix = fixFloors[index];
    return !!version && !!fix && isNewerRelease(report.ecosystem, target, version) && isNewerRelease(report.ecosystem, fix, target);
  });
  for (const { report, version, key } of rows) {
    if (!version || report.verdict !== 'APPROVED') continue;
    const conflictingLicense = rows.some(row => row.key === key && row.version &&
      equivalentRelease(report.ecosystem, row.version, version) &&
      row.report.license.spdx_or_raw !== report.license.spdx_or_raw);
    if (conflictingLicense || conflicts(key, version)) {
      report.verdict = 'UNVERIFIED';
      report.risk_level = 'MEDIUM';
      report.next_action = 'COMPLETE_EVIDENCE';
      report.flags.push('CONFLICTING_RELEASE_EVIDENCE');
    }
  }
  for (const { report, version, key } of rows) {
    if (!version || report.verdict === 'APPROVED' || report.verdict === 'UNVERIFIED') continue;
    const group = rows.filter(row => row.key === key);
    if (report.next_action === 'TEST_LATEST' && report.latest_version && conflicts(key, report.latest_version)) {
      report.next_action = report.maintenance.deprecated ? 'REPLACE'
        : report.security.vuln_count ? 'REVIEW_ADVISORIES' : 'RESOLVE_LICENSE';
    }
    for (const candidate of group) {
      const target = candidate.version;
      if (!target || candidate.report.verdict !== 'APPROVED' || !stableCandidate(report.ecosystem, target) ||
        !isNewerRelease(report.ecosystem, target, version)) continue;
      if (report.upgrade_path && !isNewerRelease(report.ecosystem, report.upgrade_path.target_version, target)) continue;
      report.next_action = 'TEST_VERSION';
      report.upgrade_path = { target_version: target, package_index: candidate.index };
    }
  }
}

function compactBatch(out: OssPackageHealthOutput, limit: number): OssPackageHealthOutput {
  if (Buffer.byteLength(JSON.stringify(out)) <= limit) return out;
  const approved = out.overall_verdict === 'APPROVED';
  out.action_checklist = approved ? [] : ['Follow each next_action. Recheck candidates before use.'];
  out.disclaimer = approved ? 'Direct only. Verify license terms.' : 'Direct only. Test fixes and verify license terms.';
  if (Buffer.byteLength(JSON.stringify(out)) <= limit) return out;

  // Preserve all gates, counts, flags and exact releases even on the largest batches.
  out.meta.advisory_preview_limit = 1;
  for (const report of out.packages) {
    const sec = report.security;
    const first = sec.top_vuln_ids[0];
    sec.top_vuln_ids = first ? [first] : [];
    if (first && sec.known_fixes?.[first]) sec.known_fixes = { [first]: sec.known_fixes[first] };
    else delete sec.known_fixes;
    if (report.license.tier === 'UNKNOWN_NEEDS_REVIEW' && report.license.spdx_or_raw) {
      report.license.spdx_or_raw = null;
      report.flags.push('RAW_LICENSE_OMITTED');
    }
  }
  return out;
}

export function evaluateOssPackageHealth(params: {
  input: OssPackageHealthInput;
  registryResults: Array<RegistryPackageEvidence | null>;
  osvResult: OsvBatchResult | null;
  cacheHits: number;
  latencyMs: number;
  nowMs?: number;
}): OssPackageHealthOutput {
  const { input, registryResults, osvResult, cacheHits, latencyMs } = params;
  const nowMs = params.nowMs ?? Date.now();
  const live = input.include_live_lookup;

  const fixFloors: (string | undefined)[] = [];
  const reports: PackageAuditReport[] = input.packages.map((pkg, idx): PackageAuditReport => {
    // Never fill a failed live check with a caller assertion or call it checked.
    const reg = live ? registryResults[idx] : undefined;
    const project = live ? reg : input.supplied_projects?.[idx];
    const supplied = live ? undefined : pkg.provided_metadata;
    const manifest = supplied?.npm_manifest;
    const manifestLicense = typeof manifest?.license === 'string' ? manifest.license : manifest?.license?.type;
    const status = reg?.status ?? (supplied ? 'PROVIDED_ONLY' : 'UNAVAILABLE');
    const missing = status === 'NOT_FOUND';
    const latest = reg?.latestVersion ?? supplied?.latest_version ?? null;
    const unboundSnapshot = !live && pkg.version && latest && latest !== pkg.version && !supplied?.checked_version;
    const resolved = missing || unboundSnapshot ? null : live ? reg?.resolvedVersion ?? latest
      : supplied?.checked_version ?? pkg.version ?? latest;
    const unknownPin = !resolved || Boolean(pkg.version && resolved !== pkg.version);
    const flags: string[] = [];

    const license = classifyCommercialLicense(reg?.license ?? manifestLicense ?? supplied?.license ?? null, input.allow_copyleft);
    const licenseConflict = !license.commercial_safe && license.tier !== 'UNKNOWN_NEEDS_REVIEW';
    const licenseBlock = licenseConflict && license.tier !== 'WEAK_COPYLEFT';
    const publishedAt = reg?.lastPublishedDate ?? supplied?.last_published_date;
    const publishedMs = publishedAt ? Date.parse(publishedAt) : NaN;
    const published = Number.isFinite(publishedMs) ? new Date(publishedMs).toISOString().slice(0, 10) : null;
    const days = ageDays(published, nowMs);
    const stale = days !== null && days > input.max_stale_days;
    const yanked = reg?.yanked ?? supplied?.yanked ?? false;
    const deprecated = yanked || Boolean(reg?.deprecated || supplied?.deprecated || supplied?.deprecation_message || manifest?.deprecated);
    const unknownDeprecation = !live && supplied?.deprecated === undefined && !supplied?.deprecation_message;
    const maintainers = reg?.maintainerCount ?? supplied?.maintainer_count ?? null;
    const singleMaintainer = maintainers !== null && maintainers <= 1;
    const score = reg?.openssfScore ?? supplied?.openssf_score ?? null;
    const lowScore = score !== null && score < input.min_openssf_score;
    const missingScore = input.min_openssf_score > 0 && score === null;
    const scoreAge = ageDays(project?.scorecardDate ?? null, nowMs);
    const staleScore = input.min_openssf_score > 0 && score !== null && !!(project?.scorecardDate || project?.scorecardRepository)
      && (scoreAge === null || scoreAge > 365);

    const liveRow = live && !missing && !unknownPin && osvResult?.status === 'CHECKED' ? osvResult.vulnsByIndex[idx] : undefined;
    const suppliedRow = supplied?.known_vulns?.map(v => ({ id: v.id, severity: v.severity, fixedVersion: v.fixed_version }));
    const osvStatus = missing ? 'SKIPPED' : liveRow ? 'CHECKED' : suppliedRow ? 'PROVIDED' : live ? 'UNAVAILABLE' : 'SKIPPED';
    const records = liveRow ?? suppliedRow ?? [];
    const vulns = distinctFindings(records);
    const severe = vulns.filter(v => severityRank[v.severity] >= severityRank.HIGH).length;
    const unknownCount = vulns.filter(v => v.severity === 'UNKNOWN').length;
    const top = vulns.slice(0, 5);
    // The preview is bounded independently of the upgrade decision.
    let floor = !unknownPin ? resolved : null;
    for (const { fixedVersion } of vulns) {
      if (floor && fixedVersion && isNewerRelease(pkg.ecosystem, fixedVersion, floor)) floor = fixedVersion;
    }
    fixFloors[idx] = floor && floor !== resolved ? floor : undefined;
    const fixes = top.filter(v => v.fixedVersion && resolved && !unknownPin
      && isNewerRelease(pkg.ecosystem, v.fixedVersion, resolved)).slice(0, 3);
    const latestRow = liveRow ? osvResult?.latestByIndex?.[idx] : undefined;
    const latestCount = latestRow && distinctFindings(latestRow).length;
    const checked = supplied?.checked_at ?? reg?.checkedAt;
    const captured = checked ? Date.parse(checked) : nowMs;
    const invalidTime = !Number.isFinite(captured) || captured > nowMs || nowMs - captured > DAY ||
      (publishedAt != null && (!Number.isFinite(publishedMs) || publishedMs > captured)) ||
      !!(input.npm_lock && reg?.releasePublishedAt != null && !(Date.parse(reg.releasePublishedAt) <= captured));
    const install = !missing ? checkInstall(input, idx, resolved ?? null, reg ?? undefined, invalidTime || !checked) : undefined;
    const staleEvidence = invalidTime || !checked && !!install;
    const conflict = !!(manifestLicense && supplied?.license && manifestLicense !== supplied.license)
      || !!(reg?.manifest && (reg.manifest.name !== pkg.name || reg.manifest.version !== resolved))
      || !!(manifest?.deprecated && supplied?.deprecated === false);
    const repository = input.release_checks?.repositories?.find(r => r.package_index === idx);
    const repositoryAge = repository && ageDays(input.release_checks!.as_of, nowMs);
    // An indexed archive or migration record concerns the source project.
    // A different release number by itself cannot prove an independent repository.
    const relatedArchive = input.release_checks?.repositories?.some(r => {
      if (r.package_index === idx || !(r.archived || r.verified_successor)) return false;
      const other = input.packages[r.package_index]!;
      return other.ecosystem === pkg.ecosystem &&
        canonicalName(other.ecosystem, other.name) === canonicalName(pkg.ecosystem, pkg.name);
    });
    const unresolvedRepo = repository && (!repository.official_link_verified || repository.archived === undefined ||
      repositoryAge == null || repositoryAge > 7) || relatedArchive ||
      !!(install && input.min_openssf_score > 0 && project?.repositoryLink === 'UNVERIFIED_METADATA');
    const retired = repository?.official_link_verified && (repository.archived || !!repository.verified_successor);
    const canTestDefault = !install && !repository && latest && resolved && stableCandidate(pkg.ecosystem, latest)
      && isNewerRelease(pkg.ecosystem, latest, resolved)
      && latestCount === 0 && reg?.latestDeprecated === false
      && classifyCommercialLicense(reg.latestLicense ?? null, input.allow_copyleft).commercial_safe;

    let verdict: PackageAuditReport['verdict'];
    let risk: PackageAuditReport['risk_level'];
    let action: PackageAuditReport['next_action'];
    if (missing) {
      const absentPin = Boolean(pkg.version && latest);
      flags.push(absentPin ? 'REQUESTED_VERSION_NOT_FOUND' : 'PACKAGE_NOT_FOUND_IN_REGISTRY_SLOPSQUAT_RISK');
      verdict = 'BLOCK_RECOMMENDED';
      risk = absentPin ? 'HIGH' : 'CRITICAL';
      action = absentPin ? 'VERIFY_VERSION' : 'VERIFY_PACKAGE';
    } else {
      if (status === 'UNAVAILABLE') flags.push('REGISTRY_UNAVAILABLE');
      if (unknownPin) flags.push(unboundSnapshot ? 'SNAPSHOT_VERSION_UNCONFIRMED' : 'RELEASE_UNVERIFIED');
      if (osvStatus === 'UNAVAILABLE' || osvStatus === 'SKIPPED') flags.push('ADVISORIES_NOT_CHECKED');
      if (yanked) flags.push('RELEASE_YANKED');
      else if (deprecated) flags.push('PACKAGE_DEPRECATED');
      else if (unknownDeprecation) flags.push('DEPRECATION_NOT_CHECKED');
      if (vulns.length) flags.push(severe ? 'KNOWN_HIGH_OR_CRITICAL_VULNS' : 'KNOWN_VULNERABILITIES');
      if (unknownCount) flags.push('ADVISORY_SEVERITY_UNKNOWN');
      if (licenseConflict) flags.push('COPYLEFT_POLICY_CONFLICT:' + license.tier);
      else if (!license.commercial_safe) flags.push('UNKNOWN_OR_MISSING_LICENSE');
      else if (license.tier !== 'PERMISSIVE') flags.push('COPYLEFT_OBLIGATIONS');
      if (days === null) flags.push('PUBLISH_DATE_UNVERIFIED');
      else if (stale) flags.push('STALE_MAINTENANCE');
      if (singleMaintainer) flags.push('SINGLE_MAINTAINER_BUS_FACTOR');
      if (missingScore) flags.push('OPENSSF_SCORE_UNAVAILABLE');
      if (staleScore) flags.push('OPENSSF_SCORE_STALE');
      if (lowScore) flags.push('LOW_OPENSSF_SCORECARD');
      if (install && install.status !== 'COMPATIBLE') flags.push('INSTALL_' + install.status);
      if (staleEvidence) flags.push(checked ? 'INVALID_OR_STALE_EVIDENCE' : 'CHECK_TIME_MISSING');
      if (conflict) flags.push('CONFLICTING_RELEASE_EVIDENCE');
      if (unresolvedRepo) flags.push('REPOSITORY_EVIDENCE_UNRESOLVED');
      if (retired) flags.push('REPOSITORY_ARCHIVED_OR_MIGRATED');

      const gaps = status === 'UNAVAILABLE' || unknownPin || !liveRow && !suppliedRow ||
        unknownDeprecation || days === null || missingScore || staleScore || staleEvidence || conflict ||
        unresolvedRepo || install?.status === 'INCOMPLETE';
      const maintenanceReview = stale || lowScore || maintainers === 0 || retired;
      if (severe || licenseBlock || yanked || install?.status === 'INCOMPATIBLE') {
        verdict = 'BLOCK_RECOMMENDED';
        risk = severe || license.tier === 'AGPL_OR_SOURCE_AVAILABLE' ? 'CRITICAL' : 'HIGH';
      } else if (vulns.length || deprecated || !license.commercial_safe || maintenanceReview) {
        verdict = 'REVIEW_REQUIRED';
        risk = vulns.length || deprecated ? 'HIGH' : 'MEDIUM';
      } else if (gaps) {
        verdict = 'UNVERIFIED';
        risk = 'MEDIUM';
      } else {
        verdict = 'APPROVED';
        risk = 'LOW';
      }
      if (canTestDefault && (vulns.length || deprecated || licenseConflict)) action = 'TEST_LATEST';
      else if (deprecated) action = 'REPLACE';
      else if (severe || vulns.length && !licenseBlock) action = 'REVIEW_ADVISORIES';
      else if (!license.commercial_safe) action = 'RESOLVE_LICENSE';
      else if (gaps) action = 'COMPLETE_EVIDENCE';
      else if (install?.status === 'INCOMPATIBLE') action = 'REPLACE';
      else if (maintenanceReview) action = 'REVIEW_MAINTENANCE';
      else action = 'PIN';
    }

    return {
      ecosystem: pkg.ecosystem, name: pkg.name, requested_version: pkg.version ?? null,
      resolved_version: resolved, latest_version: latest, registry_status: status,
      verdict, risk_level: risk, next_action: action, license,
      ...(install && { install_check: install }),
      maintenance: {
        last_published_date: published, days_since_publish: days, is_stale: stale, deprecated,
        maintainer_count: maintainers, bus_factor_risk: singleMaintainer, ...(yanked && { yanked: true }),
      },
      security: {
        osv_status: osvStatus, vuln_count: vulns.length, critical_or_high_count: severe,
        ...(records.length !== vulns.length && { source_advisory_count: records.length }),
        top_vuln_ids: top.map(v => v.id), openssf_score: score,
        ...(project?.scorecardDate && { scorecard_date: project.scorecardDate }),
        ...(project?.scorecardRepository && { scorecard_repository: project.scorecardRepository, repository_link: project.repositoryLink }),
        ...(unknownCount && { unknown_severity_count: unknownCount }),
        ...(latestCount !== undefined && { latest_vuln_count: latestCount }),
        ...(fixes.length && { known_fixes: Object.fromEntries(fixes.map(v => [v.id, v.fixedVersion!])) }),
      },
      flags,
    };
  });

  compareCheckedReleases(reports, fixFloors);
  const blocked = reports.filter(r => r.verdict === 'BLOCK_RECOMMENDED').length;
  const release = input.release_checks && checkRelease(input.release_checks);
  const review = reports.filter(r => r.verdict === 'REVIEW_REQUIRED').length;
  const unverified = reports.filter(r => r.verdict === 'UNVERIFIED').length;
  const oldest = registryResults.map(r => r?.checkedAt).filter((v): v is string => !!v).sort()[0];
  const actionable = reports.filter(r => r.verdict !== 'APPROVED')
    .sort((a, b) => severityRank[b.risk_level] - severityRank[a.risk_level]);
  return compactBatch({
    meta: {
      schema_version: '1.0', rules_version: RULES_VERSION, live_lookup_enabled: live, cache_hits: cacheHits,
      latency_ms: latencyMs, ...(live && { checked_at: new Date(nowMs).toISOString() }),
      ...(live && oldest && { oldest_registry_at: oldest }),
    },
    ...(release && { release_checks: release }),
    overall_verdict: blocked ? 'BLOCK_RECOMMENDED' : review ? 'REVIEW_REQUIRED' : unverified ? 'UNVERIFIED'
      : release?.review ? 'REVIEW_REQUIRED' : 'APPROVED',
    summary: {
      total_packages: reports.length, approved: reports.length - blocked - review - unverified,
      review_required: review, blocked, unverified,
      total_vulns_found: reports.reduce((sum, r) => sum + r.security.vuln_count, 0),
      copyleft_violations: reports.filter(r => !r.license.commercial_safe && r.license.tier !== 'UNKNOWN_NEEDS_REVIEW').length,
    },
    packages: reports,
    action_checklist: actionable.length ? [...new Set(actionable.map(checklistItem))].slice(0, 4)
      : release?.review ? ['Review the runtime, repository, Cargo lock or SDK findings before releasing.']
      : ['Pin the resolved versions in the lockfile and check transitive dependencies separately.'],
    disclaimer: (live ? 'Registry, OSV and deps.dev' : 'Caller snapshots only') +
      '. Direct releases only. Reported fixes require retesting. License policy is not legal advice.',
  }, ossResponseLimit(input));
}
