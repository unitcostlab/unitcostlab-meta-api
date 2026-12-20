# #17 Citation Check

[Catalog](../tools/) · [Home](../../README.md)

Use before you cite a web page in documentation or a RAG answer. Check that the page still opens and mentions the cited text or figures. Supply 1–10 URL or snapshot citations with optional quotes or figures. Returns broken links, paywalls, redirects and quote changes in repair order. $0.05/call ($0 on errors). Checks text presence. Cannot determine factual accuracy.

Check the date and coverage of each source in the response. Some checks require caller-supplied evidence.

- REST · `POST https://api.unitcostlab.com/v1/citation-freshness-check`
- [Single-tool MCP](https://api.unitcostlab.com/mcp/citation-freshness-check) · `check_citation_freshness`
- [OpenAPI](https://api.unitcostlab.com/openapi/citation-freshness-check.json) · [MCP setup](../../mcp-servers/citation-freshness-check/README.md) · [Agent skill](../../skills/unitcostlab-citation-freshness-check/SKILL.md)
- [Apify publisher](https://apify.com/unitcostlab) (check individual listings)

## Input parameters

See the [request schema](https://api.unitcostlab.com/openapi/citation-freshness-check.json) for nested fields and conditional requirements. Fields marked “conditional or optional” can depend on other inputs.

| Field | Type | Required | Constraints | Description |
| --- | --- | --- | --- | --- |
| `print_order` | object | conditional or optional | — | Auto-release print order. Exact UTF-8 Markdown SHA-256, inclusive proof completion at lock, exclusive cancellation deadline. Flat setup plus units, one currency. No action is sent. |
| `draft_markdown` | string | conditional or optional | minLength 1, maxLength 24000 | Excerpt with one literal [quoted claim](https://source#section) per supplied URL. Only URLs listed in citations are checked. |
| `as_of` | string | conditional or optional | format "date-time" | Fixed editorial cutoff for replay. Omit for server time after live checks. Undated, future and expired snapshots are held. |
| `max_age_hours` | integer | conditional or optional | minimum 1, maximum 720 | Maximum page age at cutoff. Defaults to 24 hours. |
| `include_doi_checks` | boolean | conditional or optional | default false | Opt in to two public registry queries per batch. Only DOIs are sent to Crossref and Europe PMC. Requires include_live_fetch=true. |
| `include_live_fetch` | boolean | conditional or optional | default true | Fetch live public URLs (SSRF-guarded, bounded parallel) for items lacking offline current_html/current_text/current_http_status. |
| `citations` | array | yes | minItems 1, maxItems 10 | Array of 1–10 citation objects (url or offline snapshot, optional expected_quote, expected_figures, or doi). |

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
