import { resolveAsOfDate } from '../../core/temporal-rules.js';
import type {
  AppSdkPrivacyDiffInput,
  AppSdkPrivacyDiffOutput,
  LockfileFormat,
  SdkEntryInput,
} from './schema.js';

export interface AppleRequiredReasonApiRule {
  id: string;
  short_name: string;
  common_reasons: string[];
  description: string;
}

export interface SdkPrivacyRule {
  canonical_id: string;
  display_name: string;
  category: string;
  aliases: string[];
  apple_manifest_required: boolean;
  apple_signature_required: boolean;
  tracking_risk: 'LOW' | 'MEDIUM' | 'HIGH';
  typical_required_reason_apis: string[];
  apple_app_privacy: string[];
  google_play_data_safety: string[];
  config_caveat: string;
}

export interface AppSdkPrivacyRules {
  version: string;
  effective_as_of: string;
  source_note: string;
  apple_required_reason_api_categories: AppleRequiredReasonApiRule[];
  sdks: SdkPrivacyRule[];
}

export interface NormalizedSdkMap {
  format: string;
  entries: Map<string, { name: string; version: string | null }>;
}

const POD_LINE_RE = /^  - ([^\s(:]+)(?: \(([^)]+)\))?/;
const GRADLE_COORD_RE = /([a-zA-Z0-9_.-]+:[a-zA-Z0-9_.-]+)(?::([a-zA-Z0-9_.+-]+))?/;
const PUBSPEC_PKG_RE = /^  ([a-zA-Z0-9_.-]+):\s*$/;
const PUBSPEC_VER_RE = /^    version:\s*["']?([^"'\s]+)["']?/;

