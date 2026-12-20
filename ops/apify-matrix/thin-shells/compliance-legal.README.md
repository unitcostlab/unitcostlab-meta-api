# UnitCostLab — Compliance, HR & Ad QA

US product/CPSC eFiling, EU/US promo rules, state pay transparency, ATS job verification & ad-landing QA.

## Included Deterministic Tools (9)

| MCP Tool | REST Endpoint | Apify PPE Cost (`unitcost-credit`) | Typical Latency |
| --- | --- | --- | --- |
| `check_us_product_compliance` | `POST /v1/us-compliance-guard` | 12 credits (`$0.12`) | <50ms local / <3s live CPSC recall |
| `check_us_job_posting_compliance` | `POST /v1/us-job-posting-compliance` | 12 credits (`$0.12`) | <25ms deterministic |
| `check_promo_price_compliance` | `POST /v1/promo-price-compliance` | 12 credits (`$0.12`) | <25ms deterministic |
| `verify_job_board_listing` | `POST /v1/job-board-verify` | 6 credits (`$0.06`) | <25ms offline / <4s live Greenhouse/Lever/Ashby |
| `check_ad_landing_drift` | `POST /v1/ad-landing-drift` | 6 credits (`$0.06`) | <25ms snapshot / <4s live landing URL |
| `eu_global_entity_kyb_graph` | `POST /v1/eu-global-entity-kyb-graph` | 8 credits (`$0.08`) | <2s snapshot |
| `vehicle_recall_complaint_roi` | `POST /v1/vehicle-recall-complaint-roi` | 6 credits (`$0.06`) | <2s snapshot |
| `food_allergen_recall_qa` | `POST /v1/food-allergen-recall-qa` | 5 credits (`$0.05`) | <2s snapshot |
| `outdoor_event_weather_guard` | `POST /v1/outdoor-event-weather-guard` | 4 credits (`$0.04`) | <2s snapshot |

## Usage Modes on Apify

1. **Standby Mode (Remote MCP & REST)**: Connect any MCP client to `/mcp` or send JSON `POST` requests to the routes above.
2. **Standard Run / Apify Public Tasks**: Pass `{ "tool": "<mcp_tool>", "payload": { ... } }` in Actor Input to receive a structured Dataset item.

## Billing Guarantee

- Billed strictly via Apify Pay-Per-Event (`unitcost-credit` at `$0.01` per credit) **only after a successful result**.
- Validation errors (`HTTP 400`) and external upstream outages (`HTTP 503`) are **never charged**.
