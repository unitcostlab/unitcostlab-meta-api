---
name: unitcostlab-outdoor-event-weather-guard
description: "Use before opening gates or delaying a US outdoor concert, festival, or sports event to match NWS alert polygons and UGC county codes against admission, showtime, and curfew hours. Send US venue coordinates, country, ISO starts/ends, time_zone and live_nws=true or an alert snapshot. Returns alert overlaps per event phase and candidate delay windows within venue curfew. $0.04/call ($0 on errors). Active alerts only. Never use as safety clearance."
homepage: https://api.unitcostlab.com/tools/outdoor-event-weather-guard
metadata:
  author: UnitCostLab
  version: "2.0.0"
  pricing_usd: "0.04"
  mcp_url: https://api.unitcostlab.com/mcp/outdoor-event-weather-guard
  openapi_url: https://api.unitcostlab.com/openapi/outdoor-event-weather-guard.json
---

# Event Weather

Use before opening gates or delaying a US outdoor concert, festival, or sports event to match NWS alert polygons and UGC county codes against admission, showtime, and curfew hours. Send US venue coordinates, country, ISO starts/ends, time_zone and live_nws=true or an alert snapshot. Returns alert overlaps per event phase and candidate delay windows within venue curfew. $0.04/call ($0 on errors). Active alerts only. Never use as safety clearance.

Check the date and coverage of each source in the response. Some checks require caller-supplied evidence.

Use `outdoor_event_weather_guard` with [Streamable HTTP](https://api.unitcostlab.com/mcp/outdoor-event-weather-guard) or send `POST https://api.unitcostlab.com/v1/outdoor-event-weather-guard`. Store the UnitCostLab prepaid key in the client's credential store and send it as a Bearer token. Obtain approval before a billable call.

[Parameters](https://github.com/unitcostlab/unitcostlab-meta-api/blob/main/docs/tools/outdoor-event-weather-guard.md) · [OpenAPI](https://api.unitcostlab.com/openapi/outdoor-event-weather-guard.json) · [Pricing](https://api.unitcostlab.com/pricing)

## Example request body

```json
{
  "venue": [
    -97.75,
    30.25
  ],
  "time_zone": "America/Chicago",
  "country": "US",
  "starts": "2026-06-01T18:00:00-05:00",
  "ends": "2026-06-01T20:00:00-05:00",
  "observed_at": "2026-06-01T17:40:00-05:00",
  "nws_alerts": [
    {
      "id": "demo",
      "event": "Severe Thunderstorm Warning",
      "severity": "Severe",
      "onset": "2026-06-01T23:30:00Z",
      "expires": "2026-06-02T00:30:00Z",
      "geometry": {
        "type": "Polygon",
        "coordinates": [
          [
            [
              -98,
              30
            ],
            [
              -97,
              30
            ],
            [
              -97,
              31
            ],
            [
              -98,
              31
            ],
            [
              -98,
              30
            ]
          ]
        ]
      }
    }
  ]
}
```
