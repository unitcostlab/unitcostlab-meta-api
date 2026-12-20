import { z } from 'zod';
import { isValidIsoDate } from '../../core/temporal-rules.js';
import { ReleaseDecisionSchema, ReleaseFindingSchema, type ReleaseGate } from '../../core/release-gate.js';
import { expectInput, InputIssue, keyOf, MAX_PACKAGES, parseDependencies } from './dependencies.js';
import { parseManifest, type PrivacyManifest } from './manifest.js';

export const APP_PLATFORMS = ['ios', 'android', 'cross_platform'] as const;
export type AppPlatform = (typeof APP_PLATFORMS)[number];
export const LOCKFILE_FORMATS = ['auto', 'podfile_lock', 'package_resolved', 'gradle', 'pubspec_lock', 'package_json'] as const;
export type LockfileFormat = (typeof LOCKFILE_FORMATS)[number];

const sdkName = z.string().trim().min(1).max(160);
const labels = z.array(z.string().trim().min(1).max(120)).max(80);
const apiUsage = z.array(z.string().trim().min(1).max(120)).max(40);
const manifestText = z.string().trim().min(1).max(16_000);
export const SdkEntrySchema = z.object({
  name: sdkName,
  version: z.string().trim().max(64).optional(),
  platform: z.enum(APP_PLATFORMS).optional().describe('Platform of this SDK when combining iOS and Android inventories.'),
}).strict();
export type SdkEntryInput = z.infer<typeof SdkEntrySchema>;

export const IosPrivacyManifestInputSchema = z.object({
  declared_required_reason_apis: apiUsage.default([]).describe('Categories only. Use ios_privacy_manifest_text for reason code validation.'),
  declared_tracking: z.boolean().optional(),
  declared_collected_data_types: labels.default([]),
}).strict();

const sdkEvidence = z.object({
  name: sdkName.describe('Exact entry in the new iOS release inventory.'),
  distribution: z.enum(['binary', 'source']).optional().describe('Delivery of this SDK in the archive. Package manager alone cannot prove binary linkage.'),
  manifest_present: z.boolean().optional().describe('Whether this SDK bundle contains a manifest. Presence alone requires REVIEW. Send manifest_text to check it.'),
  manifest_text: manifestText.optional().describe('SDK-owned PrivacyInfo.xcprivacy in XML or plutil JSON, from the release bundle.'),
  old_manifest_text: manifestText.optional().describe('Previous manifest for this exact SDK. Supply both manifests and the original inventory to compare purposes and API reasons.'),
  signature_valid: z.boolean().optional().describe('Xcode verification for a binary SDK, including previously shipped ones. False means verification failed. Omit if unchecked.'),
  required_reason_apis_used: apiUsage.optional().describe('Observed required-reason categories in this SDK only. [] means checked, none found.'),
  repackages: z.array(sdkName).max(20).optional().describe('Apple-listed SDK names confirmed inside this wrapper.'),
}).strict();
type SdkEvidence = z.infer<typeof sdkEvidence> & { manifest?: PrivacyManifest; oldManifest?: PrivacyManifest };

