import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { AppSdkPrivacyDiffService } from '../src/tools/app-sdk-privacy-diff/service.js';
import type { AppSdkPrivacyRules } from '../src/tools/app-sdk-privacy-diff/engine.js';
import {
  APP_SDK_PRIVACY_DIFF_SEO_METADATA,
  AppSdkPrivacyDiffInputSchema as Input,
  type AppSdkPrivacyDiffOutput,
} from '../src/tools/app-sdk-privacy-diff/schema.js';

const rules: AppSdkPrivacyRules = JSON.parse(readFileSync(new URL('../rules/app_sdk_privacy_2026.json', import.meta.url), 'utf8'));
const service = new AppSdkPrivacyDiffService(rules);
const sdk = (name: string, version = '1.0.0') => ({ name, version });
const defaults = 'NSPrivacyAccessedAPICategoryUserDefaults';
const uptime = 'NSPrivacyAccessedAPICategorySystemBootTime';
const device = 'Identifiers > Device ID';
const playId = 'Device or other IDs';
const firebase = 'com.google.firebase:firebase-analytics:22.1.0=releaseRuntimeClasspath';
const snapshot = {
  platform: 'ios', ios_submission: 'update',
  old_lockfile_text: 'PODS:\n  - SnapKit (5.7.1)\n',
  new_lockfile_text: 'PODS:\n  - SnapKit (5.7.1)\n',
  ios_sdk_evidence: [{ name: 'SnapKit', distribution: 'source', manifest_text: '{"NSPrivacyTracking":false}', required_reason_apis_used: [] }],
  ios_required_reason_apis_used: [defaults],
  ios_tracking: { tracks_users: false, accesses_idfa: false },
  current_apple_app_privacy: [], verified_apple_data_types: [],
};
const run = (r: Record<string, unknown>) => {
  const result = service.evaluate(Input.parse({ as_of_date: '2026-12-19', ...r }));
  assert.equal(result.upstreamCostUsd, 0);
  assert.equal(result.responseBytes, Buffer.byteLength(JSON.stringify(result.output)));
  assert.ok(result.responseBytes <= 4096, 'SDK audit exceeded the catalog response budget.');
  return result.output;
};
const issue = (out: AppSdkPrivacyDiffOutput, code: string) => out.findings.find((f) => f.code === code);
const plist = (body: string) => '<?xml version="1.0" encoding="UTF-8"?>\n' +
  '<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">\n' +
  '<plist version="1.0"><dict>' + body + '</dict></plist>';
const reasonXml = (code: string) => plist('<key>NSPrivacyTracking</key><false/><key>NSPrivacyAccessedAPITypes</key><array><dict>' +
  '<key>NSPrivacyAccessedAPIType</key><string>' + defaults + '</string><key>NSPrivacyAccessedAPITypeReasons</key><array>' +
  '<string>' + code + '</string></array></dict></array>');
const reason = (category: string, codes: string[]) => JSON.stringify({
  NSPrivacyAccessedAPITypes: [{ NSPrivacyAccessedAPIType: category, NSPrivacyAccessedAPITypeReasons: codes }],
});
const collected = (id = 'DeviceID', linked = false, tracking = false) => ({
  NSPrivacyCollectedDataType: 'NSPrivacyCollectedDataType' + id, NSPrivacyCollectedDataTypeLinked: linked,
  NSPrivacyCollectedDataTypeTracking: tracking, NSPrivacyCollectedDataTypePurposes: ['NSPrivacyCollectedDataTypePurposeAppFunctionality'],
});

