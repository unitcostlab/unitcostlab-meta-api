# UnitCostLab — AI-Resistant High-Value SEO Keyword Gap Blueprint (Remote MCP Server)

Use when prioritizing SEO keywords that a domain can actually rank for without being cannibalized by Google AI Overviews. Requires domain and 1–3 keywords (optional country). Fuses Ahrefs keyword volume/KD/CPC, Domain Rating, Google AI Overview and Trends into a winnable keyword blueprint. $0.55/call ($0 on errors). Not for multi-model brand Share-of-Voice or expired-domain PBN acquisition checks.

Ahrefs Keywords × Domain Rating × Google AI Overview × Trends SEO gap audit — $0.55/call.

- **MCP Tool Name**: `find_ai_resistant_seo_keyword_gaps`
- **Remote Streamable HTTP MCP Endpoint**: `https://api.unitcostlab.com/mcp/recipes/seo-content-moat-keyword-gap`
- **REST Endpoint**: `POST https://api.unitcostlab.com/v1/recipes/seo-content-moat-keyword-gap`
- **OpenAPI 3.1 Spec**: `https://api.unitcostlab.com/openapi/recipes/seo-content-moat-keyword-gap.json`
- **OAuth 2.1 Discovery (RFC 9728)**: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/recipes/seo-content-moat-keyword-gap`
- **Category**: Market, Pricing & Business Identity (`SEO & Content Moat Strategy`)
- **Pricing**: $0.55 / call (55 credits) — prepaid API key or pay-per-call Base USDC via x402 (`eip155:8453`); strictly `$0.00` on `400/401/402/409/413/429/503` errors.

## Quick Connect (Claude Desktop / Cursor / Cline / Windsurf)

```json
{
  "mcpServers": {
    "unitcostlab-seo-content-moat-keyword-gap": {
      "url": "https://api.unitcostlab.com/mcp/recipes/seo-content-moat-keyword-gap",
      "headers": {
        "Authorization": "Bearer ama_live_REPLACE_ME"
      }
    }
  }
}
```

Or connect via OAuth 2.1 dynamic client registration (RFC 9728 + RFC 7591 + PKCE S256) directly from Claude Connectors / ChatGPT Apps.

## Input Parameters

- `domain` *(required)* — Target website root domain to benchmark Ahrefs Domain Rating against keyword difficulty (e.g. "linear.app").
- `keywords` *(required)* — 1 to 3 commercial or editorial seed keywords to audit for Ahrefs KD/volume, Google AI Overview cannibalization and Trends momentum.
- `country` — Two-letter lowercase ISO country code for Ahrefs, Google AI Overview and Trends (default "us").

## Get an API Key

- Instant prepaid keys (Starter $10 / Growth $49 / Scale $199, zero monthly fee): https://api.unitcostlab.com/pricing
- Autonomous pay-per-call with Base USDC via x402 (`402 Payment Required` -> `PAYMENT-SIGNATURE`).

## Sample Request (REST)

```bash
curl -X POST https://api.unitcostlab.com/v1/recipes/seo-content-moat-keyword-gap \
  -H "Authorization: Bearer YOUR_UNITCOSTLAB_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"domain":"linear.app","keywords":["issue tracking software","sprint planning tool"],"country":"us"}'
```

## Links

- Documentation & Playground: https://api.unitcostlab.com/docs
- Tool Overview: https://api.unitcostlab.com/recipes/seo-content-moat-keyword-gap
- Standalone Doc Page: https://github.com/unitcostlab/unitcostlab-meta-api/blob/main/docs/recipes/seo-content-moat-keyword-gap.md
- Main Repository: https://github.com/unitcostlab/unitcostlab-meta-api
- Agent Skill (`SKILL.md`): https://github.com/unitcostlab/unitcostlab-meta-api/tree/main/skills/unitcostlab-seo-content-moat-keyword-gap
