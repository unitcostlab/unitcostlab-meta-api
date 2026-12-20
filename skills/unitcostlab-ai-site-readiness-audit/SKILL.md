---
name: unitcostlab-ai-site-readiness-audit
description: "Use when diagnosing why ChatGPT, Claude, or Perplexity cannot crawl a site by auditing HTTPS redirects, robots.txt (GPTBot/ClaudeBot), llms.txt, canonicals, sitemaps, and JSON-LD. Supply domain (plus live=true for public probes or an offline snapshot object). Returns prioritized crawler blockers, header/canonical conflicts, and structured-data fixes. $0.05/call ($0 on errors). Crawlability audit only; no indexing or ranking guarantee."
homepage: https://api.unitcostlab.com/tools/ai-site-readiness-audit
metadata:
  author: UnitCostLab
  version: "2.0.0"
  pricing_usd: "0.05"
  mcp_url: https://api.unitcostlab.com/mcp/ai-site-readiness-audit
  openapi_url: https://api.unitcostlab.com/openapi/ai-site-readiness-audit.json
---

# AI Site Audit

Use when diagnosing why ChatGPT, Claude, or Perplexity cannot crawl a site by auditing HTTPS redirects, robots.txt (GPTBot/ClaudeBot), llms.txt, canonicals, sitemaps, and JSON-LD. Supply domain (plus live=true for public probes or an offline snapshot object). Returns prioritized crawler blockers, header/canonical conflicts, and structured-data fixes. $0.05/call ($0 on errors). Crawlability audit only; no indexing or ranking guarantee.

Check the date and coverage of each source in the response. Some checks require caller-supplied evidence.

Use `ai_site_readiness_audit` with [Streamable HTTP](https://api.unitcostlab.com/mcp/ai-site-readiness-audit) or send `POST https://api.unitcostlab.com/v1/ai-site-readiness-audit`. Store the UnitCostLab prepaid key in the client's credential store and send it as a Bearer token. Obtain approval before a billable call.

[Parameters](https://github.com/unitcostlab/unitcostlab-meta-api/blob/main/docs/tools/ai-site-readiness-audit.md) · [OpenAPI](https://api.unitcostlab.com/openapi/ai-site-readiness-audit.json) · [Pricing](https://api.unitcostlab.com/pricing)

## Example request body

```json
{
  "domain": "example.com",
  "snapshot": {
    "dns_public": true,
    "rdap": "OK",
    "robots": {
      "status": 200,
      "body": "User-agent: GPTBot\nDisallow: /\nUser-agent: *\nAllow: /"
    },
    "llms": {
      "status": 200,
      "body": "# Example\n## Docs\n- [Help](https://example.com/help)"
    },
    "home": {
      "status": 200,
      "body": "<script type=\"application/ld+json\">{\"@context\":\"https://schema.org\",\"@type\":\"Organization\"}</script>"
    },
    "sitemap": {
      "status": 404,
      "body": ""
    }
  }
}
```
