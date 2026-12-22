# R59: Open-Source & AI DevTool Launch Hype vs Real Adoption & Bus-Factor Audit

[Recipe index](./README.md) · [Supporting API reference](../tools/README.md)

> **UnitCostLab Flagship Live-Data Recipe** · `POST /v1/recipes/oss-ai-launch-hype-vs-adoption-audit` · MCP `audit_oss_ai_launch_hype_vs_adoption` · **45 credits (`$0.45`)** · Errors (`400/401/402/409/413/429/503`) = **`$0.00`**

## Overview

Use when vetting an open-source AI or devtool launch to compare GitHub stars and HN buzz against real npm/PyPI downloads, bus factor, and OSV CVEs. Requires github_owner and github_repo (optional npm_package, pypi_package). Returns GitHub releases, top-contributor bus-factor %, monthly npm/PyPI downloads, OSV CVEs, HN/SO hits, and star-farm veto. $0.45/call ($0 on errors). Open-source adoption and engineering risk audit only; does not replace code penetration testing.

- **Domain**: Developer Tools Due Diligence & Open-Source VC Research
- **Built For**: DevTools VCs, CTOs, and engineering leads vetting open-source AI/infra launches for star-farming, bus-factor risk, and CVE exposure
- **Latency Target**: 3–10s live GitHub releases/contributors × npm/PyPI downloads × OSV CVEs × HN × SO
- **Portal Page**: https://api.unitcostlab.com/recipes/oss-ai-launch-hype-vs-adoption-audit
- **Dedicated Remote MCP**: `https://api.unitcostlab.com/mcp/recipes/oss-ai-launch-hype-vs-adoption-audit`
- **Bundle Remote MCP**: `https://api.unitcostlab.com/mcp/recipes`
- **OpenAPI 3.1 Spec**: https://api.unitcostlab.com/openapi/recipes/oss-ai-launch-hype-vs-adoption-audit.json

## Input Parameters

| Field | Type | Required | Description |
|---|---|---|---|
| `github_owner` | string | yes | GitHub repository owner or organization (e.g. "vercel", "langchain-ai", "ollama"). |
| `github_repo` | string | yes | GitHub repository name (e.g. "ai", "langchain", "ollama"). |
| `npm_package` | string | no | Optional npm package name (e.g. "ai", "zod") to measure real monthly downloads and OSV vulnerabilities. |
| `pypi_package` | string | no | Optional PyPI package name (e.g. "langchain", "fastapi") to measure real monthly downloads and OSV vulnerabilities. |
| `producthunt_url` | string | no | Optional Product Hunt launch/profile URL to compare launch hype against package adoption. |

## Data Sources & Composition

Delivery requires independent external evidence across multiple live sources. Missing required evidence without a verified fallback returns HTTP 503 at zero charge. Check source provenance, coverage and limitations before acting.

### Live Market Data Sources

- GitHub Repository Releases
- Hacker News Community Discussions
- GitHub Contributor Distribution
- Stack Overflow Developer Q&A
- Reddit Discussions
- Product Hunt Launch Profile

### Official, Public & Analytical Sources

- GitHub REST API
- npm Registry Downloads API
- PyPIStats Downloads API
- OSV.dev Vulnerability Database

## Example Request

```bash
curl -sS -X POST https://api.unitcostlab.com/v1/recipes/oss-ai-launch-hype-vs-adoption-audit \
  -H "Authorization: Bearer $UNITCOSTLAB_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  --data-raw '{"github_owner":"colinhacks","github_repo":"zod","npm_package":"zod"}'
```

## Example Input

```json
{
  "github_owner": "colinhacks",
  "github_repo": "zod",
  "npm_package": "zod"
}
```

## Sanitized Sample Output (Illustrative · `$0.00`)

> Illustrative sanitized response schema example (also readable free via MCP resource `unitcostlab://recipes/oss-ai-launch-hype-vs-adoption-audit/sample`). Run a live call for real-time market values.

```json
{
  "verdict": "GENUINE_DEVELOPER_ADOPTION",
  "repository": "sample_repository",
  "summary": "Illustrative sanitized R59 (OSS / AI Hype vs Adoption) sample report. Call /v1/recipes/oss-ai-launch-hype-vs-adoption-audit for live data.",
  "github_engineering_health": {
    "stars": 12,
    "forks": 12,
    "open_issues": 12,
    "releases_sampled": 12,
    "latest_release_date": "2026-12-20",
    "days_since_last_release": 12,
    "contributors_sampled": 12,
    "top_contributor_share_pct": 24.5,
    "bus_factor_risk": false
  },
  "real_package_adoption": {
    "npm_monthly_downloads": 12,
    "pypi_monthly_downloads": 12,
    "combined_monthly_downloads": 12,
    "downloads_per_star_ratio": 15,
    "osv_vulnerabilities_found": 12,
    "star_farm_veto": false
  },
  "developer_mindshare": {
    "hackernews_stories_found": 12,
    "stackoverflow_questions_found": 12,
    "reddit_mentions_30d": 12,
    "producthunt_upvotes": 12
  },
  "risk_flags": [
    "Illustrative sanitized sample output. Execute a live call for real-time market values."
  ],
  "limitations": [
    "Illustrative sanitized sample output. Execute a live call for real-time market values."
  ],
  "sources": [
    {
      "source": "GitHub Repository Releases",
      "kind": "live_market_data",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    },
    {
      "source": "Hacker News Community Discussions",
      "kind": "live_market_data",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    },
    {
      "source": "GitHub REST API",
      "kind": "official_live",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    }
  ],
  "meta": {
    "recipe_id": "R59",
    "schema_version": "1.0",
    "generated_at": "2026-12-20T12:00:00.000Z",
    "latency_ms": 2180,
    "cache_hits": 0,
    "sources_succeeded": 4,
    "sources_total": 4,
    "distinct_providers_succeeded": 2,
    "evidence_grade": "MULTI_SOURCE_FULL",
    "report_id": "R59-sample-001"
  }
}
```

## Remote MCP Invocation

```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "method": "tools/call",
  "params": {
    "name": "audit_oss_ai_launch_hype_vs_adoption",
    "arguments": {
      "github_owner": "colinhacks",
      "github_repo": "zod",
      "npm_package": "zod"
    }
  }
}
```

## Billing & Fail-Closed Contract

- Valid HTTP 200 results debit **45 credits** (`$0.45` list) or settle via x402 Base Mainnet USDC.
- Multi-source verification fails closed with cached/live provenance stamps on every delivered report.
- Validation failures (`400`), auth failures (`401`/`402`), duplicate `Idempotency-Key` (`409`), rate limits (`429`), and unconfigured/unavailable upstream feeds (`503`) always charge **`$0.00`**.
