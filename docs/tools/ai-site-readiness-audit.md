# #32 AI Site Audit

[Catalog](../tools/) · [Home](../../README.md)

Use when diagnosing why ChatGPT, Claude, or Perplexity cannot crawl a site by auditing HTTPS redirects, robots.txt (GPTBot/ClaudeBot), llms.txt, canonicals, sitemaps, and JSON-LD. Supply domain (plus live=true for public probes or an offline snapshot object). Returns prioritized crawler blockers, header/canonical conflicts, and structured-data fixes. $0.05/call ($0 on errors). Crawlability audit only; no indexing or ranking guarantee.

Check the date and coverage of each source in the response. Some checks require caller-supplied evidence.

- REST · `POST https://api.unitcostlab.com/v1/ai-site-readiness-audit`
- [Single-tool MCP](https://api.unitcostlab.com/mcp/ai-site-readiness-audit) · `ai_site_readiness_audit`
- [OpenAPI](https://api.unitcostlab.com/openapi/ai-site-readiness-audit.json) · [MCP setup](../../mcp-servers/ai-site-readiness-audit/README.md) · [Agent skill](../../skills/unitcostlab-ai-site-readiness-audit/SKILL.md)
- [Apify publisher](https://apify.com/unitcostlab) (check individual listings)

## Input parameters

See the [request schema](https://api.unitcostlab.com/openapi/ai-site-readiness-audit.json) for nested fields and conditional requirements. Fields marked “conditional or optional” can depend on other inputs.

| Field | Type | Required | Constraints | Description |
| --- | --- | --- | --- | --- |
| `domain` | string | yes | maxLength 253 | Public HTTPS domain or host to audit (e.g., docs.example.com). |
| `live` | boolean | conditional or optional | default false | Set true to perform live public HTTP/DNS checks; false evaluates supplied offline snapshots only. |
| `snapshot` | object | conditional or optional | — | Caller-supplied offline snapshot object to audit deterministically without live network requests. |
| `publish` | object | conditional or optional | — | One public HTTPS path. Check the access bot and any bots that must remain excluded at every hop. Attach same-host responses in snapshot.pages. |
| `bots` | array | conditional or optional | minItems 1, maxItems 10, default ["GPTBot", "OAI-SearchBot", "Google-Extended"] | Optional list of AI crawler user-agents to evaluate against robots.txt (e.g., GPTBot, ClaudeBot, PerplexityBot). |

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
