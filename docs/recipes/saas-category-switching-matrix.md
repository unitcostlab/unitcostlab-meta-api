# R37: SaaS Category Churn & Switching Matrix (G2 × Capterra × Reddit)

[Recipe index](./README.md) · [Supporting API reference](../tools/README.md)

> **UnitCostLab Flagship Live-Data Recipe** · `POST /v1/recipes/saas-category-switching-matrix` · MCP `build_saas_switching_matrix` · **55 credits (`$0.55`)** · Errors (`400/401/402/409/413/429/503`) = **`$0.00`**

## Overview

Use when building a SaaS competitor switching matrix comparing G2 alternatives, Capterra cons and Reddit migration discussions. Requires product_name (optional g2_slug, capterra_product_id, capterra_slug). Fuses live G2 alternatives, Capterra buyer reviews and Reddit migration chatter into top challengers and churn drivers. $0.55/call ($0 on errors). Not for single-vendor contract negotiation or B2B agency Clutch audits.

- **Domain**: SaaS Competitive & Buyer Intelligence
- **Built For**: SaaS product marketers, competitive enablement teams, and IT procurement leads
- **Latency Target**: 8–26s live G2 × Capterra × Reddit switching audit
- **Portal Page**: https://api.unitcostlab.com/recipes/saas-category-switching-matrix
- **Dedicated Remote MCP**: `https://api.unitcostlab.com/mcp/recipes/saas-category-switching-matrix`
- **Bundle Remote MCP**: `https://api.unitcostlab.com/mcp/recipes`
- **OpenAPI 3.1 Spec**: https://api.unitcostlab.com/openapi/recipes/saas-category-switching-matrix.json

## Input Parameters

| Field | Type | Required | Description |
|---|---|---|---|
| `product_name` | string | yes | Incumbent SaaS product name to audit switching alternatives and churn drivers (e.g. "HubSpot CRM" or "Monday.com"). |
| `g2_slug` | string | no | Optional exact G2 product slug (e.g. "hubspot-sales-hub") to skip catalog lookup. |
| `capterra_product_id` | string | no | Optional numeric Capterra product ID to pull verified buyer reviews directly. |
| `capterra_slug` | string | no | Optional Capterra URL slug matching capterra_product_id (e.g. "HubSpot-CRM"). |
| `data_portability_blocked` | boolean | no | Optional flag indicating critical incumbent data cannot be exported/migrated; withdraws switching recommendation when true. |

## Data Sources & Composition

Delivery requires independent external evidence across multiple live sources. Missing required evidence without a verified fallback returns HTTP 503 at zero charge. Check source provenance, coverage and limitations before acting.

### Live Market Data Sources

- G2 Software Directory
- G2 Software Alternatives
- Capterra Software Directory
- Reddit Discussions
- Capterra Verified Software Reviews
- G2 Software Profile

### Official, Public & Analytical Sources

- Deterministic switching-intent & buyer complaint taxonomy classifier

## Example Request

```bash
curl -sS -X POST https://api.unitcostlab.com/v1/recipes/saas-category-switching-matrix \
  -H "Authorization: Bearer $UNITCOSTLAB_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  --data-raw '{"product_name":"HubSpot CRM","g2_slug":"hubspot-crm"}'
```

## Example Input

```json
{
  "product_name": "HubSpot CRM",
  "g2_slug": "hubspot-crm"
}
```

## Sanitized Sample Output (Illustrative · `$0.00`)

> Illustrative sanitized response schema example (also readable free via MCP resource `unitcostlab://recipes/saas-category-switching-matrix/sample`). Run a live call for real-time market values.

```json
{
  "verdict": "HIGH_SWITCH_PRESSURE_OPENING",
  "product_name": "HubSpot CRM",
  "summary": "Illustrative sanitized R37 (SaaS Switching Matrix) sample report. Call /v1/recipes/saas-category-switching-matrix for live data.",
  "incumbent_baseline": {
    "g2_slug": "hubspot-crm",
    "g2_rating": 4.4,
    "g2_reviews": 12,
    "capterra_reviews_sampled": 12,
    "capterra_avg_rating": 4.4,
    "reddit_switching_threads": 12
  },
  "top_alternatives": [
    {
      "name": "sample_name",
      "slug": "sample_slug",
      "rating": 4.4,
      "review_count": 12,
      "entry_price": "sample_entry_price"
    }
  ],
  "top_switch_drivers": [
    "sample_top_switch_drivers_0"
  ],
  "limitations": [
    "Illustrative sanitized sample output. Execute a live call for real-time market values."
  ],
  "sources": [
    {
      "source": "G2 Software Directory",
      "kind": "live_market_data",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    },
    {
      "source": "G2 Software Alternatives",
      "kind": "live_market_data",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    },
    {
      "source": "Deterministic switching-intent & buyer complaint taxonomy classifier",
      "kind": "official_live",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    }
  ],
  "meta": {
    "recipe_id": "R37",
    "schema_version": "1.0",
    "generated_at": "2026-12-20T12:00:00.000Z",
    "latency_ms": 2180,
    "cache_hits": 0,
    "sources_succeeded": 4,
    "sources_total": 4,
    "distinct_providers_succeeded": 2,
    "evidence_grade": "MULTI_SOURCE_FULL",
    "report_id": "R37-sample-001"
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
    "name": "build_saas_switching_matrix",
    "arguments": {
      "product_name": "HubSpot CRM",
      "g2_slug": "hubspot-crm"
    }
  }
}
```

## Billing & Fail-Closed Contract

- Valid HTTP 200 results debit **55 credits** (`$0.55` list) or settle via x402 Base Mainnet USDC.
- Multi-source verification fails closed with cached/live provenance stamps on every delivered report.
- Validation failures (`400`), auth failures (`401`/`402`), duplicate `Idempotency-Key` (`409`), rate limits (`429`), and unconfigured/unavailable upstream feeds (`503`) always charge **`$0.00`**.
