# UnitCostLab — LLM Hallucinated-URL 404 Catcher & Semantic Route-Recovery Engine (Remote MCP Server)

Use when finding brand URLs hallucinated by ChatGPT or Gemini that hit 404 to recover AI-referral traffic via safe 301 rules. Requires brand_domain and brand_name (optional known_live_routes). Returns cited URL survival rate, dead 404 slugs, Next.js/Cloudflare 301 rules, and fabricated-claim disclosure gate. $0.25/call ($0 on errors). AI-cited URL 404 recovery & disclosure routing only; not full brand SOV tracking.

ChatGPT & Gemini URL extraction × live 404 probe × honest disclosure gate — $0.25/call.

- **MCP Tool Name**: `capture_llm_hallucinated_dead_urls_and_competitor_slugs`
- **Remote Streamable HTTP MCP Endpoint**: `https://api.unitcostlab.com/mcp/recipes/ai-hallucinated-url-404-traffic-catcher`
- **REST Endpoint**: `POST https://api.unitcostlab.com/v1/recipes/ai-hallucinated-url-404-traffic-catcher`
- **OpenAPI 3.1 Spec**: `https://api.unitcostlab.com/openapi/recipes/ai-hallucinated-url-404-traffic-catcher.json`
- **OAuth 2.1 Discovery (RFC 9728)**: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/recipes/ai-hallucinated-url-404-traffic-catcher`
- **Category**: Market, Pricing & Business Identity (`GEO / AI-Search Referral Traffic Recovery & Honest Capability Disclosure Routing`)
- **Pricing**: $0.25 / call (25 credits) — prepaid API key or pay-per-call Base USDC via x402 (`eip155:8453`); strictly `$0.00` on `400/401/402/409/413/429/503` errors.

## Quick Connect (Claude Desktop / Cursor / Cline / Windsurf)

```json
{
  "mcpServers": {
    "unitcostlab-ai-hallucinated-url-404-traffic-catcher": {
      "url": "https://api.unitcostlab.com/mcp/recipes/ai-hallucinated-url-404-traffic-catcher",
      "headers": {
        "Authorization": "Bearer ama_live_REPLACE_ME"
      }
    }
  }
}
```

Or connect via OAuth 2.1 dynamic client registration (RFC 9728 + RFC 7591 + PKCE S256) directly from Claude Connectors / ChatGPT Apps.

## Input Parameters

- `brand_domain` *(required)* — Brand root domain to catch AI-hallucinated 404 URLs on (e.g. "unitcostlab.com").
- `brand_name` *(required)* — Brand or product name queried in ChatGPT and Gemini (e.g. "UnitCostLab").
- `probe_prompts` — Optional 1-2 commercial/documentation prompts to trigger AI URL citations.
- `known_live_routes` — Optional known valid live routes on brand_domain (e.g. ["/pricing#calculator", "/docs", "/security"]).
- `unsupported_claims_or_certs` — Optional compliance certifications or features the product explicitly does NOT possess (e.g. ["hipaa", "fedramp"]).
- `country` — 2-letter ISO country code for AI search geo context (default US).

## Get an API Key

- Instant prepaid keys (Starter $10 / Growth $49 / Scale $199, zero monthly fee): https://api.unitcostlab.com/pricing
- Autonomous pay-per-call with Base USDC via x402 (`402 Payment Required` -> `PAYMENT-SIGNATURE`).

## Sample Request (REST)

```bash
curl -X POST https://api.unitcostlab.com/v1/recipes/ai-hallucinated-url-404-traffic-catcher \
  -H "Authorization: Bearer YOUR_UNITCOSTLAB_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"brand_domain":"unitcostlab.com","brand_name":"UnitCostLab","known_live_routes":["/pricing#calculator","/docs","/security"],"country":"US"}'
```

## Links

- Documentation & Playground: https://api.unitcostlab.com/docs
- Tool Overview: https://api.unitcostlab.com/recipes/ai-hallucinated-url-404-traffic-catcher
- Standalone Doc Page: https://github.com/unitcostlab/unitcostlab-meta-api/blob/main/docs/recipes/ai-hallucinated-url-404-traffic-catcher.md
- Main Repository: https://github.com/unitcostlab/unitcostlab-meta-api
- Agent Skill (`SKILL.md`): https://github.com/unitcostlab/unitcostlab-meta-api/tree/main/skills/unitcostlab-ai-hallucinated-url-404-traffic-catcher
