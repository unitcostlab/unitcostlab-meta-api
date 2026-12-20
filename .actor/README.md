For multi-source checks, see [UnitCostLab Live-Data Recipes](https://apify.com/unitcostlab/unitcostlab-live-data-recipes).

# UnitCostLab Market, Pricing & Business Identity $0.03–$0.08

Connect to `/mcp` for all 4 tools. In Standby, authenticate with an Apify token. Call `tools/list` to check required fields or read `GET /openapi.json`. For REST, send just the payload object to the chosen endpoint.

## Dataset Run example

Choose a tool in Apify Console or submit an input object like this. Replace the example with your own request.

```json
{
  "tool": "check_entity_domain_consistency",
  "payload": {
    "claimed_entity_name": "Shenzhen BrightCore Precision Co., Ltd.",
    "website_domain": "brightcore-precision.com",
    "contact_email": "sales.brightcore@gmail.com",
    "payee_or_beneficiary_name": "Hong Kong Apex Universal Trading Limited",
    "claimed_country": "CN",
    "claimed_founded_year": 2009,
    "include_live_checks": false,
    "include_website_probe": false
  }
}
```

A successful run writes one Dataset item with tool, route, verdict, price_usd, credits_charged, latency_ms and output. The OUTPUT record summarizes delivery. If settlement is unconfirmed, check the Actor run before retrying.

## Choose a tool

| ID | MCP tool | REST route | PPE units | Task and input |
| --- | --- | --- | --- | --- |
| #10 | `check_entity_domain_consistency` | `POST /v1/entity-domain-consistency` | 8 credits (`$0.08`) | Detect B2B BEC/payee swaps, free webmail, sanctions & newly registered RDAP/DNS domains. Supply claimed_entity_name plus website_domain, contact_email, or payee_or_beneficiary_name. |
| #12 | `diff_shopify_catalog` | `POST /v1/shopify-catalog-diff` | 5 credits (`$0.05`) | Diff Shopify storefront snapshots/URLs for SKU launches, in-stock price cuts, promos & stockouts. Supply baseline_products and current_products arrays (or authorized store_domain). |
| #13 | `diff_saas_pricing` | `POST /v1/saas-pricing-diff` | 5 credits (`$0.05`) | Compare SaaS renewal costs at the same usage and find the discount needed to stay on budget. Send current.pricing_url or USD plans/HTML. Add a baseline for changes and a roster, floor and cutoff for seat_review. |
| #18 | `check_local_hours_holiday` | `POST /v1/local-hours-holiday-check` | 3 credits (`$0.03`) | Check whether a visit fits official store hours, split shifts, map conflicts and holidays. Send business_name, target_date and official_url or a schedule. Add target_time for a visit. |

## Billing

One `unitcost-credit` costs $0.01. Each successful tool call costs $0.03–$0.08, as listed above. Standby charges after validating the result. Dataset Runs charge after the item is written. Discovery, invalid input, required-source outages and failed Dataset writes incur no PPE charge.
