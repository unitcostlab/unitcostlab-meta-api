# UnitCostLab — Early-Stage Startup Breakout & VC Diligence Pack (Remote MCP Server)

Use when screening early-stage startups for VC diligence to fuse breakout growth signals, YC/Wellfound and traffic. Requires domain and company_name (optional yc_slug, wellfound_slug). Joins startup breakout percentiles, YC/Wellfound metadata, Fundable funding and SimilarWeb traffic into a 0-100 score. $0.75/call ($0 on errors). Not for public-equity SEC filings, cap-table audits, or background checks.

Breakout signals × Y Combinator × Wellfound × Fundable VC diligence — $0.75/call ($0 on errors).

- **MCP Tool Name**: `audit_startup_breakout_diligence`
- **Remote Streamable HTTP MCP Endpoint**: `https://api.unitcostlab.com/mcp/recipes/startup-breakout-vc-diligence`
- **REST Endpoint**: `POST https://api.unitcostlab.com/v1/recipes/startup-breakout-vc-diligence`
- **OpenAPI 3.1 Spec**: `https://api.unitcostlab.com/openapi/recipes/startup-breakout-vc-diligence.json`
- **OAuth 2.1 Discovery (RFC 9728)**: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/recipes/startup-breakout-vc-diligence`
- **Category**: Trade, Tariffs & Sourcing (`Venture Capital & Private Startup Diligence`)
- **Pricing**: $0.75 / call (75 credits) — prepaid API key or pay-per-call Base USDC via x402 (`eip155:8453`); strictly `$0.00` on `400/401/402/409/413/429/503` errors.

## Quick Connect (Claude Desktop / Cursor / Cline / Windsurf)

```json
{
  "mcpServers": {
    "unitcostlab-startup-breakout-vc-diligence": {
      "url": "https://api.unitcostlab.com/mcp/recipes/startup-breakout-vc-diligence",
      "headers": {
        "Authorization": "Bearer ama_live_REPLACE_ME"
      }
    }
  }
}
```

Or connect via OAuth 2.1 dynamic client registration (RFC 9728 + RFC 7591 + PKCE S256) directly from Claude Connectors / ChatGPT Apps.

## Input Parameters

- `domain` *(required)* — Startup primary web domain for breakout growth signals, SimilarWeb and Fundable lookup (e.g. "supabase.com").
- `company_name` *(required)* — Startup display name for LinkedIn job velocity and cross-source matching (e.g. "Supabase").
- `yc_slug` — Optional Y Combinator directory slug (e.g. "supabase", "posthog") to pull batch, founders & team size.
- `wellfound_slug` — Optional Wellfound company slug (e.g. "supabase") for startup stage & hiring badges.
- `include_funding` — When true (default), also queries Fundable for total raised, investors and latest valuation.

## Get an API Key

- Instant prepaid keys (Starter $10 / Growth $49 / Scale $199, zero monthly fee): https://api.unitcostlab.com/pricing
- Autonomous pay-per-call with Base USDC via x402 (`402 Payment Required` -> `PAYMENT-SIGNATURE`).

## Sample Request (REST)

```bash
curl -X POST https://api.unitcostlab.com/v1/recipes/startup-breakout-vc-diligence \
  -H "Authorization: Bearer YOUR_UNITCOSTLAB_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"domain":"supabase.com","company_name":"Supabase","yc_slug":"supabase"}'
```

## Links

- Documentation & Playground: https://api.unitcostlab.com/docs
- Tool Overview: https://api.unitcostlab.com/recipes/startup-breakout-vc-diligence
- Standalone Doc Page: https://github.com/unitcostlab/unitcostlab-meta-api/blob/main/docs/recipes/startup-breakout-vc-diligence.md
- Main Repository: https://github.com/unitcostlab/unitcostlab-meta-api
- Agent Skill (`SKILL.md`): https://github.com/unitcostlab/unitcostlab-meta-api/tree/main/skills/unitcostlab-startup-breakout-vc-diligence
