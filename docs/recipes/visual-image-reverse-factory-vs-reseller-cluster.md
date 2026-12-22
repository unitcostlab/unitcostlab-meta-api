# R87: Visual Reverse-Search Same-Photo Reseller Collapse & True Mold-Owner Finder

[Recipe index](./README.md) · [Supporting API reference](../tools/README.md)

> **UnitCostLab Flagship Live-Data Recipe** · `POST /v1/recipes/visual-image-reverse-factory-vs-reseller-cluster` · MCP `trace_visual_1688_true_origin_factory` · **45 credits (`$0.45`)** · Errors (`400/401/402/409/413/429/503`) = **`$0.00`**

## Overview

Use when sourcing a product from a photo to strip cloned 1688 trading resellers and isolate true industrial-belt origin factories. Requires product_image_url and product_keyword_cn. Returns cloned-reseller collapse stats, ranked factories vs stripped brokers, markup spread, and private-mold veto. $0.45/call ($0 on errors). Visual sourcing & factory separation only; no factory visits or purchase orders.

- **Domain**: Visual Product Sourcing, 1688 Clone-Reseller Stripping & Origin Factory Isolation
- **Built For**: Cross-border sellers, sourcing agents, and product buyers stripping cloned dropshipping traders from product photos to find true Chinese industrial-belt mold factories
- **Latency Target**: 6–25s live reverse visual search × 1688 wholesale cluster × customs exporter cross-check
- **Portal Page**: https://api.unitcostlab.com/recipes/visual-image-reverse-factory-vs-reseller-cluster
- **Dedicated Remote MCP**: `https://api.unitcostlab.com/mcp/recipes/visual-image-reverse-factory-vs-reseller-cluster`
- **Bundle Remote MCP**: `https://api.unitcostlab.com/mcp/recipes`
- **OpenAPI 3.1 Spec**: https://api.unitcostlab.com/openapi/recipes/visual-image-reverse-factory-vs-reseller-cluster.json

## Input Parameters

| Field | Type | Required | Description |
|---|---|---|---|
| `product_image_url` | string | yes | Public HTTPS product image URL used for reverse visual matching across retail and wholesale sources. |
| `product_keyword_cn` | string | yes | Chinese wholesale search keyword for the product (e.g. "双层旋转亚克力谷美展示架"). |
| `target_retail_price_usd` | number | no | Optional retail benchmark price in USD to compute factory-vs-reseller margin spread. |
| `max_candidate_offers` | integer | no | Maximum 1688 supplier offers to classify and rank (default 15). |

## Data Sources & Composition

Delivery requires independent external evidence across multiple live sources. Missing required evidence without a verified fallback returns HTTP 503 at zero charge. Check source provenance, coverage and limitations before acting.

### Live Market Data Sources

- 1688 Wholesale Search
- Google Lens Visual Reverse Search
- Visual Retail Product Catalog Index
- 1688 Wholesale Product Catalog
- Tendata Global Trade Directory

### Official, Public & Analytical Sources


## Example Request

```bash
curl -sS -X POST https://api.unitcostlab.com/v1/recipes/visual-image-reverse-factory-vs-reseller-cluster \
  -H "Authorization: Bearer $UNITCOSTLAB_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  --data-raw '{"product_image_url":"https://m.media-amazon.com/images/I/71example.jpg","product_keyword_cn":"双层旋转亚克力谷美展示架","target_retail_price_usd":29.99,"max_candidate_offers":15}'
```

## Example Input

```json
{
  "product_image_url": "https://m.media-amazon.com/images/I/71example.jpg",
  "product_keyword_cn": "双层旋转亚克力谷美展示架",
  "target_retail_price_usd": 29.99,
  "max_candidate_offers": 15
}
```

## Sanitized Sample Output (Illustrative · `$0.00`)

> Illustrative sanitized response schema example (also readable free via MCP resource `unitcostlab://recipes/visual-image-reverse-factory-vs-reseller-cluster/sample`). Run a live call for real-time market values.

```json
{
  "product_keyword_cn": "双层旋转亚克力谷美展示架",
  "verdict": "ORIGIN_FACTORY_CANDIDATES_IDENTIFIED",
  "hard_veto_triggered": false,
  "hard_veto_code": "PUBLIC_MOLD_BROKER_ONLY_HOLD",
  "cluster_collapse_summary": {
    "visual_retail_matches_found": 12,
    "visual_product_alignment": "ALIGNED",
    "visual_retail_median_usd": 49.99,
    "wholesale_offers_scanned": 12,
    "reseller_clone_shops_stripped": 12,
    "origin_factory_candidates_count": 12,
    "customs_entity_verified": false,
    "supplier_location_hill_d1": 15,
    "factory_floor_price_cny": 49.99,
    "reseller_median_price_cny": 49.99,
    "reseller_markup_over_factory_pct": 24.5
  },
  "top_factory_candidates": [
    {
      "supplier_name": "sample_supplier_name",
      "location": "sample_location",
      "industrial_belt_matched": "sample_industrial_belt_matched",
      "entity_classification": "LIKELY_ORIGIN_FACTORY",
      "factory_confidence_score": 15,
      "unit_price_cny": 49.99,
      "moq": 12,
      "custom_tier_moq_signal": false,
      "export_customs_match_found": false,
      "offer_url": "https://example.com/public-evidence",
      "reasoning": "sample_reasoning"
    }
  ],
  "stripped_reseller_sample": [
    {
      "supplier_name": "sample_supplier_name",
      "location": "sample_location",
      "industrial_belt_matched": "sample_industrial_belt_matched",
      "entity_classification": "LIKELY_ORIGIN_FACTORY",
      "factory_confidence_score": 15,
      "unit_price_cny": 49.99,
      "moq": 12,
      "custom_tier_moq_signal": false,
      "export_customs_match_found": false,
      "offer_url": "https://example.com/public-evidence",
      "reasoning": "sample_reasoning"
    }
  ],
  "mandatory_private_mold_questions": [
    "sample_mandatory_private_mold_q"
  ],
  "verdict_rationale": "sample_verdict_rationale",
  "sources": [
    {
      "source": "1688 Wholesale Search",
      "kind": "live_market_data",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    },
    {
      "source": "Google Lens Visual Reverse Search",
      "kind": "live_market_data",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    }
  ],
  "meta": {
    "recipe_id": "R87",
    "schema_version": "1.0",
    "generated_at": "2026-12-20T12:00:00.000Z",
    "latency_ms": 2180,
    "cache_hits": 0,
    "sources_succeeded": 4,
    "sources_total": 4,
    "distinct_providers_succeeded": 2,
    "evidence_grade": "MULTI_SOURCE_FULL",
    "report_id": "R87-sample-001"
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
    "name": "trace_visual_1688_true_origin_factory",
    "arguments": {
      "product_image_url": "https://m.media-amazon.com/images/I/71example.jpg",
      "product_keyword_cn": "双层旋转亚克力谷美展示架",
      "target_retail_price_usd": 29.99,
      "max_candidate_offers": 15
    }
  }
}
```

## Billing & Fail-Closed Contract

- Valid HTTP 200 results debit **45 credits** (`$0.45` list) or settle via x402 Base Mainnet USDC.
- Multi-source verification fails closed with cached/live provenance stamps on every delivered report.
- Validation failures (`400`), auth failures (`401`/`402`), duplicate `Idempotency-Key` (`409`), rate limits (`429`), and unconfigured/unavailable upstream feeds (`503`) always charge **`$0.00`**.
