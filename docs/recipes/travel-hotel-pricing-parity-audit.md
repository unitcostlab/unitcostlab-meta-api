# R39: Hotel & STR Cross-OTA Pricing Parity & Hidden Complaint Audit

[Recipe index](./README.md) · [Supporting API reference](../tools/README.md)

> **UnitCostLab Flagship Live-Data Recipe** · `POST /v1/recipes/travel-hotel-pricing-parity-audit` · MCP `audit_hotel_ota_pricing_and_risks` · **35 credits (`$0.35`)** · Upstream Cost Cap `$0.0700` · Errors (`400/401/402/409/413/429/503`) = **`$0.00`**

## Overview

Use when comparing live hotel and short-term rental nightly rates across Google Hotels, Booking.com and Airbnb plus recent guest complaint risks. Requires destination_or_hotel, check_in and check_out (optional adults, google_maps_place_id). Fuses live Google Hotels, Booking, Airbnb and Google Maps reviews into cheapest channel, OTA spread % and complaint risk. $0.35/call ($0 on errors). Not for US residential real-estate STR vs LTR investment underwriting.

- **Domain**: Travel & Hospitality Revenue Intel
- **Built For**: Corporate travel managers, hospitality revenue teams, and AI booking agents
- **Latency Target**: 6–18s live Google Hotels × Booking × Airbnb parity audit
- **Portal Page**: https://api.unitcostlab.com/recipes/travel-hotel-pricing-parity-audit
- **Dedicated Remote MCP**: `https://api.unitcostlab.com/mcp/recipes/travel-hotel-pricing-parity-audit`
- **Bundle Remote MCP**: `https://api.unitcostlab.com/mcp/recipes`
- **OpenAPI 3.1 Spec**: https://api.unitcostlab.com/openapi/recipes/travel-hotel-pricing-parity-audit.json

## Input Parameters

| Field | Type | Required | Description |
|---|---|---|---|
| `destination_or_hotel` | string | yes | Destination city or hotel name to compare across Booking, Airbnb and Google Hotels (e.g. "Downtown Austin TX" or "Hilton Miami Downtown"). |
| `check_in` | string | yes | Check-in date in YYYY-MM-DD format (e.g. "2027-02-10"). |
| `check_out` | string | yes | Check-out date in YYYY-MM-DD format (e.g. "2027-02-13"). |
| `adults` | integer | no | Number of adult guests for nightly pricing parity (default 2). |
| `google_maps_place_id` | string | no | Optional Google Maps place ID or URL to scan recent guest reviews for hidden fees, noise or cleanliness complaints. |

## Monid Ingredients

Delivery requires two independent external sources. Missing required evidence without a verified fallback returns HTTP 503 at zero charge. Check source receipts, coverage and decision limits before acting.

| Ingredient ID | Provider Endpoint | Role | Unit USD | Locked Route | Purpose |
|---|---|---|---:|---|---|
| `booking_search` | `anyapi:/booking.search` | Required | `$0.0008` | `badger` | Live Booking.com nightly hotel rate anchor on locked low-cost badger route |
| `airbnb_search` | `litescrape:/airbnb/search` | Required | `$0.00015` | `default` | Live Airbnb short-term rental comps by destination, dates, room type and bedrooms |
| `serpapi_google_hotels` | `serpapi:/google/hotels` | Required | `$0.015` | `default` | Google Hotels live nightly rates, total rates, OTA price breakdowns, ratings and hotel class |
| `google_maps_reviews` | `crawl4ai:/google/maps-reviews` | Optional | `$0.00014` | `default` | Google Maps review sample for one place |

## Free Official Feeds & Local Engines

- Fee-adjusted nightly cross-OTA parity spread & complaint risk analyzer

## Example Request

```bash
curl -sS -X POST https://api.unitcostlab.com/v1/recipes/travel-hotel-pricing-parity-audit \
  -H "Authorization: Bearer $UNITCOSTLAB_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  --data-raw '{"destination_or_hotel":"Downtown Austin TX","check_in":"2027-02-10","check_out":"2027-02-13","adults":2}'
```

## Example Input

```json
{
  "destination_or_hotel": "Downtown Austin TX",
  "check_in": "2027-02-10",
  "check_out": "2027-02-13",
  "adults": 2
}
```

## Remote MCP Invocation

```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "method": "tools/call",
  "params": {
    "name": "audit_hotel_ota_pricing_and_risks",
    "arguments": {
      "destination_or_hotel": "Downtown Austin TX",
      "check_in": "2027-02-10",
      "check_out": "2027-02-13",
      "adults": 2
    }
  }
}
```

## Billing & Fail-Closed Contract

- Valid HTTP 200 results debit **35 credits** (`$0.35` list) or settle via x402 Base Mainnet USDC.
- Upstream Monid spend is hard-capped at **`$0.0700`** per request (<= 25% of list price) with server-locked routes and TTL caching.
- Validation failures (`400`), auth failures (`401`/`402`), duplicate `Idempotency-Key` (`409`), rate limits (`429`), and unconfigured/unavailable upstream feeds (`503`) always charge **`$0.00`**.
