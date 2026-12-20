---
name: unitcostlab-local-hours-holiday-check
description: "Local Business Hours vs. Map Conflict & Holiday Risk Checker — Use before dispatching a visit or delivery to reconcile official LocalBusiness JSON-LD hours, map conflicts, split shifts, DST, and CN/UK/US public holidays or makeup workdays. Send business_name, target_date and official_url or a schedule. Add target_time for a visit. Returns decision.action, remaining open minutes, next valid window, and source conflict flags. $0.03/call ($0 on errors). Check published exceptions before traveling. Entry is never guaranteed."
homepage: https://api.unitcostlab.com/tools/local-hours-holiday-check
metadata:
  author: UnitCostLab
  version: "2.0.0"
  category: ecommerce-intel
  pricing_usd: "0.03"
  mcp_url: https://api.unitcostlab.com/mcp/local-hours-holiday-check
  openapi_url: https://api.unitcostlab.com/openapi/local-hours-holiday-check.json
---

# Local Business Hours vs. Map Conflict & Holiday Risk Checker

Use before dispatching a visit or delivery to reconcile official LocalBusiness JSON-LD hours, map conflicts, split shifts, DST, and CN/UK/US public holidays or makeup workdays. Send business_name, target_date and official_url or a schedule. Add target_time for a visit. Returns decision.action, remaining open minutes, next valid window, and source conflict flags. $0.03/call ($0 on errors). Check published exceptions before traveling. Entry is never guaranteed.

- **Audience**: Local directory QA teams, field logistics dispatchers & travel/concierge agents
- **Domain**: Local Business Operations & Travel Verification
- **Pricing**: 3 credits (`$0.03` per successful HTTP 200 delivery; strictly `$0` on 400/401/402/409/429/503)
- **Latency Target**: <15ms offline / <3s live venue or official holiday calendar
- **Live Tool Page**: https://api.unitcostlab.com/tools/local-hours-holiday-check
- **OpenAPI 3.1**: https://api.unitcostlab.com/openapi/local-hours-holiday-check.json

## Option 1 — Remote MCP (Streamable HTTP)

Connect any MCP client (Claude, ChatGPT, Cursor, VS Code, Cline, Windsurf) directly to the dedicated single-tool server:

```json
{
  "mcpServers": {
    "unitcostlab-local-hours-holiday-check": {
      "url": "https://api.unitcostlab.com/mcp/local-hours-holiday-check",
      "headers": {
        "Authorization": "Bearer ${UNITCOSTLAB_API_KEY}"
      }
    }
  }
}
```

- MCP Tool Name: `check_local_hours_holiday`
- Annotations: `readOnlyHint: true`, `destructiveHint: false`, `idempotentHint: true`
- OAuth 2.1 Discovery: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/local-hours-holiday-check`

## Option 2 — REST API (Prepaid Key or x402 Base Mainnet USDC)

- **Prepaid API key**: obtain `ama_live_...` at https://api.unitcostlab.com/pricing
- **Autonomous x402 payment**: send unpaid `POST` to receive HTTP `402 Payment Required` with Base Mainnet USDC (`eip155:8453`) exact price and Bazaar discovery metadata, then retry with signed `PAYMENT-SIGNATURE`.

```bash
curl -sS -X POST "https://api.unitcostlab.com/v1/local-hours-holiday-check" \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer ${UNITCOSTLAB_API_KEY}" \
  -H "Idempotency-Key: $(uuidgen)" \
  -d '{"business_name":"Harbor Hardware & Supply","country_code":"US","target_date":"2026-12-25","target_time":"17:45","visit_minutes":30,"time_zone":"America/New_York","official_hours":{"mon":"08:00-18:00","tue":"08:00-18:00","wed":"08:00-18:00","thu":"08:00-18:00","fri":"08:00-18:00","sat":"09:00-16:00","sun":"closed"},"map_hours":{"mon":"08:00-18:00","tue":"08:00-18:00","wed":"08:00-18:00","thu":"08:00-18:00","fri":"08:00-21:00","sat":"09:00-16:00","sun":"10:00-14:00"},"use_live_holiday_api":false}'
```

### Example Input JSON

```json
{
  "business_name": "Harbor Hardware & Supply",
  "country_code": "US",
  "target_date": "2026-12-25",
  "target_time": "17:45",
  "visit_minutes": 30,
  "time_zone": "America/New_York",
  "official_hours": {
    "mon": "08:00-18:00",
    "tue": "08:00-18:00",
    "wed": "08:00-18:00",
    "thu": "08:00-18:00",
    "fri": "08:00-18:00",
    "sat": "09:00-16:00",
    "sun": "closed"
  },
  "map_hours": {
    "mon": "08:00-18:00",
    "tue": "08:00-18:00",
    "wed": "08:00-18:00",
    "thu": "08:00-18:00",
    "fri": "08:00-21:00",
    "sat": "09:00-16:00",
    "sun": "10:00-14:00"
  },
  "use_live_holiday_api": false
}
```

## Error & Retry Semantics

- `400 VALIDATION_ERROR`: malformed payload — fix input before retrying (`$0` charged).
- `402 PAYMENT_REQUIRED`: either top up credits or settle via x402 Base USDC.
- `409 DUPLICATE_IDEMPOTENCY_KEY`: key already billed — use a fresh `Idempotency-Key` for a new calculation.
- `503 UPSTREAM_UNAVAILABLE`: upstream source unavailable — safe to retry with backoff (`$0` charged).