describe('#8 mobile release graph', () => {
  it('hard-fails corrupt or incomplete uploads and contradictory evidence before any billable work', () => {
    const broken = ['plain text', '{"pins":[', '{}', '{"object":{"pins":[{"identity":"a"}]}}', '{"dependencies":{"x":{}}}',
      'PODS:\n  - Sentry (1)\n  - Broken', 'packages:\n  foo:\n    dependency: "direct main"', 'app:noise',
      'PODS:\n  - X (1)\n  - X (2)', 'com.one:lib:1.0\nbad row'];
    for (const text of broken) {
      assert.equal(Input.safeParse({ new_lockfile_text: text }).success, false, text);
      assert.equal(Input.safeParse({ new_sdks: [sdk('X')], old_lockfile_text: text }).success, false, text);
    }
    for (const body of [
      { new_sdks: [] }, { new_sdks: [sdk('Sentry'), sdk('Sentry', '2')] },
      { ...snapshot, ios_sdk_evidence: [{ name: 'NotBundled', manifest_present: true }] },
      { ...snapshot, ios_sdk_evidence: [{ name: 'SnapKit', manifest_text: '{}', manifest_present: false }] },
      { ...snapshot, current_google_play_data_safety: [] },
      { ...snapshot, ios_privacy_manifest_text: '{}', ios_privacy_manifest: {} },
      { ...snapshot, ios_privacy_manfiest: {} },
      { platform: 'android', new_lockfile_text: firebase, current_apple_app_privacy: [] },
      { platform: 'ios', new_lockfile_text: firebase },
    ]) assert.equal(Input.safeParse(body).success, false);
  });

  it('keeps Pod subspec changes, duplicate scope and Gradle group identities distinct', () => {
    const pods = run({
      platform: 'ios', old_lockfile_text: 'PODS:\n  - Firebase/Analytics (11.4.0)',
      new_lockfile_text: 'PODS:\n  - Firebase/Crashlytics (11.4.0):\n    - FirebaseCore (~> 11)\n  - FirebaseCore (11.4.0)\nDEPENDENCIES:\n  - Fake',
    });
    assert.deepEqual(pods.dependency_diff.removed_sdks.map((d) => d.name), ['Firebase/Analytics']);
    assert.deepEqual(pods.dependency_diff.added_sdks.map((d) => d.matched_rule_id), ['firebase_crashlytics', 'firebase_core']);
    const duplicate = run({ new_lockfile_text: 'PODS:\n  - Sentry (8.25.0)', new_sdks: [sdk('Sentry', '8.25.0')] });
    assert.equal(duplicate.dependency_diff.new_count, 1);
    assert.deepEqual(duplicate.store_declaration_deltas.google_play_data_safety_to_verify, []);
    const impostors = run({ platform: 'android', new_sdks: [sdk('acme:sentry-android'), sdk('@acme/firebaseanalytics'), sdk('@acme/stripe')] });
    assert.equal(impostors.dependency_diff.unrecognized_added_sdks.length, 3);
    assert.equal(impostors.release_gate.decision, 'REVIEW');
  });

  it('recognizes both SPM pin layouts and detects changed revisions with identical prefixes', () => {
    const old = { object: { pins: [{ package: 'SnapKit', state: { version: '5.7.1', revision: '12345678aaa' } }] } };
    const fresh = { pins: [{ identity: 'snapkit', state: { version: '5.7.1', revision: '12345678bbb' } }] };
    const out = run({ platform: 'ios', old_lockfile_text: JSON.stringify(old), new_lockfile_text: JSON.stringify(fresh) });
    assert.equal(out.dependency_diff.changed_sdks?.[0]?.change, 'REVISION');
    assert.equal(out.dependency_diff.unchanged_count, 0);
    assert.equal(out.dependency_diff.upgraded_sdks.length, 0);
    assert.equal(out.release_gate.decision, 'REVIEW');
  });

  it('excludes non-release tooling, preserves package constraints and never returns registry credentials', () => {
    const text = JSON.stringify({ dependencies: { '@sentry/react-native': '^5.1.0', helper: 'git+https://person:secret@internal/a.git' },
      devDependencies: { 'react-native-appsflyer': '5.1.0' }, optionalDependencies: { 'react-native-adjust': '~4.1.0' } });
    const npm = run({ platform: 'ios', new_lockfile_text: text });
    assert.equal(npm.dependency_diff.non_release_skipped, 1);
    assert.equal(npm.dependency_diff.added_sdks[0]?.version, '^5.1.0');
    assert.equal(npm.dependency_diff.unresolved_versions?.length, 3);
    assert.doesNotMatch(JSON.stringify(npm), /secret|internal|person|react-native-appsflyer/);
    const flutter = run({ platform: 'cross_platform', new_lockfile_text: [
      'packages:', '  sentry_flutter:', '    dependency: "direct main"', '    version: "8.9.0"',
      '  adjust_sdk:', '    dependency: "direct dev"', '    version: "1.0"', 'sdks:', '  dart: ">=3.0"',
    ].join('\n') });
    assert.equal(flutter.dependency_diff.new_count, 1);
    assert.equal(flutter.dependency_diff.non_release_skipped, 1);
    const android = run({ platform: 'android', new_lockfile_text: [firebase, 'io.sentry:sentry-android:6=debugRuntimeClasspath', 'empty=debug'].join('\n') });
    assert.equal(android.dependency_diff.new_count, 1);
    assert.equal(android.dependency_diff.non_release_skipped, 1);
  });

  it('separates numeric upgrades, downgrades, unpinned versions and unknown dependencies', () => {
    const out = run({ platform: 'ios',
      old_sdks: [sdk('A', '1.9'), sdk('B', '2.0'), sdk('C', '1'), sdk('D', '1')],
      new_sdks: [sdk('A', '1.10'), sdk('B', '1.0'), { name: 'C' }, sdk('D', '1')],
    });
    assert.equal(out.dependency_diff.upgraded_sdks[0]?.name, 'A');
    assert.equal(out.dependency_diff.downgraded_sdks?.[0]?.name, 'B');
    assert.equal(out.dependency_diff.changed_sdks?.[0]?.name, 'C');
    assert.deepEqual(out.dependency_diff.unresolved_versions, ['C']);
    assert.equal(out.dependency_diff.unchanged_count, 1);
    assert.equal(out.dependency_diff.unrecognized_active_sdks?.length, 4);
    assert.equal(out.release_gate.decision, 'REVIEW');
    const sameRange = run({ platform: 'ios', old_sdks: [sdk('Sentry', '^8')], new_sdks: [sdk('Sentry', '^8')] });
    assert.equal(sameRange.dependency_diff.unchanged_count, 0);
    assert.equal(sameRange.dependency_diff.unresolved_comparisons, 1);
  });

  it('checks every release pin before compacting, and rejects oversized graphs instead of dropping late evidence', () => {
    const rows = Array.from({ length: 499 }, (_, i) => '  - Product' + i + ' (1.0.0)');
    const out = run({
      platform: 'ios', ios_submission: 'new_app', new_lockfile_text: ['PODS:', ...rows, '  - SnapKit (5.7.1)'].join('\n'),
      ios_sdk_evidence: [{ name: 'SnapKit', distribution: 'binary', manifest_present: false, signature_valid: false }],
    });
    assert.equal(out.release_gate.decision, 'BLOCK');
    assert.ok(out.release_gate.reason_codes.includes('IOS_SDK_MANIFEST_MISSING'));
    assert.ok(out.release_gate.reason_codes.includes('IOS_SDK_SIGNATURE_INVALID'));
    assert.equal(out.dependency_diff.new_count, 500);
    assert.equal(out.meta.truncated_totals?.added_sdks, 500);
    assert.equal(out.meta.truncated_totals?.unrecognized_added_sdks, 499);
    assert.equal(out.apple_manifest_audit.mandatory_manifest_sdks[0]?.sdk_name, 'SnapKit');
    assert.equal(Input.safeParse({ new_lockfile_text: ['PODS:', ...rows, '  - A (1)', '  - B (1)'].join('\n') }).success, false);
  });
});