function normalizeSdkKey(raw: string): string {
  const cleaned = raw.trim().replace(/^["']|["']$/g, '');
  // Preserve Gradle group:artifact if present; strip Podfile subspec (e.g. Sentry/Core -> Sentry)
  if (cleaned.includes(':')) {
    return cleaned.toLowerCase();
  }
  const slashIdx = cleaned.indexOf('/');
  if (slashIdx > 0 && !cleaned.startsWith('@')) {
    return cleaned.slice(0, slashIdx).toLowerCase();
  }
  return cleaned.toLowerCase();
}

function normalizeLabel(label: string): string {
  return label.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

function detectFormat(text: string, hint: LockfileFormat): Exclude<LockfileFormat, 'auto'> {
  if (hint !== 'auto') return hint;
  const trimmed = text.trim();
  if (trimmed.startsWith('{')) {
    if (trimmed.includes('"pins"')) return 'package_resolved';
    return 'package_json';
  }
  if (/^PODS:/m.test(trimmed)) return 'podfile_lock';
  if (/^packages:/m.test(trimmed) && /^\s+dependency:/m.test(trimmed)) return 'pubspec_lock';
  return 'gradle';
}

function parsePodfileLock(text: string): SdkEntryInput[] {
  const results: SdkEntryInput[] = [];
  let inPods = false;
  for (const rawLine of text.split(/\r?\n/)) {
    if (/^[A-Z][A-Z0-9 _]+:/.test(rawLine)) {
      inPods = rawLine.startsWith('PODS:');
      continue;
    }
    if (!inPods) continue;
    const match = POD_LINE_RE.exec(rawLine);
    if (!match) continue;
    const podName = match[1]!.replace(/^["']|["']$/g, '');
    const version = match[2]?.trim();
    const rootName = podName.includes('/') ? podName.slice(0, podName.indexOf('/')) : podName;
    results.push({ name: rootName, version });
  }
  return results;
}

function parsePackageResolved(text: string): SdkEntryInput[] {
  try {
    const parsed = JSON.parse(text) as {
      pins?: Array<{ identity?: string; package?: string; state?: { version?: string; revision?: string } }>;
      object?: {
        pins?: Array<{ identity?: string; package?: string; state?: { version?: string; revision?: string } }>;
      };
    };
    const pins = parsed.pins ?? parsed.object?.pins ?? [];
    const results: SdkEntryInput[] = [];
    for (const pin of pins) {
      const name = (pin.identity ?? pin.package ?? '').trim();
      if (!name) continue;
      results.push({ name, version: pin.state?.version ?? pin.state?.revision?.slice(0, 8) });
    }
    return results;
  } catch {
    return [];
  }
}

function parsePackageJson(text: string): SdkEntryInput[] {
  try {
    const parsed = JSON.parse(text) as {
      dependencies?: Record<string, string>;
      devDependencies?: Record<string, string>;
    };
    const results: SdkEntryInput[] = [];
    for (const bucket of [parsed.dependencies, parsed.devDependencies]) {
      if (!bucket || typeof bucket !== 'object') continue;
      for (const [name, version] of Object.entries(bucket)) {
        if (typeof version === 'string') {
          results.push({ name, version: version.replace(/^[\^~]/, '') });
        }
      }
    }
    return results;
  } catch {
    return [];
  }
}

function parsePubspecLock(text: string): SdkEntryInput[] {
  const results: SdkEntryInput[] = [];
  let currentPkg: string | null = null;
  for (const rawLine of text.split(/\r?\n/)) {
    const pkgMatch = PUBSPEC_PKG_RE.exec(rawLine);
    if (pkgMatch) {
      currentPkg = pkgMatch[1]!;
      continue;
    }
    if (currentPkg) {
      const verMatch = PUBSPEC_VER_RE.exec(rawLine);
      if (verMatch) {
        results.push({ name: currentPkg, version: verMatch[1]! });
        currentPkg = null;
      }
    }
  }
  return results;
}

function parseGradleText(text: string): SdkEntryInput[] {
  const results: SdkEntryInput[] = [];
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#') || line.startsWith('//') || line.startsWith('empty=')) continue;
    const cleaned = line.split('=')[0]!.trim();
    const match = GRADLE_COORD_RE.exec(cleaned);
    if (!match) continue;
    results.push({ name: match[1]!, version: match[2] });
  }
  return results;
}

function parseDependencies(
  arrayInput: SdkEntryInput[] | undefined,
  lockfileText: string | undefined,
  formatHint: LockfileFormat,
): NormalizedSdkMap {
  const entries = new Map<string, { name: string; version: string | null }>();
  let detectedFormat = arrayInput && arrayInput.length > 0 ? 'structured_array' : 'none';

  const pushEntry = (item: SdkEntryInput) => {
    const key = normalizeSdkKey(item.name);
    if (!key) return;
    if (!entries.has(key)) {
      entries.set(key, { name: item.name.trim(), version: item.version?.trim() || null });
    }
  };

  if (lockfileText && lockfileText.trim().length > 0) {
    const fmt = detectFormat(lockfileText, formatHint);
    detectedFormat = arrayInput && arrayInput.length > 0 ? `${fmt}+structured_array` : fmt;
    let parsed: SdkEntryInput[] = [];
    if (fmt === 'podfile_lock') parsed = parsePodfileLock(lockfileText);
    else if (fmt === 'package_resolved') parsed = parsePackageResolved(lockfileText);
    else if (fmt === 'package_json') parsed = parsePackageJson(lockfileText);
    else if (fmt === 'pubspec_lock') parsed = parsePubspecLock(lockfileText);
    else parsed = parseGradleText(lockfileText);
    for (const item of parsed.slice(0, 250)) {
      pushEntry(item);
    }
  }

  if (arrayInput) {
    for (const item of arrayInput) {
      pushEntry(item);
    }
  }

  return { format: detectedFormat, entries };
}

export class SdkRuleMatcher {
  private readonly aliasToRule: Map<string, SdkPrivacyRule>;

  constructor(rules: AppSdkPrivacyRules) {
    this.aliasToRule = new Map();
    for (const rule of rules.sdks) {
      for (const alias of rule.aliases) {
        this.aliasToRule.set(alias.toLowerCase(), rule);
      }
    }
  }

  match(rawName: string): SdkPrivacyRule | null {
    const key = normalizeSdkKey(rawName);
    const exact = this.aliasToRule.get(key);
    if (exact) return exact;

    // Gradle artifact segment fallback (e.g., com.google.firebase:firebase-analytics -> firebase-analytics)
    if (key.includes(':')) {
      const artifact = key.split(':')[1]!;
      const artMatch = this.aliasToRule.get(artifact);
      if (artMatch) return artMatch;
    }

    // Scoped npm package suffix fallback (e.g., @sentry/react-native already indexed; check base token)
    const stripped = key.replace(/^@[^/]+\//, '');
    const strippedMatch = this.aliasToRule.get(stripped);
    if (strippedMatch) return strippedMatch;

    // Compact alphanumeric match (e.g. Firebase_Analytics vs firebaseanalytics)
    const compact = key.replace(/[^a-z0-9]/g, '');
    for (const [alias, rule] of this.aliasToRule.entries()) {
      if (alias.replace(/[^a-z0-9]/g, '') === compact && compact.length >= 5) {
        return rule;
      }
    }
    return null;
  }
}

function isDeclared(targetType: string, declaredNormalized: Set<string>): boolean {
  const norm = normalizeLabel(targetType);
  if (declaredNormalized.has(norm)) return true;
  // Also match leaf label after ">" (e.g. "Crash Data" matches "Diagnostics > Crash Data")
  const parts = targetType.split('>').map((p) => normalizeLabel(p));
  const leaf = parts[parts.length - 1] ?? '';
  if (leaf && declaredNormalized.has(leaf)) return true;
  for (const decl of declaredNormalized) {
    if (decl.length >= 6 && (norm.includes(decl) || decl.includes(norm))) {
      return true;
    }
  }
  return false;
}

export function evaluateAppSdkPrivacyDiff(
  input: AppSdkPrivacyDiffInput,
  rules: AppSdkPrivacyRules,
  matcher: SdkRuleMatcher,
): Omit<AppSdkPrivacyDiffOutput, 'meta' | 'disclaimer'> & { as_of_date: string } {
  const asOfDate = resolveAsOfDate(input.as_of_date);
  const oldParsed = parseDependencies(input.old_sdks, input.old_lockfile_text, input.lockfile_format);
  const newParsed = parseDependencies(input.new_sdks, input.new_lockfile_text, input.lockfile_format);

  const addedSdks: AppSdkPrivacyDiffOutput['dependency_diff']['added_sdks'] = [];
  const upgradedSdks: AppSdkPrivacyDiffOutput['dependency_diff']['upgraded_sdks'] = [];
  const removedSdks: AppSdkPrivacyDiffOutput['dependency_diff']['removed_sdks'] = [];
  const unrecognizedAdded: string[] = [];
  let unchangedCount = 0;

  const mandatoryManifestSdks: AppSdkPrivacyDiffOutput['apple_manifest_audit']['mandatory_manifest_sdks'] = [];
  const attTrackingReviewSet = new Set<string>();
  const requiredReasonApiSet = new Set<string>();
  const appleTypeTriggers = new Map<string, Set<string>>();
  const googleTypeTriggers = new Map<string, Set<string>>();
  const configCaveats = new Map<string, string>();
  const findings: AppSdkPrivacyDiffOutput['findings'] = [];

  const iosApplicable = input.platform === 'ios' || input.platform === 'cross_platform';
  const androidApplicable = input.platform === 'android' || input.platform === 'cross_platform';

  for (const [key, entry] of newParsed.entries.entries()) {
    const oldEntry = oldParsed.entries.get(key);
    const matched = matcher.match(entry.name);

    let status: 'ADDED' | 'UPGRADED' | 'EXISTING_ACTIVE' = 'EXISTING_ACTIVE';
    if (!oldEntry) {
      status = 'ADDED';
      addedSdks.push({
        name: entry.name,
        version: entry.version,
        matched_rule_id: matched?.canonical_id ?? null,
        category: matched?.category ?? null,
        apple_manifest_required: matched?.apple_manifest_required ?? false,
        tracking_risk: matched?.tracking_risk ?? 'UNKNOWN',
      });
      if (!matched && unrecognizedAdded.length < 25) {
        unrecognizedAdded.push(entry.name);
      }
    } else if (oldEntry.version && entry.version && oldEntry.version !== entry.version) {
      status = 'UPGRADED';
      upgradedSdks.push({
        name: entry.name,
        old_version: oldEntry.version,
        new_version: entry.version,
        matched_rule_id: matched?.canonical_id ?? null,
        apple_manifest_required: matched?.apple_manifest_required ?? false,
      });
    } else {
      unchangedCount += 1;
    }

    if (!matched) continue;

    if (iosApplicable && matched.apple_manifest_required) {
      mandatoryManifestSdks.push({
        sdk_name: entry.name,
        matched_name: matched.display_name,
        signature_required: matched.apple_signature_required,
        status,
        typical_required_reason_apis: matched.typical_required_reason_apis,
      });
    }

    if (iosApplicable) {
      for (const api of matched.typical_required_reason_apis) {
        requiredReasonApiSet.add(api);
      }
      if (matched.tracking_risk === 'HIGH') {
        attTrackingReviewSet.add(entry.name);
      }
    }

    // Track store declaration triggers across active SDKs (prioritizing newly added & active)
    if (iosApplicable) {
      for (const dt of matched.apple_app_privacy) {
        let set = appleTypeTriggers.get(dt);
        if (!set) {
          set = new Set();
          appleTypeTriggers.set(dt, set);
        }
        set.add(entry.name);
      }
    }
    if (androidApplicable) {
      for (const dt of matched.google_play_data_safety) {
        let set = googleTypeTriggers.get(dt);
        if (!set) {
          set = new Set();
          googleTypeTriggers.set(dt, set);
        }
        set.add(entry.name);
      }
    }
    if ((status === 'ADDED' || status === 'UPGRADED' || oldParsed.entries.size === 0) && !configCaveats.has(matched.display_name)) {
      configCaveats.set(matched.display_name, matched.config_caveat);
    }
  }

  for (const [key, oldEntry] of oldParsed.entries.entries()) {
    if (!newParsed.entries.has(key)) {
      const matched = matcher.match(oldEntry.name);
      removedSdks.push({
        name: oldEntry.name,
        version: oldEntry.version,
        matched_rule_id: matched?.canonical_id ?? null,
      });
    }
  }

  // Evaluate iOS PrivacyInfo.xcprivacy Required Reason API gaps
  const declaredApis = new Set(
    (input.ios_privacy_manifest?.declared_required_reason_apis ?? []).map((a) => a.trim()),
  );
  const missingRequiredReasonApis = iosApplicable
    ? [...requiredReasonApiSet].filter((api) => !declaredApis.has(api))
    : [];

  if (iosApplicable) {
    const addedMandatory = mandatoryManifestSdks.filter((s) => s.status === 'ADDED');
    if (addedMandatory.length > 0) {
      findings.push({
        code: 'APPLE_MANDATORY_SDK_PRIVACY_MANIFEST_ADDED',
        severity: 'HIGH',
        message: `Added ${addedMandatory.length} SDK(s) on Apple's mandatory privacy-manifest & signature list (${addedMandatory.map((s) => s.sdk_name).join(', ')}). Confirm signed XCFrameworks with bundled PrivacyInfo.xcprivacy to avoid App Store Connect ITMS-91061 rejections.`,
      });
    }
    if (input.ios_privacy_manifest && missingRequiredReasonApis.length > 0) {
      findings.push({
        code: 'IOS_REQUIRED_REASON_API_GAP',
        severity: 'CRITICAL',
        message: `App/SDK dependencies typically invoke Required Reason APIs absent from ios_privacy_manifest: ${missingRequiredReasonApis.join(', ')}. Verify SDK manifests or add approved reason codes to avoid ITMS-91053.`,
      });
    }
    if (
      attTrackingReviewSet.size > 0 &&
      input.ios_privacy_manifest?.declared_tracking === false
    ) {
      findings.push({
        code: 'IOS_TRACKING_DECLARATION_CONFLICT_RISK',
        severity: 'HIGH',
        message: `High-tracking-risk SDK(s) (${[...attTrackingReviewSet].join(', ')}) are present while ios_privacy_manifest.declared_tracking is false. Verify ATT gating, IDFA usage, and NSPrivacyTracking.`,
      });
    }
  }

  // Evaluate Store Declaration Deltas (Apple App Privacy + Google Play Data Safety)
  const declaredAppleSet = new Set(input.current_apple_app_privacy.map(normalizeLabel));
  const declaredGoogleSet = new Set(input.current_google_play_data_safety.map(normalizeLabel));

  const appleToVerify = [...appleTypeTriggers.entries()].map(([dataType, sdks]) => {
    const declared = isDeclared(dataType, declaredAppleSet);
    return {
      data_type: dataType,
      triggered_by_sdks: [...sdks],
      already_declared: declared,
      action: declared
        ? ('ALREADY_DECLARED_VERIFY_SCOPE' as const)
        : ('ADD_OR_CONFIRM_IN_APP_STORE_CONNECT' as const),
    };
  });

  const googleToVerify = [...googleTypeTriggers.entries()].map(([dataType, sdks]) => {
    const declared = isDeclared(dataType, declaredGoogleSet);
    return {
      data_type: dataType,
      triggered_by_sdks: [...sdks],
      already_declared: declared,
      action: declared
        ? ('ALREADY_DECLARED_VERIFY_SCOPE' as const)
        : ('ADD_OR_CONFIRM_IN_PLAY_CONSOLE' as const),
    };
  });

  const missingAppleCount = appleToVerify.filter((x) => !x.already_declared).length;
  const missingGoogleCount = googleToVerify.filter((x) => !x.already_declared).length;

  if (missingAppleCount > 0) {
    findings.push({
      code: 'APPLE_APP_PRIVACY_DELTA_DETECTED',
      severity: 'HIGH',
      message: `${missingAppleCount} Apple App Privacy data type(s) linked to active/added SDKs are not in current_apple_app_privacy.`,
    });
  }
  if (missingGoogleCount > 0) {
    findings.push({
      code: 'GOOGLE_PLAY_DATA_SAFETY_DELTA_DETECTED',
      severity: 'HIGH',
      message: `${missingGoogleCount} Google Play Data Safety data type(s) linked to active/added SDKs are not in current_google_play_data_safety.`,
    });
  }

  // Cross-store parity checks (when platform is cross_platform and both store declarations are evaluated)
  const crossStoreParityWarnings: AppSdkPrivacyDiffOutput['store_declaration_deltas']['cross_store_parity_warnings'] = [];
  if (input.platform === 'cross_platform') {
    const appleHasDeviceId = appleToVerify.some((x) => x.data_type.includes('Device ID') && x.already_declared);
    const googleHasDeviceId = googleToVerify.some((x) => x.data_type.includes('Device or other IDs') && x.already_declared);
    if (appleHasDeviceId !== googleHasDeviceId && (appleToVerify.some((x) => x.data_type.includes('Device ID')) || googleToVerify.some((x) => x.data_type.includes('Device or other IDs')))) {
      crossStoreParityWarnings.push({
        code: 'CROSS_STORE_DEVICE_ID_PARITY_GAP',
        message:
          appleHasDeviceId
            ? 'Device ID is declared in Apple App Privacy but omitted in Google Play Data Safety ("Device or other IDs").'
            : 'Device or other IDs is declared in Google Play Data Safety but omitted in Apple App Privacy ("Identifiers > Device ID").',
      });
    }

    const appleHasCrash = appleToVerify.some((x) => x.data_type.includes('Crash Data') && x.already_declared);
    const googleHasCrash = googleToVerify.some((x) => x.data_type.includes('Crash logs') && x.already_declared);
    if (appleHasCrash !== googleHasCrash && (appleToVerify.some((x) => x.data_type.includes('Crash Data')) || googleToVerify.some((x) => x.data_type.includes('Crash logs')))) {
      crossStoreParityWarnings.push({
        code: 'CROSS_STORE_CRASH_DATA_PARITY_GAP',
        message:
          appleHasCrash
            ? 'Crash Data is declared on Apple App Store but missing from Google Play Data Safety ("Crash logs").'
            : 'Crash logs is declared on Google Play Data Safety but missing from Apple App Privacy ("Diagnostics > Crash Data").',
      });
    }
  }

  if (unrecognizedAdded.length > 0) {
    findings.push({
      code: 'UNRECOGNIZED_ADDED_SDKS_MANUAL_REVIEW',
      severity: 'INFO',
      message: `${unrecognizedAdded.length} newly added dependency/dependencies are outside the curated privacy catalog (${unrecognizedAdded.slice(0, 6).join(', ')}); inspect vendor privacy docs before release.`,
    });
  }

  if (removedSdks.length > 0) {
    findings.push({
      code: 'REMOVED_SDKS_DECLARATION_PRUNE_OPPORTUNITY',
      severity: 'INFO',
      message: `Removed ${removedSdks.length} SDK(s) (${removedSdks.slice(0, 5).map((s) => s.name).join(', ')}); review whether obsolete store data disclosures can be pruned.`,
    });
  }

  const hasCritical = findings.some((f) => f.severity === 'CRITICAL');
  const hasHigh = findings.some((f) => f.severity === 'HIGH');
  const hasParity = crossStoreParityWarnings.length > 0;

  let verdict: AppSdkPrivacyDiffOutput['verdict'];
  let riskLevel: AppSdkPrivacyDiffOutput['risk_level'];

  if (hasCritical) {
    verdict = 'APPLE_MANIFEST_OR_STORE_BLOCKER';
    riskLevel = 'CRITICAL';
  } else if (hasHigh || hasParity) {
    verdict =
      iosApplicable && (mandatoryManifestSdks.some((s) => s.status === 'ADDED') || missingAppleCount > 0)
        ? 'APPLE_MANIFEST_OR_STORE_BLOCKER'
        : 'DECLARATION_REVIEW_REQUIRED';
    riskLevel = 'HIGH';
  } else if (unrecognizedAdded.length > 0 || upgradedSdks.length > 0) {
    verdict = 'DECLARATION_REVIEW_REQUIRED';
    riskLevel = 'MEDIUM';
  } else {
    verdict = 'NO_PRIVACY_DELTA';
    riskLevel = 'LOW';
  }

  return {
    as_of_date: asOfDate,
    verdict,
    risk_level: riskLevel,
    dependency_diff: {
      detected_format: newParsed.format,
      old_count: oldParsed.entries.size,
      new_count: newParsed.entries.size,
      unchanged_count: unchangedCount,
      added_sdks: addedSdks,
      upgraded_sdks: upgradedSdks,
      removed_sdks: removedSdks,
      unrecognized_added_sdks: unrecognizedAdded,
    },
    apple_manifest_audit: {
      applicable: iosApplicable,
      mandatory_manifest_sdks: mandatoryManifestSdks,
      missing_required_reason_apis: missingRequiredReasonApis,
      att_tracking_review_sdks: [...attTrackingReviewSet],
    },
    store_declaration_deltas: {
      apple_app_privacy_to_verify: appleToVerify,
      google_play_data_safety_to_verify: googleToVerify,
      cross_store_parity_warnings: crossStoreParityWarnings,
    },
    config_verification_notes: [...configCaveats.entries()].map(([sdk, caveat]) => ({
      sdk,
      caveat,
    })),
    findings,
  };
}
