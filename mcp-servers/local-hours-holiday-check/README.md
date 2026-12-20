# UnitCostLab — Local Business Hours vs. Map Conflict & Holiday Risk Checker (Remote MCP Server)

Plan a visit or dispatch using official hours, LocalBusiness JSON-LD, supplied map hours and optional official calendars for mainland China, UK bank holidays or US federal holidays. Distinguish Chinese holiday periods and makeup workdays. Check split shifts, overnight carry, dated exceptions and local arrival duration. Returns decision.action, remaining minutes, next window, source conflicts and coverage. Supply the venue time zone for DST checks. No live entry guarantee.

- **MCP Tool Name**: `check_local_hours_holiday`
- **Remote Streamable HTTP MCP Endpoint**: `https://api.unitcostlab.com/mcp/local-hours-holiday-check`
- **REST Endpoint**: `POST https://api.unitcostlab.com/v1/local-hours-holiday-check`
- **OpenAPI 3.1 Spec**: `https://api.unitcostlab.com/openapi/local-hours-holiday-check.json`
- **OAuth 2.1 Discovery (RFC 9728)**: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/local-hours-holiday-check`
- **Category**: Market, Pricing & Content Intel (`Local Business Operations & Travel Verification`)
- **Pricing**: $0.03 / call (3 credits) — prepaid API key or pay-per-call Base USDC via x402 (`eip155:8453`).

## Quick Connect (Claude Desktop / Cursor / Cline / Windsurf)

```json
{
  "mcpServers": {
    "unitcostlab-local-hours-holiday-check": {
      "url": "https://api.unitcostlab.com/mcp/local-hours-holiday-check",
      "headers": {
        "Authorization": "Bearer ama_live_REPLACE_ME"
      }
    }
  }
}
```

Or connect via OAuth 2.1 dynamic client registration (RFC 9728 + RFC 7591 + PKCE S256) directly from Claude Connectors / ChatGPT Apps.

## Get an API Key

- Instant prepaid keys (Starter $9 / Growth $29 / Scale $99, zero monthly fee): https://api.unitcostlab.com/docs
- Autonomous pay-per-call with Base USDC via x402 (`402 Payment Required` -> `PAYMENT-SIGNATURE`).

## Sample Request (REST)

```bash
curl -X POST https://api.unitcostlab.com/v1/local-hours-holiday-check \
  -H "Authorization: Bearer YOUR_UNITCOSTLAB_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"business_name":"Harbor Hardware & Supply","country_code":"US","target_date":"2026-12-25","target_time":"17:45","visit_minutes":30,"time_zone":"America/New_York","official_hours":{"mon":"08:00-18:00","tue":"08:00-18:00","wed":"08:00-18:00","thu":"08:00-18:00","fri":"08:00-18:00","sat":"09:00-16:00","sun":"closed"},"map_hours":{"mon":"08:00-18:00","tue":"08:00-18:00","wed":"08:00-18:00","thu":"08:00-18:00","fri":"08:00-21:00","sat":"09:00-16:00","sun":"10:00-14:00"},"use_live_holiday_api":false}'
```

## Links

- Documentation & Playground: https://api.unitcostlab.com/docs
- Tool Overview: https://api.unitcostlab.com/tools/local-hours-holiday-check
- Main Repository: https://github.com/unitcostlab/unitcostlab-meta-api
- Agent Skill (`SKILL.md`): https://github.com/unitcostlab/unitcostlab-meta-api/tree/main/skills/unitcostlab-local-hours-holiday-check
