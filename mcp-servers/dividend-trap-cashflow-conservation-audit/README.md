# UnitCostLab — High-Yield Equity Dividend Trap, Cash-Flow Conservation & Yield-Illusion Audit (Remote MCP Server)

Use before buying a high-yield dividend stock to check whether cash dividends are covered by SEC XBRL FCF or funded by debt and price collapse. Requires ticker (optional issuer_cik, sector_type). Returns FCF conservation coverage, debt-funded dividend trap veto, Price yield decomposition, and short/institutional data. $0.75/call ($0 on errors). Dividend cash-flow conservation diagnostics only; not personalized investment advice.

SEC XBRL FCF conservation × dividend history × Price decomposition & short — $0.75/call.

- **MCP Tool Name**: `audit_dividend_trap_cashflow_conservation`
- **Remote Streamable HTTP MCP Endpoint**: `https://api.unitcostlab.com/mcp/recipes/dividend-trap-cashflow-conservation-audit`
- **REST Endpoint**: `POST https://api.unitcostlab.com/v1/recipes/dividend-trap-cashflow-conservation-audit`
- **OpenAPI 3.1 Spec**: `https://api.unitcostlab.com/openapi/recipes/dividend-trap-cashflow-conservation-audit.json`
- **OAuth 2.1 Discovery (RFC 9728)**: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/recipes/dividend-trap-cashflow-conservation-audit`
- **Category**: Compliance, Identity & Public Alerts (`Income Equities Fundamental Solvency & Dividend Cut Risk`)
- **Pricing**: $0.75 / call (75 credits) — prepaid API key or pay-per-call Base USDC via x402 (`eip155:8453`); strictly `$0.00` on `400/401/402/409/413/429/503` errors.

## Quick Connect (Claude Desktop / Cursor / Cline / Windsurf)

```json
{
  "mcpServers": {
    "unitcostlab-dividend-trap-cashflow-conservation-audit": {
      "url": "https://api.unitcostlab.com/mcp/recipes/dividend-trap-cashflow-conservation-audit",
      "headers": {
        "Authorization": "Bearer ama_live_REPLACE_ME"
      }
    }
  }
}
```

Or connect via OAuth 2.1 dynamic client registration (RFC 9728 + RFC 7591 + PKCE S256) directly from Claude Connectors / ChatGPT Apps.

## Input Parameters

- `ticker` *(required)* — US listed dividend-paying stock ticker symbol (e.g. "T", "VZ", "WBA", "JNJ", "MO").
- `issuer_cik` — Optional numeric SEC EDGAR CIK override for XBRL cash-flow extraction.
- `sector_type` — Issuer accounting profile to calibrate free-cash-flow vs operating-cash-flow payout thresholds (default "corporate").
- `include_retail_flow` — Whether to include market-wide retail equity activity alongside institutional holdings (default true).

## Get an API Key

- Instant prepaid keys (Starter $10 / Growth $49 / Scale $199, zero monthly fee): https://api.unitcostlab.com/pricing
- Autonomous pay-per-call with Base USDC via x402 (`402 Payment Required` -> `PAYMENT-SIGNATURE`).

## Sample Request (REST)

```bash
curl -X POST https://api.unitcostlab.com/v1/recipes/dividend-trap-cashflow-conservation-audit \
  -H "Authorization: Bearer YOUR_UNITCOSTLAB_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"ticker":"VZ","sector_type":"corporate"}'
```

## Links

- Documentation & Playground: https://api.unitcostlab.com/docs
- Tool Overview: https://api.unitcostlab.com/recipes/dividend-trap-cashflow-conservation-audit
- Standalone Doc Page: https://github.com/unitcostlab/unitcostlab-meta-api/blob/main/docs/recipes/dividend-trap-cashflow-conservation-audit.md
- Main Repository: https://github.com/unitcostlab/unitcostlab-meta-api
- Agent Skill (`SKILL.md`): https://github.com/unitcostlab/unitcostlab-meta-api/tree/main/skills/unitcostlab-dividend-trap-cashflow-conservation-audit
