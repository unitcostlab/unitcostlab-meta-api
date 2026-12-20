---
name: unitcostlab-app-sdk-privacy-diff
description: "iOS & Android App SDK Privacy Manifest & Store Label Diff — Gate mobile app releases in CI/CD by diffing Podfile.lock, Package.resolved, Gradle, pubspec.lock, or package.json SDK changes against Apple PrivacyInfo.xcprivacy XML/JSON and Google Play Data Safety declarations. Use when preparing App Store or Play Store submissions for iOS, Android, Flutter, or React Native to catch missing Apple Required Reason API codes, unsigned mandatory SDKs, ATT conflicts, or undeclared data types. Returns BLOCK/REVIEW/PASS gate, missing reason codes, and store declaration deltas. To audit npm/PyPI server packages for CVEs and licenses, use audit_oss_package_health. Deterministic local diff; no binary upload. ($0.12/call, $0 on errors)."
homepage: https://api.unitcostlab.com/tools/app-sdk-privacy-diff
metadata:
  author: UnitCostLab
  version: "1.6.0"
  category: devops-software
  pricing_usd: "0.12"
  mcp_url: https://api.unitcostlab.com/mcp/app-sdk-privacy-diff
  openapi_url: https://api.unitcostlab.com/openapi/app-sdk-privacy-diff.json
---

# iOS & Android App SDK Privacy Manifest & Store Label Diff

Gate mobile app releases in CI/CD by diffing Podfile.lock, Package.resolved, Gradle, pubspec.lock, or package.json SDK changes against Apple PrivacyInfo.xcprivacy XML/JSON and Google Play Data Safety declarations. Use when preparing App Store or Play Store submissions for iOS, Android, Flutter, or React Native to catch missing Apple Required Reason API codes, unsigned mandatory SDKs, ATT conflicts, or undeclared data types. Returns BLOCK/REVIEW/PASS gate, missing reason codes, and store declaration deltas. To audit npm/PyPI server packages for CVEs and licenses, use audit_oss_package_health. Deterministic local diff; no binary upload.

- **Audience**: iOS/Android/Flutter/React Native CI pipelines & release managers
- **Domain**: Mobile Release & App Store Privacy Compliance
- **Pricing**: 12 credits (`$0.12` per successful HTTP 200 delivery; strictly `$0` on 400/401/402/409/429/503)
- **Latency Target**: <25ms deterministic
- **Live Tool Page**: https://api.unitcostlab.com/tools/app-sdk-privacy-diff
- **OpenAPI 3.1**: https://api.unitcostlab.com/openapi/app-sdk-privacy-diff.json

## Option 1 — Remote MCP (Streamable HTTP)

Connect any MCP client (Claude, ChatGPT, Cursor, VS Code, Cline, Windsurf) directly to the dedicated single-tool server:

```json
{
  "mcpServers": {
    "unitcostlab-app-sdk-privacy-diff": {
      "url": "https://api.unitcostlab.com/mcp/app-sdk-privacy-diff",
      "headers": {
        "Authorization": "Bearer ${UNITCOSTLAB_API_KEY}"
      }
    }
  }
}
```

- MCP Tool Name: `check_app_sdk_privacy_diff`
- Annotations: `readOnlyHint: true`, `destructiveHint: false`, `idempotentHint: true`
- OAuth 2.1 Discovery: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/app-sdk-privacy-diff`

## Option 2 — REST API (Prepaid Key or x402 Base Mainnet USDC)

- **Prepaid API key**: obtain `ama_live_...` at https://api.unitcostlab.com/pricing
- **Autonomous x402 payment**: send unpaid `POST` to receive HTTP `402 Payment Required` with Base Mainnet USDC (`eip155:8453`) exact price and Bazaar discovery metadata, then retry with signed `PAYMENT-SIGNATURE`.

```bash
curl -sS -X POST "https://api.unitcostlab.com/v1/app-sdk-privacy-diff" \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer ${UNITCOSTLAB_API_KEY}" \
  -H "Idempotency-Key: run-001" \
  -d '{"platform":"cross_platform","as_of_date":"2026-12-19","lockfile_format":"podfile_lock","old_lockfile_text":"PODS:\n  - Alamofire (5.9.1)\n  - SnapKit (5.7.1)\n  - Sentry (8.24.0)\n","new_lockfile_text":"PODS:\n  - Alamofire (5.9.1)\n  - SnapKit (5.7.1)\n  - Sentry (8.25.0)\n  - AppsFlyerFramework (6.14.2)\n  - FirebaseCrashlytics (10.24.0)\n","ios_submission":"update","ios_required_reason_apis_used":["NSPrivacyAccessedAPICategoryUserDefaults"],"ios_privacy_manifest_text":"{\"NSPrivacyTracking\":false,\"NSPrivacyAccessedAPITypes\":[]}","current_apple_app_privacy":["Diagnostics > Crash Data"],"verified_apple_data_types":["Diagnostics > Crash Data","Identifiers > Device ID"],"current_google_play_data_safety":["App info and performance > Crash logs"],"verified_google_play_data_types":["App info and performance > Crash logs","Device or other IDs"]}'
```

### Example Input JSON

```json
{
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
```

## Error & Retry Semantics

- `400 VALIDATION_ERROR`: malformed payload — fix input before retrying (`$0` charged).
- `402 PAYMENT_REQUIRED`: either top up credits or settle via x402 Base USDC.
- `409 DUPLICATE_IDEMPOTENCY_KEY`: key already billed — use a fresh `Idempotency-Key` for a new calculation.
- `503 UPSTREAM_UNAVAILABLE`: upstream source unavailable — safe to retry with backoff (`$0` charged).
