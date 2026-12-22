# UnitCostLab — Fintech & Financial Institution CFPB Complaint Stability & Enforcement Audit (Remote MCP Server)

Use when vetting a US fintech, neobank, or lender for CFPB complaint surges, account-freeze defects, and federal enforcement exposure. Requires company_name (optional domain, app_store_id, google_play_id). Returns CFPB CUSUM surge, Hill defect concentration, enforcement hits, and Holm-Bonferroni risk verdict. $0.55/call ($0 on errors). Consumer finance complaint-stability diagnostics only; not legal counsel.

Official CFPB complaints CUSUM × federal enforcement × Trustpilot & app reviews — $0.55/call.

- **MCP Tool Name**: `audit_fintech_complaint_stability`
- **Remote Streamable HTTP MCP Endpoint**: `https://api.unitcostlab.com/mcp/recipes/fintech-consumer-complaint-stability-audit`
- **REST Endpoint**: `POST https://api.unitcostlab.com/v1/recipes/fintech-consumer-complaint-stability-audit`
- **OpenAPI 3.1 Spec**: `https://api.unitcostlab.com/openapi/recipes/fintech-consumer-complaint-stability-audit.json`
- **OAuth 2.1 Discovery (RFC 9728)**: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/recipes/fintech-consumer-complaint-stability-audit`
- **Category**: Compliance, Identity & Public Alerts (`Consumer Finance Regulatory Risk, Product Reliability & BaaS Due Diligence`)
- **Pricing**: $0.55 / call (55 credits) — prepaid API key or pay-per-call Base USDC via x402 (`eip155:8453`); strictly `$0.00` on `400/401/402/409/413/429/503` errors.

## Quick Connect (Claude Desktop / Cursor / Cline / Windsurf)

```json
{
  "mcpServers": {
    "unitcostlab-fintech-consumer-complaint-stability-audit": {
      "url": "https://api.unitcostlab.com/mcp/recipes/fintech-consumer-complaint-stability-audit",
      "headers": {
        "Authorization": "Bearer ama_live_REPLACE_ME"
      }
    }
  }
}
```

Or connect via OAuth 2.1 dynamic client registration (RFC 9728 + RFC 7591 + PKCE S256) directly from Claude Connectors / ChatGPT Apps.

## Input Parameters

- `company_name` *(required)* — US fintech, bank, lender, or consumer financial institution name (e.g. "Chime", "Robinhood", "SoFi", "PayPal").
- `domain` — Optional primary consumer domain for Trustpilot review sentiment cross-check (e.g. "chime.com").
- `app_store_id` — Optional Apple App Store numeric product ID for iOS 1-star outage/freeze monitoring.
- `google_play_id` — Optional Google Play package ID (e.g. "com.onedebit.chime") for Android review cross-check.
- `include_federal_enforcement` — Whether to query federal CFPB/FTC/FDIC/OCC enforcement & supervisory action records (default true).

## Get an API Key

- Instant prepaid keys (Starter $10 / Growth $49 / Scale $199, zero monthly fee): https://api.unitcostlab.com/pricing
- Autonomous pay-per-call with Base USDC via x402 (`402 Payment Required` -> `PAYMENT-SIGNATURE`).

## Sample Request (REST)

```bash
curl -X POST https://api.unitcostlab.com/v1/recipes/fintech-consumer-complaint-stability-audit \
  -H "Authorization: Bearer YOUR_UNITCOSTLAB_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"company_name":"Chime","domain":"chime.com","include_federal_enforcement":true}'
```

## Links

- Documentation & Playground: https://api.unitcostlab.com/docs
- Tool Overview: https://api.unitcostlab.com/recipes/fintech-consumer-complaint-stability-audit
- Standalone Doc Page: https://github.com/unitcostlab/unitcostlab-meta-api/blob/main/docs/recipes/fintech-consumer-complaint-stability-audit.md
- Main Repository: https://github.com/unitcostlab/unitcostlab-meta-api
- Agent Skill (`SKILL.md`): https://github.com/unitcostlab/unitcostlab-meta-api/tree/main/skills/unitcostlab-fintech-consumer-complaint-stability-audit
