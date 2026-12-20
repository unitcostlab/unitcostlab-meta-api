---
name: unitcostlab-china-factory-export-truth-deep
description: "Deep China Factory Customs, 1688 & Sanctions Penetration Pack — Use before wiring deposits to a China factory (中国验厂/1688海关) to verify customs exports, 1688 pricing and UFLPA/OFAC. Requires supplier_name and product_keyword_cn (optional uscc, alibaba_1688_url). Fuses Tendata exports, 1688 wholesale medians, LinkedIn staff, USCC checksum and UFLPA/OFAC lists into a factory verdict. $0.85/call ($0 on errors). Not for general Western B2B due diligence or US retail MAP violation audits."
homepage: https://api.unitcostlab.com/recipes/china-factory-export-truth-deep
metadata:
  author: UnitCostLab
  version: "2.0.0"
  category: ecommerce-sourcing
  pricing_usd: "0.85"
  mcp_url: https://api.unitcostlab.com/mcp/recipes/china-factory-export-truth-deep
  openapi_url: https://api.unitcostlab.com/openapi/recipes/china-factory-export-truth-deep.json
---

# Deep China Factory Customs, 1688 & Sanctions Penetration Pack

Use before wiring deposits to a China factory (中国验厂/1688海关) to verify customs exports, 1688 pricing and UFLPA/OFAC. Requires supplier_name and product_keyword_cn (optional uscc, alibaba_1688_url). Fuses Tendata exports, 1688 wholesale medians, LinkedIn staff, USCC checksum and UFLPA/OFAC lists into a factory verdict. $0.85/call ($0 on errors). Not for general Western B2B due diligence or US retail MAP violation audits.

- **Audience**: Global procurement directors, compliance teams, and importers wiring >$25k POs
- **Domain**: Global Sourcing & Supply-Chain KYB
- **Pricing**: 85 credits (`$0.85` per successful HTTP 200 delivery; strictly `$0` on 400/401/402/409/429/503)
- **Latency Target**: 8–28s live customs × 1688 × LinkedIn × UFLPA pack
- **Live Tool Page**: https://api.unitcostlab.com/recipes/china-factory-export-truth-deep
- **OpenAPI 3.1**: https://api.unitcostlab.com/openapi/recipes/china-factory-export-truth-deep.json

## Option 1 — Remote MCP (Streamable HTTP)

Connect any MCP client (Claude, ChatGPT, Cursor, VS Code, Cline, Windsurf) directly to the dedicated single-tool server:

```json
{
  "mcpServers": {
    "unitcostlab-china-factory-export-truth-deep": {
      "url": "https://api.unitcostlab.com/mcp/recipes/china-factory-export-truth-deep",
      "headers": {
        "X-UnitCostLab-Source": "skills",
        "Authorization": "Bearer ${UNITCOSTLAB_API_KEY}"
      }
    }
  }
}
```

- MCP Tool Name: `audit_china_factory_export_truth_deep`
- Annotations: `readOnlyHint: true`, `destructiveHint: false`, `idempotentHint: true`
- OAuth 2.1 Discovery: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/recipes/china-factory-export-truth-deep`

## Option 2 — REST API (Prepaid Key or x402 Base Mainnet USDC)

- **Prepaid API key**: obtain `ama_live_...` at https://api.unitcostlab.com/pricing
- **Autonomous x402 payment**: send unpaid `POST` to receive HTTP `402 Payment Required` with Base Mainnet USDC (`eip155:8453`) exact price and Bazaar discovery metadata, then retry with signed `PAYMENT-SIGNATURE`.

```bash
curl -sS -X POST "https://api.unitcostlab.com/v1/recipes/china-factory-export-truth-deep" \
  -H "Content-Type: application/json" \
  -H "X-UnitCostLab-Source: skills" \
  -H "Authorization: Bearer ${UNITCOSTLAB_API_KEY}" \
  -H "Idempotency-Key: $(uuidgen)" \
  -d '{"supplier_name":"Shenzhen Anker Innovations Co., Ltd.","product_keyword_cn":"氮化镓充电器","uscc":"914403005879045692"}'
```

### Example Input JSON

```json
{
  "supplier_name": "Shenzhen Anker Innovations Co., Ltd.",
  "product_keyword_cn": "氮化镓充电器",
  "uscc": "914403005879045692"
}
```

## Error & Retry Semantics

- `400 VALIDATION_ERROR`: malformed payload — fix input before retrying (`$0` charged).
- `402 PAYMENT_REQUIRED`: either top up credits or settle via x402 Base USDC.
- `409 DUPLICATE_IDEMPOTENCY_KEY`: key already billed — use a fresh `Idempotency-Key` for a new calculation.
- `503 UPSTREAM_UNAVAILABLE`: upstream source unavailable — safe to retry with backoff (`$0` charged).
