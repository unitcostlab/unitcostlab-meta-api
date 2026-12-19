import { z } from 'zod';
import { isValidIsoDate } from '../../core/temporal-rules.js';

export const APP_PLATFORMS = ['ios', 'android', 'cross_platform'] as const;
export type AppPlatform = (typeof APP_PLATFORMS)[number];

export const LOCKFILE_FORMATS = [
  'auto',
  'podfile_lock',
  'package_resolved',
  'gradle',
  'pubspec_lock',
  'package_json',
] as const;
export type LockfileFormat = (typeof LOCKFILE_FORMATS)[number];

const IsoDateOptionalSchema = z
  .string()
  .trim()
  .refine(isValidIsoDate, 'Use valid YYYY-MM-DD ISO date')
  .optional();

export const SdkEntrySchema = z.object({
  name: z.string().trim().min(1).max(160),
  version: z.string().trim().max(64).optional(),
});

export const IosPrivacyManifestInputSchema = z.object({
  declared_required_reason_apis: z.array(z.string().trim().min(1).max(120)).max(40).default([]),
  declared_tracking: z.boolean().optional(),
  declared_collected_data_types: z.array(z.string().trim().min(1).max(120)).max(80).default([]),
});

export const AppSdkPrivacyDiffInputBaseSchema = z.object({
  platform: z.enum(APP_PLATFORMS).default('cross_platform'),
  as_of_date: IsoDateOptionalSchema,
  lockfile_format: z.enum(LOCKFILE_FORMATS).default('auto'),
  old_sdks: z.array(SdkEntrySchema).max(250).optional(),
  new_sdks: z.array(SdkEntrySchema).max(250).optional(),
  old_lockfile_text: z.string().max(16_000).optional(),
  new_lockfile_text: z.string().max(16_000).optional(),
  ios_privacy_manifest: IosPrivacyManifestInputSchema.optional(),
  current_apple_app_privacy: z.array(z.string().trim().min(1).max(120)).max(80).default([]),
  current_google_play_data_safety: z.array(z.string().trim().min(1).max(120)).max(80).default([]),
});

export const AppSdkPrivacyDiffInputSchema = AppSdkPrivacyDiffInputBaseSchema.superRefine((val, ctx) => {
  const hasNewArray = Boolean(val.new_sdks && val.new_sdks.length > 0);
  const hasNewLockfile = Boolean(val.new_lockfile_text && val.new_lockfile_text.trim().length > 0);
  if (!hasNewArray && !hasNewLockfile) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['new_sdks'],
      message: 'Provide at least one entry in new_sdks or a non-empty new_lockfile_text to audit',
    });
  }
});

export type AppSdkPrivacyDiffInput = z.infer<typeof AppSdkPrivacyDiffInputSchema>;
export type SdkEntryInput = z.infer<typeof SdkEntrySchema>;

export interface AppSdkPrivacyDiffOutput {
  meta: {
    schema_version: '1.0';
    rules_version: string;
    as_of_date: string;
    latency_ms: number;
  };
  verdict:
    | 'NO_PRIVACY_DELTA'
    | 'DECLARATION_REVIEW_REQUIRED'
    | 'APPLE_MANIFEST_OR_STORE_BLOCKER';
  risk_level: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  dependency_diff: {
    detected_format: string;
    old_count: number;
    new_count: number;
    unchanged_count: number;
    added_sdks: Array<{
      name: string;
      version: string | null;
      matched_rule_id: string | null;
      category: string | null;
      apple_manifest_required: boolean;
      tracking_risk: 'LOW' | 'MEDIUM' | 'HIGH' | 'UNKNOWN';
    }>;
    upgraded_sdks: Array<{
      name: string;
      old_version: string | null;
      new_version: string | null;
      matched_rule_id: string | null;
      apple_manifest_required: boolean;
    }>;
    removed_sdks: Array<{
      name: string;
      version: string | null;
      matched_rule_id: string | null;
    }>;
    unrecognized_added_sdks: string[];
  };
  apple_manifest_audit: {
    applicable: boolean;
    mandatory_manifest_sdks: Array<{
      sdk_name: string;
      matched_name: string;
      signature_required: boolean;
      status: 'ADDED' | 'UPGRADED' | 'EXISTING_ACTIVE';
      typical_required_reason_apis: string[];
    }>;
    missing_required_reason_apis: string[];
    att_tracking_review_sdks: string[];
  };
  store_declaration_deltas: {
    apple_app_privacy_to_verify: Array<{
      data_type: string;
      triggered_by_sdks: string[];
      already_declared: boolean;
      action: 'ADD_OR_CONFIRM_IN_APP_STORE_CONNECT' | 'ALREADY_DECLARED_VERIFY_SCOPE';
    }>;
    google_play_data_safety_to_verify: Array<{
      data_type: string;
      triggered_by_sdks: string[];
      already_declared: boolean;
      action: 'ADD_OR_CONFIRM_IN_PLAY_CONSOLE' | 'ALREADY_DECLARED_VERIFY_SCOPE';
    }>;
    cross_store_parity_warnings: Array<{
      code: string;
      message: string;
    }>;
  };
  config_verification_notes: Array<{
    sdk: string;
    caveat: string;
  }>;
  findings: Array<{
    code: string;
    severity: 'INFO' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
    message: string;
  }>;
  disclaimer: string;
}

export const APP_SDK_PRIVACY_DIFF_SEO_METADATA = {
  mcpName: 'check_app_sdk_privacy_diff',
  routePath: '/v1/app-sdk-privacy-diff',
  creditsPerCall: 12,
  priceUsd: 0.12,
  title: '2026 Cross-Platform App Release SDK Privacy Manifest & Store Declaration Diff Auditor',
  description:
    'Deterministic CI/CD pre-release diff checker for iOS, Android, Flutter & React Native apps. Parses Podfile.lock, Package.resolved, Gradle, pubspec.lock, package.json, or structured SDK arrays to flag Apple mandatory PrivacyInfo.xcprivacy & signature SDKs, missing Required Reason API declarations, ATT tracking review triggers, and Apple App Privacy vs. Google Play Data Safety declaration deltas.',
  tags: [
    'ios-privacy-manifest',
    'google-play-data-safety',
    'app-store-compliance',
    'mobile-cicd',
    'sdk-audit',
    'privacyinfo-xcprivacy',
  ],
  inputExample: {
    platform: 'cross_platform',
    lockfile_format: 'podfile_lock',
    old_lockfile_text: 'PODS:\n  - Alamofire (5.9.1)\n  - Sentry (8.24.0)\n',
    new_lockfile_text:
      'PODS:\n  - Alamofire (5.9.1)\n  - Sentry (8.25.0)\n  - AppsFlyerFramework (6.14.2)\n  - FirebaseAnalytics (10.24.0)\n',
    ios_privacy_manifest: {
      declared_required_reason_apis: ['NSPrivacyAccessedAPICategoryFileTimestamp'],
      declared_tracking: false,
      declared_collected_data_types: [],
    },
    current_apple_app_privacy: ['Diagnostics > Crash Data'],
    current_google_play_data_safety: ['App info and performance > Crash logs'],
  },
} as const;
