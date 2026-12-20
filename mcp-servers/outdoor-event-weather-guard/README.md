# UnitCostLab — Venue weather alert overlap (Remote MCP Server)

Check current US NWS notices against admission, clearance, event and departure times. Find a delay within venue hours for review only. No safety clearance.

- **MCP Tool Name**: `outdoor_event_weather_guard`
- **Remote Streamable HTTP MCP Endpoint**: `https://api.unitcostlab.com/mcp/outdoor-event-weather-guard`
- **REST Endpoint**: `POST https://api.unitcostlab.com/v1/outdoor-event-weather-guard`
- **OpenAPI 3.1 Spec**: `https://api.unitcostlab.com/openapi/outdoor-event-weather-guard.json`
- **OAuth 2.1 Discovery (RFC 9728)**: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/outdoor-event-weather-guard`
- **Category**: Compliance, HR & Ad QA (`Outdoor event planning`)
- **Pricing**: $0.04 / call (4 credits) — prepaid API key or pay-per-call Base USDC via x402 (`eip155:8453`).

## Quick Connect (Claude Desktop / Cursor / Cline / Windsurf)

```json
{
  "mcpServers": {
    "unitcostlab-outdoor-event-weather-guard": {
      "url": "https://api.unitcostlab.com/mcp/outdoor-event-weather-guard",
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
curl -X POST https://api.unitcostlab.com/v1/outdoor-event-weather-guard \
  -H "Authorization: Bearer YOUR_UNITCOSTLAB_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"venue":[-97.75,30.25],"time_zone":"America/Chicago","country":"US","starts":"2026-06-01T18:00:00-05:00","ends":"2026-06-01T20:00:00-05:00","observed_at":"2026-06-01T17:40:00-05:00","nws_alerts":[{"id":"demo","event":"Severe Thunderstorm Warning","severity":"Severe","onset":"2026-06-01T23:30:00Z","expires":"2026-06-02T00:30:00Z","geometry":{"type":"Polygon","coordinates":[[[-98,30],[-97,30],[-97,31],[-98,31],[-98,30]]]}}]}'
```

## Links

- Documentation & Playground: https://api.unitcostlab.com/docs
- Tool Overview: https://api.unitcostlab.com/tools/outdoor-event-weather-guard
- Main Repository: https://github.com/unitcostlab/unitcostlab-meta-api
- Agent Skill (`SKILL.md`): https://github.com/unitcostlab/unitcostlab-meta-api/tree/main/skills/unitcostlab-outdoor-event-weather-guard
