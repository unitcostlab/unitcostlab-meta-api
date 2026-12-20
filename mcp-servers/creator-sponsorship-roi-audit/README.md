# UnitCostLab — Creator Sponsorship Fraud, Cross-Platform Reach & Fair-CPM Audit (Remote MCP Server)

Use when vetting a TikTok creator before a paid brand sponsorship or affiliate deal for real views, engagement fraud and fair CPM. Requires creator handle (optional quoted_fee_usd, country, benchmark_cpm_usd). Fuses TikTok profile stats, video view dispersion, cross-platform reach and TikTok Shop sales into a fair-rate band and fraud flags. $0.40/call ($0 on errors). Not for paid ad libraries or B2B company due diligence.

TikTok view dispersion, reach & Shop sales fair-CPM audit — $0.40/call ($0 on errors).

- **MCP Tool Name**: `audit_creator_sponsorship_roi`
- **Remote Streamable HTTP MCP Endpoint**: `https://api.unitcostlab.com/mcp/recipes/creator-sponsorship-roi-audit`
- **REST Endpoint**: `POST https://api.unitcostlab.com/v1/recipes/creator-sponsorship-roi-audit`
- **OpenAPI 3.1 Spec**: `https://api.unitcostlab.com/openapi/recipes/creator-sponsorship-roi-audit.json`
- **OAuth 2.1 Discovery (RFC 9728)**: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/recipes/creator-sponsorship-roi-audit`
- **Category**: Market, Pricing & Business Identity (`Influencer Marketing & Creator Commerce Diligence`)
- **Pricing**: $0.40 / call (40 credits) — prepaid API key or pay-per-call Base USDC via x402 (`eip155:8453`); strictly `$0.00` on `400/401/402/409/413/429/503` errors.

## Quick Connect (Claude Desktop / Cursor / Cline / Windsurf)

```json
{
  "mcpServers": {
    "unitcostlab-creator-sponsorship-roi-audit": {
      "url": "https://api.unitcostlab.com/mcp/recipes/creator-sponsorship-roi-audit",
      "headers": {
        "Authorization": "Bearer ama_live_REPLACE_ME"
      }
    }
  }
}
```

Or connect via OAuth 2.1 dynamic client registration (RFC 9728 + RFC 7591 + PKCE S256) directly from Claude Connectors / ChatGPT Apps.

## Input Parameters

- `handle` *(required)* — Creator TikTok username or handle (with or without leading "@", e.g. "mkbhd" or "@charlidamelio").
- `quoted_fee_usd` — Optional creator quoted sponsorship fee in USD to compute effective CPM and fair-rate savings.
- `country` — Two-letter ISO country code for TikTok Shop creator commerce lookup (default "US").
- `benchmark_cpm_usd` — Target fair CPM benchmark in USD per 1,000 median views used to anchor fair sponsorship fee (default 22).

## Get an API Key

- Instant prepaid keys (Starter $10 / Growth $49 / Scale $199, zero monthly fee): https://api.unitcostlab.com/pricing
- Autonomous pay-per-call with Base USDC via x402 (`402 Payment Required` -> `PAYMENT-SIGNATURE`).

## Sample Request (REST)

```bash
curl -X POST https://api.unitcostlab.com/v1/recipes/creator-sponsorship-roi-audit \
  -H "Authorization: Bearer YOUR_UNITCOSTLAB_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"handle":"mkbhd","quoted_fee_usd":8500,"country":"US","benchmark_cpm_usd":22}'
```

## Links

- Documentation & Playground: https://api.unitcostlab.com/docs
- Tool Overview: https://api.unitcostlab.com/recipes/creator-sponsorship-roi-audit
- Standalone Doc Page: https://github.com/unitcostlab/unitcostlab-meta-api/blob/main/docs/recipes/creator-sponsorship-roi-audit.md
- Main Repository: https://github.com/unitcostlab/unitcostlab-meta-api
- Agent Skill (`SKILL.md`): https://github.com/unitcostlab/unitcostlab-meta-api/tree/main/skills/unitcostlab-creator-sponsorship-roi-audit
