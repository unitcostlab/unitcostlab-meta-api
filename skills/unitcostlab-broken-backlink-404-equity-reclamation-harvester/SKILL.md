---
name: unitcostlab-broken-backlink-404-equity-reclamation-harvester
description: "Broken High-Authority Backlink Equity Reclamation & Competitor-404 Hijack — Use when reclaiming high-DR 404 broken backlinks after a redesign with precision 301 rules or harvesting competitor dead resource pages. Requires target_domain (optional competitor_domain and known_live_paths). Returns submodular-ranked 404 URLs, referring DR, Cloudflare/Next.js 301 rules, and Soft-404 homepage-dump veto. $0.25/call ($0 on errors). Technical backlink reclamation & 301 mapping only; does not edit DNS or send outreach."
homepage: https://api.unitcostlab.com/recipes/broken-backlink-404-equity-reclamation-harvester
metadata:
  author: UnitCostLab
  version: "2.0.0"
  category: seo-geo-creator
  pricing_usd: "0.25"
  mcp_url: https://api.unitcostlab.com/mcp/recipes/broken-backlink-404-equity-reclamation-harvester
  openapi_url: https://api.unitcostlab.com/openapi/recipes/broken-backlink-404-equity-reclamation-harvester.json
---

# Broken High-Authority Backlink Equity Reclamation & Competitor-404 Hijack

Use when reclaiming high-DR 404 broken backlinks after a redesign with precision 301 rules or harvesting competitor dead resource pages. Requires target_domain (optional competitor_domain and known_live_paths). Returns submodular-ranked 404 URLs, referring DR, Cloudflare/Next.js 301 rules, and Soft-404 homepage-dump veto. $0.25/call ($0 on errors). Technical backlink reclamation & 301 mapping only; does not edit DNS or send outreach.

- **Audience**: SEO leads, growth engineers, and webmasters recovering lost referring-domain authority after site migrations or harvesting competitor 404 resource links
- **Domain**: Technical SEO, Backlink Equity Reclamation & Precision 301 Routing
- **Pricing**: 25 credits (`$0.25` per successful HTTP 200 delivery; strictly `$0` on 400/401/402/409/429/503)
- **Latency Target**: 3–12s live broken backlinks × domain rating × live HTTP 404 probe × submodular 301 mapping
- **Live Tool Page**: https://api.unitcostlab.com/recipes/broken-backlink-404-equity-reclamation-harvester
- **OpenAPI 3.1**: https://api.unitcostlab.com/openapi/recipes/broken-backlink-404-equity-reclamation-harvester.json

## Option 1 — Remote MCP (Streamable HTTP)

Connect any MCP client (Claude, ChatGPT, Cursor, VS Code, Cline, Windsurf) directly to the dedicated single-tool server:

```json
{
  "mcpServers": {
    "unitcostlab-broken-backlink-404-equity-reclamation-harvester": {
      "url": "https://api.unitcostlab.com/mcp/recipes/broken-backlink-404-equity-reclamation-harvester",
      "headers": {
        "X-UnitCostLab-Source": "skills",
        "Authorization": "Bearer ${UNITCOSTLAB_API_KEY}"
      }
    }
  }
}
```

- MCP Tool Name: `reclaim_high_authority_broken_backlink_equity`
- Annotations: `readOnlyHint: true`, `destructiveHint: false`, `idempotentHint: true`
- OAuth 2.1 Discovery: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/recipes/broken-backlink-404-equity-reclamation-harvester`

## Option 2 — REST API (Prepaid Key or x402 Base Mainnet USDC)

- **Prepaid API key**: obtain `ama_live_...` at https://api.unitcostlab.com/pricing
- **Autonomous x402 payment**: send unpaid `POST` to receive HTTP `402 Payment Required` with Base Mainnet USDC (`eip155:8453`) exact price and Bazaar discovery metadata, then retry with signed `PAYMENT-SIGNATURE`.

```bash
curl -sS -X POST "https://api.unitcostlab.com/v1/recipes/broken-backlink-404-equity-reclamation-harvester" \
  -H "Content-Type: application/json" \
  -H "X-UnitCostLab-Source: skills" \
  -H "Authorization: Bearer ${UNITCOSTLAB_API_KEY}" \
  -H "Idempotency-Key: $(uuidgen)" \
  -d '{"target_domain":"linear.app","competitor_domain":"atlassian.com","known_live_paths":["/docs/webhooks","/pricing","/changelog"],"max_redirect_rules":12}'
```

### Example Input JSON

```json
{
  "target_domain": "linear.app",
  "competitor_domain": "atlassian.com",
  "known_live_paths": [
    "/docs/webhooks",
    "/pricing",
    "/changelog"
  ],
  "max_redirect_rules": 12
}
```

## Error & Retry Semantics

- `400 VALIDATION_ERROR`: malformed payload — fix input before retrying (`$0` charged).
- `402 PAYMENT_REQUIRED`: either top up credits or settle via x402 Base USDC.
- `409 DUPLICATE_IDEMPOTENCY_KEY`: key already billed — use a fresh `Idempotency-Key` for a new calculation.
- `503 UPSTREAM_UNAVAILABLE`: upstream source unavailable — safe to retry with backoff (`$0` charged).
