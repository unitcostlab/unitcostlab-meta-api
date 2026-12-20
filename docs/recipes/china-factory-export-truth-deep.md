# R38: Deep China Factory Customs, 1688 & Sanctions Penetration Pack

[Recipe index](./README.md) · [Supporting API reference](../tools/README.md)

> **UnitCostLab Flagship Live-Data Recipe** · `POST /v1/recipes/china-factory-export-truth-deep` · MCP `audit_china_factory_export_truth_deep` · **85 credits (`$0.85`)** · Upstream Cost Cap `$0.1800` · Errors (`400/401/402/409/413/429/503`) = **`$0.00`**

## Overview

Use before wiring large deposits to a China factory to verify customs exports, middleman risk, 1688 pricing and UFLPA/OFAC sanctions. Requires supplier_name and product_keyword_cn (optional uscc, alibaba_1688_url). Fuses Tendata exports, 1688 wholesale medians, LinkedIn staff, USCC checksum and UFLPA/OFAC lists into a factory verdict. $0.85/call ($0 on errors). Not for general Western B2B due diligence or US retail MAP violation audits.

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
| `product_keyword_cn` | string | yes | Chinese product keyword to cross-check real 1688 factory wholesale listings (e.g. "氮化镓充电器"). |
| `uscc` | string | no | Optional 18-character China Unified Social Credit Code (USCC) for checksum & province industrial-belt validation. |
| `alibaba_1688_url` | string | no | Optional specific 1688 offer URL to inspect exact tier pricing and MOQ. |
| `linkedin_slug` | string | no | Optional LinkedIn company slug override if different from supplier_name. |
| `declared_payee_name` | string | no | Optional bank beneficiary / payee name on the proforma invoice to detect offshore or unrelated-payee wire risk. |
| `declared_manufacturer_name` | string | no | Optional claimed producing factory name when different from the exporting supplier. |

## Monid Ingredients

Delivery requires two independent external sources. Missing required evidence without a verified fallback returns HTTP 503 at zero charge. Check source receipts, coverage and decision limits before acting.

| Ingredient ID | Provider Endpoint | Role | Unit USD | Locked Route | Purpose |
|---|---|---|---:|---|---|
| `tendata_company_list` | `tendata:/v2/company/list` | Required | `$0` | `default` | Tendata zero-cost importer/exporter directory match |
| `tendata_row_count` | `tendata:/v2/trade/row-count` | Required | `$0` | `default` | Tendata zero-cost customs bill-of-lading activity count probe |
| `alibaba1688_search` | `everyinfra:/alibaba1688/search` | Required | `$0.002778` | `default` | 1688 wholesale offers search capped to 1 block (20 rows) for factory price bands and MOQs |
| `linkedin_company` | `litescrape:/linkedin/company` | Required | `$0.00015` | `default` | LinkedIn company profile, employee headcount, HQ & website consistency |
| `alibaba1688_detail` | `everyinfra:/alibaba1688/product_detail` | Optional | `$0.002444` | `default` | 1688 supplier product tier pricing, MOQ & specs by product URL |

## Free Official Feeds & Local Engines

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
- Upstream Monid spend is hard-capped at **`$0.1800`** per request (<= 25% of list price) with server-locked routes and TTL caching.
- Validation failures (`400`), auth failures (`401`/`402`), duplicate `Idempotency-Key` (`409`), rate limits (`429`), and unconfigured/unavailable upstream feeds (`503`) always charge **`$0.00`**.
