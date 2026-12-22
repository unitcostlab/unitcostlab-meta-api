---
name: unitcostlab-trademark-domain-social-handle-namespace-collision-preflight
description: "New Brand/Product Name Trademark, Domain, Package-Registry & GEO Collision Gate — Use before naming a startup or SaaS product to check RDAP domains, App Store, npm/PyPI squatting, SERP hygiene, and brand collisions. Requires proposed_brand_name and software_or_goods_class. Returns 6-dimension namespace collision matrix, npm/PyPI hijack risk, SERP/LLM check, and rebrand veto. $0.50/call ($0 on errors). Multi-namespace naming preflight only; not a formal USPTO attorney opinion."
homepage: https://api.unitcostlab.com/recipes/trademark-domain-social-handle-namespace-collision-preflight
metadata:
  author: UnitCostLab
  version: "2.0.0"
  category: tech-talent-ip
  pricing_usd: "0.50"
  mcp_url: https://api.unitcostlab.com/mcp/recipes/trademark-domain-social-handle-namespace-collision-preflight
  openapi_url: https://api.unitcostlab.com/openapi/recipes/trademark-domain-social-handle-namespace-collision-preflight.json
---

# New Brand/Product Name Trademark, Domain, Package-Registry & GEO Collision Gate

Use before naming a startup or SaaS product to check RDAP domains, App Store, npm/PyPI squatting, SERP hygiene, and brand collisions. Requires proposed_brand_name and software_or_goods_class. Returns 6-dimension namespace collision matrix, npm/PyPI hijack risk, SERP/LLM check, and rebrand veto. $0.50/call ($0 on errors). Multi-namespace naming preflight only; not a formal USPTO attorney opinion.

- **Audience**: Founders, product managers, and IP teams validating a new brand or developer-tool name across 6 namespaces before launch or trademark filing
- **Domain**: Brand Naming Clearance, RDAP Domain, App Store, npm/PyPI & SERP Hygiene
- **Pricing**: 50 credits (`$0.50` per successful HTTP 200 delivery; strictly `$0` on 400/401/402/409/429/503)
- **Latency Target**: 5–22s live RDAP × npm/PyPI × Apple App Store × brand search × Google SERP × LLM prior
- **Live Tool Page**: https://api.unitcostlab.com/recipes/trademark-domain-social-handle-namespace-collision-preflight
- **OpenAPI 3.1**: https://api.unitcostlab.com/openapi/recipes/trademark-domain-social-handle-namespace-collision-preflight.json

## Option 1 — Remote MCP (Streamable HTTP)

Connect any MCP client (Claude, ChatGPT, Cursor, VS Code, Cline, Windsurf) directly to the dedicated single-tool server:

```json
{
  "mcpServers": {
    "unitcostlab-trademark-domain-social-handle-namespace-collision-preflight": {
      "url": "https://api.unitcostlab.com/mcp/recipes/trademark-domain-social-handle-namespace-collision-preflight",
      "headers": {
        "X-UnitCostLab-Source": "skills",
        "Authorization": "Bearer ${UNITCOSTLAB_API_KEY}"
      }
    }
  }
}
```

- MCP Tool Name: `preflight_new_product_name_trademark_domain_package_collision`
- Annotations: `readOnlyHint: true`, `destructiveHint: false`, `idempotentHint: true`
- OAuth 2.1 Discovery: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/recipes/trademark-domain-social-handle-namespace-collision-preflight`

## Option 2 — REST API (Prepaid Key or x402 Base Mainnet USDC)

- **Prepaid API key**: obtain `ama_live_...` at https://api.unitcostlab.com/pricing
- **Autonomous x402 payment**: send unpaid `POST` to receive HTTP `402 Payment Required` with Base Mainnet USDC (`eip155:8453`) exact price and Bazaar discovery metadata, then retry with signed `PAYMENT-SIGNATURE`.

```bash
curl -sS -X POST "https://api.unitcostlab.com/v1/recipes/trademark-domain-social-handle-namespace-collision-preflight" \
  -H "Content-Type: application/json" \
  -H "X-UnitCostLab-Source: skills" \
  -H "Authorization: Bearer ${UNITCOSTLAB_API_KEY}" \
  -H "Idempotency-Key: $(uuidgen)" \
  -d '{"proposed_brand_name":"Cursor","software_or_goods_class":"AI developer software Class 9 / 42","preferred_tlds":["com","ai"],"check_package_registries":true}'
```

### Example Input JSON

```json
{
  "proposed_brand_name": "Cursor",
  "software_or_goods_class": "AI developer software Class 9 / 42",
  "preferred_tlds": [
    "com",
    "ai"
  ],
  "check_package_registries": true
}
```

## Error & Retry Semantics

- `400 VALIDATION_ERROR`: malformed payload — fix input before retrying (`$0` charged).
- `402 PAYMENT_REQUIRED`: either top up credits or settle via x402 Base USDC.
- `409 DUPLICATE_IDEMPOTENCY_KEY`: key already billed — use a fresh `Idempotency-Key` for a new calculation.
- `503 UPSTREAM_UNAVAILABLE`: upstream source unavailable — safe to retry with backoff (`$0` charged).
