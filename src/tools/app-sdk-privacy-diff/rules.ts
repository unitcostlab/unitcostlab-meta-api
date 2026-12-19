import { keyOf, type Dependency } from './dependencies.js';
import type { Finding } from './schema.js';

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
  sources: Record<string, string>;
  apple_enforcement_from: string;
  apple_manifest_validation_from: string;
  apple_required_reason_api_categories: AppleRequiredReasonApiRule[];
  apple_sdk_only_reasons: string[];
  apple_listed_sdk_names: string[];
  apple_collected_data_types: Record<string, string>;
  apple_collected_data_purposes: string[];
  google_play_data_types: string[];
  sdks: SdkPrivacyRule[];
}

export function normalizeLabel(raw: string) {
  return raw.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

export class SdkRuleMatcher {
  private readonly aliases = new Map<string, SdkPrivacyRule>();
  private readonly listed = new Map<string, string>();
  readonly appleLabels = new Map<string, string>();
  readonly playLabels = new Map<string, string>();
  readonly reasons = new Map<string, Set<string>>();

  constructor(readonly rules: AppSdkPrivacyRules) {
    for (const r of rules.sdks) for (const a of r.aliases) this.aliases.set(keyOf(a), r);
    for (const name of rules.apple_listed_sdk_names) {
      for (const variant of [name, ...name.split(' / ')]) this.listed.set(keyOf(variant), name);
    }
    for (const api of rules.apple_required_reason_api_categories) this.reasons.set(api.id, new Set(api.common_reasons));
    for (const [id, type] of Object.entries(rules.apple_collected_data_types)) {
      this.appleLabels.set(normalizeLabel(id), type);
      this.appleLabels.set(normalizeLabel(type), type);
      this.appleLabels.set(normalizeLabel(type.split(' > ').at(-1)!), type);
    }
    for (const type of rules.google_play_data_types) {
      this.playLabels.set(normalizeLabel(type), type);
      this.playLabels.set(normalizeLabel(type.split(' > ').at(-1)!), type);
    }
  }

  listedName(name: string): string | undefined {
    return this.listed.get(keyOf(name));
  }

  // A Pod subspec can inherit its parent SDK. Neither a random Maven group nor
  // a different npm scope can inherit another package's identity.
  private podRoot(entry: Dependency) {
    if (entry.name.startsWith('@') || !['podfile_lock', 'structured_array'].includes(entry.format)) return;
    return keyOf(entry.name).split('/')[0];
  }

  listedSdk(entry: Dependency): string | undefined {
    if (entry.platform === 'android' || entry.format === 'package_json') return;
    return this.listedName(entry.name) ?? this.listed.get(this.podRoot(entry) ?? '');
  }

  match(entry: Dependency): SdkPrivacyRule | undefined {
    const key = keyOf(entry.name);
    if (entry.format === 'package_json' && !key.startsWith('@') && !key.includes('react-native')) return;
    return this.aliases.get(key) ?? this.aliases.get(this.podRoot(entry) ?? '');
  }
}

export class Findings {
  private readonly codes = new Map<string, Finding>();

  constructor(readonly enforceApple: boolean, readonly enforceManifestValidation: boolean) {}

  add(code: string, severity: Finding['severity'], message: string, field?: string) {
    const existing = this.codes.get(code);
    if (existing) {
      existing.count = (existing.count ?? 1) + 1;
      return;
    }
    this.codes.set(code, { code, severity, message, ...(field ? { field } : {}) });
  }

  appleIssue(code: string, message: string, field: string) {
    this.add(code, this.enforceApple ? 'CRITICAL' : 'HIGH', message, field);
  }

  list() {
    const priority = { CRITICAL: 0, HIGH: 1, MEDIUM: 2, INFO: 3 };
    return [...this.codes.values()].sort((a, b) => priority[a.severity] - priority[b.severity]);
  }
}
