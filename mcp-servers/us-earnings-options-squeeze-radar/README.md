# UnitCostLab — US Earnings Options Implied vs Realized Move & Short Squeeze Radar (Remote MCP Server)

Use before US stock earnings to compare ATM options implied move against historical post-earnings swings and measure short-squeeze pressure. Requires ticker (optional include_reddit_sentiment). Returns ATM implied move, split-safe realized earnings moves, IV/realized ratio, EPS beat rate, short float %, and squeeze tier. $0.79/call ($0 on errors). Market positioning analytics only; rejects >25% illiquid ATM spreads and excludes split artifacts.

ATM straddle implied vs historical earnings move, short float & 13F radar — $0.79/call.

- **MCP Tool Name**: `audit_us_earnings_options_squeeze`
- **Remote Streamable HTTP MCP Endpoint**: `https://api.unitcostlab.com/mcp/recipes/us-earnings-options-squeeze-radar`
- **REST Endpoint**: `POST https://api.unitcostlab.com/v1/recipes/us-earnings-options-squeeze-radar`
- **OpenAPI 3.1 Spec**: `https://api.unitcostlab.com/openapi/recipes/us-earnings-options-squeeze-radar.json`
- **OAuth 2.1 Discovery (RFC 9728)**: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/recipes/us-earnings-options-squeeze-radar`
- **Category**: Compliance, Identity & Public Alerts (`US Equities Derivatives & Event-Driven Research`)
- **Pricing**: $0.79 / call (79 credits) — prepaid API key or pay-per-call Base USDC via x402 (`eip155:8453`); strictly `$0.00` on `400/401/402/409/413/429/503` errors.

## Quick Connect (Claude Desktop / Cursor / Cline / Windsurf)

```json
{
  "mcpServers": {
    "unitcostlab-us-earnings-options-squeeze-radar": {
      "url": "https://api.unitcostlab.com/mcp/recipes/us-earnings-options-squeeze-radar",
      "headers": {
        "Authorization": "Bearer ama_live_REPLACE_ME"
      }
    }
  }
}
```

Or connect via OAuth 2.1 dynamic client registration (RFC 9728 + RFC 7591 + PKCE S256) directly from Claude Connectors / ChatGPT Apps.

## Input Parameters

- `ticker` *(required)* — US listed equity ticker symbol (e.g. "NVDA", "TSLA", "GME", "AMD").
- `include_reddit_sentiment` — Include recent Reddit retail-options chatter alongside institutional/short data (default true).

## Get an API Key

- Instant prepaid keys (Starter $10 / Growth $49 / Scale $199, zero monthly fee): https://api.unitcostlab.com/pricing
- Autonomous pay-per-call with Base USDC via x402 (`402 Payment Required` -> `PAYMENT-SIGNATURE`).

## Sample Request (REST)

```bash
curl -X POST https://api.unitcostlab.com/v1/recipes/us-earnings-options-squeeze-radar \
  -H "Authorization: Bearer YOUR_UNITCOSTLAB_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"ticker":"NVDA","include_reddit_sentiment":true}'
```

## Links

- Documentation & Playground: https://api.unitcostlab.com/docs
- Tool Overview: https://api.unitcostlab.com/recipes/us-earnings-options-squeeze-radar
- Standalone Doc Page: https://github.com/unitcostlab/unitcostlab-meta-api/blob/main/docs/recipes/us-earnings-options-squeeze-radar.md
- Main Repository: https://github.com/unitcostlab/unitcostlab-meta-api
- Agent Skill (`SKILL.md`): https://github.com/unitcostlab/unitcostlab-meta-api/tree/main/skills/unitcostlab-us-earnings-options-squeeze-radar
