# #18 Local Business Hours vs. Map Conflict & Holiday Risk Checker

[← All 44 UnitCostLab Tools](./README.md) · [Main README](../../README.md) · [Live Interactive Page](https://api.unitcostlab.com/tools/local-hours-holiday-check) · [Single-Tool OpenAPI 3.1](https://api.unitcostlab.com/openapi/local-hours-holiday-check.json) · [Official MCP Registry](https://registry.modelcontextprotocol.io/v0.1/servers/com.unitcostlab.api%2Flocal-hours-holiday-check/versions/latest)

> **REST:** `POST https://api.unitcostlab.com/v1/local-hours-holiday-check`  
> **Dedicated Single-Tool MCP:** `https://api.unitcostlab.com/mcp/local-hours-holiday-check` (`check_local_hours_holiday`) · **Full 38-Tool Studio MCP:** `https://api.unitcostlab.com/mcp`  
> **Official MCP Registry:** `com.unitcostlab.api/local-hours-holiday-check` (`v1.6.1`, `status: active`)  
> **Price:** `3 credits` (`$0.03` per valid result; `$0.00` on `400/401/402/413/429/503` errors)  
> **Vertical:** Market, Pricing & Content Intel · **Domain:** Local Business Operations & Travel Verification  
> **Target Audience:** Local directory QA teams, field logistics dispatchers & travel/concierge agents  
> **Latency Target:** <15ms offline / <3s live venue or official holiday calendar · **Execution Mode:** Deterministic rules + optional live zero-cost official APIs

## Overview

Use before dispatching a visit or delivery to reconcile official LocalBusiness JSON-LD hours, map conflicts, split shifts, DST, and CN/UK/US public holidays or makeup workdays. Supply venue hours/map snapshot, planned arrival time, and venue time_zone. Returns decision.action, remaining open minutes, next valid window, and source conflict flags. $0.03/call ($0 on errors). No live entry guarantee; uses supplied hours and official holiday calendars.

**Tags:** `local-business` `store-hours` `opening-hours` `holidays` `public-holidays` `google-maps` `local-seo` `json-ld` `field-dispatch` `operations` `travel-agents`

## Supported Scenarios (7 Built-In Presets)

- **Official Store Hours vs. Map Listing & US Holiday Risk Check ($0.03)** — Catch Friday/Sunday hours conflicts between official website and map listing, plus unconfirmed Christmas Day holiday risk.
- **Extract LocalBusiness JSON-LD Hours & Check Regular Weekday** — Parse OpeningHoursSpecification JSON-LD directly from official HTML and verify consistency against map hours.
- **Generate branch-level map hours review tickets** — Compare storefront and directory windows per location, keeping an overnight venue separate from a closed shop.
- **Check two branch announcements for a public holiday** — Compare a dated closure and a confirmed opening against the map. A holiday alone cannot establish closure.
- **Separate this year’s holiday exception from last year’s** — Match the target branch and exact calendar date before overriding a weekly schedule.
- **Check a cross-year warehouse cutoff in local time** — Compare an offset-aware ready time with the contracted Tokyo cutoff during the New Year holiday.
- **Check NWS warnings against the dispatch window** — Report overlapping warehouse alerts separately from confirmed carrier suspensions.

## Input Parameters

| Parameter | Type | Required | Constraints / Default | Description |
| :--- | :--- | :---: | :--- | :--- |
| `branch_id` | string | No | minLen: `1`, maxLen: `120` | Exact branchCode, identifier or @id in the official JSON-LD. |
| `appointment` | object ({ confirmation, service_id, as_of, official_captured_at, travel_minutes, ... }) | No | — | Check fixed service slots against branch-specific dated JSON-LD. At as_of, page age ≤24h and availability age ≤15min. No booking is made. |
| `branches` | array<object ({ branch_id, official_hours, map_hours, notices })> | No | minItems: `1`, maxItems: `8` | Additional branch records for the same local target date. Include only branch-specific official exceptions. |
| `dispatch` | object ({ ready_at, cutoff_local, carrier_status, nws_alerts }) | No | — | Carrier contract and weather observations for this warehouse and dispatch date. Requires time_zone. |
| `business_name` | string | **Yes** | minLen: `1`, maxLen: `160` | Store, clinic, or venue name. |
| `country_code` | string | No | default: `"US"` | Two-letter ISO country code for built-in public holiday calendars (e.g., CN, GB, US). |
| `target_date` | string | **Yes** | — | Visit date at the venue, YYYY-MM-DD. |
| `target_time` | string | No | — | Local arrival time HH:mm at the venue. Opening is inclusive, closing exclusive. |
| `time_zone` | string | No | minLen: `1`, maxLen: `64` | Venue IANA zone for daylight-saving checks. Omit for local wall-clock comparisons only. |
| `visit_minutes` | integer | No | min: `1`, max: `1440` | Minimum continuous minutes needed from target_time. Breaks do not count. |
| `subdivision_code` | string | No | — | ISO 3166-2 region. Use GB-ENG, GB-WLS, GB-SCT or GB-NIR for UK bank holidays. US OPM covers federal dates only. |
| `official_special_hours` | string | No | minLen: `1`, maxLen: `96` | Published exception for target_date only, e.g. closed or 10:00-12:00,14:00-16:00. Overrides regular hours. |
| `official_hours` | object ({ mon, tue, wed, thu, fri, ... }) | No | — | Weekly hours from the official source. Use closed, 24h, split or overnight ranges such as 09:00-12:00,13:00-18:00 or 20:00-02:00. Omit unknown days. |
| `map_hours` | object ({ mon, tue, wed, thu, fri, ... }) | No | — | Weekly hours listed on Google Maps / Apple Maps / third-party directory. |
| `official_page_html` | string | No | minLen: `20`, maxLen: `120000` | Optional offline official website HTML containing OpeningHoursSpecification JSON-LD. |
| `official_url` | string | No | maxLen: `500`, format: `uri` | Optional public official website URL (SSRF-guarded live JSON-LD extraction when official_hours omitted). |
| `holiday_override_status` | enum (`none`, `confirmed_open_regular`, `confirmed_open_special`, `confirmed_closed`) | No | default: `"none"` | Set only if the merchant published an explicit holiday hours notice for target_date. |
| `known_holidays` | array<object ({ date, name })> | No | maxItems: `40` | Optional caller-provided holiday dates to check deterministically offline. |
| `use_live_holiday_api` | boolean | No | default: `false` | Check the official CN 2026/2027, UK or US federal calendar. Other countries need a sponsored Nager.Date adapter. A supplied nonempty known_holidays list takes priority. |

## Usage Examples

### 1. REST API (`curl` + Prepaid Bearer Key)

```bash
curl -sS -X POST "https://api.unitcostlab.com/v1/local-hours-holiday-check" \
  -H "Authorization: Bearer ama_live_YOUR_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{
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
}'
```

### 2. Streamable HTTP MCP (Dedicated Single-Tool `/mcp/local-hours-holiday-check` or Full `/mcp`)

Connect any MCP client (Claude, Cursor, Windsurf, custom agents) to the isolated single-tool server `https://api.unitcostlab.com/mcp/local-hours-holiday-check` (or the full 38-tool gateway `https://api.unitcostlab.com/mcp`) and invoke `check_local_hours_holiday`:

```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "method": "tools/call",
  "params": {
    "name": "check_local_hours_holiday",
    "arguments": {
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
  }
}
```

### 3. Pay-Per-Request via x402 (Base Mainnet USDC, No Account Needed)

Send the same `POST https://api.unitcostlab.com/v1/local-hours-holiday-check` request without an API key to receive an `HTTP 402` quote for **$0.03 USDC** on Base Mainnet (`eip155:8453`), then retry with your signed `PAYMENT-SIGNATURE` header.

### 4. Run on Apify Store (Pay-Per-Event)

- **Dedicated Vertical Actor:** [UnitCostLab Market, Pricing & Intel — 12 MCP APIs](https://apify.com/unitcostlab/unitcostlab-ecommerce-intel-mcp)
- **Full 38-API Studio Actor:** [UnitCostLab — 38 Trade, Compliance, Research & Market MCP APIs](https://apify.com/unitcostlab/unitcostlab-meta-api)

**Ready-to-Run Apify Public Tasks:**

- [Official Store Hours vs. Map Listing & US Holiday Risk Check](https://apify.com/unitcostlab/unitcostlab-ecommerce-intel-mcp/examples/official-store-hours-vs-map-listing-us-holiday-risk-check) (`unitcostlab-ecommerce-intel-mcp`)

## Pricing & Zero-Charge Contract

- **Unit Cost:** `3 credits` (`$0.03`) under the unified `cent_v2` ledger (`1 credit = $0.01`).
- **Zero Charge on Failures:** Invalid requests (`HTTP 400`), auth/quota rejections (`401`/`402`), payload limits (`413`), rate limits (`429`), and upstream outages (`503`) always cost **`$0.00`**.
- **Idempotency:** Pass an `Idempotency-Key` header on REST requests to prevent duplicate charges on network retries.

## Related Tools in Market, Pricing & Content Intel

- [#10 B2B Vendor Payee, Email Domain, RDAP Age & Sanctions Check](./entity-domain-consistency.md) (`8 cr` / `$0.08`)
- [#12 Shopify Store Catalog Price, Promo & Stockout Diff API](./shopify-catalog-diff.md) (`5 cr` / `$0.05`)
- [#13 SaaS Pricing Hike, Per-Seat Shift & Shrinkflation Detector](./saas-pricing-diff.md) (`5 cr` / `$0.05`)
- [#19 SERP Intent Overlap & Keyword Merge vs. Split Clustering API](./serp-intent-overlap.md) (`4 cr` / `$0.04`)
- [#20 Cross-Platform Topic Echo & Independent Signal Check](./cross-platform-topic-echo.md) (`4 cr` / `$0.04`)
- [#22 Return Ticket, Listing Copy & Batch Inspection Triage](./return-vs-rewrite-triage.md) (`6 cr` / `$0.06`)
- [#24 Branch Review Drop & Menu Price Check](./local-review-inflection.md) (`4 cr` / `$0.04`)
- [#27 Challenge tutorial, FAQ and spare part gaps](./tutorial-faq-gap-falsifier.md) (`5 cr` / `$0.05`)
- [#28 Brand vs channel checkout price and availability](./brand-channel-price-gap.md) (`5 cr` / `$0.05`)
- [#30 Incremental place enrichment and duplicate review](./place-dedupe-increment.md) (`4 cr` / `$0.04`)
- [#37 Music recording identity and artist page audit](./music-catalog-split-audit.md) (`5 cr` / `$0.05`)