export const AppSdkPrivacyDiffInputBaseSchema = z.object({
  platform: z.enum(APP_PLATFORMS).default('cross_platform'),
  as_of_date: z.string().trim().refine(isValidIsoDate, 'Use valid YYYY-MM-DD ISO date').optional(),
  include_source_links: z.boolean().default(false).describe('Include official Apple and Google policy links for the selected platforms.'),
  lockfile_format: z.enum(LOCKFILE_FORMATS).default('auto'),
  old_sdks: z.array(SdkEntrySchema).max(MAX_PACKAGES).optional().describe('Previous shipped inventory. Use [] for a known empty baseline.'),
  new_sdks: z.array(SdkEntrySchema).max(MAX_PACKAGES).optional().describe('Current release inventory. Supply this or new_lockfile_text. [] alone requires a nonempty baseline.'),
  old_lockfile_text: z.string().max(48_000).optional().describe('Previous complete release lockfile. Up to 500 distinct release identities per side.'),
  new_lockfile_text: z.string().max(48_000).optional().describe('Release lockfile, literal Gradle coordinates or package.json. Exclude secrets and private URLs.'),
  ios_submission: z.enum(['new_app', 'update']).optional().describe('Apple submission scope. An update needs an old inventory to identify additions.'),
  ios_sdk_evidence: z.array(sdkEvidence).max(80).optional().describe('Bundle-specific facts. Never use the app manifest to satisfy a dependency’s obligations.'),
  ios_privacy_manifest: IosPrivacyManifestInputSchema.optional().describe('App-only summary. Do not combine with ios_privacy_manifest_text.'),
  ios_privacy_manifest_text: manifestText.optional().describe('App-only PrivacyInfo.xcprivacy, Apple XML plist or plutil -convert json output.'),
  old_ios_privacy_manifest_text: manifestText.optional().describe('Previous app plist to detect changes to purposes, linking, tracking and API reasons.'),
  ios_required_reason_apis_used: apiUsage.optional().describe('Observed NSPrivacyAccessedAPICategory… values from the app executable, excluding SDKs. [] means checked, none found.'),
  ios_tracking: z.object({
    tracks_users: z.boolean().optional().describe('Verified Apple-defined tracking in the release, including third parties.'),
    accesses_idfa: z.boolean().optional().describe('Whether the app or SDKs access the advertising identifier.'),
    att_gated: z.boolean().optional().describe('All tracking and IDFA access wait for ATT authorization on supported OS versions.'),
    purpose_string_present: z.boolean().optional().describe('NSUserTrackingUsageDescription is present and meaningful.'),
  }).strict().optional().describe('Release behavior on iOS 14.5+. SDK presence alone is never evidence of tracking.'),
  current_apple_app_privacy: labels.optional().describe('Current App Store Connect labels. [] means reviewed and none declared.'),
  current_google_play_data_safety: labels.optional().describe('Current Play labels. [] means reviewed and none declared.'),
  verified_apple_data_types: labels.optional().describe('Reviewed reportable Apple data labels including third parties, after exceptions. [] means verified none.'),
  verified_google_play_data_types: labels.optional().describe('Reviewed reportable Play labels across all distributed versions and regions, after exceptions. [] means verified none.'),
}).strict();

