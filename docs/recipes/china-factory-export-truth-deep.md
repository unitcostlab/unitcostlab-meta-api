# R38: Deep China Factory Customs, 1688 & Sanctions Penetration Pack

[Recipe index](./README.md) · [Supporting API reference](../tools/README.md)

> **UnitCostLab Flagship Live-Data Recipe** · `POST /v1/recipes/china-factory-export-truth-deep` · MCP `audit_china_factory_export_truth_deep` · **85 credits (`$0.85`)** · Errors (`400/401/402/409/413/429/503`) = **`$0.00`**

## Overview

Use before wiring deposits to a China factory (中国验厂/1688海关) to verify customs exports, 1688 pricing and UFLPA/OFAC. Requires supplier_name and product_keyword_cn (optional uscc, alibaba_1688_url). Fuses Tendata exports, 1688 wholesale medians, LinkedIn staff, USCC checksum and UFLPA/OFAC lists into a factory verdict. $0.85/call ($0 on errors). Not for general Western B2B due diligence or US retail MAP violation audits.

- **Domain**: Global Sourcing & Supply-Chain KYB
- **Built For**: Global procurement directors, compliance teams, and importers wiring >$25k POs
- **Latency Target**: 8–28s live customs × 1688 × LinkedIn × UFLPA pack
- **Portal Page**: https://api.unitcostlab.com/recipes/china-factory-export-truth-deep
- **Dedicated Remote MCP**: `https://api.unitcostlab.com/mcp/recipes/china-factory-export-truth-deep`
- **Bundle Remote MCP**: `https://api.unitcostlab.com/mcp/recipes`
- **OpenAPI 3.1 Spec**: https://api.unitcostlab.com/openapi/recipes/china-factory-export-truth-deep.json

## Input Parameters

| Field | Type | Required | Description |
|---|---|---|---|
| `supplier_name` | string | yes | English or Chinese legal name of the China supplier/factory (e.g. "Shenzhen Anker Innovations Co., Ltd."). |
| `supplier_name_cn` | string | no | Optional Mandarin 1688 storefront entity name (e.g. "安克创新科技股份有限公司") for bilingual 1688 catalog matching. |
| `product_keyword_cn` | string | yes | Chinese product keyword to cross-check real 1688 factory wholesale listings (e.g. "氮化镓充电器"). |
| `uscc` | string | no | Optional 18-character China Unified Social Credit Code (USCC) for checksum & province industrial-belt validation. |
| `alibaba_1688_url` | string | no | Optional specific 1688 offer URL to inspect exact tier pricing and MOQ. |
| `linkedin_slug` | string | no | Optional LinkedIn company slug override if different from supplier_name. |
| `declared_payee_name` | string | no | Optional bank beneficiary / payee name on the proforma invoice to detect offshore or unrelated-payee wire risk. |
| `declared_manufacturer_name` | string | no | Optional claimed producing factory name when different from the exporting supplier. |

## Data Sources & Composition

Delivery requires independent external evidence across multiple live sources. Missing required evidence without a verified fallback returns HTTP 503 at zero charge. Check source provenance, coverage and limitations before acting.

### Live Market Data Sources

- Tendata Global Trade Directory
- Tendata Customs Shipment Records
- 1688 Wholesale Search
- LinkedIn Company Profiles
- 1688 Wholesale Product Catalog

### Official, Public & Analytical Sources

- DHS UFLPA/OFAC/BIS CSL Sanctions Store
- GB 32100-2015 USCC Checksum & Industrial-Belt Verifier

## Example Request

```bash
curl -sS -X POST https://api.unitcostlab.com/v1/recipes/china-factory-export-truth-deep \
  -H "Authorization: Bearer $UNITCOSTLAB_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  --data-raw '{"supplier_name":"Shenzhen Anker Innovations Co., Ltd.","product_keyword_cn":"氮化镓充电器","uscc":"914403005879045692"}'
```

## Example Input

```json
{
  "supplier_name": "Shenzhen Anker Innovations Co., Ltd.",
  "product_keyword_cn": "氮化镓充电器",
  "uscc": "914403005879045692"
}
```

## Sanitized Sample Output (Illustrative · `$0.00`)

> Illustrative sanitized response schema example (also readable free via MCP resource `unitcostlab://recipes/china-factory-export-truth-deep/sample`). Run a live call for real-time market values.

```json
{
  "verdict": "VERIFIED_EXPORT_FACTORY",
  "supplier_name": "Shenzhen Sample Electronics Manufacturing Co., Ltd.",
  "summary": "Sanitized illustrative sample: Valid Guangdong USCC checksum, 182 live customs bills in 12 months, direct 1688 factory footprint (¥34.50 median, MOQ 100) and zero UFLPA/OFAC hits.",
  "customs_and_identity": {
    "tendata_entity_matches": 3,
    "customs_export_rows_12m": 182,
    "uscc_valid_checksum": true,
    "uscc_province_belt": "Guangdong (44) — Pearl River Delta electronics belt",
    "entity_type_signal": "factory_indicator",
    "linkedin_employees": 420
  },
  "factory_1688_footprint": {
    "offers_1688_found": 14,
    "median_1688_price_cny": 34.5,
    "detail_moq": 100
  },
  "compliance_screening": {
    "sanctions_hit": false,
    "matched_lists": [],
    "uflpa_region_flag": false
  },
  "counterparty_roles": {
    "contracting_entity": "Shenzhen Sample Electronics Manufacturing Co., Ltd.",
    "declared_payee": "Shenzhen Sample Electronics Manufacturing Co., Ltd.",
    "payee_matches_supplier": true,
    "exporter_entity_matched": true,
    "declared_manufacturer": "Shenzhen Sample Electronics Manufacturing Co., Ltd.",
    "unresolved_links": [],
    "conflict_veto": false
  },
  "risk_flags": [],
  "limitations": [
    "Illustrative sanitized sample output. Run a live call before wiring supplier deposits."
  ],
  "sources": [
    {
      "source": "Tendata Global Trade Directory",
      "kind": "live_market_data",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    },
    {
      "source": "Tendata Customs Shipment Records",
      "kind": "live_market_data",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    },
    {
      "source": "1688 Wholesale Search",
      "kind": "live_market_data",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    },
    {
      "source": "DHS UFLPA/OFAC/BIS CSL Sanctions Store",
      "kind": "official_live",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    }
  ],
  "meta": {
    "recipe_id": "R38",
    "schema_version": "1.0",
    "generated_at": "2026-12-20T12:00:00.000Z",
    "latency_ms": 2180,
    "cache_hits": 0,
    "sources_succeeded": 4,
    "sources_total": 4,
    "distinct_providers_succeeded": 3,
    "evidence_grade": "MULTI_SOURCE_FULL",
    "report_id": "R38-sample-001"
  }
}
```

## Remote MCP Invocation

```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "method": "tools/call",
  "params": {
    "name": "audit_china_factory_export_truth_deep",
    "arguments": {
      "supplier_name": "Shenzhen Anker Innovations Co., Ltd.",
      "product_keyword_cn": "氮化镓充电器",
      "uscc": "914403005879045692"
    }
  }
}
```

## Billing & Fail-Closed Contract

- Valid HTTP 200 results debit **85 credits** (`$0.85` list) or settle via x402 Base Mainnet USDC.
- Multi-source verification fails closed with cached/live provenance stamps on every delivered report.
- Validation failures (`400`), auth failures (`401`/`402`), duplicate `Idempotency-Key` (`409`), rate limits (`429`), and unconfigured/unavailable upstream feeds (`503`) always charge **`$0.00`**.
