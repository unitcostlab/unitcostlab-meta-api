# UnitCostLab — Major version upgrade and release evidence (Remote MCP Server)

Use before or during a major npm/JS upgrade (e.g., React 18->19, Next 14->15) to isolate new breaking CI failures from paired Jest/Node JUnit artifacts, lockfiles, and issue reports. Supply package, from version, target version, and CI artifacts or issue reports. Returns new breaking failures and safest compatible patch to pilot, cutting rollback risk. $0.04/call ($0 on errors). Analyzes supplied CI/release evidence; does not execute tests.

- **MCP Tool Name**: `oss_major_upgrade_risk`
- **Remote Streamable HTTP MCP Endpoint**: `https://api.unitcostlab.com/mcp/oss-major-upgrade-risk`
- **REST Endpoint**: `POST https://api.unitcostlab.com/v1/oss-major-upgrade-risk`
- **OpenAPI 3.1 Spec**: `https://api.unitcostlab.com/openapi/oss-major-upgrade-risk.json`
- **OAuth 2.1 Discovery (RFC 9728)**: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/oss-major-upgrade-risk`
- **Category**: DevSecOps, Mobile & RAG (`Software migration`)
- **Pricing**: $0.04 / call (4 credits) — prepaid API key or pay-per-call Base USDC via x402 (`eip155:8453`); strictly `$0.00` on `400/401/402/409/413/429/503` errors.

## Quick Connect (Claude Desktop / Cursor / Cline / Windsurf)

```json
{
  "mcpServers": {
    "unitcostlab-oss-major-upgrade-risk": {
      "url": "https://api.unitcostlab.com/mcp/oss-major-upgrade-risk",
      "headers": {
        "Authorization": "Bearer ama_live_REPLACE_ME"
      }
    }
  }
}
```

Or connect via OAuth 2.1 dynamic client registration (RFC 9728 + RFC 7591 + PKCE S256) directly from Claude Connectors / ChatGPT Apps.

## Input Parameters

- `package` *(required)* — npm package name being upgraded (e.g., react, next, vite).
- `from` *(required)* — Current installed semver version before upgrade (e.g., 18.3.1).
- `target` *(required)* — Proposed target major semver version (e.g., 19.0.0).
- `registry` — Optional offline npm registry version/release metadata entries.
- `cloud_only` — Set true to restrict analysis to supplied/public cloud registry data without local artifacts.
- `ci` — CI matrix with baseline, target and optional patches on one source revision. Capture within 24h, tests within 7 days. Offline unless verify_npm is enabled.
- `verify_npm` — CI sends only the public package name to npm once to obtain its version listing. Report mode also checks target and default releases. Omit registry and ci.packument when enabled.
- `documented_signatures` — Known breaking-change error signatures from migration guides to match against failures.
- `reports` — Array of paired issue reports or reproduced migration blocker records.

## Get an API Key

- Instant prepaid keys (Starter $10 / Growth $49 / Scale $199, zero monthly fee): https://api.unitcostlab.com/pricing
- Autonomous pay-per-call with Base USDC via x402 (`402 Payment Required` -> `PAYMENT-SIGNATURE`).

## Sample Request (REST)

```bash
curl -X POST https://api.unitcostlab.com/v1/oss-major-upgrade-risk \
  -H "Authorization: Bearer YOUR_UNITCOSTLAB_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"package":"sample-ui","from":"2.1.0","target":"3.0.0","registry":["3.0.0"],"documented_signatures":["legacy store"],"reports":[{"source":"issue-12","signature":"legacy store","affected":">=3 <3.1","fixed":"3.0.1","state":"open","reproduced":true}]}'
```

## Links

- Documentation & Playground: https://api.unitcostlab.com/docs
- Tool Overview: https://api.unitcostlab.com/tools/oss-major-upgrade-risk
- Standalone Doc Page: https://github.com/unitcostlab/unitcostlab-meta-api/blob/main/docs/tools/oss-major-upgrade-risk.md
- Main Repository: https://github.com/unitcostlab/unitcostlab-meta-api
- Agent Skill (`SKILL.md`): https://github.com/unitcostlab/unitcostlab-meta-api/tree/main/skills/unitcostlab-oss-major-upgrade-risk
