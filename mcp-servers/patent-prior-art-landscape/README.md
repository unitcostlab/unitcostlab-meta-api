# UnitCostLab — Patent Prior Art, Claims & Academic Overlap (Remote MCP Server)

Use when scouting patent prior art, invention claims or competing assignees before filing. Supply invention keywords or a publication number, optionally a patent office. Returns Google Patents leads, priority dates, CPC clusters, claim term hits and related papers by DOI. $0.20/call ($0 on errors). Screening only. No patentability, novelty or freedom-to-operate opinion.

Find patent publications, claim term hits and related academic DOIs ($0.20/call).

- **MCP Tool Name**: `patent_prior_art_landscape`
- **Remote Streamable HTTP MCP Endpoint**: `https://api.unitcostlab.com/mcp/recipes/patent-prior-art-landscape`
- **REST Endpoint**: `POST https://api.unitcostlab.com/v1/recipes/patent-prior-art-landscape`
- **OpenAPI 3.1 Spec**: `https://api.unitcostlab.com/openapi/recipes/patent-prior-art-landscape.json`
- **OAuth 2.1 Discovery (RFC 9728)**: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/recipes/patent-prior-art-landscape`
- **Category**: Compliance, Identity & Public Alerts (`Patent and literature search`)
- **Pricing**: $0.20 / call (20 credits) — prepaid API key or pay-per-call Base USDC via x402 (`eip155:8453`); strictly `$0.00` on `400/401/402/409/413/429/503` errors.

## Quick Connect (Claude Desktop / Cursor / Cline / Windsurf)

```json
{
  "mcpServers": {
    "unitcostlab-patent-prior-art-landscape": {
      "url": "https://api.unitcostlab.com/mcp/recipes/patent-prior-art-landscape",
      "headers": {
        "Authorization": "Bearer ama_live_REPLACE_ME"
      }
    }
  }
}
```

Or connect via OAuth 2.1 dynamic client registration (RFC 9728 + RFC 7591 + PKCE S256) directly from Claude Connectors / ChatGPT Apps.

## Input Parameters

- `query` *(required)* — Invention keywords or one patent publication number including kind code, e.g. wireless charging or US11303135B2.
- `country` — Optional two-letter patent office code, e.g. US, EP or WO. Filters patent hits only.
- `cutoff_date` — Optional prior-art cutoff date (YYYY-MM-DD). Excludes patents and academic papers published after this date.

## Get an API Key

- Instant prepaid keys (Starter $10 / Growth $49 / Scale $199, zero monthly fee): https://api.unitcostlab.com/pricing
- Autonomous pay-per-call with Base USDC via x402 (`402 Payment Required` -> `PAYMENT-SIGNATURE`).

## Sample Request (REST)

```bash
curl -X POST https://api.unitcostlab.com/v1/recipes/patent-prior-art-landscape \
  -H "Authorization: Bearer YOUR_UNITCOSTLAB_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"query":"wireless charging"}'
```

## Links

- Documentation & Playground: https://api.unitcostlab.com/docs
- Tool Overview: https://api.unitcostlab.com/recipes/patent-prior-art-landscape
- Standalone Doc Page: https://github.com/unitcostlab/unitcostlab-meta-api/blob/main/docs/recipes/patent-prior-art-landscape.md
- Main Repository: https://github.com/unitcostlab/unitcostlab-meta-api
- Agent Skill (`SKILL.md`): https://github.com/unitcostlab/unitcostlab-meta-api/tree/main/skills/unitcostlab-patent-prior-art-landscape
