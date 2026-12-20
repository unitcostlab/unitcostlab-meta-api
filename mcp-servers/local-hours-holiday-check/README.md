# UnitCostLab — Local Business Hours vs. Map Conflict & Holiday Risk Checker (Remote MCP Server)

Use before dispatching a visit or delivery to reconcile official LocalBusiness JSON-LD hours, map conflicts, split shifts, DST, and CN/UK/US public holidays or makeup workdays. Send business_name, target_date and official_url or a schedule. Add target_time for a visit. Returns decision.action, remaining open minutes, next valid window, and source conflict flags. $0.03/call ($0 on errors). Check published exceptions before traveling. Entry is never guaranteed.

Check store opening hours, split shifts, DST & CN/UK/US public holiday closures ($0.03/call).

- **MCP Tool Name**: `check_local_hours_holiday`
- **Remote Streamable HTTP MCP Endpoint**: `https://api.unitcostlab.com/mcp/local-hours-holiday-check`
- **REST Endpoint**: `POST https://api.unitcostlab.com/v1/local-hours-holiday-check`
- **OpenAPI 3.1 Spec**: `https://api.unitcostlab.com/openapi/local-hours-holiday-check.json`
- **OAuth 2.1 Discovery (RFC 9728)**: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/local-hours-holiday-check`
- **Category**: Market, Pricing & Business Identity (`Local Business Operations & Travel Verification`)
- **Pricing**: $0.03 / call (3 credits) — prepaid API key or pay-per-call Base USDC via x402 (`eip155:8453`); strictly `$0.00` on `400/401/402/409/413/429/503` errors.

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

## Input Parameters

- `branch_id` — Exact branchCode, identifier or @id in the official JSON-LD.
- `appointment` — Check fixed service slots against branch-specific dated JSON-LD. At as_of, page age ≤24h and availability age ≤15min. No booking is made.
- `branches` — Additional branch records for the same local target date. Include only branch-specific official exceptions.
- `dispatch` — Carrier contract and weather observations for this warehouse and dispatch date. Requires time_zone.
- `business_name` *(required)* — Store, clinic, or venue name.
- `country_code` — Two-letter ISO country code for built-in public holiday calendars (e.g., CN, GB, US).
- `target_date` *(required)* — Visit date at the venue, YYYY-MM-DD.
- `target_time` — Local arrival time HH:mm at the venue. Opening is inclusive, closing exclusive.
- `time_zone` — Venue IANA zone for daylight-saving checks. Omit for local wall-clock comparisons only.
- `visit_minutes` — Minimum continuous minutes needed from target_time. Breaks do not count.
- `subdivision_code` — ISO 3166-2 region. Use GB-ENG, GB-WLS, GB-SCT or GB-NIR for UK bank holidays. US OPM covers federal dates only.
- `official_special_hours` — Published exception for target_date only, e.g. closed or 10:00-12:00,14:00-16:00. Overrides regular hours.
- `official_hours` — Weekly hours from the official source. Use closed, 24h, split or overnight ranges such as 09:00-12:00,13:00-18:00 or 20:00-02:00. Omit unknown days.
- `map_hours` — Weekly hours listed on Google Maps / Apple Maps / third-party directory.
- `official_page_html` — Optional offline official website HTML containing OpeningHoursSpecification JSON-LD.
- `official_url` — Optional public official website URL (SSRF-guarded live JSON-LD extraction when official_hours omitted).
- `holiday_override_status` — Set only if the merchant published an explicit holiday hours notice for target_date.
- `known_holidays` — Optional caller-provided holiday dates to check deterministically offline.
- `use_live_holiday_api` — Check the official CN 2026/2027, UK or US federal calendar. Other countries need a sponsored Nager.Date adapter. A supplied nonempty known_holidays list takes priority.

## Get an API Key

- Instant prepaid keys (Starter $10 / Growth $49 / Scale $199, zero monthly fee): https://api.unitcostlab.com/pricing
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
- Standalone Doc Page: https://github.com/unitcostlab/unitcostlab-meta-api/blob/main/docs/tools/local-hours-holiday-check.md
- Main Repository: https://github.com/unitcostlab/unitcostlab-meta-api
- Agent Skill (`SKILL.md`): https://github.com/unitcostlab/unitcostlab-meta-api/tree/main/skills/unitcostlab-local-hours-holiday-check
