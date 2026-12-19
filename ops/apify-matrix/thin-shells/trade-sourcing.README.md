# UnitCostLab — Trade, Tariffs & Sourcing Economics

USITC tariffs, reverse FOB negotiation, parcel cliffs, supplier & lab forensics.

## Included Deterministic Tools (5)

| MCP Tool | REST Endpoint | Apify PPE Cost (`unitcost-credit`) | Typical Latency |
| --- | --- | --- | --- |
| `calculate_cn_us_landed_cost` | `POST /v1/cn-us-landed-cost` | 12 credits (`$0.12`) | <150ms deterministic / <3s Mode B |
| `check_packaging_fee_cliff` | `POST /v1/packaging-fee-cliff` | 12 credits (`$0.12`) | <25ms deterministic |
| `audit_china_supplier` | `POST /v1/china-supplier-audit` | 24 credits (`$0.24`) | <50ms local snapshot |
| `verify_product_cert_and_lab` | `POST /v1/cert-lab-verify` | 24 credits (`$0.24`) | <50ms local / <1.5s live openFDA |
| `calculate_max_fob_reverse` | `POST /v1/max-fob-reverse-calc` | 3 credits (`$0.03`) | <15ms deterministic |

## Usage Modes on Apify

1. **Standby Mode (Remote MCP & REST)**: Connect any MCP client to `/mcp` or send JSON `POST` requests to the routes above.
2. **Standard Run / Apify Public Tasks**: Pass `{ "tool": "<mcp_tool>", "payload": { ... } }` in Actor Input to receive a structured Dataset item.

## Billing Guarantee

- Billed strictly via Apify Pay-Per-Event (`unitcost-credit` at `$0.01` per credit) **only after a successful result**.
- Validation errors (`HTTP 400`) and external upstream outages (`HTTP 503`) are **never charged**.
