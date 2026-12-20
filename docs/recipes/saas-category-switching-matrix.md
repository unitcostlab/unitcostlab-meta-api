# R37: SaaS Category Churn & Switching Matrix (G2 × Capterra × Reddit)

[Recipe index](./README.md) · [Supporting API reference](../tools/README.md)

> **UnitCostLab Flagship Live-Data Recipe** · `POST /v1/recipes/saas-category-switching-matrix` · MCP `build_saas_switching_matrix` · **55 credits (`$0.55`)** · Upstream Cost Cap `$0.1100` · Errors (`400/401/402/409/413/429/503`) = **`$0.00`**

## Overview

Use when building a SaaS competitor switching matrix comparing G2 alternatives, Capterra cons and Reddit migration discussions. Requires product_name (optional g2_slug, capterra_product_id, capterra_slug). Fuses live G2 alternatives, Capterra buyer reviews and Reddit migration chatter into top challengers and churn drivers. $0.55/call ($0 on errors). Not for single-vendor SaaS renewal leverage checks or B2B agency Clutch audits.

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

## Monid Ingredients

Delivery requires two independent external sources. Missing required evidence without a verified fallback returns HTTP 503 at zero charge. Check source receipts, coverage and decision limits before acting.

| Ingredient ID | Provider Endpoint | Role | Unit USD | Locked Route | Purpose |
|---|---|---|---:|---|---|
| `g2_search_software` | `g2:/search_software` | Required | `$0.02` | `default` | G2 full-text software catalog search returning product slugs, average ratings and review counts |
| `g2_alternatives` | `everyinfra:/g2/alternatives` | Required | `$0.001389` | `default` | G2 top-10 software alternatives by slug/URL with vendor, rating, entry price and category rank |
| `capterra_search_software` | `capterra:/search_software` | Required | `$0.01` | `default` | Capterra software catalog search returning numeric product_id, URL slug and product name |
| `reddit_search` | `anyapi:/reddit.search` | Required | `$0.0003` | `backchannel` | Reddit live thread search (locked route: backchannel) |
| `capterra_product_reviews` | `capterra:/get_product_reviews` | Optional | `$0.01` | `default` | Capterra paginated software buyer reviews (up to 25/page) with rating, pros and cons text |
| `g2_profile` | `everyinfra:/g2/profile` | Optional | `$0.001389` | `default` | G2 SaaS product rating, review count & category positioning |

## Free Official Feeds & Local Engines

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
- Upstream Monid spend is hard-capped at **`$0.1100`** per request (<= 25% of list price) with server-locked routes and TTL caching.
- Validation failures (`400`), auth failures (`401`/`402`), duplicate `Idempotency-Key` (`409`), rate limits (`429`), and unconfigured/unavailable upstream feeds (`503`) always charge **`$0.00`**.
