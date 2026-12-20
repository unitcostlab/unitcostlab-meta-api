# UnitCostLab — China & HK Supplier Due Diligence, USCC, UFLPA & OFAC Screener (Remote MCP Server)

Use before wiring a China/HK supplier deposit (中国验厂) to check USCC, wire beneficiary red flags, business scope and DHS UFLPA/OFAC SDN/BIS sanctions. Supply supplier_name (plus optional USCC, exporter/beneficiary names, or business_scope). Returns risk verdict, sanctions/50%-rule hits, factory-vs-trader check, and evidence gaps. $0.24/call ($0 on errors). Screening only; not legal clearance or on-site audit.

Verify China/HK GB 32100 USCC, DHS UFLPA, OFAC SDN, BIS Entity List & proxy exports ($0.24/call).

- **MCP Tool Name**: `audit_china_supplier`
- **Remote Streamable HTTP MCP Endpoint**: `https://api.unitcostlab.com/mcp/china-supplier-audit`
- **REST Endpoint**: `POST https://api.unitcostlab.com/v1/china-supplier-audit`
- **OpenAPI 3.1 Spec**: `https://api.unitcostlab.com/openapi/china-supplier-audit.json`
- **OAuth 2.1 Discovery (RFC 9728)**: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/china-supplier-audit`
- **Category**: Trade, Tariffs & Sourcing (`Supply-Chain Due Diligence`)
- **Pricing**: $0.24 / call (24 credits) — prepaid API key or pay-per-call Base USDC via x402 (`eip155:8453`); strictly `$0.00` on `400/401/402/409/413/429/503` errors.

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

## Input Parameters

- `supplier_name` *(required)* — Primary Chinese or English legal name of the supplier/seller being audited.
- `payment_documents` — Compare mainland corporate deposits locally. Redacted English/Chinese fields, one-record CSV/TSV or a single table. Use YYYY-MM-DD, USD/EUR/CNY/HKD and opaque beneficiary refs only. No account numbers, people or contact details.
- `supplier_name_en` — Optional English trade or legal name of the supplier for sanctions matching.
- `beneficiary_name` — Corporate payee only. No bank numbers.
- `exporter_name` — Named exporter of record if different from the seller (screens R13 proxy-export gaps).
- `manufacturer_name` — Actual manufacturing factory name if different from the trading company.
- `beneficiary_uscc` — 18-digit China Unified Social Credit Code (GB 32100) of the payment beneficiary.
- `exporter_uscc` — 18-digit China USCC of the exporter of record.
- `manufacturer_uscc` — 18-digit China USCC of the manufacturing factory.
- `verify_registration` — Send only the seller USCC to GLEIF. Compare current LEI legal names. Limited coverage, not GSXT.
- `owners` — Direct corporate owners of the supplier, one row per owner. No individuals or indirect shares. Local screening only.
- `include_trade_signals` — Opt in to send only the supplier name to Tendata customs records for candidate and prior-year import-line counts. Requires configured gateway.
- `uscc` — 18-character China Unified Social Credit Code (GB 32100-2015).
- `city_or_address` — Registered city, province, or factory address (screens high-risk regions).
- `business_scope` — Registered Chinese/English business scope text to distinguish factory vs trading company.
- `product_category` — Product category being sourced (flags high-scrutiny UFLPA/export-control sectors).
- `claimed_certifications` — List of certifications claimed by the supplier (e.g., ISO 9001, BSCI, UL).
- `claimed_direct_us_exports` — Set true if the supplier claims direct US export history under its own license.
- `provided_bol_count` — Caller assertion only. Never verifies direct exporting.

## Get an API Key

- Instant prepaid keys (Starter $10 / Growth $49 / Scale $199, zero monthly fee): https://api.unitcostlab.com/pricing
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
- Standalone Doc Page: https://github.com/unitcostlab/unitcostlab-meta-api/blob/main/docs/tools/china-supplier-audit.md
- Main Repository: https://github.com/unitcostlab/unitcostlab-meta-api
- Agent Skill (`SKILL.md`): https://github.com/unitcostlab/unitcostlab-meta-api/tree/main/skills/unitcostlab-china-supplier-audit
