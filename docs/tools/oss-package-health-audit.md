# #11 npm & PyPI Package Security (OSV), License & Health Gate

[← All 44 UnitCostLab Tools](./README.md) · [Main README](../../README.md) · [Live Interactive Page](https://api.unitcostlab.com/tools/oss-package-health-audit) · [Single-Tool OpenAPI 3.1](https://api.unitcostlab.com/openapi/oss-package-health-audit.json) · [Official MCP Registry](https://registry.modelcontextprotocol.io/v0.1/servers/com.unitcostlab.api%2Foss-package-health-audit/versions/latest)

> **REST:** `POST https://api.unitcostlab.com/v1/oss-package-health-audit`  
> **Dedicated Single-Tool MCP:** `https://api.unitcostlab.com/mcp/oss-package-health-audit` (`audit_oss_package_health`) · **Full 38-Tool Studio MCP:** `https://api.unitcostlab.com/mcp`  
> **Official MCP Registry:** `com.unitcostlab.api/oss-package-health-audit` (`v1.6.1`, `status: active`)  
> **Price:** `4 credits` (`$0.04` per valid result; `$0.00` on `400/401/402/413/429/503` errors)  
> **Vertical:** DevSecOps, Mobile & RAG · **Domain:** Software Supply Chain & Dependency Due Diligence  
> **Target Audience:** Coding agents, DevSecOps CI gates, engineering leads & legal reviewers  
> **Latency Target:** <25ms offline / <3s live OSV+registry · **Execution Mode:** Deterministic rules + optional live zero-cost official APIs

## Overview

Use before installing 1–10 direct npm or PyPI packages to screen OSV CVEs, SPDX copyleft licenses, deprecation/slopsquatting, and OpenSSF Scorecard via deps.dev. Supply packages array (ecosystem npm/pypi, name, exact version or candidate upgrades). Returns next_action, CVE/license blocks, and nearest approved stable upgrade. $0.04/call ($0 on errors). Direct packages only; excludes transitive dependency trees.

**Tags:** `oss-security` `osv-vulnerabilities` `cve-check` `license-compliance` `spdx-license` `slopsquatting` `npm-audit` `pypi-audit` `openssf-scorecard` `software-supply-chain` `coding-agent-guardrail`

## Supported Scenarios (8 Built-In Presets)

- **npm Install Decision from Offline Evidence ($0.04)** — Compare two synthetic package snapshots against the license policy, reported advisories and maintenance evidence.
- **PyPI Dependency OSV Vulnerability & Copyleft CI Audit** — Audit installed and candidate releases together. Look for the nearest stable version that passed this check.
- **Review a runtime after standard support ends** — Separate community support from confirmed extended coverage before rebuilding a release image.
- **Screen a mixed npm and PyPI SBOM before release** — Route incomplete metadata to review and flag restricted licenses against a commercial build policy.
- **Review locked Rust crates in a mixed release** — Check exact Cargo.lock versions for yanks and distinguish missing advisory coverage from a clean snapshot.
- **Verify whether a package has moved or lost maintenance** — Distinguish a documented migration from an archived repository with no verified successor.
- **Compare feature availability across two SDKs** — Use official release notes to assess a feature gap without comparing unrelated language version numbers.
- **Compare launch mentions with package downloads** — Use equal windows around a release and disregard renamed packages and mirrored download counts. Trends do not prove adoption.

## Input Parameters

| Parameter | Type | Required | Constraints / Default | Description |
| :--- | :--- | :---: | :--- | :--- |
| `release_checks` | object ({ as_of, runtimes, cargo_locks, repositories, sdk_feature, ... }) | No | — | Supplement the package gate with caller-provided release evidence. Package indexes are zero-based. |
| `packages` | array<object ({ ecosystem, name, version, provided_metadata })> | No | minItems: `1`, maxItems: `10` | Up to ten exact releases. Omit for explicit live npm lock checks to screen registry defaults for blocked pins in remaining slots. |
| `npm_lock` | object | No | — | Raw package-lock.json v2 or v3, up to 128 paths. Supply node_version and explicitly opt in or out of live lookup. Public npm only, omit all secrets. Test one direct replacement at a time. |
| `npm_evidence` | object | No | — | Offline with npm_lock, omit packages. One small public npm packument (registry, registry_at), paired OSV querybatch (osv_request, osv_response, osv_at), optional deps_dev {checked_at,versionbatch,projectbatch}. Include the locked version. Times use ISO offsets. No tokens. |
| `node_version` | string | No | maxLen: `64` | Target Node.js runtime version (e.g., 22.12.0) to check engine compatibility for npm packages. |
| `python_version` | string | No | maxLen: `64` | Target Python runtime version (e.g., 3.12) to check Requires-Python compatibility for PyPI packages. |
| `allow_copyleft` | boolean | No | default: `false` | Set false (default) to flag GPL/AGPL/LGPL copyleft SPDX licenses as policy violations. |
| `max_stale_days` | integer | No | default: `730`, min: `30`, max: `3650` | Maximum acceptable days since last release before flagging a package as stale/unmaintained. |
| `min_openssf_score` | number | No | default: `4.5`, min: `0`, max: `10` | Minimum acceptable OpenSSF Scorecard score (0–10) from deps.dev. |
| `include_live_lookup` | boolean | No | — | Defaults to true. Set false for caller snapshots only. Never submit private names for live checks. |
| `extended_report` | boolean | No | default: `false` | Allow up to 16 KiB for a large batch. The default is 6 KiB. Unrepresentable reports return 413 without a charge. |
| `live_lookup` | boolean | No | — | Legacy alias for include_live_lookup. |
| `license_policy` | const (`"commercial_permissive_only"`) | No | — | Legacy alias for allow_copyleft=false. |

## Usage Examples

### 1. REST API (`curl` + Prepaid Bearer Key)

```bash
curl -sS -X POST "https://api.unitcostlab.com/v1/oss-package-health-audit" \
  -H "Authorization: Bearer ama_live_YOUR_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{
  "allow_copyleft": false,
  "max_stale_days": 730,
  "include_live_lookup": false,
  "packages": [
    {
      "ecosystem": "npm",
      "name": "synthetic-schema-demo",
      "version": "3.24.2",
      "provided_metadata": {
        "latest_version": "3.24.2",
        "license": "MIT",
        "last_published_date": "2026-02-10",
        "deprecated": false,
        "maintainer_count": 4,
        "openssf_score": 7.4,
        "known_vulns": []
      }
    },
    {
      "ecosystem": "npm",
      "name": "synthetic-legacy-pdf-demo",
      "version": "1.0.2",
      "provided_metadata": {
        "latest_version": "1.0.2",
        "license": "AGPL-3.0-only",
        "last_published_date": "2022-04-15",
        "deprecated": true,
        "maintainer_count": 1,
        "openssf_score": 3.1,
        "known_vulns": [
          {
            "id": "GHSA-demo-9912",
            "severity": "HIGH",
            "fixed_version": "2.0.0"
          }
        ]
      }
    }
  ]
}'
```

### 2. Streamable HTTP MCP (Dedicated Single-Tool `/mcp/oss-package-health-audit` or Full `/mcp`)

Connect any MCP client (Claude, Cursor, Windsurf, custom agents) to the isolated single-tool server `https://api.unitcostlab.com/mcp/oss-package-health-audit` (or the full 38-tool gateway `https://api.unitcostlab.com/mcp`) and invoke `audit_oss_package_health`:

```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "method": "tools/call",
  "params": {
    "name": "audit_oss_package_health",
    "arguments": {
      "allow_copyleft": false,
      "max_stale_days": 730,
      "include_live_lookup": false,
      "packages": [
        {
          "ecosystem": "npm",
          "name": "synthetic-schema-demo",
          "version": "3.24.2",
          "provided_metadata": {
            "latest_version": "3.24.2",
            "license": "MIT",
            "last_published_date": "2026-02-10",
            "deprecated": false,
            "maintainer_count": 4,
            "openssf_score": 7.4,
            "known_vulns": []
          }
        },
        {
          "ecosystem": "npm",
          "name": "synthetic-legacy-pdf-demo",
          "version": "1.0.2",
          "provided_metadata": {
            "latest_version": "1.0.2",
            "license": "AGPL-3.0-only",
            "last_published_date": "2022-04-15",
            "deprecated": true,
            "maintainer_count": 1,
            "openssf_score": 3.1,
            "known_vulns": [
              {
                "id": "GHSA-demo-9912",
                "severity": "HIGH",
                "fixed_version": "2.0.0"
              }
            ]
          }
        }
      ]
    }
  }
}
```

### 3. Pay-Per-Request via x402 (Base Mainnet USDC, No Account Needed)

Send the same `POST https://api.unitcostlab.com/v1/oss-package-health-audit` request without an API key to receive an `HTTP 402` quote for **$0.04 USDC** on Base Mainnet (`eip155:8453`), then retry with your signed `PAYMENT-SIGNATURE` header.

### 4. Run on Apify Store (Pay-Per-Event)

- **Dedicated Vertical Actor:** [UnitCostLab DevSecOps, Mobile & RAG — 7 MCP APIs](https://apify.com/unitcostlab/unitcostlab-devops-software-mcp)
- **Full 38-API Studio Actor:** [UnitCostLab — 38 Trade, Compliance, Research & Market MCP APIs](https://apify.com/unitcostlab/unitcostlab-meta-api)

**Ready-to-Run Apify Public Tasks:**

- [npm Install Decision from Offline Evidence ($0.04)](https://apify.com/unitcostlab/unitcostlab-devops-software-mcp/examples/npm-install-decision-from-offline-evidence-0-04) (`unitcostlab-devops-software-mcp`)
- [End-of-Life Runtime Support & OSV Security Risk Audit](https://apify.com/unitcostlab/unitcostlab-devops-software-mcp/examples/end-of-life-runtime-support-osv-security-risk-audit) (`unitcostlab-devops-software-mcp`)
- [Screen a mixed npm and PyPI SBOM before release](https://apify.com/unitcostlab/unitcostlab-devops-software-mcp/examples/screen-a-mixed-npm-and-pypi-sbom-before-release) (`unitcostlab-devops-software-mcp`)

## Pricing & Zero-Charge Contract

- **Unit Cost:** `4 credits` (`$0.04`) under the unified `cent_v2` ledger (`1 credit = $0.01`).
- **Zero Charge on Failures:** Invalid requests (`HTTP 400`), auth/quota rejections (`401`/`402`), payload limits (`413`), rate limits (`429`), and upstream outages (`503`) always cost **`$0.00`**.
- **Idempotency:** Pass an `Idempotency-Key` header on REST requests to prevent duplicate charges on network retries.

## Related Tools in DevSecOps, Mobile & RAG

- [#8 iOS & Android App SDK Privacy Manifest & Store Label Diff](./app-sdk-privacy-diff.md) (`12 cr` / `$0.12`)
- [#17 RAG & Web Citation Link-Rot, Quote & Number Drift Verifier](./citation-freshness-check.md) (`5 cr` / `$0.05`)
- [#23 Academic DOI Retraction & Study Lineage Audit](./academic-citation-integrity.md) (`5 cr` / `$0.05`)
- [#26 App release review triage by region and platform](./app-market-review-triage.md) (`5 cr` / `$0.05`)
- [#29 Major version upgrade and release evidence](./oss-major-upgrade-risk.md) (`4 cr` / `$0.04`)
- [#32 AI crawler and structured data readiness](./ai-site-readiness-audit.md) (`5 cr` / `$0.05`)
