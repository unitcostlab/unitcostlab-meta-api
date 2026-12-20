# UnitCostLab — Venue weather alert overlap (Remote MCP Server)

Use before opening gates or delaying a US outdoor concert, festival, or sports event to match NWS alert polygons and UGC county codes against admission, showtime, and curfew hours. Send US venue coordinates, country, ISO starts/ends, time_zone and live_nws=true or an alert snapshot. Returns alert overlaps per event phase and candidate delay windows within venue curfew. $0.04/call ($0 on errors). Active alerts only. Never use as safety clearance.

Match US NWS alert polygons/UGC zones against outdoor event & venue curfew windows ($0.04/call).

- **MCP Tool Name**: `outdoor_event_weather_guard`
- **Remote Streamable HTTP MCP Endpoint**: `https://api.unitcostlab.com/mcp/outdoor-event-weather-guard`
- **REST Endpoint**: `POST https://api.unitcostlab.com/v1/outdoor-event-weather-guard`
- **OpenAPI 3.1 Spec**: `https://api.unitcostlab.com/openapi/outdoor-event-weather-guard.json`
- **OAuth 2.1 Discovery (RFC 9728)**: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/outdoor-event-weather-guard`
- **Category**: Compliance, Identity & Public Alerts (`Outdoor event planning`)
- **Pricing**: $0.04 / call (4 credits) — prepaid API key or pay-per-call Base USDC via x402 (`eip155:8453`); strictly `$0.00` on `400/401/402/409/413/429/503` errors.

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

## Input Parameters

- `venue` *(required)* — [longitude, latitude]
- `country` *(required)* — Two-letter ISO country code for jurisdictional rules or weather feeds (e.g., US).
- `ugc` — Array of US National Weather Service UGC county/zone codes (e.g., TXC453, TXZ192) covering the venue.
- `starts` *(required)* — Event start timestamp in ISO-8601 format (with offset or evaluated under time_zone).
- `ends` *(required)* — Event end timestamp in ISO-8601 format.
- `observed_at` — ISO-8601 timestamp when the observation or alert snapshot was captured.
- `time_zone` *(required)* — IANA time zone identifier for local schedule and DST evaluation (e.g., America/Chicago).
- `operations` — Venue plan. Public start minus ingress through end plus egress must avoid every alert including clearance lead and post-alert hold. site_closes is the last departure deadline.
- `nws_alerts` — Optional offline US NWS active alerts GeoJSON/array snapshot for deterministic evaluation.
- `live_nws` — Send the public US venue point to NWS once. Omit observed_at and nws_alerts. Only current alerts, not a forecast.

## Get an API Key

- Instant prepaid keys (Starter $10 / Growth $49 / Scale $199, zero monthly fee): https://api.unitcostlab.com/pricing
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
- Standalone Doc Page: https://github.com/unitcostlab/unitcostlab-meta-api/blob/main/docs/tools/outdoor-event-weather-guard.md
- Main Repository: https://github.com/unitcostlab/unitcostlab-meta-api
- Agent Skill (`SKILL.md`): https://github.com/unitcostlab/unitcostlab-meta-api/tree/main/skills/unitcostlab-outdoor-event-weather-guard
