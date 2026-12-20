# UnitCostLab — Trade, Tariffs & Sourcing

US tariffs, FBA/parcel cliffs, reverse FOB math, supplier/lab verification & pack unit pricing.

## Included Deterministic Tools (10)

| MCP Tool | REST Endpoint | Apify PPE Cost (`unitcost-credit`) | Typical Latency |
| --- | --- | --- | --- |
| `calculate_cn_us_landed_cost` | `POST /v1/cn-us-landed-cost` | 12 credits (`$0.12`) | <150ms deterministic / <3s Mode B |
| `check_packaging_fee_cliff` | `POST /v1/packaging-fee-cliff` | 12 credits (`$0.12`) | <25ms deterministic |
| `audit_china_supplier` | `POST /v1/china-supplier-audit` | 24 credits (`$0.24`) | <50ms local / 4s GLEIF timeout |
| `verify_product_cert_and_lab` | `POST /v1/cert-lab-verify` | 24 credits (`$0.24`) | <50ms local / <1.5s live openFDA |
| `calculate_max_fob_reverse` | `POST /v1/max-fob-reverse-calc` | 3 credits (`$0.03`) | <15ms deterministic |
| `normalize_unit_prices` | `POST /v1/unit-price-normalize` | 3 credits (`$0.03`) | <15ms deterministic / <2s live ECB FX |
| `wholesale_1688_moq_margin_room` | `POST /v1/wholesale-1688-moq-margin-room` | 8 credits (`$0.08`) | <2s snapshot |
| `customs_bol_budget_probe` | `POST /v1/customs-bol-budget-probe` | 4 credits (`$0.04`) | <2s snapshot |
| `collectible_bid_grading_suite` | `POST /v1/collectible-bid-grading-suite` | 8 credits (`$0.08`) | <2s snapshot |
| `overseas_pain_to_sourcing_brief` | `POST /v1/overseas-pain-to-sourcing-brief` | 6 credits (`$0.06`) | <2s snapshot |

## Usage Modes on Apify

1. **Standby Mode (Remote MCP & REST)**: Connect any MCP client to `/mcp` or send JSON `POST` requests to the routes above.
2. **Standard Run / Apify Public Tasks**: Pass `{ "tool": "<mcp_tool>", "payload": { ... } }` in Actor Input to receive a structured Dataset item.

## Billing Guarantee

- Billed strictly via Apify Pay-Per-Event (`unitcost-credit` at `$0.01` per credit) **only after a successful result**.
- Validation errors (`HTTP 400`) and external upstream outages (`HTTP 503`) are **never charged**.
