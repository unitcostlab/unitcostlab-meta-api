# UnitCostLab — Company & Supplier Live Multi-Source Due Diligence Dossier (Remote MCP Server)

Use when vetting a B2B supplier, vendor or counterparty for KYB before wiring a deposit: LinkedIn headcount/hiring, web traffic, domain age, DNS SPF/DMARC, customs and OFAC/UFLPA sanctions. Supply domain and/or company_name (optional country, include_trade_signals). Fuses LinkedIn, Similarweb, Tendata customs, RDAP & OFAC/UFLPA into a PASS/VERIFY/HOLD verdict. $0.25/call ($0 on errors). Not wire approval; $0 HTTP 503 if feeds fail.

Verify a company via live LinkedIn, Similarweb, Tendata customs, RDAP & sanctions ($0.25/call).

- **MCP Tool Name**: `audit_company_live_due_diligence`
- **Remote Streamable HTTP MCP Endpoint**: `https://api.unitcostlab.com/mcp/recipes/company-live-due-diligence`
- **REST Endpoint**: `POST https://api.unitcostlab.com/v1/recipes/company-live-due-diligence`
- **OpenAPI 3.1 Spec**: `https://api.unitcostlab.com/openapi/recipes/company-live-due-diligence.json`
- **OAuth 2.1 Discovery (RFC 9728)**: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/recipes/company-live-due-diligence`
- **Category**: Trade, Tariffs & Sourcing (`B2B Counterparty & Supplier Verification`)
- **Pricing**: $0.25 / call (25 credits) — prepaid API key or pay-per-call Base USDC via x402 (`eip155:8453`); strictly `$0.00` on `400/401/402/409/413/429/503` errors.

## Quick Connect (Claude Desktop / Cursor / Cline / Windsurf)

```json
{
  "mcpServers": {
    "unitcostlab-company-live-due-diligence": {
      "url": "https://api.unitcostlab.com/mcp/recipes/company-live-due-diligence",
      "headers": {
        "Authorization": "Bearer ama_live_REPLACE_ME"
      }
    }
  }
}
```

Or connect via OAuth 2.1 dynamic client registration (RFC 9728 + RFC 7591 + PKCE S256) directly from Claude Connectors / ChatGPT Apps.

## Input Parameters

- `domain` — Public company website domain to audit (e.g. cloudflare.com). Provide domain and/or company_name.
- `company_name` — Legal or trade name of the supplier/counterparty to verify across LinkedIn, sanctions & trade logs.
- `country` — Optional 2-letter ISO country code (e.g. CN, US, DE) for context and trade lookup.
- `include_trade_signals` — Set true to probe zero-cost Tendata customs importer/exporter count when company_name is given.
- `declared_payee_name` — Optional bank beneficiary / payee name on the invoice to cross-check against the contracting company.
- `declared_manufacturer_name` — Optional claimed producing factory name when different from the contracting exporter.

## Get an API Key

- Instant prepaid keys (Starter $10 / Growth $49 / Scale $199, zero monthly fee): https://api.unitcostlab.com/pricing
- Autonomous pay-per-call with Base USDC via x402 (`402 Payment Required` -> `PAYMENT-SIGNATURE`).

## Sample Request (REST)

```bash
curl -X POST https://api.unitcostlab.com/v1/recipes/company-live-due-diligence \
  -H "Authorization: Bearer YOUR_UNITCOSTLAB_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"domain":"cloudflare.com","company_name":"Cloudflare","country":"US","include_trade_signals":true}'
```

## Links

- Documentation & Playground: https://api.unitcostlab.com/docs
- Tool Overview: https://api.unitcostlab.com/recipes/company-live-due-diligence
- Standalone Doc Page: https://github.com/unitcostlab/unitcostlab-meta-api/blob/main/docs/recipes/company-live-due-diligence.md
- Main Repository: https://github.com/unitcostlab/unitcostlab-meta-api
- Agent Skill (`SKILL.md`): https://github.com/unitcostlab/unitcostlab-meta-api/tree/main/skills/unitcostlab-company-live-due-diligence
