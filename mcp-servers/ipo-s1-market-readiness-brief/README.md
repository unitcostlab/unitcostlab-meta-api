# UnitCostLab — Pre-IPO S-1 Narrative vs Live Customer, Traffic & Morale Reality (Remote MCP Server)

Use before investing in an upcoming IPO or pre-IPO shares to verify IPO calendar and S-1 status vs live demand. Requires company_name and domain (optional ticker, sec_cik, g2_url, app_store_id). Fuses StockAnalysis IPO pricing, SEC S-1 dates, SimilarWeb visits, G2/App Store and Indeed into a readiness verdict. $0.85/call ($0 on errors). Not for post-IPO earnings models, prospectus drafting, or investment advice.

Audit pre-IPO S-1 readiness via StockAnalysis IPO, SimilarWeb & customer reviews ($0.85/call).

- **MCP Tool Name**: `audit_ipo_s1_market_readiness`
- **Remote Streamable HTTP MCP Endpoint**: `https://api.unitcostlab.com/mcp/recipes/ipo-s1-market-readiness-brief`
- **REST Endpoint**: `POST https://api.unitcostlab.com/v1/recipes/ipo-s1-market-readiness-brief`
- **OpenAPI 3.1 Spec**: `https://api.unitcostlab.com/openapi/recipes/ipo-s1-market-readiness-brief.json`
- **OAuth 2.1 Discovery (RFC 9728)**: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/recipes/ipo-s1-market-readiness-brief`
- **Category**: Compliance, Identity & Public Alerts (`Capital Markets & Pre-IPO Diligence`)
- **Pricing**: $0.85 / call (85 credits) — prepaid API key or pay-per-call Base USDC via x402 (`eip155:8453`); strictly `$0.00` on `400/401/402/409/413/429/503` errors.

## Quick Connect (Claude Desktop / Cursor / Cline / Windsurf)

```json
{
  "mcpServers": {
    "unitcostlab-ipo-s1-market-readiness-brief": {
      "url": "https://api.unitcostlab.com/mcp/recipes/ipo-s1-market-readiness-brief",
      "headers": {
        "Authorization": "Bearer ama_live_REPLACE_ME"
      }
    }
  }
}
```

Or connect via OAuth 2.1 dynamic client registration (RFC 9728 + RFC 7591 + PKCE S256) directly from Claude Connectors / ChatGPT Apps.

## Input Parameters

- `company_name` *(required)* — Pre-IPO or newly filing company name (e.g. "CoreWeave", "Klarna", "Chime").
- `domain` *(required)* — Issuer primary domain for live web demand and customer corroboration (e.g. "klarna.com").
- `ticker` — Optional proposed IPO ticker symbol to match inside the StockAnalysis IPO calendar.
- `sec_cik` — Optional SEC CIK number to verify live EDGAR S-1 / S-1/A registration filings.
- `g2_url` — Optional G2 product URL to verify enterprise customer satisfaction against S-1 growth claims.
- `app_store_id` — Optional Apple App Store numeric app ID to sample recent consumer complaints.
- `glassdoor_url` — Optional Glassdoor company Overview/Reviews URL for employer profile corroboration.

## Get an API Key

- Instant prepaid keys (Starter $10 / Growth $49 / Scale $199, zero monthly fee): https://api.unitcostlab.com/pricing
- Autonomous pay-per-call with Base USDC via x402 (`402 Payment Required` -> `PAYMENT-SIGNATURE`).

## Sample Request (REST)

```bash
curl -X POST https://api.unitcostlab.com/v1/recipes/ipo-s1-market-readiness-brief \
  -H "Authorization: Bearer YOUR_UNITCOSTLAB_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"company_name":"Klarna","domain":"klarna.com","ticker":"KLAR"}'
```

## Links

- Documentation & Playground: https://api.unitcostlab.com/docs
- Tool Overview: https://api.unitcostlab.com/recipes/ipo-s1-market-readiness-brief
- Standalone Doc Page: https://github.com/unitcostlab/unitcostlab-meta-api/blob/main/docs/recipes/ipo-s1-market-readiness-brief.md
- Main Repository: https://github.com/unitcostlab/unitcostlab-meta-api
- Agent Skill (`SKILL.md`): https://github.com/unitcostlab/unitcostlab-meta-api/tree/main/skills/unitcostlab-ipo-s1-market-readiness-brief