export const AppSdkPrivacyDiffInputSchema = AppSdkPrivacyDiffInputBaseSchema.transform((v, ctx) => {
  let path: (string | number)[] = ['new_sdks'];
  try {
    expectInput(v.new_sdks || v.new_lockfile_text !== undefined, 'Provide new_sdks or new_lockfile_text to audit.');
    path = [v.old_lockfile_text !== undefined ? 'old_lockfile_text' : 'old_sdks'];
    const before = parseDependencies(v.old_sdks, v.old_lockfile_text, v.lockfile_format, v.platform);
    path = [v.new_lockfile_text !== undefined ? 'new_lockfile_text' : 'new_sdks'];
    const after = parseDependencies(v.new_sdks, v.new_lockfile_text, v.lockfile_format, v.platform);
    expectInput(after.entries.size || before.entries.size, 'Provide at least one release dependency in the previous or current build.');
    path = ['ios_privacy_manifest_text'];
    expectInput(v.platform !== 'android' || !(v.ios_privacy_manifest || v.ios_privacy_manifest_text || v.ios_sdk_evidence?.length ||
      v.ios_required_reason_apis_used || v.ios_tracking || v.ios_submission || v.verified_apple_data_types || v.current_apple_app_privacy || v.old_ios_privacy_manifest_text), 'iOS evidence needs ios or cross_platform.');
    expectInput(!v.ios_privacy_manifest || !v.ios_privacy_manifest_text, 'Choose one app manifest representation.');
    const legacy = v.ios_privacy_manifest;
    const app: PrivacyManifest | undefined = v.ios_privacy_manifest_text ? parseManifest(v.ios_privacy_manifest_text)
      : legacy ? {
        native: false, tracking: legacy.declared_tracking,
        apis: legacy.declared_required_reason_apis.map((category) => ({ category })),
        data: legacy.declared_collected_data_types.map((type) => ({ type })),
      } : undefined;
    path = ['old_ios_privacy_manifest_text'];
    expectInput(!v.old_ios_privacy_manifest_text || v.ios_privacy_manifest_text, 'Provide both native app manifests for a manifest diff.');
    const oldApp = v.old_ios_privacy_manifest_text ? parseManifest(v.old_ios_privacy_manifest_text) : undefined;
    path = ['verified_google_play_data_types'];
    expectInput(v.platform !== 'ios' || (!v.verified_google_play_data_types && !v.current_google_play_data_safety), 'Play evidence needs android or cross_platform.');
    path = ['ios_sdk_evidence'];
    const bundles = new Map<string, SdkEvidence>();
    let textSize = 0;
    for (const [index, evidence] of (v.ios_sdk_evidence ?? []).entries()) {
      path = ['ios_sdk_evidence', index, 'name'];
      const key = keyOf(evidence.name);
      const entry = after.entries.get(key);
      expectInput(entry && entry.platform !== 'android' && !bundles.has(key), 'Match one unique SDK from the new iOS inventory.');
      path = ['ios_sdk_evidence', index, 'signature_valid'];
      expectInput(evidence.distribution !== 'source' || evidence.signature_valid === undefined,
        'Provide a binary signature result only for a binary SDK, not a source distribution.');
      path = ['ios_sdk_evidence', index, 'manifest_text'];
      expectInput(!evidence.manifest_text || evidence.manifest_present !== false, 'SDK plist conflicts with manifest_present=false.');
      textSize += (evidence.manifest_text?.length ?? 0) + (evidence.old_manifest_text?.length ?? 0);
      expectInput(textSize <= 64_000, 'Supply up to 64,000 combined SDK manifest characters per call.');
      const manifest = evidence.manifest_text ? parseManifest(evidence.manifest_text) : undefined;
      path = ['ios_sdk_evidence', index, 'old_manifest_text'];
      const old = before.entries.get(key);
      expectInput(!evidence.old_manifest_text || (old && old.platform !== 'android' && manifest), 'Match the same iOS SDK in both builds and supply both manifests.');
      const oldManifest = evidence.old_manifest_text ? parseManifest(evidence.old_manifest_text) : undefined;
      bundles.set(key, { ...evidence, manifest, oldManifest });
    }
    return { ...v, audit: { before, after, app, oldApp, bundles } };
  } catch (error) {
    if (!(error instanceof InputIssue)) throw error;
    ctx.addIssue({ code: z.ZodIssueCode.custom, path, message: error.message });
    return z.NEVER;
  }
});
export type AppSdkPrivacyDiffInput = z.infer<typeof AppSdkPrivacyDiffInputSchema>;

