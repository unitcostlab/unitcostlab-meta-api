# UnitCostLab — Cross-Border, HR & Retail Compliance

CPSC eFiling, listing copy linting, US pay transparency drift & EU Omnibus pricing.

## Included Deterministic Tools (3)

| MCP Tool | REST Endpoint | Apify PPE Cost (`unitcost-credit`) | Typical Latency |
| --- | --- | --- | --- |
| `check_us_product_compliance` | `POST /v1/us-compliance-guard` | 12 credits (`$0.12`) | <50ms local / <3s live CPSC recall |
| `check_us_job_posting_compliance` | `POST /v1/us-job-posting-compliance` | 12 credits (`$0.12`) | <25ms deterministic |
| `check_promo_price_compliance` | `POST /v1/promo-price-compliance` | 12 credits (`$0.12`) | <25ms deterministic |

## Usage Modes on Apify

1. **Standby Mode (Remote MCP & REST)**: Connect any MCP client to `/mcp` or send JSON `POST` requests to the routes above.
2. **Standard Run / Apify Public Tasks**: Pass `{ "tool": "<mcp_tool>", "payload": { ... } }` in Actor Input to receive a structured Dataset item.

## Billing Guarantee

- Billed strictly via Apify Pay-Per-Event (`unitcost-credit` at `$0.01` per credit) **only after a successful result**.
- Validation errors (`HTTP 400`) and external upstream outages (`HTTP 503`) are **never charged**.
