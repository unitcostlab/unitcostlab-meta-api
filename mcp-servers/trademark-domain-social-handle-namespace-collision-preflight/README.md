# UnitCostLab — New Brand/Product Name Trademark, Domain, Package-Registry & GEO Collision Gate (Remote MCP Server)

Use before naming a startup or SaaS product to check RDAP domains, App Store, npm/PyPI squatting, SERP hygiene, and brand collisions. Requires proposed_brand_name and software_or_goods_class. Returns 6-dimension namespace collision matrix, npm/PyPI hijack risk, SERP/LLM check, and rebrand veto. $0.50/call ($0 on errors). Multi-namespace naming preflight only; not a formal USPTO attorney opinion.

RDAP × App Store × npm/PyPI × SERP hygiene & LLM prior collision veto — $0.50/call.

- **MCP Tool Name**: `preflight_new_product_name_trademark_domain_package_collision`
- **Remote Streamable HTTP MCP Endpoint**: `https://api.unitcostlab.com/mcp/recipes/trademark-domain-social-handle-namespace-collision-preflight`
- **REST Endpoint**: `POST https://api.unitcostlab.com/v1/recipes/trademark-domain-social-handle-namespace-collision-preflight`
- **OpenAPI 3.1 Spec**: `https://api.unitcostlab.com/openapi/recipes/trademark-domain-social-handle-namespace-collision-preflight.json`
- **OAuth 2.1 Discovery (RFC 9728)**: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/recipes/trademark-domain-social-handle-namespace-collision-preflight`
- **Category**: Software, Mobile & Research (`Brand Naming Clearance, RDAP Domain, App Store, npm/PyPI & SERP Hygiene`)
- **Pricing**: $0.50 / call (50 credits) — prepaid API key or pay-per-call Base USDC via x402 (`eip155:8453`); strictly `$0.00` on `400/401/402/409/413/429/503` errors.

## Quick Connect (Claude Desktop / Cursor / Cline / Windsurf)

```json
{
  "mcpServers": {
    "unitcostlab-trademark-domain-social-handle-namespace-collision-preflight": {
      "url": "https://api.unitcostlab.com/mcp/recipes/trademark-domain-social-handle-namespace-collision-preflight",
      "headers": {
        "Authorization": "Bearer ama_live_REPLACE_ME"
      }
    }
  }
}
```

Or connect via OAuth 2.1 dynamic client registration (RFC 9728 + RFC 7591 + PKCE S256) directly from Claude Connectors / ChatGPT Apps.

## Input Parameters

- `proposed_brand_name` *(required)* — Candidate brand, startup, or software product name to preflight across 6 namespaces (e.g. "Cursor").
- `software_or_goods_class` *(required)* — Product category or Nice trademark class (e.g. "AI developer software Class 9 / 42").
- `preferred_tlds` — Up to 3 TLDs to inspect via authoritative RDAP (default ["com", "ai"]).
- `check_package_registries` — Whether to check npm and PyPI root package availability for developer/software supply-chain collisions (default true).

## Get an API Key

- Instant prepaid keys (Starter $10 / Growth $49 / Scale $199, zero monthly fee): https://api.unitcostlab.com/pricing
- Autonomous pay-per-call with Base USDC via x402 (`402 Payment Required` -> `PAYMENT-SIGNATURE`).

## Sample Request (REST)

```bash
curl -X POST https://api.unitcostlab.com/v1/recipes/trademark-domain-social-handle-namespace-collision-preflight \
  -H "Authorization: Bearer YOUR_UNITCOSTLAB_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"proposed_brand_name":"Cursor","software_or_goods_class":"AI developer software Class 9 / 42","preferred_tlds":["com","ai"],"check_package_registries":true}'
```

## Links

- Documentation & Playground: https://api.unitcostlab.com/docs
- Tool Overview: https://api.unitcostlab.com/recipes/trademark-domain-social-handle-namespace-collision-preflight
- Standalone Doc Page: https://github.com/unitcostlab/unitcostlab-meta-api/blob/main/docs/recipes/trademark-domain-social-handle-namespace-collision-preflight.md
- Main Repository: https://github.com/unitcostlab/unitcostlab-meta-api
- Agent Skill (`SKILL.md`): https://github.com/unitcostlab/unitcostlab-meta-api/tree/main/skills/unitcostlab-trademark-domain-social-handle-namespace-collision-preflight
