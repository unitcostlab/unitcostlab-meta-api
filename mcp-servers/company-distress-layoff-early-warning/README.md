# UnitCostLab — Company Operational Distress, Restructuring & Layoff Early-Warning Radar (Remote MCP Server)

Use before signing an enterprise vendor contract or executive offer to test multi-channel layoff and distress signals under Holm-Bonferroni FWER. Requires company_name and domain (optional ticker, issuer_cik). Returns confirmed vs noise-rejected distress verdict, ATS/hiring/traffic/SEC 8-K 2.05 telemetry, and Holm p-values. $0.79/call ($0 on errors). Operational distress and layoff signals only; not credit rating or legal advice.

ATS × LinkedIn × Indeed × traffic × SEC 8-K 2.05 with Holm-Bonferroni FWER — $0.79/call.

- **MCP Tool Name**: `audit_company_distress_layoff_risk`
- **Remote Streamable HTTP MCP Endpoint**: `https://api.unitcostlab.com/mcp/recipes/company-distress-layoff-early-warning`
- **REST Endpoint**: `POST https://api.unitcostlab.com/v1/recipes/company-distress-layoff-early-warning`
- **OpenAPI 3.1 Spec**: `https://api.unitcostlab.com/openapi/recipes/company-distress-layoff-early-warning.json`
- **OAuth 2.1 Discovery (RFC 9728)**: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/recipes/company-distress-layoff-early-warning`
- **Category**: Compliance, Identity & Public Alerts (`Enterprise Counterparty Credit, Hiring Freeze & Restructuring Risk`)
- **Pricing**: $0.79 / call (79 credits) — prepaid API key or pay-per-call Base USDC via x402 (`eip155:8453`); strictly `$0.00` on `400/401/402/409/413/429/503` errors.

## Quick Connect (Claude Desktop / Cursor / Cline / Windsurf)

```json
{
  "mcpServers": {
    "unitcostlab-company-distress-layoff-early-warning": {
      "url": "https://api.unitcostlab.com/mcp/recipes/company-distress-layoff-early-warning",
      "headers": {
        "Authorization": "Bearer ama_live_REPLACE_ME"
      }
    }
  }
}
```

Or connect via OAuth 2.1 dynamic client registration (RFC 9728 + RFC 7591 + PKCE S256) directly from Claude Connectors / ChatGPT Apps.

## Input Parameters

- `company_name` *(required)* — Company legal or brand name to audit for operational distress and layoff risk (e.g. "Intel", "Snowflake", "Block").
- `domain` *(required)* — Primary company web domain (e.g. "intel.com", "snowflake.com").
- `ticker` — Optional US stock ticker to unlock official SEC EDGAR 8-K Item 2.05 restructuring filings, Form 4, and news.
- `issuer_cik` — Optional numeric SEC EDGAR CIK override.
- `ats_board_slug` — Optional Greenhouse or Lever job board slug override (defaults to company domain stem).
- `ats_platform` — ATS job board probe mode: "auto" (both Greenhouse and Lever), "greenhouse", or "lever".
- `linkedin_slug` — Optional LinkedIn company slug override.
- `historical_headcount_series` — Optional historical quarterly/monthly headcount or open-req series to run CUSUM contraction drift testing.

## Get an API Key

- Instant prepaid keys (Starter $10 / Growth $49 / Scale $199, zero monthly fee): https://api.unitcostlab.com/pricing
- Autonomous pay-per-call with Base USDC via x402 (`402 Payment Required` -> `PAYMENT-SIGNATURE`).

## Sample Request (REST)

```bash
curl -X POST https://api.unitcostlab.com/v1/recipes/company-distress-layoff-early-warning \
  -H "Authorization: Bearer YOUR_UNITCOSTLAB_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"company_name":"Intel","domain":"intel.com","ticker":"INTC"}'
```

## Links

- Documentation & Playground: https://api.unitcostlab.com/docs
- Tool Overview: https://api.unitcostlab.com/recipes/company-distress-layoff-early-warning
- Standalone Doc Page: https://github.com/unitcostlab/unitcostlab-meta-api/blob/main/docs/recipes/company-distress-layoff-early-warning.md
- Main Repository: https://github.com/unitcostlab/unitcostlab-meta-api
- Agent Skill (`SKILL.md`): https://github.com/unitcostlab/unitcostlab-meta-api/tree/main/skills/unitcostlab-company-distress-layoff-early-warning
