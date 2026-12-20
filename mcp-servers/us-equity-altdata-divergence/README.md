# UnitCostLab — US Equity Wall Street vs Alt-Data Divergence Radar (Remote MCP Server)

Use before earnings or equity trades to measure divergence between Wall Street ratings and live insider, traffic, hiring and social alt-data. Requires US stock ticker (plus optional domain, company_name and exchange). Fuses StockAnalysis, Nasdaq, MarketBeat, Finviz, SEC Form 4, Similarweb, LinkedIn and Reddit/X into a divergence score. $0.99/call ($0 on errors). Not investment advice or real-time tick quotes; built for Wall Street consensus vs multi-source alt-data.

Wall Street ratings vs Form 4 insiders, traffic, hiring & sentiment — $0.99/call ($0 on errors).

- **MCP Tool Name**: `audit_us_equity_altdata_divergence`
- **Remote Streamable HTTP MCP Endpoint**: `https://api.unitcostlab.com/mcp/recipes/us-equity-altdata-divergence`
- **REST Endpoint**: `POST https://api.unitcostlab.com/v1/recipes/us-equity-altdata-divergence`
- **OpenAPI 3.1 Spec**: `https://api.unitcostlab.com/openapi/recipes/us-equity-altdata-divergence.json`
- **OAuth 2.1 Discovery (RFC 9728)**: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/recipes/us-equity-altdata-divergence`
- **Category**: Compliance, Identity & Public Alerts (`Public Equities & Alternative Data Research`)
- **Pricing**: $0.99 / call (99 credits) — prepaid API key or pay-per-call Base USDC via x402 (`eip155:8453`); strictly `$0.00` on `400/401/402/409/413/429/503` errors.

## Quick Connect (Claude Desktop / Cursor / Cline / Windsurf)

```json
{
  "mcpServers": {
    "unitcostlab-us-equity-altdata-divergence": {
      "url": "https://api.unitcostlab.com/mcp/recipes/us-equity-altdata-divergence",
      "headers": {
        "Authorization": "Bearer ama_live_REPLACE_ME"
      }
    }
  }
}
```

Or connect via OAuth 2.1 dynamic client registration (RFC 9728 + RFC 7591 + PKCE S256) directly from Claude Connectors / ChatGPT Apps.

## Input Parameters

- `ticker` *(required)* — US listed stock ticker symbol (e.g. "DUOL", "SHOP", "NVDA").
- `company_domain` — Optional public company domain (e.g. "duolingo.com") for live Similarweb traffic momentum.
- `company_name` — Optional company or brand name (e.g. "Duolingo") for LinkedIn hiring, Reddit and X sentiment sampling.
- `exchange` — Optional primary exchange (NASDAQ/NYSE/AMEX) for MarketBeat analyst ratings lookup.
- `cik` — Optional SEC CIK (1-10 digits) to bypass ticker-to-CIK resolution for SEC Form 4 insider lookup.
- `as_of_date` — Optional YYYY-MM-DD point-in-time cutoff; excludes Form 4 filings published after this date.
- `previous_report_id` — Optional prior R14 report_id to compute delta changes in Wall Street vs alt-data divergence.
- `compare_previous` — When true, automatically compares against the latest cached R14 snapshot for this ticker.

## Get an API Key

- Instant prepaid keys (Starter $10 / Growth $49 / Scale $199, zero monthly fee): https://api.unitcostlab.com/pricing
- Autonomous pay-per-call with Base USDC via x402 (`402 Payment Required` -> `PAYMENT-SIGNATURE`).

## Sample Request (REST)

```bash
curl -X POST https://api.unitcostlab.com/v1/recipes/us-equity-altdata-divergence \
  -H "Authorization: Bearer YOUR_UNITCOSTLAB_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"ticker":"DUOL","company_domain":"duolingo.com","company_name":"Duolingo","exchange":"NASDAQ"}'
```

## Links

- Documentation & Playground: https://api.unitcostlab.com/docs
- Tool Overview: https://api.unitcostlab.com/recipes/us-equity-altdata-divergence
- Standalone Doc Page: https://github.com/unitcostlab/unitcostlab-meta-api/blob/main/docs/recipes/us-equity-altdata-divergence.md
- Main Repository: https://github.com/unitcostlab/unitcostlab-meta-api
- Agent Skill (`SKILL.md`): https://github.com/unitcostlab/unitcostlab-meta-api/tree/main/skills/unitcostlab-us-equity-altdata-divergence
