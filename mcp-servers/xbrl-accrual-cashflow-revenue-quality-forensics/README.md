# UnitCostLab — SEC XBRL Earnings Accrual Bloat vs Operating Cash-Flow Forensics (Remote MCP Server)

Use when auditing a US stock whose EPS beats estimates to check whether operating cash flow and receivables DSO diverge from paper net income. Requires ticker_or_cik (US ticker or SEC CIK). Returns GAAP net income vs operating cash flow gap, Sloan accrual ratio, DSO spike, SBC revenue share, and earnings-quality verdict. $0.55/call ($0 on errors). Forensic accounting accrual and cash-flow quality audit only; not buy/sell investment advice.

SEC XBRL × financials Sloan accrual ratio, OCF divergence & DSO channel-stuffing audit — $0.55/call.

- **MCP Tool Name**: `audit_sec_xbrl_cashflow_accrual_divergence`
- **Remote Streamable HTTP MCP Endpoint**: `https://api.unitcostlab.com/mcp/recipes/xbrl-accrual-cashflow-revenue-quality-forensics`
- **REST Endpoint**: `POST https://api.unitcostlab.com/v1/recipes/xbrl-accrual-cashflow-revenue-quality-forensics`
- **OpenAPI 3.1 Spec**: `https://api.unitcostlab.com/openapi/recipes/xbrl-accrual-cashflow-revenue-quality-forensics.json`
- **OAuth 2.1 Discovery (RFC 9728)**: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/recipes/xbrl-accrual-cashflow-revenue-quality-forensics`
- **Category**: Compliance, Identity & Public Alerts (`Public Equity Forensic Accounting & Earnings Quality`)
- **Pricing**: $0.55 / call (55 credits) — prepaid API key or pay-per-call Base USDC via x402 (`eip155:8453`); strictly `$0.00` on `400/401/402/409/413/429/503` errors.

## Quick Connect (Claude Desktop / Cursor / Cline / Windsurf)

```json
{
  "mcpServers": {
    "unitcostlab-xbrl-accrual-cashflow-revenue-quality-forensics": {
      "url": "https://api.unitcostlab.com/mcp/recipes/xbrl-accrual-cashflow-revenue-quality-forensics",
      "headers": {
        "Authorization": "Bearer ama_live_REPLACE_ME"
      }
    }
  }
}
```

Or connect via OAuth 2.1 dynamic client registration (RFC 9728 + RFC 7591 + PKCE S256) directly from Claude Connectors / ChatGPT Apps.

## Input Parameters

- `ticker_or_cik` *(required)* — US public company ticker symbol or 10-digit SEC CIK (e.g. "SMCI", "NVDA", "0001375365").
- `exchange` — Optional exchange hint for multi-period statement lookup (default "AUTO").

## Get an API Key

- Instant prepaid keys (Starter $10 / Growth $49 / Scale $199, zero monthly fee): https://api.unitcostlab.com/pricing
- Autonomous pay-per-call with Base USDC via x402 (`402 Payment Required` -> `PAYMENT-SIGNATURE`).

## Sample Request (REST)

```bash
curl -X POST https://api.unitcostlab.com/v1/recipes/xbrl-accrual-cashflow-revenue-quality-forensics \
  -H "Authorization: Bearer YOUR_UNITCOSTLAB_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"ticker_or_cik":"SMCI"}'
```

## Links

- Documentation & Playground: https://api.unitcostlab.com/docs
- Tool Overview: https://api.unitcostlab.com/recipes/xbrl-accrual-cashflow-revenue-quality-forensics
- Standalone Doc Page: https://github.com/unitcostlab/unitcostlab-meta-api/blob/main/docs/recipes/xbrl-accrual-cashflow-revenue-quality-forensics.md
- Main Repository: https://github.com/unitcostlab/unitcostlab-meta-api
- Agent Skill (`SKILL.md`): https://github.com/unitcostlab/unitcostlab-meta-api/tree/main/skills/unitcostlab-xbrl-accrual-cashflow-revenue-quality-forensics
