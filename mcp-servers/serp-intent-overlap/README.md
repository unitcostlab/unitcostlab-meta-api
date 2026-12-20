# UnitCostLab — SERP Intent Overlap & Keyword Merge vs. Split Clustering API (Remote MCP Server)

Plan pages for 2–15 SEO queries. Compare exact URL and host overlap, top results, matched ranking depth and a second sample. Every pair must agree to share a page. Add site_domain and optional search_performance page clicks to flag conflicting targets before consolidating. Inspect decision.action and held_keywords. Offline unless web_check requests a second source for 2–4 queries.

- **MCP Tool Name**: `analyze_serp_intent_overlap`
- **Remote Streamable HTTP MCP Endpoint**: `https://api.unitcostlab.com/mcp/serp-intent-overlap`
- **REST Endpoint**: `POST https://api.unitcostlab.com/v1/serp-intent-overlap`
- **OpenAPI 3.1 Spec**: `https://api.unitcostlab.com/openapi/serp-intent-overlap.json`
- **OAuth 2.1 Discovery (RFC 9728)**: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/serp-intent-overlap`
- **Category**: Market, Pricing & Content Intel (`SEO Architecture & Content Operations`)
- **Pricing**: $0.04 / call (4 credits) — prepaid API key or pay-per-call Base USDC via x402 (`eip155:8453`).

## Quick Connect (Claude Desktop / Cursor / Cline / Windsurf)

```json
{
  "mcpServers": {
    "unitcostlab-serp-intent-overlap": {
      "url": "https://api.unitcostlab.com/mcp/serp-intent-overlap",
      "headers": {
        "Authorization": "Bearer ama_live_REPLACE_ME"
      }
    }
  }
}
```

Or connect via OAuth 2.1 dynamic client registration (RFC 9728 + RFC 7591 + PKCE S256) directly from Claude Connectors / ChatGPT Apps.

## Get an API Key

- Instant prepaid keys (Starter $9 / Growth $29 / Scale $99, zero monthly fee): https://api.unitcostlab.com/docs
- Autonomous pay-per-call with Base USDC via x402 (`402 Payment Required` -> `PAYMENT-SIGNATURE`).

## Sample Request (REST)

```bash
curl -X POST https://api.unitcostlab.com/v1/serp-intent-overlap \
  -H "Authorization: Bearer YOUR_UNITCOSTLAB_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"merge_threshold":0.35,"split_threshold":0.1,"min_urls_per_query":5,"queries":[{"keyword":"china to us tariff calculator","urls":["https://hts.usitc.gov/search?utm_source=google","https://api.unitcostlab.com/tools/cn-us-landed-cost","https://www.trade.gov/tariff-tools","https://www.cbp.gov/trade/programs-administration/determining-duty-rates","https://www.flexport.com/glossary/landed-cost/","https://www.shopify.com/blog/landed-cost"]},{"keyword":"import duty calculator china to usa","urls":["https://hts.usitc.gov/search","https://api.unitcostlab.com/tools/cn-us-landed-cost?gclid=abc123","https://www.trade.gov/tariff-tools","https://www.cbp.gov/trade/programs-administration/determining-duty-rates","https://www.simplyduty.com/import-calculator/","https://www.freightos.com/freight-resources/customs-duty-calculator/"]},{"keyword":"amazon fba box size limits 2026","urls":["https://sellercentral.amazon.com/help/hub/reference/G201105770","https://api.unitcostlab.com/tools/packaging-fee-cliff","https://www.ups.com/us/en/support/shipping-support/shipping-costs-rates.page","https://www.fedex.com/en-us/shipping/rate-changes.html","https://www.junglescout.com/resources/articles/amazon-fba-fees/","https://www.helium10.com/blog/amazon-fba-size-tiers/"]}]}'
```

## Links

- Documentation & Playground: https://api.unitcostlab.com/docs
- Tool Overview: https://api.unitcostlab.com/tools/serp-intent-overlap
- Main Repository: https://github.com/unitcostlab/unitcostlab-meta-api
- Agent Skill (`SKILL.md`): https://github.com/unitcostlab/unitcostlab-meta-api/tree/main/skills/unitcostlab-serp-intent-overlap
