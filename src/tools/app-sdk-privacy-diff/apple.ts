import { keyOf, type Dependency } from './dependencies.js';
import type { PrivacyManifest } from './manifest.js';
import { Findings, normalizeLabel, type SdkPrivacyRule, type SdkRuleMatcher } from './rules.js';
import type { AppSdkPrivacyDiffInput as Input, AppSdkPrivacyDiffOutput as Output, Change } from './schema.js';

type Audit = Output['apple_manifest_audit'];
const userDomains = /^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/i;
const sorted = (items?: string[]) => [...(items ?? [])].sort().join(',');

function changes(previous: PrivacyManifest, current: PrivacyManifest, rules: SdkRuleMatcher) {
  const data = (m: PrivacyManifest) => {
    const values = new Map<string, string>();
    for (const v of m.data) {
      const name = rules.appleLabels.get(normalizeLabel(v.type));
      if (name) values.set(name, JSON.stringify([v.linked, v.tracking, sorted(v.purposes)]));
    }
    return values;
  };
  const prev = data(previous);
  const next = data(current);
  const apis = (m: PrivacyManifest) => new Map(m.apis.map((r) => [r.category, sorted(r.reasons)]));
  const oldApis = apis(previous);
  const newApis = apis(current);
  const diff = {
    data_added: [...next.keys()].filter((v) => !prev.has(v)),
    data_removed: [...prev.keys()].filter((v) => !next.has(v)),
    scope_changed: [...next.keys()].filter((v) => prev.has(v) && prev.get(v) !== next.get(v)),
    api_changes: [...rules.reasons.keys()].filter((id) => oldApis.get(id) !== newApis.get(id)),
    tracking_changed: previous.tracking !== current.tracking || sorted(previous.domains) !== sorted(current.domains),
  };
  return diff.data_added.length || diff.data_removed.length || diff.scope_changed.length || diff.api_changes.length || diff.tracking_changed
    ? diff : undefined;
}

export class AppleAudit {
  readonly report: Audit;
  readonly signals = new Map<string, Set<string>>();
  private readonly missing = new Set<string>();
  private tracks = false;
  private incomplete = false;
  private readonly bundleIndex: Map<string, number>;

  constructor(private readonly input: Input, private readonly rules: SdkRuleMatcher, private readonly findings: Findings) {
    this.report = { applicable: input.platform !== 'android', mandatory_manifest_sdks: [], missing_required_reason_apis: [], att_tracking_review_sdks: [] };
    this.bundleIndex = new Map(input.ios_sdk_evidence?.map((b, i) => [keyOf(b.name), i]));
    if (!this.report.applicable) return;
    const { app, oldApp } = input.audit;
    this.checkManifest(app, input.ios_required_reason_apis_used, 'APP', input.ios_privacy_manifest_text ? 'ios_privacy_manifest_text' : 'ios_privacy_manifest');
    const diff = oldApp && app && changes(oldApp, app, rules);
    if (diff) {
      this.report.manifest_changes = diff;
      findings.add('IOS_MANIFEST_CHANGED', 'MEDIUM', 'Check changed purposes, linking, API reasons and tracking in Xcode.');
    }
  }

