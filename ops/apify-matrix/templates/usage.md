## Usage Mode 1 — Apify Standby Mode (Remote MCP & REST)

Connect any MCP client (Claude Desktop, Cursor, n8n, LangGraph, CrewAI, or Apify MCP Client) directly to the Standby Actor `/mcp` endpoint using your Apify API token.

- **MCP Endpoint**: `https://<actor-standby-url>/mcp` (Streamable HTTP JSON-RPC 2.0)
- **REST Endpoints**: `POST https://<actor-standby-url>/v1/<tool-slug>`
- **OpenAPI Discovery**: `GET https://<actor-standby-url>/openapi.json`
- **Health Check**: `GET https://<actor-standby-url>/health`

Example Standby REST request:

```bash
curl -X POST "https://<actor-standby-url>/v1/max-fob-reverse-calc" \
  -H "Authorization: Bearer $APIFY_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "retail_price_usd": 44.99,
    "target_net_margin_pct": 22,
    "hts_code": "9503.00.0073",
    "origin_country": "CN",
    "quantity": 1000,
    "shipping_mode": "ocean_lcl",
    "freight_per_unit_usd": 0.95,
    "fulfillment_fee_usd": 12.93,
    "supplier_quotes": [{ "moq": 1000, "quoted_fob_usd": 6.15 }]
  }'
```

---

## Usage Mode 2 — Standard Actor Run & Apify Public Tasks (Dataset Output)

Run the Actor directly from Apify Console, Apify API, Apify Schedules, or any saved **Apify Public Task** by passing `{ "tool", "payload" }` in Actor Input:

```json
{
  "tool": "calculate_max_fob_reverse",
  "payload": {
    "retail_price_usd": 44.99,
    "target_net_margin_pct": 22,
    "hts_code": "9503.00.0073",
    "origin_country": "CN",
    "quantity": 1000,
    "shipping_mode": "ocean_lcl",
    "freight_per_unit_usd": 0.95,
    "fulfillment_fee_usd": 12.93,
    "supplier_quotes": [{ "moq": 1000, "quoted_fob_usd": 6.15 }]
  }
}
```

For backward compatibility, omitting `tool` and `payload` executes `calculate_cn_us_landed_cost` using top-level input fields.

Every successful Standard Run pushes a structured item to the default Dataset:

```json
{
  "tool": "calculate_max_fob_reverse",
  "route": "/v1/max-fob-reverse-calc",
  "verdict": "FEASIBLE",
  "credits_charged": 3,
  "price_usd": 0.03,
  "latency_ms": 2,
  "output": { "...": "full deterministic JSON report" }
}
```

---

## Pay-Per-Event Billing & Zero-Charge Guarantee

- **Single unified PPE event**: `unitcost-credit` (`$0.01` per unit).
- **Tool rates**: `3` units (`$0.03`) to `24` units (`$0.24`) depending on the tool invoked.
- **Post-success settlement only**: Events are charged strictly **after** a valid calculation succeeds (and after the Dataset item is written in Standard Run mode).
- **Zero-charge failures**: Invalid inputs (`HTTP 400`), schema validation errors, unknown tools, and temporary external upstream timeouts (`HTTP 503`) emit **zero** PPE charge events.
