# UnitCostLab — npm & PyPI Package Security (OSV), License & Health Gate (Remote MCP Server)

Use before installing 1–10 direct npm or PyPI packages to screen OSV CVEs, SPDX copyleft licenses, deprecation/slopsquatting, and OpenSSF Scorecard via deps.dev. Supply packages array (ecosystem npm/pypi, name, exact version or candidate upgrades). Returns next_action, CVE/license blocks, and nearest approved stable upgrade. $0.04/call ($0 on errors). Direct packages only; excludes transitive dependency trees.

Audit direct npm/PyPI versions for OSV CVEs, copyleft licenses & OpenSSF Scorecard ($0.04/call).

- **MCP Tool Name**: `audit_oss_package_health`
- **Remote Streamable HTTP MCP Endpoint**: `https://api.unitcostlab.com/mcp/oss-package-health-audit`
- **REST Endpoint**: `POST https://api.unitcostlab.com/v1/oss-package-health-audit`
- **OpenAPI 3.1 Spec**: `https://api.unitcostlab.com/openapi/oss-package-health-audit.json`
- **OAuth 2.1 Discovery (RFC 9728)**: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/oss-package-health-audit`
- **Category**: Software, Mobile & Research (`Software Supply Chain & Dependency Due Diligence`)
- **Pricing**: $0.04 / call (4 credits) — prepaid API key or pay-per-call Base USDC via x402 (`eip155:8453`); strictly `$0.00` on `400/401/402/409/413/429/503` errors.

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

## Input Parameters

- `release_checks` — Supplement the package gate with caller-provided release evidence. Package indexes are zero-based.
- `packages` — Up to ten exact releases. Omit for explicit live npm lock checks to screen registry defaults for blocked pins in remaining slots.
- `npm_lock` — Raw package-lock.json v2 or v3, up to 128 paths. Supply node_version and explicitly opt in or out of live lookup. Public npm only, omit all secrets. Test one direct replacement at a time.
- `npm_evidence` — Offline with npm_lock, omit packages. One small public npm packument (registry, registry_at), paired OSV querybatch (osv_request, osv_response, osv_at), optional deps_dev {checked_at,versionbatch,projectbatch}. Include the locked version. Times use ISO offsets. No tokens.
- `node_version` — Target Node.js runtime version (e.g., 22.12.0) to check engine compatibility for npm packages.
- `python_version` — Target Python runtime version (e.g., 3.12) to check Requires-Python compatibility for PyPI packages.
- `allow_copyleft` — Set false (default) to flag GPL/AGPL/LGPL copyleft SPDX licenses as policy violations.
- `max_stale_days` — Maximum acceptable days since last release before flagging a package as stale/unmaintained.
- `min_openssf_score` — Minimum acceptable OpenSSF Scorecard score (0–10) from deps.dev.
- `include_live_lookup` — Defaults to true. Set false for caller snapshots only. Never submit private names for live checks.
- `extended_report` — Allow up to 16 KiB for a large batch. The default is 6 KiB. Unrepresentable reports return 413 without a charge.
- `live_lookup` — Legacy alias for include_live_lookup.
- `license_policy` — Legacy alias for allow_copyleft=false.

## Get an API Key

- Instant prepaid keys (Starter $10 / Growth $49 / Scale $199, zero monthly fee): https://api.unitcostlab.com/pricing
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
- Standalone Doc Page: https://github.com/unitcostlab/unitcostlab-meta-api/blob/main/docs/tools/oss-package-health-audit.md
- Main Repository: https://github.com/unitcostlab/unitcostlab-meta-api
- Agent Skill (`SKILL.md`): https://github.com/unitcostlab/unitcostlab-meta-api/tree/main/skills/unitcostlab-oss-package-health-audit
