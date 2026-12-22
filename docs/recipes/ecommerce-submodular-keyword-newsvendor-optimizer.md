# R72: Amazon Submodular PPC Keyword Portfolio & Newsvendor Replenishment Optimizer

[Recipe index](./README.md) · [Supporting API reference](../tools/README.md)

> **UnitCostLab Flagship Live-Data Recipe** · `POST /v1/recipes/ecommerce-submodular-keyword-newsvendor-optimizer` · MCP `optimize_amazon_keywords_and_inventory` · **55 credits (`$0.55`)** · Errors (`400/401/402/409/413/429/503`) = **`$0.00`**

## Overview

Use when deduplicating overlapping Amazon PPC keywords under an ad budget and solving Newsvendor critical-fractile Q* restock quantity. Requires asin and unit_landed_cost_usd (optional ppc_budget_usd, demand_cv_pct). Returns live BuyBox net margin, Newsvendor optimal order Q* (0 if unprofitable), and submodular deduplicated PPC keywords. $0.55/call ($0 on errors). PPC keyword deduplication and Newsvendor Q* math only; not live ad bidding.

- **Domain**: E-Commerce Unit Economics, PPC Deduplication & Replenishment Math
- **Built For**: Amazon FBA operators, marketplace brands, and e-commerce inventory planners eliminating PPC overlap and stockout/overstock losses
- **Latency Target**: 6–26s live Amazon product/offers × competitor ASINs × keyword intersections × bulk search volume
- **Portal Page**: https://api.unitcostlab.com/recipes/ecommerce-submodular-keyword-newsvendor-optimizer
- **Dedicated Remote MCP**: `https://api.unitcostlab.com/mcp/recipes/ecommerce-submodular-keyword-newsvendor-optimizer`
- **Bundle Remote MCP**: `https://api.unitcostlab.com/mcp/recipes`
- **OpenAPI 3.1 Spec**: https://api.unitcostlab.com/openapi/recipes/ecommerce-submodular-keyword-newsvendor-optimizer.json

## Input Parameters

| Field | Type | Required | Description |
|---|---|---|---|
| `asin` | string | yes | 10-character Amazon ASIN to optimize PPC keywords and Newsvendor Q* replenishment (e.g. "B08N5WRWNW"). |
| `unit_landed_cost_usd` | number | yes | Caller-supplied all-in landed cost per unit in USD. |
| `ppc_budget_usd` | number | no | Monthly Amazon PPC keyword budget in USD for submodular non-overlapping keyword selection (default 3000). |
| `forecast_monthly_demand_units` | number | no | Expected mean unit demand over one replenishment cycle (default 400). |
| `demand_cv_pct` | number | no | Demand volatility coefficient of variation (sigma / mean in percent, default 35%). |
| `referral_fee_pct` | number | no | Amazon category referral fee percentage (default 15%). |
| `fba_fee_override_usd` | number | no | Optional exact FBA fulfillment fee per unit in USD (defaults to weight-calibrated 2026 standard-tier estimate). |
| `salvage_recovery_pct` | number | no | Expected liquidation salvage recovery as % of landed cost for unsold units (negative means disposal cost; default 25%). |
| `competitor_asins` | array | no | Optional 1-3 competitor ASINs to intersect keywords against (auto-discovered if omitted). |

## Data Sources & Composition

Delivery requires independent external evidence across multiple live sources. Missing required evidence without a verified fallback returns HTTP 503 at zero charge. Check source provenance, coverage and limitations before acting.

### Live Market Data Sources

- Amazon Product Catalog
- Amazon Competing ASIN Overlap Matrix
- Amazon Marketplace Offers
- Amazon Cross-ASIN Keyword Intersections
- Amazon Keyword Monthly Search Volume
- Amazon Search Results

### Official, Public & Analytical Sources

- Deterministic Submodular Budgeted Coverage Greedy (S18) & Newsvendor Critical Fractile (E08) kernels
- 2026 Amazon US FBA Weight-Tier Fee Estimator

## Example Request