  private checkManifest(m: PrivacyManifest | undefined, used: string[] | undefined, owner: string, path: string, absent = false) {
    const { rules, findings } = this;
    const app = path.startsWith('ios_privacy_manifest');
    const repair = (category: string) => {
      const eligible = [...(rules.reasons.get(category) ?? [])].filter((v) => !app || !rules.rules.apple_sdk_only_reasons.includes(v));
      (this.report.reason_repairs ??= []).push({ owner, category, eligible_codes: eligible });
    };
    const valid = new Set<string>();
    const declared = new Set<string>();
    if (used === undefined) this.incomplete = true;
    // Known uses already yield a more specific, owner-scoped API gap below.
    if (m?.emptyApiList && !used?.some(id => rules.reasons.has(id))) {
      findings.add('IOS_EMPTY_API_LIST', findings.enforceManifestValidation ? 'CRITICAL' : 'HIGH',
        'TN3181: declare each used API with its reasons. If none are used, omit this key.',
        path + '.NSPrivacyAccessedAPITypes');
    }
    for (const [index, api] of (m?.apis ?? []).entries()) {
      const allowed = rules.reasons.get(api.category);
      const field = path + '.NSPrivacyAccessedAPITypes.' + index;
      declared.add(api.category);
      if (!allowed) {
        findings.add('IOS_UNKNOWN_API_CATEGORY', 'HIGH', 'Check the API category against Apple’s latest list.', field);
      } else if (!api.reasons) {
        this.incomplete = true;
      } else if (!api.reasons.length || api.reasons.some((reason) =>
        !allowed.has(reason) || (app && rules.rules.apple_sdk_only_reasons.includes(reason)))) {
        repair(api.category);
        findings.appleIssue('IOS_INVALID_REQUIRED_REASON', 'Choose a reason valid for this API, owner and actual use.', field + '.NSPrivacyAccessedAPITypeReasons');
      } else {
        valid.add(api.category);
      }
    }
    for (const id of new Set(used)) {
      if (!rules.reasons.has(id)) {
        findings.add('IOS_UNKNOWN_API_CATEGORY', 'HIGH', 'Check the observed API category against Apple’s current list.', path);
      } else if (!m && !absent) {
        findings.add('IOS_REASON_EVIDENCE_NEEDED', 'HIGH', 'Provide the owner’s manifest for observed API use.', path);
      } else if (!declared.has(id)) {
        this.missing.add(id);
        repair(id);
        findings.appleIssue('IOS_REQUIRED_REASON_API_GAP', 'Declare observed API use in the owning bundle.', path);
      } else if (!valid.has(id) && !m?.native) {
        findings.add('IOS_REASON_EVIDENCE_NEEDED', 'HIGH', 'Supply the plist to check the declared reason code.', path);
      }
    }
    if (!m) return;
    if (!app) {
      const previous = this.input.audit.bundles.get(keyOf(owner))?.oldManifest;
      const diff = previous && changes(previous, m, rules);
      if (diff) findings.add('IOS_SDK_MANIFEST_CHANGED', 'MEDIUM', 'Check changed SDK declarations against its release notes and Xcode report.', path);
      (this.report.sdk_manifests ??= []).push({
        owner,
        api_categories: [...declared].filter((category) => rules.reasons.has(category)),
        data_types: [...new Set(m.data.flatMap((d) => rules.appleLabels.get(normalizeLabel(d.type)) ?? []))],
        tracking: m.tracking ?? null,
        ...(diff ? { changes: diff } : {}),
      });
    }
    if (m.tracking) this.tracks = true;
    if (m.native && ((m.tracking && !m.domains?.length) || (m.domains?.length && !m.tracking) ||
      m.domains?.some((domain) => !userDomains.test(domain)))) {
      findings.appleIssue('IOS_TRACKING_DOMAINS_INVALID', 'Pair NSPrivacyTracking with valid bare tracking domains.', path + '.NSPrivacyTrackingDomains');
    }
    for (const [index, data] of m.data.entries()) {
      const field = path + '.NSPrivacyCollectedDataTypes.' + index;
      const type = rules.appleLabels.get(normalizeLabel(data.type));
      if (!type || (m.native && !Object.hasOwn(rules.rules.apple_collected_data_types, data.type))) {
        findings.add('IOS_UNKNOWN_COLLECTED_TYPE', 'HIGH', 'Check the collected data type against Apple’s current list.', field);
        continue;
      }
      if (m.native && (!data.purposes?.length || data.purposes.some((p) => !rules.rules.apple_collected_data_purposes.includes(p)) ||
        data.linked === undefined || data.tracking === undefined)) {
        findings.appleIssue('IOS_COLLECTED_DATA_INCOMPLETE', 'Declare linking, tracking and valid purposes for this type.', field);
      }
      if (data.tracking && !m.tracking) {
        findings.appleIssue('IOS_DATA_TRACKING_CONFLICT', 'Tracking data conflicts with this bundle’s NSPrivacyTracking.', field);
      }
      const owners = this.signals.get(type) ?? new Set<string>();
      owners.add(owner);
      this.signals.set(type, owners);
    }
  }

