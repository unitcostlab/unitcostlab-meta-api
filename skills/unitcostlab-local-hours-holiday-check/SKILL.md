---
name: unitcostlab-local-hours-holiday-check
description: "Use before dispatching a visit or delivery to reconcile official LocalBusiness JSON-LD hours, map conflicts, split shifts, DST, and CN/UK/US public holidays or makeup workdays. Send business_name, target_date and official_url or a schedule. Add target_time for a visit. Returns decision.action, remaining open minutes, next valid window, and source conflict flags. $0.03/call ($0 on errors). Check published exceptions before traveling. Entry is never guaranteed."
homepage: https://api.unitcostlab.com/tools/local-hours-holiday-check
metadata:
  author: UnitCostLab
  version: "2.0.0"
  pricing_usd: "0.03"
  mcp_url: https://api.unitcostlab.com/mcp/local-hours-holiday-check
  openapi_url: https://api.unitcostlab.com/openapi/local-hours-holiday-check.json
---

# Store Hours

Use before dispatching a visit or delivery to reconcile official LocalBusiness JSON-LD hours, map conflicts, split shifts, DST, and CN/UK/US public holidays or makeup workdays. Send business_name, target_date and official_url or a schedule. Add target_time for a visit. Returns decision.action, remaining open minutes, next valid window, and source conflict flags. $0.03/call ($0 on errors). Check published exceptions before traveling. Entry is never guaranteed.

Check the date and coverage of each source in the response. Some checks require caller-supplied evidence.

Use `check_local_hours_holiday` with [Streamable HTTP](https://api.unitcostlab.com/mcp/local-hours-holiday-check) or send `POST https://api.unitcostlab.com/v1/local-hours-holiday-check`. Store the UnitCostLab prepaid key in the client's credential store and send it as a Bearer token. Obtain approval before a billable call.

[Parameters](https://github.com/unitcostlab/unitcostlab-meta-api/blob/main/docs/tools/local-hours-holiday-check.md) · [OpenAPI](https://api.unitcostlab.com/openapi/local-hours-holiday-check.json) · [Pricing](https://api.unitcostlab.com/pricing)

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