```bash
curl -sS -X POST https://api.unitcostlab.com/v1/recipes/ecommerce-submodular-keyword-newsvendor-optimizer \
  -H "Authorization: Bearer $UNITCOSTLAB_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  --data-raw '{"asin":"B00006JSUA","unit_landed_cost_usd":7.5,"ppc_budget_usd":2500,"forecast_monthly_demand_units":500,"demand_cv_pct":35}'
```

## Example Input

```json
{
  "asin": "B00006JSUA",
  "unit_landed_cost_usd": 7.5,
  "ppc_budget_usd": 2500,
  "forecast_monthly_demand_units": 500,
  "demand_cv_pct": 35
}
```

## Sanitized Sample Output (Illustrative · `$0.00`)

> Illustrative sanitized response schema example (also readable free via MCP resource `unitcostlab://recipes/ecommerce-submodular-keyword-newsvendor-optimizer/sample`). Run a live call for real-time market values.

```json
{
  "verdict": "HIGH_MARGIN_SCALE_OPTIMAL",
  "asin": "B00006JSUA",
  "summary": "Illustrative sanitized R72 (Keyword & Newsvendor Opt) sample report. Call /v1/recipes/ecommerce-submodular-keyword-newsvendor-optimizer for live data.",
  "live_amazon_economics": {
    "product_title": "sample_product_title",
    "buybox_price_usd": 49.99,
    "estimated_fba_fee_usd": 49.99,
    "referral_fee_usd": 49.99,
    "net_selling_price_usd": 49.99,
    "unit_landed_cost_usd": 49.99,
    "net_unit_margin_usd": 49.99,
    "active_offers_count": 12,
    "competitors_discovered": [
      "sample_competitors_discovered_0"
    ]
  },
  "newsvendor_inventory_plan": {
    "viable": false,
    "underage_cost_cu_usd": 49.99,
    "overage_cost_co_usd": 49.99,
    "critical_fractile_q_star": 15,
    "optimal_order_units": 12,
    "safety_stock_units": 12,
    "expected_stockout_prob_pct": 24.5,
    "expected_cycle_profit_usd": 49.99
  },
  "submodular_ppc_allocation": {
    "ppc_budget_usd": 49.99,
    "budget_spent_usd": 49.99,
    "total_deduped_demand_value": 15,
    "naive_independent_sum": 15,
    "overlap_deduplication_saved_pct": 24.5,
    "selected_keywords": [
      {
        "keyword": "sample_keyword",
        "est_monthly_spend_usd": 49.99,
        "marginal_demand_gain": 15,
        "gain_per_dollar": 15
      }
    ]
  },
  "risk_flags": [
    "Illustrative sanitized sample output. Execute a live call for real-time market values."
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
      "source": "Amazon Competing ASIN Overlap Matrix",
      "kind": "live_market_data",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    },
    {
      "source": "Deterministic Submodular Budgeted Coverage Greedy (S18) & Newsvendor Critical Fractile (E08) kernels",
      "kind": "official_live",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    }
  ],
  "meta": {
    "recipe_id": "R72",
    "schema_version": "1.0",
    "generated_at": "2026-12-20T12:00:00.000Z",
    "latency_ms": 2180,
    "cache_hits": 0,
    "sources_succeeded": 4,
    "sources_total": 4,
    "distinct_providers_succeeded": 2,
    "evidence_grade": "MULTI_SOURCE_FULL",
    "report_id": "R72-sample-001"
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
    "name": "optimize_amazon_keywords_and_inventory",
    "arguments": {
      "asin": "B00006JSUA",
      "unit_landed_cost_usd": 7.5,
      "ppc_budget_usd": 2500,
      "forecast_monthly_demand_units": 500,
      "demand_cv_pct": 35
    }
  }
}
```

## Billing & Fail-Closed Contract

- Valid HTTP 200 results debit **55 credits** (`$0.55` list) or settle via x402 Base Mainnet USDC.
- Multi-source verification fails closed with cached/live provenance stamps on every delivered report.
- Validation failures (`400`), auth failures (`401`/`402`), duplicate `Idempotency-Key` (`409`), rate limits (`429`), and unconfigured/unavailable upstream feeds (`503`) always charge **`$0.00`**.
