For multi-source checks, see [UnitCostLab Live-Data Recipes](https://apify.com/unitcostlab/unitcostlab-live-data-recipes).

# UnitCostLab Compliance, Identity & Public Alerts $0.04–$0.12

Connect to `/mcp` for all 4 tools. In Standby, authenticate with an Apify token. Call `tools/list` to check required fields or read `GET /openapi.json`. For REST, send just the payload object to the chosen endpoint.

## Dataset Run example

Choose a tool in Apify Console or submit an input object like this. Replace the example with your own request.

```json
{
  "tool": "check_us_product_compliance",
  "payload": {
    "product_description": "14+ collectible trading card booster box with acrylic deck holder and magnetic clasp",
    "hts_code": "9504.40.0000",
    "upc": "019621412345",
    "target_audience": "adult_collectible_14plus",
    "material_flags": [
      "magnets"
    ],
    "sales_channel": "amazon_us",
    "include_cpsc_recalls": true
  }
}
```

A successful run writes one Dataset item with tool, route, verdict, price_usd, credits_charged, latency_ms and output. The OUTPUT record summarizes delivery. If settlement is unconfirmed, check the Actor run before retrying.

## Choose a tool

| ID | MCP tool | REST route | PPE units | Task and input |
| --- | --- | --- | --- | --- |
| #3 | `check_us_product_compliance` | `POST /v1/us-compliance-guard` | 12 credits (`$0.12`) | Screen US product listing claims, CPSC eFiling, CPC certificate triggers & model/GTIN recalls. Supply product_description (plus optional brand, model, UPC, or listing copy). |
| #14 | `verify_job_board_listing` | `POST /v1/job-board-verify` | 6 credits (`$0.06`) | Check a job ID, deadline and remote work limits against the employer’s official ATS feed. Supply official ATS board/company details, claimed title/ID, and optional applicant location. |
| #25 | `eu_global_entity_kyb_graph` | `POST /v1/eu-global-entity-kyb-graph` | 8 credits (`$0.08`) | Verify EU/UK corporate payees via GLEIF LEI, parent lineage, VIES VAT and sanctions. Send payee_name, LEI or EU VAT ID and live=true for lookup. UK records need a snapshot. |
| #38 | `outdoor_event_weather_guard` | `POST /v1/outdoor-event-weather-guard` | 4 credits (`$0.04`) | Match US NWS weather alert polygons/UGC zones against outdoor event and curfew hours. Send US venue coordinates, country, ISO starts/ends, time_zone and live_nws=true or an alert snapshot. |

## Billing

One `unitcost-credit` costs $0.01. Each successful tool call costs $0.04–$0.12, as listed above. Standby charges after validating the result. Dataset Runs charge after the item is written. Discovery, invalid input, required-source outages and failed Dataset writes incur no PPE charge.
