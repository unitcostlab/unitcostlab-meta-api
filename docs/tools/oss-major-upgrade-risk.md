# #29 Major version upgrade and release evidence

[← All 44 UnitCostLab Tools](./README.md) · [Main README](../../README.md) · [Live Interactive Page](https://api.unitcostlab.com/tools/oss-major-upgrade-risk) · [OpenAPI 3.1](https://api.unitcostlab.com/openapi.json)

> **REST:** `POST https://api.unitcostlab.com/v1/oss-major-upgrade-risk`  
> **MCP Tool:** `oss_major_upgrade_risk` (Streamable HTTP `https://api.unitcostlab.com/mcp`)  
> **Price:** `4 credits` (`$0.04` per valid result; `$0.00` on `400/401/402/413/429/503` errors)  
> **Vertical:** DevSecOps, Mobile & RAG · **Domain:** Software migration  
> **Target Audience:** Release engineers and library maintainers  
> **Latency Target:** <2s snapshot · **Execution Mode:** Deterministic rules + optional live zero-cost official APIs

## Overview

Isolate new migration blockers and find the first published patch worth retesting. Supply registry versions or opt in to official npm verification.

**Tags:** `semver` `migration` `release`

## Supported Scenarios (4 Built-In Presets)

- **Prioritize reproduced migration blockers** — Compare the target major version with open issues and the upgrade guide.
- **Check whether a patch removed a common migration error** — Exclude an issue fixed in the selected patch.
- **Check release claims against the registry** — Keep cloud announcements separate from published software.
- **Isolate new regressions before widening a release candidate pilot** — Separate a worker import failure unique to the candidate from a timeout already present in production.

## Input Parameters

| Parameter | Type | Required | Constraints / Default | Description |
| :--- | :--- | :---: | :--- | :--- |
| `package` | string | **Yes** | minLen: `1`, maxLen: `128` | — |
| `from` | string | **Yes** | minLen: `1`, maxLen: `128` | — |
| `target` | string | **Yes** | minLen: `1`, maxLen: `128` | — |
| `registry` | array<string> | No | maxItems: `250` | — |
| `cloud_only` | boolean | No | default: `false` | — |
| `verify_npm` | boolean | No | default: `false` | Check the exact package and current default release on public npm. Omit registry when enabled. |
| `documented_signatures` | array<string> | No | default: `[]`, maxItems: `100` | — |
| `reports` | array<object ({ source, signature, affected, fixed, state, ... })> | **Yes** | maxItems: `250` | List of items containing: `source`, `signature`, `affected`, `fixed`, `state`, `reproduced`. |

## Usage Examples

### 1. REST API (`curl` + Prepaid Bearer Key)

```bash
curl -sS -X POST "https://api.unitcostlab.com/v1/oss-major-upgrade-risk" \
  -H "Authorization: Bearer ama_live_YOUR_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{
  "package": "sample-ui",
  "from": "2.1.0",
  "target": "3.0.0",
  "registry": [
    "3.0.0"
  ],
  "documented_signatures": [
    "legacy store"
  ],
  "reports": [
    {
      "source": "issue-12",
      "signature": "legacy store",
      "affected": ">=3 <3.1",
      "fixed": "3.0.1",
      "state": "open",
      "reproduced": true
    }
  ]
}'
```

### 2. Streamable HTTP MCP (`POST /mcp`)

Connect any MCP client (Claude, Cursor, Windsurf, custom agents) to `https://api.unitcostlab.com/mcp` and invoke `oss_major_upgrade_risk`:

```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "method": "tools/call",
  "params": {
    "name": "oss_major_upgrade_risk",
    "arguments": {
      "package": "sample-ui",
      "from": "2.1.0",
      "target": "3.0.0",
      "registry": [
        "3.0.0"
      ],
      "documented_signatures": [
        "legacy store"
      ],
      "reports": [
        {
          "source": "issue-12",
          "signature": "legacy store",
          "affected": ">=3 <3.1",
          "fixed": "3.0.1",
          "state": "open",
          "reproduced": true
        }
      ]
    }
  }
}
```

### 3. Pay-Per-Request via x402 (Base Mainnet USDC, No Account Needed)

Send the same `POST https://api.unitcostlab.com/v1/oss-major-upgrade-risk` request without an API key to receive an `HTTP 402` quote for **$0.04 USDC** on Base Mainnet (`eip155:8453`), then retry with your signed `PAYMENT-SIGNATURE` header.

### 4. Run on Apify Store (Pay-Per-Event)

- **Dedicated Vertical Actor:** [UnitCostLab DevSecOps, Mobile & RAG — 7 MCP APIs](https://apify.com/unitcostlab/unitcostlab-devops-software-mcp)
- **Full 38-API Studio Actor:** [UnitCostLab — 38 Trade, Compliance, Research & Market MCP APIs](https://apify.com/unitcostlab/unitcostlab-meta-api)

**Ready-to-Run Apify Public Tasks:**

- [Prioritize reproduced migration blockers](https://apify.com/unitcostlab/unitcostlab-devops-software-mcp/examples/prioritize-reproduced-migration-blockers) (`unitcostlab-devops-software-mcp`)

## Pricing & Zero-Charge Contract

- **Unit Cost:** `4 credits` (`$0.04`) under the unified `cent_v2` ledger (`1 credit = $0.01`).
- **Zero Charge on Failures:** Invalid requests (`HTTP 400`), auth/quota rejections (`401`/`402`), payload limits (`413`), rate limits (`429`), and upstream outages (`503`) always cost **`$0.00`**.
- **Idempotency:** Pass an `Idempotency-Key` header on REST requests to prevent duplicate charges on network retries.

## Related Tools in DevSecOps, Mobile & RAG

- [#8 iOS & Android App SDK Privacy Manifest & Store Label Diff](./app-sdk-privacy-diff.md) (`12 cr` / `$0.12`)
- [#11 npm & PyPI Package Security (OSV), License & Health Gate](./oss-package-health-audit.md) (`4 cr` / `$0.04`)
- [#17 RAG & Web Citation Link-Rot, Quote & Number Drift Verifier](./citation-freshness-check.md) (`5 cr` / `$0.05`)
- [#23 Academic DOI Retraction & Study Lineage Audit](./academic-citation-integrity.md) (`5 cr` / `$0.05`)
- [#26 App release review triage by region and platform](./app-market-review-triage.md) (`5 cr` / `$0.05`)
- [#32 AI crawler and structured data readiness](./ai-site-readiness-audit.md) (`5 cr` / `$0.05`)
