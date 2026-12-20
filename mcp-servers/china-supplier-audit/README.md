# UnitCostLab — China & HK Supplier Due Diligence, USCC, UFLPA & OFAC Screener (Remote MCP Server)

Screen China and Hong Kong factories or trading companies before paying a deposit or issuing a PO. Use when validating an 18-digit GB 32100 USCC checksum, checking factory vs. trading-company scope, screening seller/payee/exporter/factory/owners against DHS UFLPA, OFAC SDN, BIS Entity List, and non-SDN CMIC, checking 50% ownership risk, detecting R13 proxy-export gaps, or verifying GLEIF legal names. Returns risk verdict, sanctions breakdown, and verification gaps. For global non-China vendor email/domain RDAP age or changed wire-payee checks, use check_entity_domain_consistency. Screening only; not legal clearance.

- **MCP Tool Name**: `audit_china_supplier`
- **Remote Streamable HTTP MCP Endpoint**: `https://api.unitcostlab.com/mcp/china-supplier-audit`
- **REST Endpoint**: `POST https://api.unitcostlab.com/v1/china-supplier-audit`
- **OpenAPI 3.1 Spec**: `https://api.unitcostlab.com/openapi/china-supplier-audit.json`
- **OAuth 2.1 Discovery (RFC 9728)**: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/china-supplier-audit`
- **Category**: Trade, Tariffs & Sourcing (`Supply-Chain Due Diligence`)
- **Pricing**: $0.24 / call (24 credits) — prepaid API key or pay-per-call Base USDC via x402 (`eip155:8453`).

## Quick Connect (Claude Desktop / Cursor / Cline / Windsurf)

```json
{
  "mcpServers": {
    "unitcostlab-china-supplier-audit": {
      "url": "https://api.unitcostlab.com/mcp/china-supplier-audit",
      "headers": {
        "Authorization": "Bearer ama_live_REPLACE_ME"
      }
    }
  }
}
```

Or connect via OAuth 2.1 dynamic client registration (RFC 9728 + RFC 7591 + PKCE S256) directly from Claude Connectors / ChatGPT Apps.

## Get an API Key

- Instant prepaid keys (Starter $9 / Growth $29 / Scale $99, zero monthly fee): https://api.unitcostlab.com/docs
- Autonomous pay-per-call with Base USDC via x402 (`402 Payment Required` -> `PAYMENT-SIGNATURE`).

## Sample Request (REST)

```bash
curl -X POST https://api.unitcostlab.com/v1/china-supplier-audit \
  -H "Authorization: Bearer YOUR_UNITCOSTLAB_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"supplier_name":"东莞市华创精密模塑制造有限公司","supplier_name_en":"Dongguan Huachuang Precision Molding Manufacturing Co., Ltd.","uscc":"91441900MA51ABCD10","city_or_address":"Dongguan, Guangdong","business_scope":"塑料制品生产、注塑加工、开模、玩具及包装组装、ISO9001","product_category":"molding","claimed_certifications":["ISO 9001","BSCI"],"claimed_direct_us_exports":false,"provided_bol_count":0}'
```

## Links

- Documentation & Playground: https://api.unitcostlab.com/docs
- Tool Overview: https://api.unitcostlab.com/tools/china-supplier-audit
- Main Repository: https://github.com/unitcostlab/unitcostlab-meta-api
- Agent Skill (`SKILL.md`): https://github.com/unitcostlab/unitcostlab-meta-api/tree/main/skills/unitcostlab-china-supplier-audit
