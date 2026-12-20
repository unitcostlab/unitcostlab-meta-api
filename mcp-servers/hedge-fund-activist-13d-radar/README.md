# UnitCostLab — Activist 13D/13F, Congressional Trades & Insider Convergence Radar (Remote MCP Server)

Use when detecting activist 13D stakes, US Congressional STOCK Act trades and Form 4 insider convergence on a US stock ticker. Requires a US stock ticker (optional hedge_fund_cik, chamber, date_range). Fuses SEC 13D activist filings, Congress trades, Form 4 insider flow and MarketBeat ratings into a smart-money convergence verdict. $0.75/call ($0 on errors). Not for investment advice, trade execution, or non-US exchange disclosures.

SEC 13D × Congress STOCK Act × Form 4 insider smart-money convergence — $0.75/call ($0 on errors).

- **MCP Tool Name**: `scan_activist_13d_and_congress_flow`
- **Remote Streamable HTTP MCP Endpoint**: `https://api.unitcostlab.com/mcp/recipes/hedge-fund-activist-13d-radar`
- **REST Endpoint**: `POST https://api.unitcostlab.com/v1/recipes/hedge-fund-activist-13d-radar`
- **OpenAPI 3.1 Spec**: `https://api.unitcostlab.com/openapi/recipes/hedge-fund-activist-13d-radar.json`
- **OAuth 2.1 Discovery (RFC 9728)**: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/recipes/hedge-fund-activist-13d-radar`
- **Category**: Compliance, Identity & Public Alerts (`Public Equities & Smart-Money Flow Intelligence`)
- **Pricing**: $0.75 / call (75 credits) — prepaid API key or pay-per-call Base USDC via x402 (`eip155:8453`); strictly `$0.00` on `400/401/402/409/413/429/503` errors.

## Quick Connect (Claude Desktop / Cursor / Cline / Windsurf)

```json
{
  "mcpServers": {
    "unitcostlab-hedge-fund-activist-13d-radar": {
      "url": "https://api.unitcostlab.com/mcp/recipes/hedge-fund-activist-13d-radar",
      "headers": {
        "Authorization": "Bearer ama_live_REPLACE_ME"
      }
    }
  }
}
```

Or connect via OAuth 2.1 dynamic client registration (RFC 9728 + RFC 7591 + PKCE S256) directly from Claude Connectors / ChatGPT Apps.

## Input Parameters

- `ticker` *(required)* — US public equity ticker symbol (e.g. "NVDA", "MSFT", "DIS").
- `issuer_cik` — Optional issuer SEC CIK number (e.g. "1045810" for NVDA) to bypass live ticker-to-CIK lookup for Form 4 insider filings.
- `hedge_fund_cik` — Optional institutional/activist hedge fund SEC CIK (e.g. "1067983") to check 13F position alignment.
- `chamber` — Optional US Congressional chamber filter for STOCK Act filings ("house" or "senate").
- `date_range` — Optional transaction window in YYYY-MM-DD..YYYY-MM-DD format for Congressional disclosures.
- `as_of_date` — Optional YYYY-MM-DD point-in-time cutoff; excludes 13D, Congress and Form 4 disclosures published after this date.

## Get an API Key

- Instant prepaid keys (Starter $10 / Growth $49 / Scale $199, zero monthly fee): https://api.unitcostlab.com/pricing
- Autonomous pay-per-call with Base USDC via x402 (`402 Payment Required` -> `PAYMENT-SIGNATURE`).

## Sample Request (REST)

```bash
curl -X POST https://api.unitcostlab.com/v1/recipes/hedge-fund-activist-13d-radar \
  -H "Authorization: Bearer YOUR_UNITCOSTLAB_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"ticker":"NVDA","chamber":"house"}'
```

## Links

- Documentation & Playground: https://api.unitcostlab.com/docs
- Tool Overview: https://api.unitcostlab.com/recipes/hedge-fund-activist-13d-radar
- Standalone Doc Page: https://github.com/unitcostlab/unitcostlab-meta-api/blob/main/docs/recipes/hedge-fund-activist-13d-radar.md
- Main Repository: https://github.com/unitcostlab/unitcostlab-meta-api
- Agent Skill (`SKILL.md`): https://github.com/unitcostlab/unitcostlab-meta-api/tree/main/skills/unitcostlab-hedge-fund-activist-13d-radar
