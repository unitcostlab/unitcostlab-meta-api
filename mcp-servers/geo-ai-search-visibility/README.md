# UnitCostLab — Live Google SERP, AI Overview & ChatGPT Brand Citation Recipe (Remote MCP Server)

Use when measuring brand citations in Google AI Overview and ChatGPT Search vs organic SERP, rival cited domains, and robots.txt AI crawler blocks. Supply brand_domain and 1–3 queries (optional brand_aliases, country, check_site_crawler_access). Runs live Google SERP, AI Overview & ChatGPT Search probes plus robots.txt/llms.txt checks into a 0–100 GEO score. $0.25/call ($0 on errors). Does not guess citations; $0 HTTP 503 if all probes fail.

Measure Google organic, AI Overview & ChatGPT brand citations + robots.txt audit ($0.25/call).

- **MCP Tool Name**: `measure_geo_ai_search_visibility`
- **Remote Streamable HTTP MCP Endpoint**: `https://api.unitcostlab.com/mcp/recipes/geo-ai-search-visibility`
- **REST Endpoint**: `POST https://api.unitcostlab.com/v1/recipes/geo-ai-search-visibility`
- **OpenAPI 3.1 Spec**: `https://api.unitcostlab.com/openapi/recipes/geo-ai-search-visibility.json`
- **OAuth 2.1 Discovery (RFC 9728)**: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/recipes/geo-ai-search-visibility`
- **Category**: Market, Pricing & Business Identity (`GEO / AI Search Optimization & SEO Intelligence`)
- **Pricing**: $0.25 / call (25 credits) — prepaid API key or pay-per-call Base USDC via x402 (`eip155:8453`); strictly `$0.00` on `400/401/402/409/413/429/503` errors.

## Quick Connect (Claude Desktop / Cursor / Cline / Windsurf)

```json
{
  "mcpServers": {
    "unitcostlab-geo-ai-search-visibility": {
      "url": "https://api.unitcostlab.com/mcp/recipes/geo-ai-search-visibility",
      "headers": {
        "Authorization": "Bearer ama_live_REPLACE_ME"
      }
    }
  }
}
```

Or connect via OAuth 2.1 dynamic client registration (RFC 9728 + RFC 7591 + PKCE S256) directly from Claude Connectors / ChatGPT Apps.

## Input Parameters

- `brand_domain` *(required)* — Target brand root domain to measure in Google organic, Google AI Overview, and ChatGPT Search (e.g. "linear.app").
- `queries` *(required)* — 1 to 3 high-intent buyer search queries to probe live across Google SERP, AI Overview, and ChatGPT.
- `brand_aliases` — Optional brand name aliases or product names (e.g. ["Linear", "Linear App"]) used for text mention matching.
- `country` — Two-letter ISO country code for Google and ChatGPT localization (default: US).
- `check_site_crawler_access` — Set true to fetch live https://<brand_domain>/robots.txt and /llms.txt and flag blocked AI crawlers.

## Get an API Key

- Instant prepaid keys (Starter $10 / Growth $49 / Scale $199, zero monthly fee): https://api.unitcostlab.com/pricing
- Autonomous pay-per-call with Base USDC via x402 (`402 Payment Required` -> `PAYMENT-SIGNATURE`).

## Sample Request (REST)

```bash
curl -X POST https://api.unitcostlab.com/v1/recipes/geo-ai-search-visibility \
  -H "Authorization: Bearer YOUR_UNITCOSTLAB_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"brand_domain":"linear.app","queries":["best issue tracker for software teams","jira alternatives for startups"],"brand_aliases":["Linear"],"country":"US","check_site_crawler_access":true}'
```

## Links

- Documentation & Playground: https://api.unitcostlab.com/docs
- Tool Overview: https://api.unitcostlab.com/recipes/geo-ai-search-visibility
- Standalone Doc Page: https://github.com/unitcostlab/unitcostlab-meta-api/blob/main/docs/recipes/geo-ai-search-visibility.md
- Main Repository: https://github.com/unitcostlab/unitcostlab-meta-api
- Agent Skill (`SKILL.md`): https://github.com/unitcostlab/unitcostlab-meta-api/tree/main/skills/unitcostlab-geo-ai-search-visibility
