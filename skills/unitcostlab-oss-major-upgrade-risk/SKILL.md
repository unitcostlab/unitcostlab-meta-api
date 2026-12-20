---
name: unitcostlab-oss-major-upgrade-risk
description: "Major version upgrade and release evidence — Use before or during a major npm/JS upgrade (e.g., React 18->19, Next 14->15) to isolate new breaking CI failures from paired Jest/Node JUnit artifacts, lockfiles, and issue reports. Supply package, from version, target version, and CI artifacts or issue reports. Returns new breaking failures and safest compatible patch to pilot, cutting rollback risk. $0.04/call ($0 on errors). Analyzes supplied CI/release evidence; does not execute tests."
homepage: https://api.unitcostlab.com/tools/oss-major-upgrade-risk
metadata:
  author: UnitCostLab
  version: "1.6.1"
  category: devops-software
  pricing_usd: "0.04"
  mcp_url: https://api.unitcostlab.com/mcp/oss-major-upgrade-risk
  openapi_url: https://api.unitcostlab.com/openapi/oss-major-upgrade-risk.json
---

# Major version upgrade and release evidence

Use before or during a major npm/JS upgrade (e.g., React 18->19, Next 14->15) to isolate new breaking CI failures from paired Jest/Node JUnit artifacts, lockfiles, and issue reports. Supply package, from version, target version, and CI artifacts or issue reports. Returns new breaking failures and safest compatible patch to pilot, cutting rollback risk. $0.04/call ($0 on errors). Analyzes supplied CI/release evidence; does not execute tests.

- **Audience**: Release engineers and library maintainers
- **Domain**: Software migration
- **Pricing**: 4 credits (`$0.04` per successful HTTP 200 delivery; strictly `$0` on 400/401/402/409/429/503)
- **Latency Target**: <2s snapshot
- **Live Tool Page**: https://api.unitcostlab.com/tools/oss-major-upgrade-risk
- **OpenAPI 3.1**: https://api.unitcostlab.com/openapi/oss-major-upgrade-risk.json

## Option 1 — Remote MCP (Streamable HTTP)

Connect any MCP client (Claude, ChatGPT, Cursor, VS Code, Cline, Windsurf) directly to the dedicated single-tool server:

```json
{
  "mcpServers": {
    "unitcostlab-oss-major-upgrade-risk": {
      "url": "https://api.unitcostlab.com/mcp/oss-major-upgrade-risk",
      "headers": {
        "Authorization": "Bearer ${UNITCOSTLAB_API_KEY}"
      }
    }
  }
}
```

- MCP Tool Name: `oss_major_upgrade_risk`
- Annotations: `readOnlyHint: true`, `destructiveHint: false`, `idempotentHint: true`
- OAuth 2.1 Discovery: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/oss-major-upgrade-risk`

## Option 2 — REST API (Prepaid Key or x402 Base Mainnet USDC)

- **Prepaid API key**: obtain `ama_live_...` at https://api.unitcostlab.com/pricing
- **Autonomous x402 payment**: send unpaid `POST` to receive HTTP `402 Payment Required` with Base Mainnet USDC (`eip155:8453`) exact price and Bazaar discovery metadata, then retry with signed `PAYMENT-SIGNATURE`.

```bash
curl -sS -X POST "https://api.unitcostlab.com/v1/oss-major-upgrade-risk" \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer ${UNITCOSTLAB_API_KEY}" \
  -H "Idempotency-Key: run-001" \
  -d '{"package":"sample-ui","from":"2.1.0","target":"3.0.0","registry":["3.0.0"],"documented_signatures":["legacy store"],"reports":[{"source":"issue-12","signature":"legacy store","affected":">=3 <3.1","fixed":"3.0.1","state":"open","reproduced":true}]}'
```

### Example Input JSON

```json
{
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
```

## Error & Retry Semantics

- `400 VALIDATION_ERROR`: malformed payload — fix input before retrying (`$0` charged).
- `402 PAYMENT_REQUIRED`: either top up credits or settle via x402 Base USDC.
- `409 DUPLICATE_IDEMPOTENCY_KEY`: key already billed — use a fresh `Idempotency-Key` for a new calculation.
- `503 UPSTREAM_UNAVAILABLE`: upstream source unavailable — safe to retry with backoff (`$0` charged).
