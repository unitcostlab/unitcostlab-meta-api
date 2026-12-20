# #18 Store Hours

[Catalog](../tools/) · [Home](../../README.md)

Use before dispatching a visit or delivery to reconcile official LocalBusiness JSON-LD hours, map conflicts, split shifts, DST, and CN/UK/US public holidays or makeup workdays. Send business_name, target_date and official_url or a schedule. Add target_time for a visit. Returns decision.action, remaining open minutes, next valid window, and source conflict flags. $0.03/call ($0 on errors). Check published exceptions before traveling. Entry is never guaranteed.

Check the date and coverage of each source in the response. Some checks require caller-supplied evidence.

- REST · `POST https://api.unitcostlab.com/v1/local-hours-holiday-check`
- [Single-tool MCP](https://api.unitcostlab.com/mcp/local-hours-holiday-check) · `check_local_hours_holiday`
- [OpenAPI](https://api.unitcostlab.com/openapi/local-hours-holiday-check.json) · [MCP setup](../../mcp-servers/local-hours-holiday-check/README.md) · [Agent skill](../../skills/unitcostlab-local-hours-holiday-check/SKILL.md)
- [Apify publisher](https://apify.com/unitcostlab) (check individual listings)

## Input parameters

See the [request schema](https://api.unitcostlab.com/openapi/local-hours-holiday-check.json) for nested fields and conditional requirements. Fields marked “conditional or optional” can depend on other inputs.

| Field | Type | Required | Constraints | Description |
| --- | --- | --- | --- | --- |
| `branch_id` | string | conditional or optional | minLength 1, maxLength 120 | Exact branchCode, identifier or @id in the official JSON-LD. |
| `appointment` | object | conditional or optional | — | Check fixed service slots against branch-specific dated JSON-LD. At as_of, page age ≤24h and availability age ≤15min. No booking is made. |
| `branches` | array | conditional or optional | minItems 1, maxItems 8 | Additional branch records for the same local target date. Include only branch-specific official exceptions. |
| `dispatch` | object | conditional or optional | — | Carrier contract and weather observations for this warehouse and dispatch date. Requires time_zone. |
| `business_name` | string | yes | minLength 1, maxLength 160 | Store, clinic, or venue name. |
| `country_code` | string | conditional or optional | default "US" | Two-letter ISO country code for built-in public holiday calendars (e.g., CN, GB, US). |
| `target_date` | string | yes | — | Visit date at the venue, YYYY-MM-DD. |
| `target_time` | string | conditional or optional | — | Local arrival time HH:mm at the venue. Opening is inclusive, closing exclusive. |
| `time_zone` | string | conditional or optional | minLength 1, maxLength 64 | Venue IANA zone for daylight-saving checks. Omit for local wall-clock comparisons only. |
| `visit_minutes` | integer | conditional or optional | minimum 1, maximum 1440 | Minimum continuous minutes needed from target_time. Breaks do not count. |
| `subdivision_code` | string | conditional or optional | — | ISO 3166-2 region. Use GB-ENG, GB-WLS, GB-SCT or GB-NIR for UK bank holidays. US OPM covers federal dates only. |
| `official_special_hours` | string | conditional or optional | minLength 1, maxLength 96 | Published exception for target_date only, e.g. closed or 10:00-12:00,14:00-16:00. Overrides regular hours. |
| `official_hours` | object | conditional or optional | — | Weekly hours from the official source. Use closed, 24h, split or overnight ranges such as 09:00-12:00,13:00-18:00 or 20:00-02:00. Omit unknown days. |
| `map_hours` | object | conditional or optional | — | Weekly hours listed on Google Maps / Apple Maps / third-party directory. |
| `official_page_html` | string | conditional or optional | minLength 20, maxLength 120000 | Optional offline official website HTML containing OpeningHoursSpecification JSON-LD. |
| `official_url` | string | conditional or optional | format "uri", maxLength 500 | Optional public official website URL (SSRF-guarded live JSON-LD extraction when official_hours omitted). |
| `holiday_override_status` | string | conditional or optional | default "none", enum ["none", "confirmed_open_regular", "confirmed_open_special", "confirmed_closed"] | Set only if the merchant published an explicit holiday hours notice for target_date. |
| `known_holidays` | array | conditional or optional | maxItems 40 | Optional caller-provided holiday dates to check deterministically offline. |
| `use_live_holiday_api` | boolean | conditional or optional | default false | Check the official CN 2026/2027, UK or US federal calendar. Other countries need a sponsored Nager.Date adapter. A supplied nonempty known_holidays list takes priority. |

## Example request body

```json
{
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
```
