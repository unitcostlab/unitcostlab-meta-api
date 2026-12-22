# UnitCostLab — Corporate Low-Coupon Debt Maturity Wall & Refinancing Cliff Stress Test (Remote MCP Server)

Use when evaluating a leveraged US company to stress-test whether upcoming low-coupon debt maturities trigger an interest-coverage cliff below 1.0x. Requires ticker (US public stock symbol). Returns unrestricted cash vs 12m maturing debt, legacy coupon vs FRED repriced yield, pro-forma coverage cliff, and insolvency veto. $0.50/call ($0 on errors). Corporate debt maturity wall and interest-rate cliff stress test only; not credit rating agency advice.

Balance-sheet debt wall × FRED corporate yield repricing × coverage cliff stress test — $0.50/call.

- **MCP Tool Name**: `audit_corporate_debt_maturity_rate_cliff`
- **Remote Streamable HTTP MCP Endpoint**: `https://api.unitcostlab.com/mcp/recipes/debt-maturity-refinancing-rate-cliff-audit`
- **REST Endpoint**: `POST https://api.unitcostlab.com/v1/recipes/debt-maturity-refinancing-rate-cliff-audit`
- **OpenAPI 3.1 Spec**: `https://api.unitcostlab.com/openapi/recipes/debt-maturity-refinancing-rate-cliff-audit.json`
- **OAuth 2.1 Discovery (RFC 9728)**: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/recipes/debt-maturity-refinancing-rate-cliff-audit`
- **Category**: Compliance, Identity & Public Alerts (`Corporate Credit Solvency, Refinancing Wall & Equity Dilution Risk`)
- **Pricing**: $0.50 / call (50 credits) — prepaid API key or pay-per-call Base USDC via x402 (`eip155:8453`); strictly `$0.00` on `400/401/402/409/413/429/503` errors.

## Quick Connect (Claude Desktop / Cursor / Cline / Windsurf)

```json
{
  "mcpServers": {
    "unitcostlab-debt-maturity-refinancing-rate-cliff-audit": {
      "url": "https://api.unitcostlab.com/mcp/recipes/debt-maturity-refinancing-rate-cliff-audit",
      "headers": {
        "Authorization": "Bearer ama_live_REPLACE_ME"
      }
    }
  }
}
```

Or connect via OAuth 2.1 dynamic client registration (RFC 9728 + RFC 7591 + PKCE S256) directly from Claude Connectors / ChatGPT Apps.

## Input Parameters

- `ticker` *(required)* — US public equity ticker symbol (e.g. "AMC", "PARA", "WBA").
- `maturing_12m_debt_share_pct` — Optional override for % of total debt maturing within 12–24 months when footnote schedule is known (e.g. 80).
- `credit_spread_bps` — Assumed distressed/high-yield spread above FRED Moody BAA benchmark in basis points (default 250 bps).

## Get an API Key

- Instant prepaid keys (Starter $10 / Growth $49 / Scale $199, zero monthly fee): https://api.unitcostlab.com/pricing
- Autonomous pay-per-call with Base USDC via x402 (`402 Payment Required` -> `PAYMENT-SIGNATURE`).

## Sample Request (REST)

```bash
curl -X POST https://api.unitcostlab.com/v1/recipes/debt-maturity-refinancing-rate-cliff-audit \
  -H "Authorization: Bearer YOUR_UNITCOSTLAB_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"ticker":"AMC"}'
```

## Links

- Documentation & Playground: https://api.unitcostlab.com/docs
- Tool Overview: https://api.unitcostlab.com/recipes/debt-maturity-refinancing-rate-cliff-audit
- Standalone Doc Page: https://github.com/unitcostlab/unitcostlab-meta-api/blob/main/docs/recipes/debt-maturity-refinancing-rate-cliff-audit.md
- Main Repository: https://github.com/unitcostlab/unitcostlab-meta-api
- Agent Skill (`SKILL.md`): https://github.com/unitcostlab/unitcostlab-meta-api/tree/main/skills/unitcostlab-debt-maturity-refinancing-rate-cliff-audit
