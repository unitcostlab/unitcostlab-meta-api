# R52: Cross-Border Matched SKU Max-FOB Bid Ceiling & Freight Breakeven Pack

[Recipe index](./README.md) · [Supporting API reference](../tools/README.md)

> **UnitCostLab Flagship Live-Data Recipe** · `POST /v1/recipes/cross-border-sku-bid-ceiling` · MCP `calculate_cross_border_sku_bid_ceiling` · **60 credits (`$0.60`)** · Errors (`400/401/402/409/413/429/503`) = **`$0.00`**

## Overview

Use before quoting a factory PO or negotiating unit FOB to solve pack-normalized retail ceilings, US tariffs, max FOB bid, and freight cliffs. Requires asin_or_url (optional verified freight, FOB quote, HTS code, quantity). Returns pack-normalized in-stock Amazon/Walmart/Shopping medians, exact max FOB per unit/order, and freight breakeven. $0.60/call ($0 on errors). Separates verified quotes from previews; unconfirmed freight never yields order_ready=true.

- **Domain**: Cross-Border E-Commerce Sourcing & Procurement Negotiation
- **Built For**: Cross-border buyers, Amazon/Walmart sellers, and sourcing agents negotiating supplier FOB bids and freight caps
- **Latency Target**: 6–36s live multi-channel retail × 1688 × FBA × USITC tariff reverse-solver
- **Portal Page**: https://api.unitcostlab.com/recipes/cross-border-sku-bid-ceiling
- **Dedicated Remote MCP**: `https://api.unitcostlab.com/mcp/recipes/cross-border-sku-bid-ceiling`
- **Bundle Remote MCP**: `https://api.unitcostlab.com/mcp/recipes`
- **OpenAPI 3.1 Spec**: https://api.unitcostlab.com/openapi/recipes/cross-border-sku-bid-ceiling.json

## Input Parameters

| Field | Type | Required | Description |
|---|---|---|---|
| `asin_or_url` | string | yes | 10-character Amazon ASIN (e.g. "B0F3PQHWTZ") or official Amazon product URL. |
| `amazon_domain` | string | no | Amazon marketplace domain (default "amazon.com"). |
| `origin_country` | string | no | 2-letter ISO country of origin for tariff calculation (default "CN"). |
| `hts_code` | string | no | Optional 10-digit US HTS code to lock exact USITC tariff stack. |
| `product_keyword_cn` | string | no | Optional Chinese keyword to pull live 1688 wholesale factory price benchmarks. |
| `alibaba_1688_url` | string | no | Optional specific 1688 listing URL for exact supplier quote comparison. |
| `quantity` | integer | no | Order quantity in comparable sellable units (default 500). |
| `target_margin_pct` | number | no | Target net profit margin percentage on retail price (default 25). |
| `referral_fee_pct` | number | no | Marketplace referral fee percentage (default 15; set 0 for direct/custom fee basis). |
| `acos_pct` | number | no | Target advertising cost of sales (ACoS) percentage (default 10). |
| `returns_allowance_pct` | number | no | Returns and defect allowance percentage (default 3). |
| `verified_freight_per_unit_usd` | number | no | Confirmed freight-forwarder cost per comparable unit in USD; omit for assumption-based scenario preview. |
| `verified_fulfillment_per_unit_usd` | number | no | Optional confirmed fulfillment/FBA fee override per comparable unit in USD. |
| `verified_supplier_fob_usd` | number | no | Optional confirmed supplier FOB quote per comparable unit in USD. |
| `verified_duty_rate_pct` | number | no | Optional verified ad-valorem duty rate override (%) for deterministic bid calculation. |
| `other_variable_per_unit_usd` | number | no | Optional other fixed per-unit variable costs (packaging, inspection, prep) in USD (default 0). |
| `pack_units` | integer | no | Optional explicit pack size override when normalizing multi-pack listings to comparable unit prices. |
| `usd_cny_rate` | number | no | Optional explicit USD/CNY FX rate override. |

## Data Sources & Composition

Delivery requires independent external evidence across multiple live sources. Missing required evidence without a verified fallback returns HTTP 503 at zero charge. Check source provenance, coverage and limitations before acting.

### Live Market Data Sources

- Amazon Product Catalog
- Amazon Marketplace Offers
- Walmart Marketplace Catalog
- Google Shopping Listings
- 1688 Wholesale Search
- 1688 Wholesale Product Catalog

### Official, Public & Analytical Sources

- USITC HTSUS 2026 + Ch.99
- 2026 FBA Fee-Cliff Engine
- CPSC SaferProducts Live Recall Feed
- ECB Frankfurter Live USD/CNY FX