describe('#8 Apple bundle ownership and evidence', () => {
  it('keeps the public example executable without assuming that every analytics SDK is Apple-listed', () => {
    const out = run(APP_SDK_PRIVACY_DIFF_SEO_METADATA.inputExample);
    assert.equal(out.meta.truncated_totals, undefined);
    assert.deepEqual(out.apple_manifest_audit.mandatory_manifest_sdks.map((s) => s.sdk_name), ['Alamofire', 'SnapKit', 'FirebaseCrashlytics']);
    assert.equal(out.release_gate.decision, 'BLOCK');
    assert.deepEqual(out.apple_manifest_audit.missing_required_reason_apis, [defaults]);
    assert.ok(issue(out, 'IOS_TRACKING_DECLARATION_CONFLICT_RISK'));
    assert.equal(out.store_declaration_deltas.apple_app_privacy_to_verify[0]?.basis, 'VERIFIED');
  });

  it('provides platform-specific official source links and reports all policy codes when details are compacted', () => {
    const ios = run({ ...snapshot, ios_privacy_manifest_text: reasonXml('CA92.1'), include_source_links: true });
    assert.ok(ios.sources?.some((s) => s.id === 'APPLE_CODES' && s.url.includes('nsprivacyaccessedapitype')));
    assert.ok(ios.sources?.every((s) => new URL(s.url).hostname === 'developer.apple.com'));
    const android = run({ platform: 'android', new_lockfile_text: firebase, include_source_links: true });
    assert.deepEqual(android.sources?.map((v) => v.id), ['PLAY_SAFETY']);
    const sample = APP_SDK_PRIVACY_DIFF_SEO_METADATA.inputExample;
    const big = run({ ...sample, include_source_links: true });
    const codes = new Set([...big.release_gate.reason_codes, ...big.findings.map((v) => v.code), ...(big.meta.other_finding_codes ?? [])]);
    assert.deepEqual(codes, new Set(run(sample).findings.map((v) => v.code)));
  });

  it('separates the exact Apple list from high-tracking-risk or unknown package hints', () => {
    assert.equal(rules.apple_listed_sdk_names.length, 86);
    for (const name of [...rules.apple_listed_sdk_names.flatMap((v) => v.split(' / ')), 'Sentry', 'AppsFlyerFramework', 'FirebaseAnalytics']) {
      const r = run({ platform: 'ios', new_sdks: [sdk(name)], ios_privacy_manifest: { declared_tracking: false } });
      const listed = !['Sentry', 'AppsFlyerFramework', 'FirebaseAnalytics'].includes(name);
      assert.equal(r.apple_manifest_audit.mandatory_manifest_sdks.length, Number(listed), name);
      assert.equal(r.release_gate.decision, 'REVIEW', name);
      assert.deepEqual(r.apple_manifest_audit.missing_required_reason_apis, []);
    }
  });

  it('distinguishes source, unknown, binary, added, retained, repackaged and pre-enforcement cases', () => {
    const check = (bundle: Record<string, unknown>, extra: Record<string, unknown> = {}) => run({
      ...snapshot, old_lockfile_text: undefined, old_sdks: [], ios_required_reason_apis_used: [],
      ios_sdk_evidence: [{ name: 'SnapKit', manifest_present: true, required_reason_apis_used: [],
        ...(bundle.manifest_present === false ? {} : { manifest_text: '{"NSPrivacyTracking":false}' }), ...bundle }], ...extra,
    });
    const source = check({ distribution: 'source' });
    assert.equal(source.apple_manifest_audit.mandatory_manifest_sdks[0]?.signature_required, false);
    assert.equal(source.release_gate.decision, 'PASS');
    assert.equal(check({}).release_gate.decision, 'REVIEW');
    assert.equal(check({ distribution: 'binary' }).release_gate.decision, 'REVIEW');
    assert.equal(check({ distribution: 'binary', signature_valid: false }).release_gate.decision, 'BLOCK');
    assert.equal(check({ distribution: 'binary', signature_valid: true }).release_gate.decision, 'PASS');
    assert.equal(check({ distribution: 'source', manifest_present: false }).release_gate.decision, 'BLOCK');
    assert.equal(check({ distribution: 'source', manifest_present: false }, { old_lockfile_text: snapshot.old_lockfile_text }).release_gate.decision, 'REVIEW');
    const old = check({ distribution: 'binary', signature_valid: false }, { as_of_date: '2024-04-30' });
    assert.equal(old.release_gate.decision, 'REVIEW');
    assert.ok(issue(old, 'IOS_HISTORICAL_SCOPE_UNSUPPORTED'));
    const wrapper = run({ platform: 'ios', ios_submission: 'new_app', new_sdks: [sdk('Wrapper')],
      ios_sdk_evidence: [{ name: 'Wrapper', distribution: 'binary', repackages: ['SnapKit'], manifest_present: false }] });
    assert.equal(wrapper.apple_manifest_audit.mandatory_manifest_sdks[0]?.matched_name, 'SnapKit');
    assert.equal(wrapper.release_gate.decision, 'BLOCK');
  });

  it('keeps a present but unread SDK manifest out of the automatic release path', () => {
    const input = { ...snapshot, ios_privacy_manifest_text: reasonXml('CA92.1') };
    const presence = { name: 'SnapKit', distribution: 'source', manifest_present: true, required_reason_apis_used: [] };
    const out = run({ ...input, ios_sdk_evidence: [presence] });
    assert.equal(out.release_gate.decision, 'REVIEW');
    assert.equal(issue(out, 'IOS_MANIFEST_CONTENT_NEEDED')?.field, 'ios_sdk_evidence.0.manifest_text');
    const verify = (manifest_text: string) => run({ ...input, ios_sdk_evidence: [{ ...presence, manifest_text }] });
    assert.equal(verify('{"NSPrivacyTracking":false,"NSPrivacyAccessedAPITypes":[]}').release_gate.decision, 'BLOCK');
    assert.equal(verify('{"NSPrivacyTracking":false}').release_gate.decision, 'PASS');
  });

  it('never clears a failed binary signature just because the SDK was already in the app', () => {
    const invalid = { ...snapshot, ios_required_reason_apis_used: [],
      ios_sdk_evidence: [{ ...snapshot.ios_sdk_evidence[0]!, distribution: 'binary', signature_valid: false }] };
    for (const version of ['5.7.1', '5.8.0']) {
      const out = run({ ...invalid, new_lockfile_text: snapshot.new_lockfile_text.replace('5.7.1', version) });
      const binary = out.apple_manifest_audit.mandatory_manifest_sdks[0]!;
      assert.equal(binary.signature_required, false);
      assert.equal(binary.signature_status, 'INVALID');
      assert.equal(out.release_gate.decision, 'BLOCK');
      assert.equal(issue(out, 'IOS_SDK_SIGNATURE_INVALID')?.field, 'ios_sdk_evidence.0.signature_valid');
    }
    assert.equal(Input.safeParse({ ...invalid, ios_sdk_evidence: [
      { ...invalid.ios_sdk_evidence[0], distribution: 'source' },
    ] }).success, false);
  });

  it('requires a previous release inventory before clearing an update, even with full current facts', () => {
    const now = { ...snapshot, old_lockfile_text: undefined, ios_required_reason_apis_used: [] };
    const missing = run(now);
    assert.equal(missing.dependency_diff.baseline_missing, true);
    assert.equal(missing.release_gate.decision, 'REVIEW');
    assert.ok(issue(missing, 'RELEASE_BASELINE_MISSING'));
    assert.equal(run({ ...now, ios_submission: 'new_app' }).release_gate.decision, 'PASS');
    assert.equal(run({ ...now, old_sdks: [] }).release_gate.decision, 'PASS');
  });

  it('rejects wrong-category and SDK-only reasons in the actual app XML and passes the checked correction', () => {
    for (const code of ['35F9.1', 'C56D.1']) {
      const out = run({ ...snapshot, ios_privacy_manifest_text: reasonXml(code) });
      assert.equal(out.release_gate.decision, 'BLOCK');
      assert.deepEqual(out.release_gate.reason_codes, ['IOS_INVALID_REQUIRED_REASON']);
      assert.ok(issue(out, 'IOS_INVALID_REQUIRED_REASON')?.field?.endsWith('NSPrivacyAccessedAPITypeReasons'));
      const fix = out.apple_manifest_audit.reason_repairs?.[0];
      assert.equal(fix?.owner, 'APP');
      assert.ok(fix?.eligible_codes.includes('CA92.1'));
      assert.ok(!fix?.eligible_codes.includes('C56D.1'));
    }
    const ok = run({ ...snapshot, ios_privacy_manifest_text: reasonXml('CA92.1') });
    assert.equal(ok.release_gate.decision, 'PASS');
    assert.deepEqual(ok.release_gate.reason_codes, []);
    const summary = run({ ...snapshot, ios_privacy_manifest: { declared_required_reason_apis: [defaults] } });
    assert.equal(summary.release_gate.decision, 'REVIEW');
  });

  it('distinguishes an empty NSPrivacyAccessedAPITypes array from an omitted key under TN3181', () => {
    const body = { ...snapshot, ios_required_reason_apis_used: [] };
    const xml = plist('<key>NSPrivacyTracking</key><false/><key>NSPrivacyAccessedAPITypes</key><array/>');
    const invalid = { ...body, ios_sdk_evidence: [{ ...snapshot.ios_sdk_evidence[0]!, manifest_text: xml }] };
    const before = run({ ...invalid, as_of_date: '2024-11-11' });
    assert.equal(before.release_gate.decision, 'REVIEW');
    const sdk = run({ ...invalid, as_of_date: '2024-11-12' });
    assert.equal(sdk.release_gate.decision, 'BLOCK');
    assert.equal(issue(sdk, 'IOS_EMPTY_API_LIST')?.field, 'ios_sdk_evidence.0.manifest_text.NSPrivacyAccessedAPITypes');
    const app = run({ ...body, ios_privacy_manifest_text: '{"NSPrivacyAccessedAPITypes":[]}' });
    assert.deepEqual(app.release_gate.reason_codes, ['IOS_EMPTY_API_LIST']);
    assert.equal(run({ ...body, ios_privacy_manifest_text: '{"NSPrivacyTracking":false}' }).release_gate.decision, 'PASS');
  });

  it('checks all 17 codes against their own category and keeps SDK uses separate from the app', () => {
    let count = 0;
    for (const v of rules.apple_required_reason_api_categories) for (const code of v.common_reasons) {
      count++;
      const out = run({ ...snapshot, ios_privacy_manifest_text: reasonXml('CA92.1'),
        ios_sdk_evidence: [{ name: 'SnapKit', distribution: 'source', manifest_text: reason(v.id, [code]), required_reason_apis_used: [v.id] }] });
      assert.equal(out.release_gate.decision, 'PASS', code);
      assert.deepEqual(out.apple_manifest_audit.sdk_manifests?.[0]?.api_categories, [v.id]);
    }
    assert.equal(count, 17);
    const missing = run({ ...snapshot, ios_privacy_manifest_text: reasonXml('CA92.1'),
      ios_sdk_evidence: [{ name: 'SnapKit', distribution: 'source', manifest_text: '{}', required_reason_apis_used: [defaults] }] });
    assert.equal(missing.release_gate.decision, 'BLOCK');
    assert.equal(missing.apple_manifest_audit.reason_repairs?.[0]?.owner, 'SnapKit');
    assert.deepEqual(missing.apple_manifest_audit.missing_required_reason_apis, [defaults]);
    const absent = run({ ...snapshot, ios_privacy_manifest_text: reasonXml('CA92.1'),
      ios_sdk_evidence: [{ name: 'SnapKit', manifest_present: true, required_reason_apis_used: [uptime] }] });
    assert.equal(absent.release_gate.decision, 'REVIEW');
    assert.deepEqual(absent.apple_manifest_audit.missing_required_reason_apis, []);
  });

  it('requires coherent tracking domains, ATT evidence and collected-data fields without echoing domains', () => {
    const go = (manifest: object, tracking?: object) => run({ ...snapshot, ios_required_reason_apis_used: [],
      ios_tracking: tracking, ios_privacy_manifest_text: JSON.stringify(manifest) });
    assert.ok(issue(go({ NSPrivacyTracking: true }), 'IOS_TRACKING_DOMAINS_INVALID'));
    assert.ok(issue(go({ NSPrivacyTracking: false, NSPrivacyTrackingDomains: ['foo.example.com'] }), 'IOS_TRACKING_DOMAINS_INVALID'));
    assert.ok(issue(go({ NSPrivacyCollectedDataTypes: [collected('DeviceID', false, true)] }), 'IOS_DATA_TRACKING_CONFLICT'));
    assert.ok(issue(go({ NSPrivacyCollectedDataTypes: [{ NSPrivacyCollectedDataType: 'NSPrivacyCollectedDataTypeName' }] }), 'IOS_COLLECTED_DATA_INCOMPLETE'));
    const valid = { NSPrivacyTracking: true, NSPrivacyTrackingDomains: ['foo.example.com'] };
    const unguarded = go(valid, { tracks_users: true, accesses_idfa: false, att_gated: false, purpose_string_present: true });
    assert.ok(issue(unguarded, 'IOS_ATT_GATE_MISSING'));
    assert.doesNotMatch(JSON.stringify(unguarded), /foo\.example/);
    assert.equal(go(valid).release_gate.decision, 'REVIEW');
    assert.equal(go(valid, { tracks_users: true, accesses_idfa: false, att_gated: true, purpose_string_present: true }).release_gate.decision, 'PASS');
  });

  it('rejects malformed XML, duplicate keys, custom entities and unrecognized plist structures', () => {
    for (const bad of ['<plist><dict>', '<!DOCTYPE plist [<!ENTITY x SYSTEM "file:///ignored">]><plist><dict/></plist>',
      plist('<key>NSPrivacyTracking</key><false/><key>NSPrivacyTracking</key><true/>'), plist('<key>NSPrivacyTracking</key><string>NO</string>'),
      plist('<key>NSPrivacyTracking</key>'), '{"unexpected":[]}', '{"NSPrivacyAccessedAPITypes":42}']) {
      assert.equal(Input.safeParse({ ...snapshot, ios_privacy_manifest_text: bad }).success, false);
    }
  });
});

