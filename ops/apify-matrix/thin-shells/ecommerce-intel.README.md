# UnitCostLab — E-Commerce Catalog & Counterparty Intelligence

Stateless Shopify catalog diffs & B2B entity/payee/RDAP domain consistency audits.

## Included Deterministic Tools (2)

| MCP Tool | REST Endpoint | Apify PPE Cost (`unitcost-credit`) | Typical Latency |
| --- | --- | --- | --- |
| `check_entity_domain_consistency` | `POST /v1/entity-domain-consistency` | 8 credits (`$0.08`) | <50ms local / <4s live RDAP+DNS |
| `diff_shopify_catalog` | `POST /v1/shopify-catalog-diff` | 5 credits (`$0.05`) | <25ms snapshot / <3s live /products.json |

## Usage Modes on Apify

1. **Standby Mode (Remote MCP & REST)**: Connect any MCP client to `/mcp` or send JSON `POST` requests to the routes above.
2. **Standard Run / Apify Public Tasks**: Pass `{ "tool": "<mcp_tool>", "payload": { ... } }` in Actor Input to receive a structured Dataset item.

## Billing Guarantee

- Billed strictly via Apify Pay-Per-Event (`unitcost-credit` at `$0.01` per credit) **only after a successful result**.
- Validation errors (`HTTP 400`) and external upstream outages (`HTTP 503`) are **never charged**.
