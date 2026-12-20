# #38 Venue weather alert overlap

[← All 44 UnitCostLab Tools](./README.md) · [Main README](../../README.md) · [Live Interactive Page](https://api.unitcostlab.com/tools/outdoor-event-weather-guard) · [Single-Tool OpenAPI 3.1](https://api.unitcostlab.com/openapi/outdoor-event-weather-guard.json) · [Official MCP Registry](https://registry.modelcontextprotocol.io/v0.1/servers/com.unitcostlab.api%2Foutdoor-event-weather-guard/versions/latest)

> **REST:** `POST https://api.unitcostlab.com/v1/outdoor-event-weather-guard`  
> **Dedicated Single-Tool MCP:** `https://api.unitcostlab.com/mcp/outdoor-event-weather-guard` (`outdoor_event_weather_guard`) · **Full 38-Tool Studio MCP:** `https://api.unitcostlab.com/mcp`  
> **Official MCP Registry:** `com.unitcostlab.api/outdoor-event-weather-guard` (`v1.6.1`, `status: active`)  
> **Price:** `4 credits` (`$0.04` per valid result; `$0.00` on `400/401/402/413/429/503` errors)  
> **Vertical:** Compliance, HR & Ad QA · **Domain:** Outdoor event planning  
> **Target Audience:** US event operators and venue coordinators  
> **Latency Target:** <2s snapshot · **Execution Mode:** Deterministic rules + optional live zero-cost official APIs

## Overview

Use before opening gates or delaying a US outdoor concert, festival, or sports event to match NWS alert polygons and UGC county codes against admission, showtime, and curfew hours. Supply country (US), starts/ends ISO timestamps, time_zone, and UGC codes or NWS alerts. Returns alert overlaps per event phase and candidate delay windows within venue curfew. $0.04/call ($0 on errors). US NWS operational review aid only; not a life-safety clearance.

**Tags:** `weather` `nws` `events`

## Supported Scenarios (3 Built-In Presets)

- **Review severe weather near a venue** — Check actual location and event period across UTC midnight.
- **Review a heat advisory using the venue zone code** — Route the active zone advisory to the market organizer. Exclude a severe warning that expires exactly as the market opens.
- **Resolve missing venue coverage before starting a race** — Obtain the zone for the start line when a storm warning overlaps the race time but has no polygon for a point check.

## Input Parameters

| Parameter | Type | Required | Constraints / Default | Description |
| :--- | :--- | :---: | :--- | :--- |
| `venue` | array<any> | **Yes** | minItems: `2`, maxItems: `2` | [longitude, latitude] |
| `country` | string | **Yes** | — | Two-letter ISO country code for jurisdictional rules or weather feeds (e.g., US). |
| `ugc` | array<string> | No | default: `[]`, maxItems: `15` | Array of US National Weather Service UGC county/zone codes (e.g., TXC453, TXZ192) covering the venue. |
| `starts` | string | **Yes** | maxLen: `48`, format: `date-time` | Event start timestamp in ISO-8601 format (with offset or evaluated under time_zone). |
| `ends` | string | **Yes** | maxLen: `48`, format: `date-time` | Event end timestamp in ISO-8601 format. |
| `observed_at` | string | No | maxLen: `48`, format: `date-time` | ISO-8601 timestamp when the observation or alert snapshot was captured. |
| `time_zone` | string | **Yes** | minLen: `1`, maxLen: `128` | IANA time zone identifier for local schedule and DST evaluation (e.g., America/Chicago). |
| `operations` | object ({ ingress_minutes, clearance_minutes, egress_minutes, post_alert_minutes, site_closes }) | No | — | Venue plan. Public start minus ingress through end plus egress must avoid every alert including clearance lead and post-alert hold. site_closes is the last departure deadline. |
| `nws_alerts` | array<object ({ id, event, severity, onset, expires, ... })> \| object ({ request_url, response }) \| null | No | — | Optional offline US NWS active alerts GeoJSON/array snapshot for deterministic evaluation. |
| `live_nws` | boolean | No | default: `false` | Send the public US venue point to NWS once. Omit observed_at and nws_alerts. Only current alerts, not a forecast. |

## Usage Examples

### 1. REST API (`curl` + Prepaid Bearer Key)

```bash
curl -sS -X POST "https://api.unitcostlab.com/v1/outdoor-event-weather-guard" \
  -H "Authorization: Bearer ama_live_YOUR_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{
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
}'
```

### 2. Streamable HTTP MCP (Dedicated Single-Tool `/mcp/outdoor-event-weather-guard` or Full `/mcp`)

Connect any MCP client (Claude, Cursor, Windsurf, custom agents) to the isolated single-tool server `https://api.unitcostlab.com/mcp/outdoor-event-weather-guard` (or the full 38-tool gateway `https://api.unitcostlab.com/mcp`) and invoke `outdoor_event_weather_guard`:

```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "method": "tools/call",
  "params": {
    "name": "outdoor_event_weather_guard",
    "arguments": {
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
  }
}
```

### 3. Pay-Per-Request via x402 (Base Mainnet USDC, No Account Needed)

Send the same `POST https://api.unitcostlab.com/v1/outdoor-event-weather-guard` request without an API key to receive an `HTTP 402` quote for **$0.04 USDC** on Base Mainnet (`eip155:8453`), then retry with your signed `PAYMENT-SIGNATURE` header.

### 4. Run on Apify Store (Pay-Per-Event)

- **Dedicated Vertical Actor:** [UnitCostLab Compliance, HR & Ad QA — 9 MCP APIs](https://apify.com/unitcostlab/unitcostlab-compliance-legal-mcp)
- **Full 38-API Studio Actor:** [UnitCostLab — 38 Trade, Compliance, Research & Market MCP APIs](https://apify.com/unitcostlab/unitcostlab-meta-api)

**Ready-to-Run Apify Public Tasks:**

- [Review severe weather near a venue](https://apify.com/unitcostlab/unitcostlab-compliance-legal-mcp/examples/review-severe-weather-near-a-venue) (`unitcostlab-compliance-legal-mcp`)

## Pricing & Zero-Charge Contract

- **Unit Cost:** `4 credits` (`$0.04`) under the unified `cent_v2` ledger (`1 credit = $0.01`).
- **Zero Charge on Failures:** Invalid requests (`HTTP 400`), auth/quota rejections (`401`/`402`), payload limits (`413`), rate limits (`429`), and upstream outages (`503`) always cost **`$0.00`**.
- **Idempotency:** Pass an `Idempotency-Key` header on REST requests to prevent duplicate charges on network retries.

## Related Tools in Compliance, HR & Ad QA

- [#3 US Product Compliance, CPSC eFiling & Listing Copy Linter](./us-compliance-guard.md) (`12 cr` / `$0.12`)
- [#6 US Pay Transparency & ATS-to-Job-Board Salary Compliance Gate](./us-job-posting-compliance.md) (`12 cr` / `$0.12`)
- [#7 EU Omnibus Art. 6a, UK DMCC & US FTC Promo Price Auditor](./promo-price-compliance.md) (`12 cr` / `$0.12`)
- [#14 Job Listing Official ATS & Remote Geo-Limit Verifier](./job-board-verify.md) (`6 cr` / `$0.06`)
- [#15 Paid Ad Copy vs. Landing Page Price, Stock & Promo Auditor](./ad-landing-drift.md) (`6 cr` / `$0.06`)
- [#25 LEI, EU VAT & Corporate Lineage Screening](./eu-global-entity-kyb-graph.md) (`8 cr` / `$0.08`)
- [#35 Vehicle campaigns, complaint timing and EV payback](./vehicle-recall-complaint-roi.md) (`6 cr` / `$0.06`)
- [#36 Food listing allergens and recall lot QA](./food-allergen-recall-qa.md) (`5 cr` / `$0.05`)
