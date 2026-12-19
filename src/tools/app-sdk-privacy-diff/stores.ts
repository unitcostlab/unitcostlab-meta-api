import type { Dependency } from './dependencies.js';
import { Findings, normalizeLabel, type SdkPrivacyRule, type SdkRuleMatcher } from './rules.js';
import type { AppSdkPrivacyDiffInput as Input, AppSdkPrivacyDiffOutput as Output } from './schema.js';

type Deltas = Output['store_declaration_deltas'];
type Signals = Map<string, Set<string>>;

export class StoreSignals {
  readonly apple: Signals = new Map();
  readonly play: Signals = new Map();

  observe(entry: Dependency, rule: SdkPrivacyRule | undefined, hasAppleManifest = false) {
    if (!rule) return;
    const add = (dest: Signals, types: readonly string[]) => {
      for (const type of types) {
        const owners = dest.get(type) ?? new Set<string>();
        owners.add(entry.name);
        dest.set(type, owners);
      }
    };
    if (entry.platform !== 'android' && !hasAppleManifest) add(this.apple, rule.apple_app_privacy);
    if (entry.platform !== 'ios') add(this.play, rule.google_play_data_safety);
  }
}

function labels(raw: string[] | undefined, index: Map<string, string>, findings: Findings, field: string) {
  const result = new Set<string>();
  raw?.forEach((v, i) => {
    const type = index.get(normalizeLabel(v));
    if (type) result.add(type);
    else findings.add('STORE_LABEL_UNKNOWN', 'MEDIUM', 'Use the exact data type, not a category or substring.', field + '.' + i);
  });
  return result;
}

function compare(
  active: Signals, previous: Signals, manifests: Signals, verified: Set<string> | undefined, declared: Set<string>,
) {
  const types = verified ?? new Set([...manifests.keys(), ...active.keys()]);
  const rows = [...types].map((type) => {
    const source = manifests.get(type) ?? (verified ? undefined : active.get(type));
    const basis = verified ? 'VERIFIED' as const : manifests.has(type) ? 'MANIFEST' as const : 'SDK_HINT' as const;
    return {
      data_type: type, basis,
      triggered_by_sdks: source ? Array.from(source).slice(0, 3) : [],
      ...(source && source.size > 3 ? { trigger_count: source.size } : {}),
      already_declared: declared.has(type),
    };
  }).sort((a, b) => Number(a.already_declared) - Number(b.already_declared));
  const retire = [...declared].filter((v) => !types.has(v) && (verified || previous.has(v)));
  return { rows, retire, missing: rows.some((r) => !r.already_declared) };
}

export function auditStores(
  input: Input, rules: SdkRuleMatcher, findings: Findings, previous: StoreSignals, active: StoreSignals, manifests: Signals,
): Deltas {
  const apple = input.platform !== 'android';
  const google = input.platform !== 'ios';
  const currentApple = labels(input.current_apple_app_privacy, rules.appleLabels, findings, 'current_apple_app_privacy');
  const currentPlay = labels(input.current_google_play_data_safety, rules.playLabels, findings, 'current_google_play_data_safety');
  const verifiedApple = input.verified_apple_data_types &&
    labels(input.verified_apple_data_types, rules.appleLabels, findings, 'verified_apple_data_types');
  const verifiedPlay = input.verified_google_play_data_types &&
    labels(input.verified_google_play_data_types, rules.playLabels, findings, 'verified_google_play_data_types');

  const histories = [input.audit.oldApp, ...[...input.audit.bundles.values()].map((v) => v.oldManifest)];
  for (const history of histories) {
    for (const v of history?.data ?? []) {
      const type = rules.appleLabels.get(normalizeLabel(v.type));
      if (type && !previous.apple.has(type)) previous.apple.set(type, new Set());
    }
  }
  const ios = compare(active.apple, previous.apple, manifests, verifiedApple, currentApple);
  const play = compare(active.play, previous.play, new Map(), verifiedPlay, currentPlay);
  if (apple && ios.missing) {
    const known = input.current_apple_app_privacy?.every((v) => rules.appleLabels.has(normalizeLabel(v)));
    findings.add('APPLE_APP_PRIVACY_DELTA_DETECTED', verifiedApple && known ? 'CRITICAL' : 'HIGH',
      'Reconcile the flagged types in App Store Connect.');
  }
  if (google && play.missing) {
    const known = input.current_google_play_data_safety?.every((v) => rules.playLabels.has(normalizeLabel(v)));
    findings.add('GOOGLE_PLAY_DATA_SAFETY_DELTA_DETECTED', verifiedPlay && known ? 'CRITICAL' : 'HIGH',
      'Cover all distributed versions in Play Console.');
  }
  if ((apple && (!verifiedApple || !input.current_apple_app_privacy)) ||
    (google && (!verifiedPlay || !input.current_google_play_data_safety))) {
    findings.add('STORE_EVIDENCE_NEEDED', 'MEDIUM', 'Provide reviewed reportable types and current store labels.');
  }
  if (verifiedApple && [...manifests.keys()].some((v) => !verifiedApple.has(v))) {
    findings.add('APPLE_MANIFEST_SCOPE_REVIEW', 'HIGH', 'Resolve manifest data absent from reviewed labels, including any exceptions.');
  }
  if (ios.retire.length || play.retire.length) {
    findings.add('STORE_RETIREMENT_REVIEW', 'MEDIUM', 'Check other code and live versions before removing any label.');
  }

  const parity: Deltas['cross_store_parity_warnings'] = [];
  if (input.platform === 'cross_platform' && input.current_apple_app_privacy && input.current_google_play_data_safety) {
    const pairs = [
      ['Identifiers > Device ID', 'Device or other IDs', 'CROSS_STORE_DEVICE_ID_PARITY_GAP'],
      ['Diagnostics > Crash Data', 'App info and performance > Crash logs', 'CROSS_STORE_CRASH_DATA_PARITY_GAP'],
    ] as const;
    for (const [a, p, code] of pairs) {
      if ((active.apple.has(a) || active.play.has(p) || manifests.has(a) || verifiedApple?.has(a) || verifiedPlay?.has(p)) &&
        currentApple.has(a) !== currentPlay.has(p)) {
        parity.push({ code, message: 'Check differing platform scope for ' + a + ' and ' + p + '.' });
      }
    }
    if (parity.length && !(verifiedApple && verifiedPlay)) {
      findings.add('CROSS_STORE_SCOPE_REVIEW', 'MEDIUM', 'Verify differences by platform, without copying labels.');
    }
  }
  return {
    apple_app_privacy_to_verify: ios.rows.map((v) => ({
      ...v, action: v.already_declared ? 'ALREADY_DECLARED_VERIFY_SCOPE' : 'ADD_OR_CONFIRM_IN_APP_STORE_CONNECT',
    })),
    google_play_data_safety_to_verify: play.rows.map((v) => ({
      ...v, action: v.already_declared ? 'ALREADY_DECLARED_VERIFY_SCOPE' : 'ADD_OR_CONFIRM_IN_PLAY_CONSOLE',
    })),
    ...(ios.retire.length ? { apple_review_removal: ios.retire } : {}),
    ...(play.retire.length ? { google_review_removal: play.retire } : {}),
    cross_store_parity_warnings: parity,
  };
}