  inspect(entry: Dependency, status: Change, rule: SdkPrivacyRule | undefined): string | undefined {
    if (!this.report.applicable || entry.platform === 'android') return;
    const { input, findings, rules } = this;
    const key = keyOf(entry.name);
    const bundle = input.audit.bundles.get(key);
    const path = bundle ? 'ios_sdk_evidence.' + this.bundleIndex.get(key) : 'ios_sdk_evidence';
    const present = bundle?.manifest ? true : bundle?.manifest_present;
    this.checkManifest(bundle?.manifest, bundle?.required_reason_apis_used, entry.name, path + '.manifest_text', present === false);
    if (present && !bundle?.manifest) {
      findings.add('IOS_MANIFEST_CONTENT_NEEDED', 'MEDIUM',
        'Provide the archived SDK plist. Presence alone cannot verify its keys or values.', path + '.manifest_text');
    }
    if (rule?.tracking_risk === 'HIGH') this.report.att_tracking_review_sdks.push(entry.name);
    // Xcode checks the identity of previously shipped binaries as well. This
    // check is independent of Apple's new-app / newly-added SDK list.
    if (bundle?.signature_valid === false) {
      findings.appleIssue('IOS_SDK_SIGNATURE_INVALID', 'Resolve the failed Xcode signature check with the binary provider.', path + '.signature_valid');
    }

    const listed = rules.listedSdk(entry);
    const nested = bundle?.repackages?.map((v) => rules.listedName(v)) ?? [];
    if (nested.some((v) => !v)) findings.add('IOS_REPACKAGED_NAME_UNKNOWN', 'HIGH', 'Verify embedded SDK names against Apple’s list.', path);
    const repackaged = [...new Set(nested.filter((v) => v !== undefined))];
    const matched = listed ?? repackaged[0];
    if (!matched || !findings.enforceApple) return;
    const knownBase = input.audit.before.format !== 'none';
    const added = status === 'ADDED' || input.audit.before.entries.get(key)?.platform === 'android';
    const inScope = input.ios_submission === 'new_app' || (knownBase && added);
    const signature = inScope && bundle?.distribution === 'binary';
    const signatureStatus = bundle?.signature_valid === false ? 'INVALID'
      : bundle?.distribution === 'binary' && bundle.signature_valid === true ? 'VALID'
      : signature ? 'UNCHECKED'
      : (bundle?.distribution === 'source' || (knownBase && !inScope && input.ios_submission === 'update')) ? 'NOT_REQUIRED' : 'UNKNOWN_SCOPE';
    const manifestStatus = present === true ? 'PRESENT' : present === false ? 'MISSING' : 'UNCHECKED';
    this.report.mandatory_manifest_sdks.push({
      sdk_name: entry.name, matched_name: matched, signature_required: signature,
      ...(repackaged.length ? { repackaged_sdks: repackaged } : {}),
      signature_status: signatureStatus, manifest_status: manifestStatus, status,
      typical_required_reason_apis: rule?.typical_required_reason_apis ?? [],
    });
    if (inScope && added) {
      findings.add('APPLE_MANDATORY_SDK_PRIVACY_MANIFEST_ADDED', present && !['UNKNOWN_SCOPE', 'UNCHECKED'].includes(signatureStatus) ? 'INFO' : 'HIGH',
        'Check the listed SDK bundle and binary signature.');
    }
    if (inScope && present === false) {
      findings.appleIssue('IOS_SDK_MANIFEST_MISSING', 'Include PrivacyInfo.xcprivacy in the SDK bundle.', path + '.manifest_present');
    }
    if (!present || signatureStatus === 'UNKNOWN_SCOPE' || signatureStatus === 'UNCHECKED') this.incomplete = true;
    return matched;
  }

  finish(): Audit {
    if (!this.report.applicable) return this.report;
    const { input, findings } = this;
    const behavior = input.ios_tracking;
    const attNeeded = behavior?.tracks_users || behavior?.accesses_idfa;
    if (attNeeded && (behavior?.att_gated === false || behavior?.purpose_string_present === false)) {
      findings.appleIssue('IOS_ATT_GATE_MISSING', 'Gate tracking and IDFA behind ATT and supply a purpose string.', 'ios_tracking');
    } else if ((attNeeded || this.tracks) && (!behavior?.att_gated || !behavior.purpose_string_present)) {
      findings.add('IOS_ATT_GATE_UNVERIFIED', 'HIGH', 'Verify ATT before tracking or accessing IDFA.');
    }

    if ((behavior?.tracks_users === true && !this.tracks) || (behavior?.tracks_users === false && this.tracks) ||
      (behavior?.tracks_users === undefined && !this.tracks && input.audit.app?.tracking === false && this.report.att_tracking_review_sdks.length)) {
      findings.add('IOS_TRACKING_DECLARATION_CONFLICT_RISK', 'HIGH', 'Inspect tracking in each bundle. SDK names alone cannot prove tracking.');
    }
    if (this.incomplete || behavior?.tracks_users === undefined || behavior?.accesses_idfa === undefined) {
      findings.add('IOS_ARCHIVE_EVIDENCE_NEEDED', 'MEDIUM', 'Verify bundle manifests, API usage, linkage and ATT.');
    }
    this.report.missing_required_reason_apis = [...this.missing];
    return this.report;
  }
}
