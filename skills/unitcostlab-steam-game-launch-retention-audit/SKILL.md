---
name: unitcostlab-steam-game-launch-retention-audit
description: "Steam Game Live CCU, Boxleiter Gross Revenue & Twitch Hype-to-Retention Audit — Use when auditing a PC Steam game launch, live concurrent players, Boxleiter paid revenue band, or Twitch streamer hype retention. Requires steam_app_id or game_name (optional country). Returns live Steam CCU, review ratio, paid Boxleiter gross revenue band (null for F2P), Twitch viewer/CCU ratio, and hype alert. $0.45/call ($0 on errors). Boxleiter revenue applies strictly to paid titles (price > $0); F2P games score CCU and buzz only."
homepage: https://api.unitcostlab.com/recipes/steam-game-launch-retention-audit
metadata:
  author: UnitCostLab
  version: "2.0.0"
  category: seo-geo-creator
  pricing_usd: "0.45"
  mcp_url: https://api.unitcostlab.com/mcp/recipes/steam-game-launch-retention-audit
  openapi_url: https://api.unitcostlab.com/openapi/recipes/steam-game-launch-retention-audit.json
---

# Steam Game Live CCU, Boxleiter Gross Revenue & Twitch Hype-to-Retention Audit

Use when auditing a PC Steam game launch, live concurrent players, Boxleiter paid revenue band, or Twitch streamer hype retention. Requires steam_app_id or game_name (optional country). Returns live Steam CCU, review ratio, paid Boxleiter gross revenue band (null for F2P), Twitch viewer/CCU ratio, and hype alert. $0.45/call ($0 on errors). Boxleiter revenue applies strictly to paid titles (price > $0); F2P games score CCU and buzz only.

- **Audience**: Game publishers, indie studios, gaming VCs, and equity analysts tracking Steam launch sales, live CCU, and sponsored Twitch hype conversion
- **Domain**: PC Gaming Intelligence, Publishing & Gaming Equity Research
- **Pricing**: 45 credits (`$0.45` per successful HTTP 200 delivery; strictly `$0` on 400/401/402/409/429/503)
- **Latency Target**: 4–22s live Steam Web API × Steam Store × Twitch live streams × YouTube × Reddit
- **Live Tool Page**: https://api.unitcostlab.com/recipes/steam-game-launch-retention-audit
- **OpenAPI 3.1**: https://api.unitcostlab.com/openapi/recipes/steam-game-launch-retention-audit.json

## Option 1 — Remote MCP (Streamable HTTP)

Connect any MCP client (Claude, ChatGPT, Cursor, VS Code, Cline, Windsurf) directly to the dedicated single-tool server:

```json
{
  "mcpServers": {
    "unitcostlab-steam-game-launch-retention-audit": {
      "url": "https://api.unitcostlab.com/mcp/recipes/steam-game-launch-retention-audit",
      "headers": {
        "X-UnitCostLab-Source": "skills",
        "Authorization": "Bearer ${UNITCOSTLAB_API_KEY}"
      }
    }
  }
}
```

- MCP Tool Name: `audit_steam_game_launch_retention`
- Annotations: `readOnlyHint: true`, `destructiveHint: false`, `idempotentHint: true`
- OAuth 2.1 Discovery: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/recipes/steam-game-launch-retention-audit`

## Option 2 — REST API (Prepaid Key or x402 Base Mainnet USDC)

- **Prepaid API key**: obtain `ama_live_...` at https://api.unitcostlab.com/pricing
- **Autonomous x402 payment**: send unpaid `POST` to receive HTTP `402 Payment Required` with Base Mainnet USDC (`eip155:8453`) exact price and Bazaar discovery metadata, then retry with signed `PAYMENT-SIGNATURE`.

```bash
curl -sS -X POST "https://api.unitcostlab.com/v1/recipes/steam-game-launch-retention-audit" \
  -H "Content-Type: application/json" \
  -H "X-UnitCostLab-Source: skills" \
  -H "Authorization: Bearer ${UNITCOSTLAB_API_KEY}" \
  -H "Idempotency-Key: $(uuidgen)" \
  -d '{"steam_app_id":1245620,"game_name":"ELDEN RING","country":"us"}'
```

### Example Input JSON

```json
{
  "steam_app_id": 1245620,
  "game_name": "ELDEN RING",
  "country": "us"
}
```

## Error & Retry Semantics

- `400 VALIDATION_ERROR`: malformed payload — fix input before retrying (`$0` charged).
- `402 PAYMENT_REQUIRED`: either top up credits or settle via x402 Base USDC.
- `409 DUPLICATE_IDEMPOTENCY_KEY`: key already billed — use a fresh `Idempotency-Key` for a new calculation.
- `503 UPSTREAM_UNAVAILABLE`: upstream source unavailable — safe to retry with backoff (`$0` charged).
