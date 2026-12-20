# #38 Event Weather

[Catalog](../tools/) · [Home](../../README.md)

Use before opening gates or delaying a US outdoor concert, festival, or sports event to match NWS alert polygons and UGC county codes against admission, showtime, and curfew hours. Send US venue coordinates, country, ISO starts/ends, time_zone and live_nws=true or an alert snapshot. Returns alert overlaps per event phase and candidate delay windows within venue curfew. $0.04/call ($0 on errors). Active alerts only. Never use as safety clearance.

Check the date and coverage of each source in the response. Some checks require caller-supplied evidence.

- REST · `POST https://api.unitcostlab.com/v1/outdoor-event-weather-guard`
- [Single-tool MCP](https://api.unitcostlab.com/mcp/outdoor-event-weather-guard) · `outdoor_event_weather_guard`
- [OpenAPI](https://api.unitcostlab.com/openapi/outdoor-event-weather-guard.json) · [MCP setup](../../mcp-servers/outdoor-event-weather-guard/README.md) · [Agent skill](../../skills/unitcostlab-outdoor-event-weather-guard/SKILL.md)
- [Apify publisher](https://apify.com/unitcostlab) (check individual listings)

## Input parameters

See the [request schema](https://api.unitcostlab.com/openapi/outdoor-event-weather-guard.json) for nested fields and conditional requirements. Fields marked “conditional or optional” can depend on other inputs.

| Field | Type | Required | Constraints | Description |
| --- | --- | --- | --- | --- |
| `venue` | array | yes | minItems 2, maxItems 2 | [longitude, latitude] |
| `country` | string | yes | — | Two-letter ISO country code for jurisdictional rules or weather feeds (e.g., US). |
| `ugc` | array | conditional or optional | maxItems 15, default [] | Array of US National Weather Service UGC county/zone codes (e.g., TXC453, TXZ192) covering the venue. |
| `starts` | string | yes | format "date-time", maxLength 48 | Event start timestamp in ISO-8601 format (with offset or evaluated under time_zone). |
| `ends` | string | yes | format "date-time", maxLength 48 | Event end timestamp in ISO-8601 format. |
| `observed_at` | string | conditional or optional | format "date-time", maxLength 48 | ISO-8601 timestamp when the observation or alert snapshot was captured. |
| `time_zone` | string | yes | minLength 1, maxLength 128 | IANA time zone identifier for local schedule and DST evaluation (e.g., America/Chicago). |
| `operations` | object | conditional or optional | — | Venue plan. Public start minus ingress through end plus egress must avoid every alert including clearance lead and post-alert hold. site_closes is the last departure deadline. |
| `nws_alerts` | union | conditional or optional | — | Optional offline US NWS active alerts GeoJSON/array snapshot for deterministic evaluation. |
| `live_nws` | boolean | conditional or optional | default false | Send the public US venue point to NWS once. Omit observed_at and nws_alerts. Only current alerts, not a forecast. |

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