describe('#8 store actions', () => {
  it('separates iOS labels from Gradle and checks verified Play facts against an explicit store snapshot', () => {
    const input = { platform: 'android', old_sdks: [], new_lockfile_text: firebase, current_google_play_data_safety: [] };
    const inferred = run(input);
    assert.equal(inferred.release_gate.decision, 'REVIEW');
    assert.equal(inferred.apple_manifest_audit.applicable, false);
    assert.equal(inferred.dependency_diff.added_sdks[0]?.apple_manifest_required, false);
    assert.equal(inferred.store_declaration_deltas.google_play_data_safety_to_verify[0]?.basis, 'SDK_HINT');
    const cross = run({ ...input, platform: 'cross_platform', current_apple_app_privacy: [device] });
    assert.deepEqual(cross.apple_manifest_audit.mandatory_manifest_sdks, []);
    assert.deepEqual(cross.store_declaration_deltas.apple_app_privacy_to_verify, []);
    assert.equal(cross.store_declaration_deltas.cross_store_parity_warnings[0]?.code, 'CROSS_STORE_DEVICE_ID_PARITY_GAP');
    const verified = { ...input, verified_google_play_data_types: [playId] };
    assert.equal(run(verified).release_gate.decision, 'BLOCK');
    assert.equal(run({ ...verified, current_google_play_data_safety: undefined }).release_gate.decision, 'REVIEW');
    assert.equal(run({ ...verified, current_google_play_data_safety: [playId] }).release_gate.decision, 'PASS');
  });

  it('does not treat a whole category or part of a label as declared and keeps vendor filings separate', () => {
    const r = run({ platform: 'ios', new_sdks: [sdk('Sentry')], current_apple_app_privacy: ['Diagnostics'],
      ios_sdk_evidence: [{ name: 'Sentry', manifest_text: JSON.stringify({ NSPrivacyCollectedDataTypes: [collected('CrashData')] }) }] });
    assert.deepEqual(r.store_declaration_deltas.apple_app_privacy_to_verify, [{
      data_type: 'Diagnostics > Crash Data', basis: 'MANIFEST', triggered_by_sdks: ['Sentry'],
      already_declared: false, action: 'ADD_OR_CONFIRM_IN_APP_STORE_CONNECT',
    }]);
    assert.ok(issue(r, 'STORE_LABEL_UNKNOWN'));
    const legacy = run({ platform: 'ios', new_sdks: [sdk('SnapKit')], current_apple_app_privacy: ['Device ID'],
      ios_privacy_manifest: { declared_collected_data_types: ['NSPrivacyCollectedDataTypeDeviceID'] } });
    assert.equal(legacy.store_declaration_deltas.apple_app_privacy_to_verify[0]?.already_declared, true);
    const uncertain = run({ ...snapshot, ios_privacy_manifest_text: reasonXml('CA92.1'),
      verified_apple_data_types: [device], current_apple_app_privacy: ['Identifiers'] });
    assert.equal(uncertain.release_gate.decision, 'REVIEW');
    assert.equal(uncertain.store_declaration_deltas.apple_app_privacy_to_verify[0]?.already_declared, false);
  });

  it('finds removed data, linked scope, reason and tracking changes even with no SDK version change', () => {
    const old = { NSPrivacyTracking: false, NSPrivacyCollectedDataTypes: [collected('CrashData'), collected()] };
    const fresh = { ...JSON.parse(reason(defaults, ['CA92.1'])), NSPrivacyTracking: true, NSPrivacyTrackingDomains: ['foo.example.com'],
      NSPrivacyCollectedDataTypes: [collected('DeviceID', true), collected('Name')] };
    const out = run({ ...snapshot, old_ios_privacy_manifest_text: JSON.stringify(old), ios_privacy_manifest_text: JSON.stringify(fresh),
      verified_apple_data_types: undefined, current_apple_app_privacy: ['Diagnostics > Crash Data', device] });
    assert.equal(out.dependency_diff.unchanged_count, 1);
    assert.deepEqual(out.apple_manifest_audit.manifest_changes, {
      data_added: ['Contact Info > Name'], data_removed: ['Diagnostics > Crash Data'], scope_changed: [device],
      api_changes: [defaults], tracking_changed: true,
    });
    assert.deepEqual(out.store_declaration_deltas.apple_review_removal, ['Diagnostics > Crash Data']);
    assert.equal(out.release_gate.decision, 'REVIEW');
  });

  it('detects a repackaged SDK with changed purposes under the same pin and ignores mere manifest ordering', () => {
    const data = collected('CrashData');
    const old = { ...data, NSPrivacyCollectedDataTypePurposes: [
      'NSPrivacyCollectedDataTypePurposeAppFunctionality', 'NSPrivacyCollectedDataTypePurposeAnalytics',
    ] };
    const xml = (rows: object[]) => JSON.stringify({ NSPrivacyCollectedDataTypes: rows, NSPrivacyTracking: false });
    const compare = (rows: object[]) => run({
      ...snapshot, ios_privacy_manifest_text: reasonXml('CA92.1'), verified_apple_data_types: undefined,
      current_apple_app_privacy: ['Diagnostics > Crash Data', device],
      ios_sdk_evidence: [{ name: 'SnapKit', distribution: 'source', old_manifest_text: xml([old, collected()]),
        manifest_text: xml(rows), required_reason_apis_used: [] }],
    });
    const changed = compare([data]);
    assert.equal(changed.dependency_diff.unchanged_count, 1);
    assert.ok(issue(changed, 'IOS_SDK_MANIFEST_CHANGED'));
    assert.deepEqual(changed.apple_manifest_audit.sdk_manifests?.[0]?.changes?.scope_changed, ['Diagnostics > Crash Data']);
    assert.deepEqual(changed.store_declaration_deltas.apple_review_removal, [device]);
    const reordered = compare([collected(), { ...old, NSPrivacyCollectedDataTypePurposes: [...old.NSPrivacyCollectedDataTypePurposes].reverse() }]);
    assert.equal(issue(reordered, 'IOS_SDK_MANIFEST_CHANGED'), undefined);
    assert.equal(Input.safeParse({ ...snapshot, old_lockfile_text: undefined,
      ios_sdk_evidence: [{ name: 'SnapKit', manifest_text: '{}', old_manifest_text: '{}' }] }).success, false);
  });

  it('allows removal-only comparisons but never prunes a Play label still used by another release or SDK', () => {
    const input = { platform: 'android', old_lockfile_text: firebase, new_sdks: [], current_google_play_data_safety: [playId] };
    const remove = run(input);
    assert.equal(remove.dependency_diff.removed_sdks.length, 1);
    assert.deepEqual(remove.store_declaration_deltas.google_review_removal, [playId]);
    assert.equal(remove.release_gate.decision, 'REVIEW');
    const other = run({ ...input, new_lockfile_text: 'com.appsflyer:af-android-sdk:6.15.0=releaseRuntimeClasspath' });
    assert.equal(other.store_declaration_deltas.google_review_removal, undefined);
    const retained = run({ ...input, verified_google_play_data_types: [playId] });
    assert.equal(retained.store_declaration_deltas.google_review_removal, undefined);
    assert.equal(retained.release_gate.decision, 'PASS');
  });
});
