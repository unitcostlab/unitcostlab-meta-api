# UnitCostLab — Supplier, Payee, Customs Exporter & Manufacturer 4-Role Match Pack (Remote MCP Server)

Use before wiring a deposit or paying an overseas supplier invoice to verify contracting entity, wire payee, customs exporter, and factory match. Requires supplier_name and declared_payee_name (optional aliases, USCC, domain). Returns 4-role pairwise links, customs export proof, GLEIF LEI, USCC/UFLPA/OFAC holds, and bank verification checklist. $0.95/call ($0 on errors). OSINT and registry match only; never replaces bank-to-bank callback payment authorization.

4-role pre-wire supplier, payee, customs exporter & factory reconciliation — $0.95/call.

- **MCP Tool Name**: `verify_supplier_payee_exporter_match`
- **Remote Streamable HTTP MCP Endpoint**: `https://api.unitcostlab.com/mcp/recipes/supplier-payee-exporter-match`
- **REST Endpoint**: `POST https://api.unitcostlab.com/v1/recipes/supplier-payee-exporter-match`
- **OpenAPI 3.1 Spec**: `https://api.unitcostlab.com/openapi/recipes/supplier-payee-exporter-match.json`
- **OAuth 2.1 Discovery (RFC 9728)**: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/recipes/supplier-payee-exporter-match`
- **Category**: Trade, Tariffs & Sourcing (`Global Procurement & Pre-Wire KYB Verification`)
- **Pricing**: $0.95 / call (95 credits) — prepaid API key or pay-per-call Base USDC via x402 (`eip155:8453`); strictly `$0.00` on `400/401/402/409/413/429/503` errors.

## Quick Connect (Claude Desktop / Cursor / Cline / Windsurf)

```json
{
  "mcpServers": {
    "unitcostlab-supplier-payee-exporter-match": {
      "url": "https://api.unitcostlab.com/mcp/recipes/supplier-payee-exporter-match",
      "headers": {
        "Authorization": "Bearer ama_live_REPLACE_ME"
      }
    }
  }
}
```

Or connect via OAuth 2.1 dynamic client registration (RFC 9728 + RFC 7591 + PKCE S256) directly from Claude Connectors / ChatGPT Apps.

## Input Parameters

- `supplier_name` *(required)* — Contracting supplier legal name on the PO or contract (e.g. "Shenzhen Anker Innovations Co., Ltd.").
- `declared_payee_name` *(required)* — Bank beneficiary / wire payee name on the proforma invoice to reconcile against the contracting entity.
- `supplier_name_cn` — Optional Chinese legal name or 1688 storefront name for bilingual legal-alias and factory matching.
- `supplier_aliases` — Optional known legal aliases or verified transliterations belonging to the same contracting legal entity.
- `declared_manufacturer_name` — Optional claimed physical manufacturer name when different from the contracting or exporting supplier.
- `product_keyword_cn` — Optional Chinese product keyword to cross-check 1688 factory manufacturing capability (e.g. "氮化镓充电器").
- `uscc` — Optional 18-character China Unified Social Credit Code (USCC) for checksum and province industrial-belt validation.
- `website_domain` — Optional supplier corporate domain (e.g. "anker.com") for DNS/RDAP entity-domain consistency verification.
- `alibaba_1688_url` — Optional specific 1688 listing URL to verify storefront factory credentials and MOQ.
- `linkedin_slug` — Optional LinkedIn company slug override when different from supplier_name.
- `country_codes` — Comma-separated ISO-3 country codes for customs directory matching (default "CHN,HKG").

## Get an API Key

- Instant prepaid keys (Starter $10 / Growth $49 / Scale $199, zero monthly fee): https://api.unitcostlab.com/pricing
- Autonomous pay-per-call with Base USDC via x402 (`402 Payment Required` -> `PAYMENT-SIGNATURE`).

## Sample Request (REST)

```bash
curl -X POST https://api.unitcostlab.com/v1/recipes/supplier-payee-exporter-match \
  -H "Authorization: Bearer YOUR_UNITCOSTLAB_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"supplier_name":"Shenzhen Anker Innovations Co., Ltd.","declared_payee_name":"Shenzhen Anker Innovations Co., Ltd.","supplier_name_cn":"安克创新科技股份有限公司","product_keyword_cn":"氮化镓充电器","uscc":"914403005879045692","website_domain":"anker.com"}'
```

## Links

- Documentation & Playground: https://api.unitcostlab.com/docs
- Tool Overview: https://api.unitcostlab.com/recipes/supplier-payee-exporter-match
- Standalone Doc Page: https://github.com/unitcostlab/unitcostlab-meta-api/blob/main/docs/recipes/supplier-payee-exporter-match.md
- Main Repository: https://github.com/unitcostlab/unitcostlab-meta-api
- Agent Skill (`SKILL.md`): https://github.com/unitcostlab/unitcostlab-meta-api/tree/main/skills/unitcostlab-supplier-payee-exporter-match
