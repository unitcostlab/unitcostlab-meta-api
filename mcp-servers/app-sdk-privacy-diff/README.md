# UnitCostLab — iOS & Android App SDK Privacy Manifest & Store Label Diff (Remote MCP Server)

Gate mobile app releases in CI/CD by diffing Podfile.lock, Package.resolved, Gradle, pubspec.lock, or package.json SDK changes against Apple PrivacyInfo.xcprivacy XML/JSON and Google Play Data Safety declarations. Use when preparing App Store or Play Store submissions for iOS, Android, Flutter, or React Native to catch missing Apple Required Reason API codes, unsigned mandatory SDKs, ATT conflicts, or undeclared data types. Returns BLOCK/REVIEW/PASS gate, missing reason codes, and store declaration deltas. To audit npm/PyPI server packages for CVEs and licenses, use audit_oss_package_health. Deterministic local diff; no binary upload.

- **MCP Tool Name**: `check_app_sdk_privacy_diff`
- **Remote Streamable HTTP MCP Endpoint**: `https://api.unitcostlab.com/mcp/app-sdk-privacy-diff`
- **REST Endpoint**: `POST https://api.unitcostlab.com/v1/app-sdk-privacy-diff`
- **OpenAPI 3.1 Spec**: `https://api.unitcostlab.com/openapi/app-sdk-privacy-diff.json`
- **OAuth 2.1 Discovery (RFC 9728)**: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/app-sdk-privacy-diff`
- **Category**: DevSecOps, Mobile & RAG (`Mobile Release & App Store Privacy Compliance`)
- **Pricing**: $0.12 / call (12 credits) — prepaid API key or pay-per-call Base USDC via x402 (`eip155:8453`).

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

## Get an API Key

- Instant prepaid keys (Starter $9 / Growth $29 / Scale $99, zero monthly fee): https://api.unitcostlab.com/docs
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
- Main Repository: https://github.com/unitcostlab/unitcostlab-meta-api
- Agent Skill (`SKILL.md`): https://github.com/unitcostlab/unitcostlab-meta-api/tree/main/skills/unitcostlab-app-sdk-privacy-diff
