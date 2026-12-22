# UnitCostLab — Steam Game Live CCU, Boxleiter Gross Revenue & Twitch Hype-to-Retention Audit (Remote MCP Server)

Use when auditing a PC Steam game launch, live concurrent players, Boxleiter paid revenue band, or Twitch streamer hype retention. Requires steam_app_id or game_name (optional country). Returns live Steam CCU, review ratio, paid Boxleiter gross revenue band (null for F2P), Twitch viewer/CCU ratio, and hype alert. $0.45/call ($0 on errors). Boxleiter revenue applies strictly to paid titles (price > $0); F2P games score CCU and buzz only.

Live Steam CCU × Boxleiter paid revenue band × Twitch hype-to-CCU conversion — $0.45/call.

- **MCP Tool Name**: `audit_steam_game_launch_retention`
- **Remote Streamable HTTP MCP Endpoint**: `https://api.unitcostlab.com/mcp/recipes/steam-game-launch-retention-audit`
- **REST Endpoint**: `POST https://api.unitcostlab.com/v1/recipes/steam-game-launch-retention-audit`
- **OpenAPI 3.1 Spec**: `https://api.unitcostlab.com/openapi/recipes/steam-game-launch-retention-audit.json`
- **OAuth 2.1 Discovery (RFC 9728)**: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/recipes/steam-game-launch-retention-audit`
- **Category**: Market, Pricing & Business Identity (`PC Gaming Intelligence, Publishing & Gaming Equity Research`)
- **Pricing**: $0.45 / call (45 credits) — prepaid API key or pay-per-call Base USDC via x402 (`eip155:8453`); strictly `$0.00` on `400/401/402/409/413/429/503` errors.

## Quick Connect (Claude Desktop / Cursor / Cline / Windsurf)

```json
{
  "mcpServers": {
    "unitcostlab-steam-game-launch-retention-audit": {
      "url": "https://api.unitcostlab.com/mcp/recipes/steam-game-launch-retention-audit",
      "headers": {
        "Authorization": "Bearer ama_live_REPLACE_ME"
      }
    }
  }
}
```

Or connect via OAuth 2.1 dynamic client registration (RFC 9728 + RFC 7591 + PKCE S256) directly from Claude Connectors / ChatGPT Apps.

## Input Parameters

- `steam_app_id` — Exact Steam numeric App ID (e.g. 1245620 for Elden Ring, 2358720 for Black Myth: Wukong).
- `game_name` — Game title for Twitch/YouTube/Reddit lookup (and Steam App ID resolution when steam_app_id is omitted).
- `country` — 2-letter Steam storefront country code for pricing (default "us").

## Get an API Key

- Instant prepaid keys (Starter $10 / Growth $49 / Scale $199, zero monthly fee): https://api.unitcostlab.com/pricing
- Autonomous pay-per-call with Base USDC via x402 (`402 Payment Required` -> `PAYMENT-SIGNATURE`).

## Sample Request (REST)

```bash
curl -X POST https://api.unitcostlab.com/v1/recipes/steam-game-launch-retention-audit \
  -H "Authorization: Bearer YOUR_UNITCOSTLAB_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"steam_app_id":1245620,"game_name":"ELDEN RING","country":"us"}'
```

## Links

- Documentation & Playground: https://api.unitcostlab.com/docs
- Tool Overview: https://api.unitcostlab.com/recipes/steam-game-launch-retention-audit
- Standalone Doc Page: https://github.com/unitcostlab/unitcostlab-meta-api/blob/main/docs/recipes/steam-game-launch-retention-audit.md
- Main Repository: https://github.com/unitcostlab/unitcostlab-meta-api
- Agent Skill (`SKILL.md`): https://github.com/unitcostlab/unitcostlab-meta-api/tree/main/skills/unitcostlab-steam-game-launch-retention-audit