export type Change = 'ADDED' | 'UPGRADED' | 'DOWNGRADED' | 'CHANGED' | 'EXISTING_ACTIVE';
export type Finding = {
  code: string;
  severity: 'INFO' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  message: string;
  field?: string;
  count?: number;
};
export interface VersionChange {
  name: string;
  old_version: string | null;
  new_version: string | null;
  matched_rule_id: string | null;
  apple_manifest_required: boolean;
  change?: 'REVISION' | 'PLATFORM' | 'VERSION';
}
interface StoreLabel {
  data_type: string;
  triggered_by_sdks: string[];
  already_declared: boolean;
  basis: 'MANIFEST' | 'VERIFIED' | 'SDK_HINT';
  trigger_count?: number;
}
interface ManifestChanges {
  data_added: string[];
  data_removed: string[];
  scope_changed: string[];
  api_changes: string[];
  tracking_changed: boolean;
}
export interface AppSdkPrivacyDiffOutput {
  meta: {
    schema_version: '1.0';
    rules_version: string;
    as_of_date: string;
    policy_checked: string;
    latency_ms: number;
    truncated_totals?: Record<string, number>;
    other_finding_codes?: string[];
  };
  verdict: 'NO_PRIVACY_DELTA' | 'DECLARATION_REVIEW_REQUIRED' | 'APPLE_MANIFEST_OR_STORE_BLOCKER';
  risk_level: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  release_gate: ReleaseGate;
  sources?: Array<{ id: string; url: string }>;
  dependency_diff: {
    detected_format: string;
    baseline_missing?: true;
    old_count: number;
    new_count: number;
    unchanged_count: number;
    unresolved_comparisons?: number;
    added_sdks: Array<{
      name: string;
      version: string | null;
      matched_rule_id: string | null;
      category: string | null;
      apple_manifest_required: boolean;
      tracking_risk: 'LOW' | 'MEDIUM' | 'HIGH' | 'UNKNOWN';
    }>;
    upgraded_sdks: VersionChange[];
    downgraded_sdks?: VersionChange[];
    changed_sdks?: VersionChange[];
    removed_sdks: Array<{ name: string; version: string | null; matched_rule_id: string | null }>;
    unrecognized_added_sdks: string[];
    unresolved_versions?: string[];
    unrecognized_active_sdks?: string[];
    non_release_skipped?: number;
  };
  apple_manifest_audit: {
    applicable: boolean;
    mandatory_manifest_sdks: Array<{
      sdk_name: string;
      matched_name: string;
      repackaged_sdks?: string[];
      signature_required: boolean;
      signature_status: 'VALID' | 'INVALID' | 'UNCHECKED' | 'UNKNOWN_SCOPE' | 'NOT_REQUIRED';
      manifest_status: 'PRESENT' | 'MISSING' | 'UNCHECKED';
      status: Change;
      typical_required_reason_apis: string[];
    }>;
    missing_required_reason_apis: string[];
    reason_repairs?: Array<{ owner: string; category: string; eligible_codes: string[] }>;
    sdk_manifests?: Array<{ owner: string; api_categories: string[]; data_types: string[]; tracking: boolean | null; changes?: ManifestChanges }>;
    att_tracking_review_sdks: string[];
    manifest_changes?: ManifestChanges;
  };
  store_declaration_deltas: {
    apple_app_privacy_to_verify: Array<StoreLabel & { action: 'ADD_OR_CONFIRM_IN_APP_STORE_CONNECT' | 'ALREADY_DECLARED_VERIFY_SCOPE' }>;
    google_play_data_safety_to_verify: Array<StoreLabel & { action: 'ADD_OR_CONFIRM_IN_PLAY_CONSOLE' | 'ALREADY_DECLARED_VERIFY_SCOPE' }>;
    apple_review_removal?: string[];
    google_review_removal?: string[];
    cross_store_parity_warnings: Array<{ code: string; message: string }>;
  };
  config_verification_notes: Array<{ sdk: string; caveat: string }>;
  findings: Finding[];
  disclaimer: string;
}

