# UnitCostLab — iOS & Android App SDK Privacy Manifest & Store Label Diff (Remote MCP Server)

Use before App Store or Play Store releases to diff Podfile.lock, Package.resolved, Gradle, pubspec.lock, or package.json against Apple PrivacyInfo.xcprivacy and Play Data Safety. Supply lockfile text and optional PrivacyInfo.xcprivacy or Play Data Safety declarations. Returns BLOCK/REVIEW/PASS gate, missing Apple Required Reason API codes, ATT conflicts, and declaration deltas. $0.12/call ($0 on errors). Deterministic local manifest diff; no binary upload.

- **MCP Tool Name**: `check_app_sdk_privacy_diff`
- **Remote Streamable HTTP MCP Endpoint**: `https://api.unitcostlab.com/mcp/app-sdk-privacy-diff`
- **REST Endpoint**: `POST https://api.unitcostlab.com/v1/app-sdk-privacy-diff`
- **OpenAPI 3.1 Spec**: `https://api.unitcostlab.com/openapi/app-sdk-privacy-diff.json`
- **OAuth 2.1 Discovery (RFC 9728)**: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/app-sdk-privacy-diff`
- **Category**: DevSecOps, Mobile & RAG (`Mobile Release & App Store Privacy Compliance`)
- **Pricing**: $0.12 / call (12 credits) — prepaid API key or pay-per-call Base USDC via x402 (`eip155:8453`); strictly `$0.00` on `400/401/402/409/413/429/503` errors.

## Quick Connect (Claude Desktop / Cursor / Cline / Windsurf)

```json
{
  "mcpServers": {
    "unitcostlab-app-sdk-privacy-diff": {
      "url": "https://api.unitcostlab.com/mcp/app-sdk-privacy-diff",
      "headers": {
        "Authorization": "Bearer ama_live_REPLACE_ME"
      }
    }
  }
}
```

Or connect via OAuth 2.1 dynamic client registration (RFC 9728 + RFC 7591 + PKCE S256) directly from Claude Connectors / ChatGPT Apps.

## Input Parameters

- `platform` — Target mobile platform: ios, android, or cross_platform.
- `as_of_date` — Reference valuation or legal effective date in YYYY-MM-DD format (defaults to current UTC date).
- `include_source_links` — Include official Apple and Google policy links for the selected platforms.
- `lockfile_format` — Dependency lockfile format: auto, podfile_lock, package_resolved, gradle, pubspec_lock, or package_json.
- `old_sdks` — Previous shipped inventory. Use [] for a known empty baseline.
- `new_sdks` — Current release inventory. Supply this or new_lockfile_text. [] alone requires a nonempty baseline.
- `old_lockfile_text` — Previous complete release lockfile. Up to 500 distinct release identities per side.
- `new_lockfile_text` — Release lockfile, literal Gradle coordinates or package.json. Exclude secrets and private URLs.
- `ios_submission` — Apple submission scope. An update needs an old inventory to identify additions.
- `ios_release_files` — One redacted release file map. Include *.xcarchive plist JSON and original PrivacyInfo.xcprivacy, Build/<target>.SwiftFileList and Swift files, Signing/<name>.xcframework.log, Previous/ and Session/{att.jsonl,trace.har}. No binaries.
- `ios_archive` — Plutil JSON for the current archive. Bind runtime bundle_id and build, and each SDK version and build, to the same archive.
- `ios_sdk_evidence` — Bundle-specific facts. Never use the app manifest to satisfy a dependency’s obligations.
- `ios_privacy_manifest` — App-only summary. Do not combine with ios_privacy_manifest_text.
- `ios_privacy_manifest_text` — App-only PrivacyInfo.xcprivacy, Apple XML plist or plutil -convert json output.
- `old_ios_privacy_manifest_text` — Previous app plist to detect changes to purposes, linking, tracking and API reasons.
- `ios_required_reason_apis_used` — Observed NSPrivacyAccessedAPICategory… values from the app executable, excluding SDKs. [] means checked, none found.
- `ios_tracking` — Release behavior on iOS 14.5+. SDK presence alone is never evidence of tracking.
- `current_apple_app_privacy` — Current App Store Connect labels. [] means reviewed and none declared.
- `current_google_play_data_safety` — Current Play labels. [] means reviewed and none declared.
- `verified_apple_data_types` — Reviewed reportable Apple data labels including third parties, after exceptions. [] means verified none.
- `verified_google_play_data_types` — Reviewed reportable Play labels across all distributed versions and regions, after exceptions. [] means verified none.

## Get an API Key

- Instant prepaid keys (Starter $10 / Growth $49 / Scale $199, zero monthly fee): https://api.unitcostlab.com/pricing
- Autonomous pay-per-call with Base USDC via x402 (`402 Payment Required` -> `PAYMENT-SIGNATURE`).

## Sample Request (REST)

```bash
curl -X POST https://api.unitcostlab.com/v1/app-sdk-privacy-diff \
  -H "Authorization: Bearer YOUR_UNITCOSTLAB_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"platform":"cross_platform","as_of_date":"2026-12-19","lockfile_format":"podfile_lock","old_lockfile_text":"PODS:\n  - Alamofire (5.9.1)\n  - SnapKit (5.7.1)\n  - Sentry (8.24.0)\n","new_lockfile_text":"PODS:\n  - Alamofire (5.9.1)\n  - SnapKit (5.7.1)\n  - Sentry (8.25.0)\n  - AppsFlyerFramework (6.14.2)\n  - FirebaseCrashlytics (10.24.0)\n","ios_submission":"update","ios_required_reason_apis_used":["NSPrivacyAccessedAPICategoryUserDefaults"],"ios_privacy_manifest_text":"{\"NSPrivacyTracking\":false,\"NSPrivacyAccessedAPITypes\":[]}","current_apple_app_privacy":["Diagnostics > Crash Data"],"verified_apple_data_types":["Diagnostics > Crash Data","Identifiers > Device ID"],"current_google_play_data_safety":["App info and performance > Crash logs"],"verified_google_play_data_types":["App info and performance > Crash logs","Device or other IDs"]}'
```

## Links

- Documentation & Playground: https://api.unitcostlab.com/docs
- Tool Overview: https://api.unitcostlab.com/tools/app-sdk-privacy-diff
- Standalone Doc Page: https://github.com/unitcostlab/unitcostlab-meta-api/blob/main/docs/tools/app-sdk-privacy-diff.md
- Main Repository: https://github.com/unitcostlab/unitcostlab-meta-api
- Agent Skill (`SKILL.md`): https://github.com/unitcostlab/unitcostlab-meta-api/tree/main/skills/unitcostlab-app-sdk-privacy-diff
