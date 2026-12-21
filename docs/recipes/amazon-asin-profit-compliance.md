# R01: Amazon ASIN Live Profit, FBA Cliff, Tariff & Compliance Audit

[Recipe index](./README.md) · [Supporting API reference](../tools/README.md)

> **UnitCostLab Flagship Live-Data Recipe** · `POST /v1/recipes/amazon-asin-profit-compliance` · MCP `analyze_amazon_asin_profit_compliance` · **20 credits (`$0.20`)** · Errors (`400/401/402/409/413/429/503`) = **`$0.00`**

## Overview

Use when auditing an Amazon ASIN for FBA sourcing, live BuyBox competition, FBA size-tier cliffs, US tariffs, CPSC/listing risks, and max FOB. Supply a 10-char Amazon asin or product URL (optional unit_fob_usd, alibaba_1688_url, hts_code, include_reviews). Returns BuyBox offers, 2026 FBA cliff, US tariff stack, compliance risks and stress-tested max FOB ceiling. $0.20/call ($0 on errors). Does not guess live data; $0 HTTP 503 on feed outage.

- **Domain**: E-Commerce Product Sourcing & Margin Intelligence
- **Built For**: Amazon FBA buyers, sourcing agents, brand aggregators & product research bots
- **Latency Target**: 2–6s live multi-source
- **Portal Page**: https://api.unitcostlab.com/recipes/amazon-asin-profit-compliance
- **Dedicated Remote MCP**: `https://api.unitcostlab.com/mcp/recipes/amazon-asin-profit-compliance`
- **Bundle Remote MCP**: `https://api.unitcostlab.com/mcp/recipes`
- **OpenAPI 3.1 Spec**: https://api.unitcostlab.com/openapi/recipes/amazon-asin-profit-compliance.json

## Input Parameters

