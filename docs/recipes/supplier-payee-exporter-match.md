# R51: Supplier, Payee, Customs Exporter & Manufacturer 4-Role Match Pack

[Recipe index](./README.md) · [Supporting API reference](../tools/README.md)

> **UnitCostLab Flagship Live-Data Recipe** · `POST /v1/recipes/supplier-payee-exporter-match` · MCP `verify_supplier_payee_exporter_match` · **95 credits (`$0.95`)** · Errors (`400/401/402/409/413/429/503`) = **`$0.00`**

## Overview

Use before wiring a deposit or paying an overseas supplier invoice to verify contracting entity, wire payee, customs exporter, and factory match. Requires supplier_name and declared_payee_name (optional aliases, USCC, domain). Returns 4-role pairwise links, customs export proof, GLEIF LEI, USCC/UFLPA/OFAC holds, and bank verification checklist. $0.95/call ($0 on errors). OSINT and registry match only; never replaces bank-to-bank callback payment authorization.

- **Domain**: Global Procurement & Pre-Wire KYB Verification
- **Built For**: Importers, AP/treasury controllers, and sourcing teams verifying wire beneficiary and factory links before paying deposits
- **Latency Target**: 8–35s live customs × GLEIF LEI × 1688 × DNS/RDAP × sanctions reconciliation
- **Portal Page**: https://api.unitcostlab.com/recipes/supplier-payee-exporter-match
- **Dedicated Remote MCP**: `https://api.unitcostlab.com/mcp/recipes/supplier-payee-exporter-match`
- **Bundle Remote MCP**: `https://api.unitcostlab.com/mcp/recipes`
- **OpenAPI 3.1 Spec**: https://api.unitcostlab.com/openapi/recipes/supplier-payee-exporter-match.json

## Input Parameters

| Field | Type | Required | Description |
|---|---|---|---|
| `supplier_name` | string | yes | Contracting supplier legal name on the PO or contract (e.g. "Shenzhen Anker Innovations Co., Ltd."). |
| `declared_payee_name` | string | yes | Bank beneficiary / wire payee name on the proforma invoice to reconcile against the contracting entity. |
| `supplier_name_cn` | string | no | Optional Chinese legal name or 1688 storefront name for bilingual legal-alias and factory matching. |
| `supplier_aliases` | array | no | Optional known legal aliases or verified transliterations belonging to the same contracting legal entity. |
| `declared_manufacturer_name` | string | no | Optional claimed physical manufacturer name when different from the contracting or exporting supplier. |
| `product_keyword_cn` | string | no | Optional Chinese product keyword to cross-check 1688 factory manufacturing capability (e.g. "氮化镓充电器"). |
| `uscc` | string | no | Optional 18-character China Unified Social Credit Code (USCC) for checksum and province industrial-belt validation. |
| `website_domain` | string | no | Optional supplier corporate domain (e.g. "anker.com") for DNS/RDAP entity-domain consistency verification. |
| `alibaba_1688_url` | string | no | Optional specific 1688 listing URL to verify storefront factory credentials and MOQ. |
| `linkedin_slug` | string | no | Optional LinkedIn company slug override when different from supplier_name. |
| `country_codes` | string | no | Comma-separated ISO-3 country codes for customs directory matching (default "CHN,HKG"). |

## Data Sources & Composition

Delivery requires independent external evidence across multiple live sources. Missing required evidence without a verified fallback returns HTTP 503 at zero charge. Check source provenance, coverage and limitations before acting.

### Live Market Data Sources

- Tendata Global Trade Directory
- Tendata Customs Shipment Records
- LinkedIn Company Profiles
- 1688 Wholesale Search
- 1688 Wholesale Product Catalog

### Official, Public & Analytical Sources

- OFAC / BIS / UFLPA Sanctions Store
- GB 32100-2015 USCC Checksum Verifier
- GLEIF Global LEI Registry
- DNS / RDAP Entity-Domain Consistency

## Example Request