const storeAction = z.object({
  data_type: z.string(), basis: z.enum(['MANIFEST', 'VERIFIED', 'SDK_HINT']),
  already_declared: z.boolean(), action: z.string(),
}).passthrough();
export const SdkPrivacyDecisionSchema = ReleaseDecisionSchema.extend({
  verdict: z.enum(['NO_PRIVACY_DELTA', 'DECLARATION_REVIEW_REQUIRED', 'APPLE_MANIFEST_OR_STORE_BLOCKER']),
  dependency_diff: z.object({
    old_count: z.number().int().nonnegative(), new_count: z.number().int().nonnegative(),
    baseline_missing: z.literal(true).optional(),
  }).passthrough(),
  apple_manifest_audit: z.object({
    applicable: z.boolean(), missing_required_reason_apis: z.array(z.string()),
    mandatory_manifest_sdks: z.array(z.object({
      sdk_name: z.string(), signature_required: z.boolean(),
      signature_status: z.enum(['VALID', 'INVALID', 'UNCHECKED', 'UNKNOWN_SCOPE', 'NOT_REQUIRED']),
      manifest_status: z.enum(['PRESENT', 'MISSING', 'UNCHECKED']),
    }).passthrough()),
    reason_repairs: z.array(z.object({
      owner: z.string(), category: z.string(),
      eligible_codes: z.array(z.string()).describe('Select only a reason that matches the actual use in this bundle.'),
    })).optional(),
  }).passthrough(),
  store_declaration_deltas: z.object({
    apple_app_privacy_to_verify: z.array(storeAction), google_play_data_safety_to_verify: z.array(storeAction),
    apple_review_removal: z.array(z.string()).optional(), google_review_removal: z.array(z.string()).optional(),
  }).passthrough(),
  findings: z.array(ReleaseFindingSchema.extend({ field: z.string().optional(), count: z.number().int().positive().optional() })),
});

export const APP_SDK_PRIVACY_DIFF_SEO_METADATA = {
  mcpName: 'check_app_sdk_privacy_diff',
  routePath: '/v1/app-sdk-privacy-diff',
  creditsPerCall: 12,
  priceUsd: 0.12,
  title: 'iOS & Android App SDK Privacy Manifest & Store Label Diff',
  description:
    'Gate mobile app releases in CI/CD by diffing Podfile.lock, Package.resolved, Gradle, pubspec.lock, or package.json SDK changes against Apple PrivacyInfo.xcprivacy XML/JSON and Google Play Data Safety declarations. Use when preparing App Store or Play Store submissions for iOS, Android, Flutter, or React Native to catch missing Apple Required Reason API codes, unsigned mandatory SDKs, ATT conflicts, or undeclared data types. Returns BLOCK/REVIEW/PASS gate, missing reason codes, and store declaration deltas. To audit npm/PyPI server packages for CVEs and licenses, use audit_oss_package_health. Deterministic local diff; no binary upload.',
  tags: [
    'ios-privacy-manifest',
    'ios-app-store',
    'google-play-data-safety',
    'app-store-compliance',
    'mobile-cicd',
    'sdk-audit',
    'privacyinfo-xcprivacy',
    'podfile-lock',
    'gradle',
    'flutter',
    'react-native',
  ],
  inputExample: {
    platform: 'cross_platform',
    as_of_date: '2026-12-19',
    lockfile_format: 'podfile_lock',
    old_lockfile_text: 'PODS:\n  - Alamofire (5.9.1)\n  - SnapKit (5.7.1)\n  - Sentry (8.24.0)\n',
    new_lockfile_text: 'PODS:\n  - Alamofire (5.9.1)\n  - SnapKit (5.7.1)\n  - Sentry (8.25.0)\n  - AppsFlyerFramework (6.14.2)\n  - FirebaseCrashlytics (10.24.0)\n',
    ios_submission: 'update',
    ios_required_reason_apis_used: ['NSPrivacyAccessedAPICategoryUserDefaults'],
    ios_privacy_manifest_text: '{"NSPrivacyTracking":false,"NSPrivacyAccessedAPITypes":[]}',
    current_apple_app_privacy: ['Diagnostics > Crash Data'],
    verified_apple_data_types: ['Diagnostics > Crash Data', 'Identifiers > Device ID'],
    current_google_play_data_safety: ['App info and performance > Crash logs'],
    verified_google_play_data_types: ['App info and performance > Crash logs', 'Device or other IDs'],
  },
} as const;