## Example Request

```bash
curl -sS -X POST https://api.unitcostlab.com/v1/recipes/cross-border-sku-bid-ceiling \
  -H "Authorization: Bearer $UNITCOSTLAB_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  --data-raw '{"asin_or_url":"B0F3PQHWTZ","amazon_domain":"amazon.com","origin_country":"CN","quantity":500,"target_margin_pct":25}'
```

## Example Input

```json
{
  "asin_or_url": "B0F3PQHWTZ",
  "amazon_domain": "amazon.com",
  "origin_country": "CN",
  "quantity": 500,
  "target_margin_pct": 25
}
```

## Sanitized Sample Output (Illustrative · `$0.00`)

> Illustrative sanitized response schema example (also readable free via MCP resource `unitcostlab://recipes/cross-border-sku-bid-ceiling/sample`). Run a live call for real-time market values.

```json
{
  "verdict": "VIABLE_BID_CEILING",
  "asin": "sample_asin",
  "product_title": "sample_product_title",
  "summary": "Illustrative sanitized R52 (Cross-Border SKU Bid Ceiling) sample report. Call /v1/recipes/cross-border-sku-bid-ceiling for live data.",
  "quote_basis": "VERIFIED_QUOTES",
  "order_ready": false,
  "comparable_unit_benchmark": {
    "detected_pack_units": 12,
    "amazon_retail_pack_usd": 49.99,
    "amazon_unit_price_usd": 49.99,
    "in_stock_benchmark_unit_usd": 49.99,
    "channels_matched": 12,
    "walmart_matched_unit_usd": 49.99,
    "google_shopping_matched_unit_usd": 49.99,
    "excluded_out_of_stock_count": 12,
    "excluded_mismatch_noise_count": 12
  },
  "bid_ceiling_math": {
    "effective_duty_pct": 24.5,
    "hts_code_used": "sample_hts_code_used",
    "fulfillment_per_unit_usd": 49.99,
    "freight_per_unit_usd": 49.99,
    "non_fob_unit_cost_usd": 49.99,
    "max_unit_fob_usd": 49.99,
    "max_order_fob_usd": 49.99,
    "reference_supplier_fob_usd": 49.99,
    "fob_headroom_per_unit_usd": 49.99,
    "projected_net_margin_pct": 24.5
  },
  "freight_cliff_and_scenarios": {
    "freight_breakeven_per_unit_usd": 49.99,
    "freight_target_margin_cliff_usd": 49.99,
    "scenarios": [
      {
        "scenario": "sample_scenario",
        "freight_per_unit_usd": 49.99,
        "max_unit_fob_usd": 49.99,
        "max_order_fob_usd": 49.99
      }
    ]
  },
  "compliance_snapshot": {
    "cpsc_recall_hits": 12,
    "listing_violations": [
      "sample_listing_violations_0"
    ]
  },
  "assumptions_used": [
    "sample_assumptions_used_0"
  ],
  "limitations": [
    "Illustrative sanitized sample output. Execute a live call for real-time market values."
  ],
  "sources": [
    {
      "source": "Amazon Product Catalog",
      "kind": "live_market_data",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    },
    {
      "source": "Amazon Marketplace Offers",
      "kind": "live_market_data",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    },
    {
      "source": "USITC HTSUS 2026 + Ch.99",
      "kind": "official_live",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    }
  ],
  "meta": {
    "recipe_id": "R52",
    "schema_version": "1.0",
    "generated_at": "2026-12-20T12:00:00.000Z",
    "latency_ms": 2180,
    "cache_hits": 0,
    "sources_succeeded": 4,
    "sources_total": 4,
    "distinct_providers_succeeded": 2,
    "evidence_grade": "MULTI_SOURCE_FULL",
    "report_id": "R52-sample-001"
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
    "name": "calculate_cross_border_sku_bid_ceiling",
    "arguments": {
      "asin_or_url": "B0F3PQHWTZ",
      "amazon_domain": "amazon.com",
      "origin_country": "CN",
      "quantity": 500,
      "target_margin_pct": 25
    }
  }
}
```

## Billing & Fail-Closed Contract

- Valid HTTP 200 results debit **60 credits** (`$0.60` list) or settle via x402 Base Mainnet USDC.
- Multi-source verification fails closed with cached/live provenance stamps on every delivered report.
- Validation failures (`400`), auth failures (`401`/`402`), duplicate `Idempotency-Key` (`409`), rate limits (`429`), and unconfigured/unavailable upstream feeds (`503`) always charge **`$0.00`**.
