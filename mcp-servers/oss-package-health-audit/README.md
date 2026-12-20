# UnitCostLab — npm & PyPI Package Security (OSV), License & Health Gate (Remote MCP Server)

Audit 1–10 direct npm or PyPI releases before installation. Check exact versions against OSV, SPDX license policy, deprecation, withdrawals, maintenance and OpenSSF Scorecard via deps.dev. Include candidate versions to find the nearest approved stable upgrade in this batch. Read resolved_version and next_action. Test compatibility before pinning. Set include_live_lookup=false for offline metadata. Excludes transitive dependencies. Use check_app_sdk_privacy_diff for mobile SDK privacy manifests.

- **MCP Tool Name**: `audit_oss_package_health`
- **Remote Streamable HTTP MCP Endpoint**: `https://api.unitcostlab.com/mcp/oss-package-health-audit`
- **REST Endpoint**: `POST https://api.unitcostlab.com/v1/oss-package-health-audit`
- **OpenAPI 3.1 Spec**: `https://api.unitcostlab.com/openapi/oss-package-health-audit.json`
- **OAuth 2.1 Discovery (RFC 9728)**: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/oss-package-health-audit`
- **Category**: DevSecOps, Mobile & RAG (`Software Supply Chain & Dependency Due Diligence`)
- **Pricing**: $0.04 / call (4 credits) — prepaid API key or pay-per-call Base USDC via x402 (`eip155:8453`).

## Quick Connect (Claude Desktop / Cursor / Cline / Windsurf)

```json
{
  "mcpServers": {
    "unitcostlab-oss-package-health-audit": {
      "url": "https://api.unitcostlab.com/mcp/oss-package-health-audit",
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
curl -X POST https://api.unitcostlab.com/v1/oss-package-health-audit \
  -H "Authorization: Bearer YOUR_UNITCOSTLAB_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"allow_copyleft":false,"max_stale_days":730,"include_live_lookup":false,"packages":[{"ecosystem":"npm","name":"synthetic-schema-demo","version":"3.24.2","provided_metadata":{"latest_version":"3.24.2","license":"MIT","last_published_date":"2026-02-10","deprecated":false,"maintainer_count":4,"openssf_score":7.4,"known_vulns":[]}},{"ecosystem":"npm","name":"synthetic-legacy-pdf-demo","version":"1.0.2","provided_metadata":{"latest_version":"1.0.2","license":"AGPL-3.0-only","last_published_date":"2022-04-15","deprecated":true,"maintainer_count":1,"openssf_score":3.1,"known_vulns":[{"id":"GHSA-demo-9912","severity":"HIGH","fixed_version":"2.0.0"}]}}]}'
```

## Links

- Documentation & Playground: https://api.unitcostlab.com/docs
- Tool Overview: https://api.unitcostlab.com/tools/oss-package-health-audit
- Main Repository: https://github.com/unitcostlab/unitcostlab-meta-api
- Agent Skill (`SKILL.md`): https://github.com/unitcostlab/unitcostlab-meta-api/tree/main/skills/unitcostlab-oss-package-health-audit