```bash
curl -sS -X POST https://api.unitcostlab.com/v1/recipes/supplier-payee-exporter-match \
  -H "Authorization: Bearer $UNITCOSTLAB_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  --data-raw '{"supplier_name":"Shenzhen Anker Innovations Co., Ltd.","declared_payee_name":"Shenzhen Anker Innovations Co., Ltd.","supplier_name_cn":"安克创新科技股份有限公司","product_keyword_cn":"氮化镓充电器","uscc":"914403005879045692","website_domain":"anker.com"}'
```

## Example Input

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

## Sanitized Sample Output (Illustrative · `$0.00`)

> Illustrative sanitized response schema example (also readable free via MCP resource `unitcostlab://recipes/supplier-payee-exporter-match/sample`). Run a live call for real-time market values.

```json
{
  "verdict": "FOUR_ROLE_VERIFIED",
  "supplier_name": "Shenzhen Anker Innovations Co., Ltd.",
  "summary": "Illustrative sanitized R51 (Supplier 4-Role Payee Match) sample report. Call /v1/recipes/supplier-payee-exporter-match for live data.",
  "not_payment_authorization": true,
  "role_reconciliation": {
    "contracting_entity": "sample_contracting_entity",
    "declared_payee": "sample_declared_payee",
    "declared_manufacturer": "sample_declared_manufacturer",
    "contracting_to_payee": "MATCHED",
    "contracting_to_exporter": "MATCHED",
    "exporter_to_manufacturer": "MATCHED",
    "contracting_to_domain": "MATCHED",
    "broken_links": [
      "sample_broken_links_0"
    ],
    "conflict_veto": false
  },
  "registry_and_customs": {
    "customs_entity_matches": 12,
    "verified_export_rows_12m": 12,
    "raw_export_rows_12m": 12,
    "export_rows_linked_to_entity": false,
    "gleif_lei_matched": false,
    "gleif_lei_code": "sample_gleif_lei_code",
    "uscc_valid_checksum": false,
    "uscc_province_belt": "sample_uscc_province_belt",
    "entity_type_signal": "factory_indicator",
    "linkedin_matched": false,
    "linkedin_employees": 12,
    "domain_consistency_verdict": "example.com"
  },
  "manufacturer_evidence": {
    "manufacturer_independently_verified": false,
    "offers_1688_found": 12,
    "median_1688_price_cny": 49.99,
    "product_capability_verified": false,
    "product_capability_mismatch": false
  },
  "compliance_screening": {
    "sanctions_hit": false,
    "matched_lists": [
      "sample_matched_lists_0"
    ],
    "uflpa_region_flag": false,
    "screened_role_names_count": 12
  },
  "required_verification_documents": [
    "sample_required_verification_do"
  ],
  "risk_flags": [
    "Illustrative sanitized sample output. Execute a live call for real-time market values."
  ],
  "limitations": [
    "Illustrative sanitized sample output. Execute a live call for real-time market values."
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
      "source": "OFAC / BIS / UFLPA Sanctions Store",
      "kind": "official_live",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    }
  ],
  "meta": {
    "recipe_id": "R51",
    "schema_version": "1.0",
    "generated_at": "2026-12-20T12:00:00.000Z",
    "latency_ms": 2180,
    "cache_hits": 0,
    "sources_succeeded": 4,
    "sources_total": 4,
    "distinct_providers_succeeded": 2,
    "evidence_grade": "MULTI_SOURCE_FULL",
    "report_id": "R51-sample-001"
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
    "name": "verify_supplier_payee_exporter_match",
    "arguments": {
      "supplier_name": "Shenzhen Anker Innovations Co., Ltd.",
      "declared_payee_name": "Shenzhen Anker Innovations Co., Ltd.",
      "supplier_name_cn": "安克创新科技股份有限公司",
      "product_keyword_cn": "氮化镓充电器",
      "uscc": "914403005879045692",
      "website_domain": "anker.com"
    }
  }
}
```

## Billing & Fail-Closed Contract

- Valid HTTP 200 results debit **95 credits** (`$0.95` list) or settle via x402 Base Mainnet USDC.
- Multi-source verification fails closed with cached/live provenance stamps on every delivered report.
- Validation failures (`400`), auth failures (`401`/`402`), duplicate `Idempotency-Key` (`409`), rate limits (`429`), and unconfigured/unavailable upstream feeds (`503`) always charge **`$0.00`**.
