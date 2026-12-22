# UnitCostLab — SEC Late-Filing (NT 10-K/Q), Restatement & Right-Censoring Risk Audit (Remote MCP Server)

Use before trusting low multiples on a US stock to verify delayed NT 10-K/Q filings, 10-K/A restatements, or auditor exits. Requires ticker_or_cik (US ticker or SEC CIK). Returns NT late filings, /A amendments, Item 4.02 non-reliance, auditor turnover, delisting alerts, and accounting veto. $0.50/call ($0 on errors). SEC filing timeliness and restatement audit only; not legal or trading advice.

SEC NT 10-K/Q × 10-K/A restatements × Item 4.01/4.02 auditor & non-reliance veto — $0.50/call.

- **MCP Tool Name**: `audit_sec_late_filing_and_restatement_pit`
- **Remote Streamable HTTP MCP Endpoint**: `https://api.unitcostlab.com/mcp/recipes/right-censored-filing-amendment-pit-audit`
- **REST Endpoint**: `POST https://api.unitcostlab.com/v1/recipes/right-censored-filing-amendment-pit-audit`
- **OpenAPI 3.1 Spec**: `https://api.unitcostlab.com/openapi/recipes/right-censored-filing-amendment-pit-audit.json`
- **OAuth 2.1 Discovery (RFC 9728)**: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/recipes/right-censored-filing-amendment-pit-audit`
- **Category**: Compliance, Identity & Public Alerts (`Point-in-Time Financial Integrity & Accounting Governance Risk`)
- **Pricing**: $0.50 / call (50 credits) — prepaid API key or pay-per-call Base USDC via x402 (`eip155:8453`); strictly `$0.00` on `400/401/402/409/413/429/503` errors.

## Quick Connect (Claude Desktop / Cursor / Cline / Windsurf)

```json
{
  "mcpServers": {
    "unitcostlab-right-censored-filing-amendment-pit-audit": {
      "url": "https://api.unitcostlab.com/mcp/recipes/right-censored-filing-amendment-pit-audit",
      "headers": {
        "Authorization": "Bearer ama_live_REPLACE_ME"
      }
    }
  }
}
```

Or connect via OAuth 2.1 dynamic client registration (RFC 9728 + RFC 7591 + PKCE S256) directly from Claude Connectors / ChatGPT Apps.

## Input Parameters

- `ticker_or_cik` *(required)* — US public company ticker symbol or 10-digit SEC CIK (e.g. "CELH", "SMCI", "0001341766").
- `lookback_years` — Trailing window in years for scanning NT 10-K/Q, /A amendments, and Item 4.01/4.02 events (default 3).
- `as_of_date` — Optional point-in-time cutoff date (YYYY-MM-DD); defaults to current UTC date. Filings dated after as_of_date or undated are excluded.

## Get an API Key

- Instant prepaid keys (Starter $10 / Growth $49 / Scale $199, zero monthly fee): https://api.unitcostlab.com/pricing
- Autonomous pay-per-call with Base USDC via x402 (`402 Payment Required` -> `PAYMENT-SIGNATURE`).

## Sample Request (REST)

```bash
curl -X POST https://api.unitcostlab.com/v1/recipes/right-censored-filing-amendment-pit-audit \
  -H "Authorization: Bearer YOUR_UNITCOSTLAB_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"ticker_or_cik":"CELH"}'
```

## Links

- Documentation & Playground: https://api.unitcostlab.com/docs
- Tool Overview: https://api.unitcostlab.com/recipes/right-censored-filing-amendment-pit-audit
- Standalone Doc Page: https://github.com/unitcostlab/unitcostlab-meta-api/blob/main/docs/recipes/right-censored-filing-amendment-pit-audit.md
- Main Repository: https://github.com/unitcostlab/unitcostlab-meta-api
- Agent Skill (`SKILL.md`): https://github.com/unitcostlab/unitcostlab-meta-api/tree/main/skills/unitcostlab-right-censored-filing-amendment-pit-audit
