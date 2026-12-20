# #8 iOS & Android App SDK Privacy Manifest & Store Label Diff

[← All 44 UnitCostLab Tools](./README.md) · [Main README](../../README.md) · [Live Interactive Page](https://api.unitcostlab.com/tools/app-sdk-privacy-diff) · [Single-Tool OpenAPI 3.1](https://api.unitcostlab.com/openapi/app-sdk-privacy-diff.json) · [Official MCP Registry](https://registry.modelcontextprotocol.io/v0.1/servers/com.unitcostlab.api%2Fapp-sdk-privacy-diff/versions/latest)

> **REST:** `POST https://api.unitcostlab.com/v1/app-sdk-privacy-diff`  
> **Dedicated Single-Tool MCP:** `https://api.unitcostlab.com/mcp/app-sdk-privacy-diff` (`check_app_sdk_privacy_diff`) · **Full 38-Tool Studio MCP:** `https://api.unitcostlab.com/mcp`  
> **Official MCP Registry:** `com.unitcostlab.api/app-sdk-privacy-diff` (`v1.6.1`, `status: active`)  
> **Price:** `12 credits` (`$0.12` per valid result; `$0.00` on `400/401/402/413/429/503` errors)  
> **Vertical:** DevSecOps, Mobile & RAG · **Domain:** Mobile Release & App Store Privacy Compliance  
> **Target Audience:** iOS/Android/Flutter/React Native CI pipelines & release managers  
> **Latency Target:** <25ms deterministic · **Execution Mode:** Pure deterministic local engine

## Overview

Use before App Store or Play Store releases to diff Podfile.lock, Package.resolved, Gradle, pubspec.lock, or package.json against Apple PrivacyInfo.xcprivacy and Play Data Safety. Supply lockfile text and optional PrivacyInfo.xcprivacy or Play Data Safety declarations. Returns BLOCK/REVIEW/PASS gate, missing Apple Required Reason API codes, ATT conflicts, and declaration deltas. $0.12/call ($0 on errors). Deterministic local manifest diff; no binary upload.

**Tags:** `ios-privacy-manifest` `ios-app-store` `google-play-data-safety` `app-store-compliance` `mobile-cicd` `sdk-audit` `privacyinfo-xcprivacy` `podfile-lock` `gradle` `flutter` `react-native`

## Supported Scenarios (2 Built-In Presets)

- **Podfile.lock and PrivacyInfo.xcprivacy Release Check** — Compare the app’s reported API use with its privacy manifest, then review tracking and store disclosures separately.
- **Android Gradle and Google Play Data Safety Diff** — Check a new Firebase Analytics dependency against a verified Play disclosure gap. Skip Apple-only requirements.

## Input Parameters

| Parameter | Type | Required | Constraints / Default | Description |
| :--- | :--- | :---: | :--- | :--- |
| `platform` | enum (`ios`, `android`, `cross_platform`) | No | default: `"cross_platform"` | Target mobile platform: ios, android, or cross_platform. |
| `as_of_date` | string | No | format: `date` | Reference valuation or legal effective date in YYYY-MM-DD format (defaults to current UTC date). |
| `include_source_links` | boolean | No | default: `false` | Include official Apple and Google policy links for the selected platforms. |
| `lockfile_format` | enum (`auto`, `podfile_lock`, `package_resolved`, `gradle`, `pubspec_lock`, `package_json`) | No | default: `"auto"` | Dependency lockfile format: auto, podfile_lock, package_resolved, gradle, pubspec_lock, or package_json. |
| `old_sdks` | array<object ({ name, version, platform })> | No | maxItems: `500` | Previous shipped inventory. Use [] for a known empty baseline. |
| `new_sdks` | array<object ({ name, version, platform })> | No | maxItems: `500` | Current release inventory. Supply this or new_lockfile_text. [] alone requires a nonempty baseline. |
| `old_lockfile_text` | string | No | maxLen: `48000` | Previous complete release lockfile. Up to 500 distinct release identities per side. |
| `new_lockfile_text` | string | No | maxLen: `48000` | Release lockfile, literal Gradle coordinates or package.json. Exclude secrets and private URLs. |
| `ios_submission` | enum (`new_app`, `update`) | No | — | Apple submission scope. An update needs an old inventory to identify additions. |
| `ios_release_files` | array<object ({ path, text })> | No | minItems: `1`, maxItems: `96` | One redacted release file map. Include *.xcarchive plist JSON and original PrivacyInfo.xcprivacy, Build/<target>.SwiftFileList and Swift files, Signing/<name>.xcframework.log, Previous/ and Session/{att.jsonl,trace.har}. No binaries. |
| `ios_archive` | object ({ observed_on, info_plist, entitlements, user_defaults_source }) | No | — | Plutil JSON for the current archive. Bind runtime bundle_id and build, and each SDK version and build, to the same archive. |
| `ios_sdk_evidence` | array<object ({ name, version, old_version, build, signature_log, ... })> | No | maxItems: `80` | Bundle-specific facts. Never use the app manifest to satisfy a dependency’s obligations. |
| `ios_privacy_manifest` | object ({ declared_required_reason_apis, declared_tracking, declared_collected_data_types }) | No | — | App-only summary. Do not combine with ios_privacy_manifest_text. |
| `ios_privacy_manifest_text` | string | No | minLen: `1`, maxLen: `16000` | App-only PrivacyInfo.xcprivacy, Apple XML plist or plutil -convert json output. |
| `old_ios_privacy_manifest_text` | string | No | minLen: `1`, maxLen: `16000` | Previous app plist to detect changes to purposes, linking, tracking and API reasons. |
| `ios_required_reason_apis_used` | array<string> | No | maxItems: `40` | Observed NSPrivacyAccessedAPICategory… values from the app executable, excluding SDKs. [] means checked, none found. |
| `ios_tracking` | object ({ bundle_id, build, har_text, att_authorized_at, att_events_jsonl, ... }) | No | — | Release behavior on iOS 14.5+. SDK presence alone is never evidence of tracking. |
| `current_apple_app_privacy` | array<string> | No | maxItems: `80` | Current App Store Connect labels. [] means reviewed and none declared. |
| `current_google_play_data_safety` | array<string> | No | maxItems: `80` | Current Play labels. [] means reviewed and none declared. |
| `verified_apple_data_types` | array<string> | No | maxItems: `80` | Reviewed reportable Apple data labels including third parties, after exceptions. [] means verified none. |
| `verified_google_play_data_types` | array<string> | No | maxItems: `80` | Reviewed reportable Play labels across all distributed versions and regions, after exceptions. [] means verified none. |

## Usage Examples

### 1. REST API (`curl` + Prepaid Bearer Key)

```bash
curl -sS -X POST "https://api.unitcostlab.com/v1/app-sdk-privacy-diff" \
  -H "Authorization: Bearer ama_live_YOUR_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{
  "platform": "cross_platform",
  "as_of_date": "2026-12-19",
  "lockfile_format": "podfile_lock",
  "old_lockfile_text": "PODS:\n  - Alamofire (5.9.1)\n  - SnapKit (5.7.1)\n  - Sentry (8.24.0)\n",
  "new_lockfile_text": "PODS:\n  - Alamofire (5.9.1)\n  - SnapKit (5.7.1)\n  - Sentry (8.25.0)\n  - AppsFlyerFramework (6.14.2)\n  - FirebaseCrashlytics (10.24.0)\n",
  "ios_submission": "update",
  "ios_required_reason_apis_used": [
    "NSPrivacyAccessedAPICategoryUserDefaults"
  ],
  "ios_privacy_manifest_text": "{\"NSPrivacyTracking\":false,\"NSPrivacyAccessedAPITypes\":[]}",
  "current_apple_app_privacy": [
    "Diagnostics > Crash Data"
  ],
  "verified_apple_data_types": [
    "Diagnostics > Crash Data",
    "Identifiers > Device ID"
  ],
  "current_google_play_data_safety": [
    "App info and performance > Crash logs"
  ],
  "verified_google_play_data_types": [
    "App info and performance > Crash logs",
    "Device or other IDs"
  ]
}'
```

### 2. Streamable HTTP MCP (Dedicated Single-Tool `/mcp/app-sdk-privacy-diff` or Full `/mcp`)

Connect any MCP client (Claude, Cursor, Windsurf, custom agents) to the isolated single-tool server `https://api.unitcostlab.com/mcp/app-sdk-privacy-diff` (or the full 38-tool gateway `https://api.unitcostlab.com/mcp`) and invoke `check_app_sdk_privacy_diff`:

```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "method": "tools/call",
  "params": {
    "name": "check_app_sdk_privacy_diff",
    "arguments": {
      "platform": "cross_platform",
      "as_of_date": "2026-12-19",
      "lockfile_format": "podfile_lock",
      "old_lockfile_text": "PODS:\n  - Alamofire (5.9.1)\n  - SnapKit (5.7.1)\n  - Sentry (8.24.0)\n",
      "new_lockfile_text": "PODS:\n  - Alamofire (5.9.1)\n  - SnapKit (5.7.1)\n  - Sentry (8.25.0)\n  - AppsFlyerFramework (6.14.2)\n  - FirebaseCrashlytics (10.24.0)\n",
      "ios_submission": "update",
      "ios_required_reason_apis_used": [
        "NSPrivacyAccessedAPICategoryUserDefaults"
      ],
      "ios_privacy_manifest_text": "{\"NSPrivacyTracking\":false,\"NSPrivacyAccessedAPITypes\":[]}",
      "current_apple_app_privacy": [
        "Diagnostics > Crash Data"
      ],
      "verified_apple_data_types": [
        "Diagnostics > Crash Data",
        "Identifiers > Device ID"
      ],
      "current_google_play_data_safety": [
        "App info and performance > Crash logs"
      ],
      "verified_google_play_data_types": [
        "App info and performance > Crash logs",
        "Device or other IDs"
      ]
    }
  }
}
```

### 3. Pay-Per-Request via x402 (Base Mainnet USDC, No Account Needed)

Send the same `POST https://api.unitcostlab.com/v1/app-sdk-privacy-diff` request without an API key to receive an `HTTP 402` quote for **$0.12 USDC** on Base Mainnet (`eip155:8453`), then retry with your signed `PAYMENT-SIGNATURE` header.

### 4. Run on Apify Store (Pay-Per-Event)

- **Dedicated Vertical Actor:** [UnitCostLab DevSecOps, Mobile & RAG — 7 MCP APIs](https://apify.com/unitcostlab/unitcostlab-devops-software-mcp)
- **Full 38-API Studio Actor:** [UnitCostLab — 38 Trade, Compliance, Research & Market MCP APIs](https://apify.com/unitcostlab/unitcostlab-meta-api)

**Ready-to-Run Apify Public Tasks:**

- [Podfile.lock and PrivacyInfo.xcprivacy Release Check](https://apify.com/unitcostlab/unitcostlab-devops-software-mcp/examples/podfile-lock-and-privacyinfo-xcprivacy-release-check) (`unitcostlab-devops-software-mcp`)
- [Android Gradle and Google Play Data Safety Diff](https://apify.com/unitcostlab/unitcostlab-devops-software-mcp/examples/android-gradle-and-google-play-data-safety-diff) (`unitcostlab-devops-software-mcp`)

## Pricing & Zero-Charge Contract

- **Unit Cost:** `12 credits` (`$0.12`) under the unified `cent_v2` ledger (`1 credit = $0.01`).
- **Zero Charge on Failures:** Invalid requests (`HTTP 400`), auth/quota rejections (`401`/`402`), payload limits (`413`), rate limits (`429`), and upstream outages (`503`) always cost **`$0.00`**.
- **Idempotency:** Pass an `Idempotency-Key` header on REST requests to prevent duplicate charges on network retries.

## Related Tools in DevSecOps, Mobile & RAG

- [#11 npm & PyPI Package Security (OSV), License & Health Gate](./oss-package-health-audit.md) (`4 cr` / `$0.04`)
- [#17 RAG & Web Citation Link-Rot, Quote & Number Drift Verifier](./citation-freshness-check.md) (`5 cr` / `$0.05`)
- [#23 Academic DOI Retraction & Study Lineage Audit](./academic-citation-integrity.md) (`5 cr` / `$0.05`)
- [#26 App release review triage by region and platform](./app-market-review-triage.md) (`5 cr` / `$0.05`)
- [#29 Major version upgrade and release evidence](./oss-major-upgrade-risk.md) (`4 cr` / `$0.04`)
- [#32 AI crawler and structured data readiness](./ai-site-readiness-audit.md) (`5 cr` / `$0.05`)
