# UnitCostLab — Deep China Factory Customs, 1688 & Sanctions Penetration Pack (Remote MCP Server)

Use before wiring deposits to a China factory (中国验厂/1688海关) to verify customs exports, 1688 pricing and UFLPA/OFAC. Requires supplier_name and product_keyword_cn (optional uscc, alibaba_1688_url). Fuses Tendata exports, 1688 wholesale medians, LinkedIn staff, USCC checksum and UFLPA/OFAC lists into a factory verdict. $0.85/call ($0 on errors). Not for general Western B2B due diligence or US retail MAP violation audits.

Tendata customs × 1688 wholesale × LinkedIn × USCC × UFLPA/OFAC factory audit — $0.85/call.

- **MCP Tool Name**: `audit_china_factory_export_truth_deep`
- **Remote Streamable HTTP MCP Endpoint**: `https://api.unitcostlab.com/mcp/recipes/china-factory-export-truth-deep`
- **REST Endpoint**: `POST https://api.unitcostlab.com/v1/recipes/china-factory-export-truth-deep`
- **OpenAPI 3.1 Spec**: `https://api.unitcostlab.com/openapi/recipes/china-factory-export-truth-deep.json`
- **OAuth 2.1 Discovery (RFC 9728)**: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/recipes/china-factory-export-truth-deep`
- **Category**: Trade, Tariffs & Sourcing (`Global Sourcing & Supply-Chain KYB`)
- **Pricing**: $0.85 / call (85 credits) — prepaid API key or pay-per-call Base USDC via x402 (`eip155:8453`); strictly `$0.00` on `400/401/402/409/413/429/503` errors.

## Quick Connect (Claude Desktop / Cursor / Cline / Windsurf)

```json
{
  "mcpServers": {
    "unitcostlab-china-factory-export-truth-deep": {
      "url": "https://api.unitcostlab.com/mcp/recipes/china-factory-export-truth-deep",
      "headers": {
        "Authorization": "Bearer ama_live_REPLACE_ME"
      }
    }
  }
}
```

Or connect via OAuth 2.1 dynamic client registration (RFC 9728 + RFC 7591 + PKCE S256) directly from Claude Connectors / ChatGPT Apps.

## Input Parameters

- `supplier_name` *(required)* — English or Chinese legal name of the China supplier/factory (e.g. "Shenzhen Anker Innovations Co., Ltd.").
- `supplier_name_cn` — Optional Mandarin 1688 storefront entity name (e.g. "安克创新科技股份有限公司") for bilingual 1688 catalog matching.
- `product_keyword_cn` *(required)* — Chinese product keyword to cross-check real 1688 factory wholesale listings (e.g. "氮化镓充电器").
- `uscc` — Optional 18-character China Unified Social Credit Code (USCC) for checksum & province industrial-belt validation.
- `alibaba_1688_url` — Optional specific 1688 offer URL to inspect exact tier pricing and MOQ.
- `linkedin_slug` — Optional LinkedIn company slug override if different from supplier_name.
- `declared_payee_name` — Optional bank beneficiary / payee name on the proforma invoice to detect offshore or unrelated-payee wire risk.
- `declared_manufacturer_name` — Optional claimed producing factory name when different from the exporting supplier.

## Get an API Key

- Instant prepaid keys (Starter $10 / Growth $49 / Scale $199, zero monthly fee): https://api.unitcostlab.com/pricing
- Autonomous pay-per-call with Base USDC via x402 (`402 Payment Required` -> `PAYMENT-SIGNATURE`).

## Sample Request (REST)

```bash
curl -X POST https://api.unitcostlab.com/v1/recipes/china-factory-export-truth-deep \
  -H "Authorization: Bearer YOUR_UNITCOSTLAB_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"supplier_name":"Shenzhen Anker Innovations Co., Ltd.","product_keyword_cn":"氮化镓充电器","uscc":"914403005879045692"}'
```

## Links

- Documentation & Playground: https://api.unitcostlab.com/docs
- Tool Overview: https://api.unitcostlab.com/recipes/china-factory-export-truth-deep
- Standalone Doc Page: https://github.com/unitcostlab/unitcostlab-meta-api/blob/main/docs/recipes/china-factory-export-truth-deep.md
- Main Repository: https://github.com/unitcostlab/unitcostlab-meta-api
- Agent Skill (`SKILL.md`): https://github.com/unitcostlab/unitcostlab-meta-api/tree/main/skills/unitcostlab-china-factory-export-truth-deep