| Field | Type | Required | Description |
|---|---|---|---|
| `asin` | string | yes | 10-character Amazon ASIN or official Amazon product URL (e.g. B0F3PQHWTZ or https://www.amazon.com/dp/B0F3PQHWTZ). |
| `amazon_domain` | string | no | Target Amazon marketplace domain (default: amazon.com). |
| `origin_country` | string | no | Manufacturing/export origin country for 2026 US tariff stacking (CN or HK). |
| `unit_fob_usd` | number | no | Confirmed factory FOB cost per unit in USD. Omit for a conditional ceiling. A 1688 listing alone cannot qualify a test order. |
| `alibaba_1688_url` | string | no | Optional 1688.com product URL to fetch live Chinese factory tier pricing. |
| `hts_code` | string | no | Optional 6/8/10-digit USITC HTSUS tariff code. If omitted, inferred from live Amazon product title. |
| `quantity` | integer | no | Planned purchase order quantity for landed duty and CBP MPF/HMF modeling (default: 500). |
| `target_margin_pct` | number | no | Target net contribution margin percentage used to reverse-solve max allowable FOB (default: 25). |
| `referral_fee_pct` | number | no | Amazon marketplace referral fee percentage (default: 15). |
| `include_reviews` | boolean | no | Set true to also fetch live Amazon customer reviews and cluster return/defect pain points. |
| `pack_units` | integer | no | Optional number of identical units per retail pack (defaults to 1, or auto-detected from multi-pack title) to normalize per-unit retail price and max FOB. |
| `previous_report_id` | string | no | Optional prior R01 report_id to compute delta changes in retail price, duty rate, and net margin. |
| `compare_previous` | boolean | no | When true, automatically compares against the latest cached R01 snapshot for this ASIN. |

## Data Sources & Composition

Delivery requires independent external evidence across multiple live sources. Missing required evidence without a verified fallback returns HTTP 503 at zero charge. Check source provenance, coverage and limitations before acting.

### Live Market Data Sources

- Amazon Product Catalog
- Amazon Marketplace Offers
- Amazon Customer Reviews
- 1688 Wholesale Product Catalog

### Official, Public & Analytical Sources

- USITC HTSUS 2026 + Ch.99
- 2026 FBA Fee-Cliff Engine
- CPSC Recall Index & US Listing Linter
- Max-FOB Reverse Solver

## Example Request

```bash
curl -sS -X POST https://api.unitcostlab.com/v1/recipes/amazon-asin-profit-compliance \
  -H "Authorization: Bearer $UNITCOSTLAB_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  --data-raw '{"asin":"B0F3PQHWTZ","amazon_domain":"amazon.com","origin_country":"CN","quantity":500,"target_margin_pct":25,"include_reviews":false}'
```

## Example Input

```json
{
  "asin": "B0F3PQHWTZ",
  "amazon_domain": "amazon.com",
  "origin_country": "CN",
  "quantity": 500,
  "target_margin_pct": 25,
  "include_reviews": false
}
```

## Sanitized Sample Output (Illustrative · `$0.00`)

> Illustrative sanitized response schema example (also readable free via MCP resource `unitcostlab://recipes/amazon-asin-profit-compliance/sample`). Run a live call for real-time market values.

```json
{
  "verdict": "BUY_TEST_VIABLE",
  "summary": "Sanitized illustrative sample: $39.99 BuyBox clears 2026 FBA Large Standard fees ($5.18) and 27.5% US duty stack with $8.40 max FOB ceiling (+2.90 headroom over $5.50 quote).",
  "market_snapshot": {
    "asin": "B0F3PQHWTZ",
    "amazon_domain": "amazon.com",
    "title": "Portable Magnetic MagSafe Power Bank 10000mAh Qi2",
    "brand": "SampleVolt",
    "category": "Cell Phones & Accessories",
    "retail_price_usd": 39.99,
    "rating": 4.5,
    "review_count": 1420,
    "buybox_seller": "SampleVolt Direct",
    "buybox_is_amazon": false,
    "active_offers_count": 6,
    "fba_sellers_count": 4,
    "lowest_offer_usd": 37.99
  },
  "economics": {
    "fba_size_tier": "Large Standard (12–16 oz)",
    "fba_fee_usd": 5.18,
    "fba_trim_savings_per_unit_usd": 0.42,
    "dimensions_source": "LIVE_AMAZON_PARSED",
    "hts_code": "8507.60.0020",
    "effective_duty_pct": 27.5,
    "landed_duty_basis": "USITC 2026 MFN + Section 301 List 4A",
    "max_allowable_fob_usd": 8.4,
    "quoted_fob_usd": 5.5,
    "quoted_fob_source": "CALLER_INPUT",
    "fob_headroom_usd": 2.9,
    "estimated_net_margin_pct": 24.8,
    "unit_retail_price_usd": 39.99
  },
  "decision_boundaries": {
    "max_allowable_fob_usd": 8.4,
    "max_tolerable_freight_per_unit_usd": 4.15,
    "breakeven_retail_price_usd": 31.6,
    "stress_fba_fee_per_pack_usd": 5.6,
    "stress_duty_pct": 37.5,
    "top_sensitivity_driver": "retail_price"
  },
  "stress_scenarios": [
    {
      "scenario": "Base Case ($39.99 retail / 27.5% duty)",
      "max_fob_usd": 8.4,
      "net_margin_pct": 24.8,
      "viable": true
    },
    {
      "scenario": "Price War (-10% retail) + Tariff (+10%)",
      "max_fob_usd": 5.95,
      "net_margin_pct": 17.2,
      "viable": true
    }
  ],
  "compliance_and_risk": {
    "risk_level": "MEDIUM",
    "listing_violation_codes": [
      "UN38_3_LITHIUM_BATTERY_REQUIRED"
    ],
    "mandatory_document_codes": [
      "UL_2056_TEST_REPORT",
      "UN38_3_SUMMARY"
    ],
    "cpsc_recall_hits": 0,
    "review_pain_themes": [
      {
        "theme": "wireless_charging_heat",
        "mentions": 14
      },
      {
        "theme": "magnet_alignment_slip",
        "mentions": 7
      }
    ]
  },
  "coverage_gaps": [
    "Illustrative sanitized sample output. Run a live call for real-time ASIN pricing and recalls."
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
    },
    {
      "source": "CPSC SaferProducts Recalls",
      "kind": "official_live",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    }
  ],
  "meta": {
    "recipe_id": "R01",
    "schema_version": "1.0",
    "generated_at": "2026-12-20T12:00:00.000Z",
    "latency_ms": 2180,
    "cache_hits": 0,
    "sources_succeeded": 4,
    "sources_total": 4,
    "distinct_providers_succeeded": 3,
    "evidence_grade": "MULTI_SOURCE_FULL",
    "report_id": "R01-sample-001"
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
    "name": "analyze_amazon_asin_profit_compliance",
    "arguments": {
      "asin": "B0F3PQHWTZ",
      "amazon_domain": "amazon.com",
      "origin_country": "CN",
      "quantity": 500,
      "target_margin_pct": 25,
      "include_reviews": false
    }
  }
}
```

## Billing & Fail-Closed Contract

- Valid HTTP 200 results debit **20 credits** (`$0.20` list) or settle via x402 Base Mainnet USDC.
- Multi-source verification fails closed with cached/live provenance stamps on every delivered report.
- Validation failures (`400`), auth failures (`401`/`402`), duplicate `Idempotency-Key` (`409`), rate limits (`429`), and unconfigured/unavailable upstream feeds (`503`) always charge **`$0.00`**.
