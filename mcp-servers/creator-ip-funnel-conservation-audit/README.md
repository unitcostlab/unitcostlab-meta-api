# UnitCostLab — Creator Economy IP Monetization Funnel Conservation & Multi-Platform Moat Audit (Remote MCP Server)

Use when valuing a creator media IP to measure single-platform deplatforming risk, owned-IP moats, and Patreon/Substack conversion. Requires creator_name and handle (optional patreon_username, substack_publication, domain). Returns Hill effective platform count (1D), single-platform risk, funnel conservation, and Manski bounds for hidden paid counts. $0.50/call ($0 on errors). Creator IP durability and funnel audit only; not legal valuation or ad placement.

Social profiles × Patreon × Substack × web with Hill moat & Manski bounds — $0.50/call.

- **MCP Tool Name**: `audit_creator_ip_funnel_conservation`
- **Remote Streamable HTTP MCP Endpoint**: `https://api.unitcostlab.com/mcp/recipes/creator-ip-funnel-conservation-audit`
- **REST Endpoint**: `POST https://api.unitcostlab.com/v1/recipes/creator-ip-funnel-conservation-audit`
- **OpenAPI 3.1 Spec**: `https://api.unitcostlab.com/openapi/recipes/creator-ip-funnel-conservation-audit.json`
- **OAuth 2.1 Discovery (RFC 9728)**: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/recipes/creator-ip-funnel-conservation-audit`
- **Category**: Market, Pricing & Business Identity (`Creator M&A, Sponsorship Diligence & Platform Deplatforming Risk`)
- **Pricing**: $0.50 / call (50 credits) — prepaid API key or pay-per-call Base USDC via x402 (`eip155:8453`); strictly `$0.00` on `400/401/402/409/413/429/503` errors.

## Quick Connect (Claude Desktop / Cursor / Cline / Windsurf)

```json
{
  "mcpServers": {
    "unitcostlab-creator-ip-funnel-conservation-audit": {
      "url": "https://api.unitcostlab.com/mcp/recipes/creator-ip-funnel-conservation-audit",
      "headers": {
        "Authorization": "Bearer ama_live_REPLACE_ME"
      }
    }
  }
}
```

Or connect via OAuth 2.1 dynamic client registration (RFC 9728 + RFC 7591 + PKCE S256) directly from Claude Connectors / ChatGPT Apps.

## Input Parameters

- `creator_name` *(required)* — Creator, podcaster, writer, or media brand name (e.g. "MKBHD", "Stratechery", "Lex Fridman").
- `handle` *(required)* — Primary social handle without URL (e.g. "mkbhd", "lexfridman").
- `primary_platform` — Primary social platform for cross-platform profile resolution (default "youtube").
- `patreon_username` — Optional Patreon creator slug to inspect public paid patron count and membership funnel.
- `substack_publication` — Optional Substack publication subdomain or URL to inspect newsletter cadence and owned-IP publishing.
- `domain` — Optional owned web domain (e.g. "stratechery.com") for monthly web-traffic verification.
- `include_spotify_audio` — Optional flag to query live Spotify audio/artist audience presence.
- `expected_paid_conversion_pct` — Benchmark free-to-paid conversion percentage used in funnel conservation audit (default 2.0%).

## Get an API Key

- Instant prepaid keys (Starter $10 / Growth $49 / Scale $199, zero monthly fee): https://api.unitcostlab.com/pricing
- Autonomous pay-per-call with Base USDC via x402 (`402 Payment Required` -> `PAYMENT-SIGNATURE`).

## Sample Request (REST)

```bash
curl -X POST https://api.unitcostlab.com/v1/recipes/creator-ip-funnel-conservation-audit \
  -H "Authorization: Bearer YOUR_UNITCOSTLAB_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"creator_name":"Kurzgesagt","handle":"kurzgesagt","primary_platform":"youtube","patreon_username":"kurzgesagt"}'
```

## Links

- Documentation & Playground: https://api.unitcostlab.com/docs
- Tool Overview: https://api.unitcostlab.com/recipes/creator-ip-funnel-conservation-audit
- Standalone Doc Page: https://github.com/unitcostlab/unitcostlab-meta-api/blob/main/docs/recipes/creator-ip-funnel-conservation-audit.md
- Main Repository: https://github.com/unitcostlab/unitcostlab-meta-api
- Agent Skill (`SKILL.md`): https://github.com/unitcostlab/unitcostlab-meta-api/tree/main/skills/unitcostlab-creator-ip-funnel-conservation-audit
