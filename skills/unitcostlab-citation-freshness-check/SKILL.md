---
name: unitcostlab-citation-freshness-check
description: "Use before you cite a web page in documentation or a RAG answer. Check that the page still opens and mentions the cited text or figures. Supply 1–10 URL or snapshot citations with optional quotes or figures. Returns broken links, paywalls, redirects and quote changes in repair order. $0.05/call ($0 on errors). Checks text presence. Cannot determine factual accuracy."
homepage: https://api.unitcostlab.com/tools/citation-freshness-check
metadata:
  author: UnitCostLab
  version: "2.0.0"
  pricing_usd: "0.05"
  mcp_url: https://api.unitcostlab.com/mcp/citation-freshness-check
  openapi_url: https://api.unitcostlab.com/openapi/citation-freshness-check.json
---

# Citation Check

Use before you cite a web page in documentation or a RAG answer. Check that the page still opens and mentions the cited text or figures. Supply 1–10 URL or snapshot citations with optional quotes or figures. Returns broken links, paywalls, redirects and quote changes in repair order. $0.05/call ($0 on errors). Checks text presence. Cannot determine factual accuracy.

Check the date and coverage of each source in the response. Some checks require caller-supplied evidence.

Use `check_citation_freshness` with [Streamable HTTP](https://api.unitcostlab.com/mcp/citation-freshness-check) or send `POST https://api.unitcostlab.com/v1/citation-freshness-check`. Store the UnitCostLab prepaid key in the client's credential store and send it as a Bearer token. Obtain approval before a billable call.

[Parameters](https://github.com/unitcostlab/unitcostlab-meta-api/blob/main/docs/tools/citation-freshness-check.md) · [OpenAPI](https://api.unitcostlab.com/openapi/citation-freshness-check.json) · [Pricing](https://api.unitcostlab.com/pricing)

## Example request body

```json
{
  "include_live_fetch": false,
  "citations": [
    {
      "id": "cit-cpsc-rule",
      "url": "https://docs.example.org/cpsc-efiling-2026",
      "claimed_title": "CPSC eFiling 2026 Timeline",
      "expected_quote": "mandatory eFiling starts July 8, 2026",
      "expected_numbers": [
        "2026",
        "July 8"
      ],
      "current_http_status": 200,
      "current_html": "<html><head><title>CPSC eFiling 2026 Timeline</title><link rel=\"canonical\" href=\"https://docs.example.org/cpsc-efiling-2026\"></head><body><p>Under the final rule, mandatory eFiling starts July 8, 2026 for standard imports.</p></body></html>"
    },
    {
      "id": "cit-vendor-price",
      "url": "https://vendor.example.com/pricing",
      "claimed_title": "Starter Plan Pricing",
      "expected_quote": "Starter plan is $29 per month",
      "expected_numbers": [
        "$29"
      ],
      "expected_figures": [
        {
          "context": "Starter plan",
          "value": "$29"
        }
      ],
      "current_http_status": 200,
      "current_html": "<html><head><title>Updated 2026 Enterprise Plans</title></head><body><p>Notice: Legacy Starter tier deprecated. Starter plan is now $49 per seat.</p></body></html>"
    },
    {
      "id": "cit-old-spec",
      "url": "https://spec.example.net/v1-archive",
      "claimed_title": "v1 Specification",
      "current_http_status": 404
    }
  ]
}
```
