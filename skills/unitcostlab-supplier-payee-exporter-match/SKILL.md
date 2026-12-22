---
name: unitcostlab-supplier-payee-exporter-match
description: "Supplier, Payee, Customs Exporter & Manufacturer 4-Role Match Pack — Use before wiring a deposit or paying an overseas supplier invoice to verify contracting entity, wire payee, customs exporter, and factory match. Requires supplier_name and declared_payee_name (optional aliases, USCC, domain). Returns 4-role pairwise links, customs export proof, GLEIF LEI, USCC/UFLPA/OFAC holds, and bank verification checklist. $0.95/call ($0 on errors). OSINT and registry match only; never replaces bank-to-bank callback payment authorization."
homepage: https://api.unitcostlab.com/recipes/supplier-payee-exporter-match
metadata:
  author: UnitCostLab
  version: "2.0.0"
  category: ecommerce-sourcing
  pricing_usd: "0.95"
  mcp_url: https://api.unitcostlab.com/mcp/recipes/supplier-payee-exporter-match
  openapi_url: https://api.unitcostlab.com/openapi/recipes/supplier-payee-exporter-match.json
---

# Supplier, Payee, Customs Exporter & Manufacturer 4-Role Match Pack

Use before wiring a deposit or paying an overseas supplier invoice to verify contracting entity, wire payee, customs exporter, and factory match. Requires supplier_name and declared_payee_name (optional aliases, USCC, domain). Returns 4-role pairwise links, customs export proof, GLEIF LEI, USCC/UFLPA/OFAC holds, and bank verification checklist. $0.95/call ($0 on errors). OSINT and registry match only; never replaces bank-to-bank callback payment authorization.

- **Audience**: Importers, AP/treasury controllers, and sourcing teams verifying wire beneficiary and factory links before paying deposits
- **Domain**: Global Procurement & Pre-Wire KYB Verification
- **Pricing**: 95 credits (`$0.95` per successful HTTP 200 delivery; strictly `$0` on 400/401/402/409/429/503)
- **Latency Target**: 8–35s live customs × GLEIF LEI × 1688 × DNS/RDAP × sanctions reconciliation
- **Live Tool Page**: https://api.unitcostlab.com/recipes/supplier-payee-exporter-match
- **OpenAPI 3.1**: https://api.unitcostlab.com/openapi/recipes/supplier-payee-exporter-match.json

## Option 1 — Remote MCP (Streamable HTTP)

Connect any MCP client (Claude, ChatGPT, Cursor, VS Code, Cline, Windsurf) directly to the dedicated single-tool server:

```json
{
  "mcpServers": {
    "unitcostlab-supplier-payee-exporter-match": {
      "url": "https://api.unitcostlab.com/mcp/recipes/supplier-payee-exporter-match",
      "headers": {
        "X-UnitCostLab-Source": "skills",
        "Authorization": "Bearer ${UNITCOSTLAB_API_KEY}"
      }
    }
  }
}
```

- MCP Tool Name: `verify_supplier_payee_exporter_match`
- Annotations: `readOnlyHint: true`, `destructiveHint: false`, `idempotentHint: true`
- OAuth 2.1 Discovery: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/recipes/supplier-payee-exporter-match`

## Option 2 — REST API (Prepaid Key or x402 Base Mainnet USDC)

- **Prepaid API key**: obtain `ama_live_...` at https://api.unitcostlab.com/pricing
- **Autonomous x402 payment**: send unpaid `POST` to receive HTTP `402 Payment Required` with Base Mainnet USDC (`eip155:8453`) exact price and Bazaar discovery metadata, then retry with signed `PAYMENT-SIGNATURE`.

```bash
curl -sS -X POST "https://api.unitcostlab.com/v1/recipes/supplier-payee-exporter-match" \
  -H "Content-Type: application/json" \
  -H "X-UnitCostLab-Source: skills" \
  -H "Authorization: Bearer ${UNITCOSTLAB_API_KEY}" \
  -H "Idempotency-Key: $(uuidgen)" \
  -d '{"supplier_name":"Shenzhen Anker Innovations Co., Ltd.","declared_payee_name":"Shenzhen Anker Innovations Co., Ltd.","supplier_name_cn":"安克创新科技股份有限公司","product_keyword_cn":"氮化镓充电器","uscc":"914403005879045692","website_domain":"anker.com"}'
```

### Example Input JSON

```json
{
  "supplier_name": "Shenzhen Anker Innovations Co., Ltd.",
  "declared_payee_name": "Shenzhen Anker Innovations Co., Ltd.",
  "supplier_name_cn": "安克创新科技股份有限公司",
  "product_keyword_cn": "氮化镓充电器",
  "uscc": "914403005879045692",
  "website_domain": "anker.com"
}
```

## Error & Retry Semantics

- `400 VALIDATION_ERROR`: malformed payload — fix input before retrying (`$0` charged).
- `402 PAYMENT_REQUIRED`: either top up credits or settle via x402 Base USDC.
- `409 DUPLICATE_IDEMPOTENCY_KEY`: key already billed — use a fresh `Idempotency-Key` for a new calculation.
- `503 UPSTREAM_UNAVAILABLE`: upstream source unavailable — safe to retry with backoff (`$0` charged).
