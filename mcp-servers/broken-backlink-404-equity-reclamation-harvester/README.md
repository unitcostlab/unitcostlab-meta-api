# UnitCostLab — Broken High-Authority Backlink Equity Reclamation & Competitor-404 Hijack (Remote MCP Server)

Use when reclaiming high-DR 404 broken backlinks after a redesign with precision 301 rules or harvesting competitor dead resource pages. Requires target_domain (optional competitor_domain and known_live_paths). Returns submodular-ranked 404 URLs, referring DR, Cloudflare/Next.js 301 rules, and Soft-404 homepage-dump veto. $0.25/call ($0 on errors). Technical backlink reclamation & 301 mapping only; does not edit DNS or send outreach.

High-DR broken backlinks × live 404 status probe × Soft-404 veto & 301 rules — $0.25/call.

- **MCP Tool Name**: `reclaim_high_authority_broken_backlink_equity`
- **Remote Streamable HTTP MCP Endpoint**: `https://api.unitcostlab.com/mcp/recipes/broken-backlink-404-equity-reclamation-harvester`
- **REST Endpoint**: `POST https://api.unitcostlab.com/v1/recipes/broken-backlink-404-equity-reclamation-harvester`
- **OpenAPI 3.1 Spec**: `https://api.unitcostlab.com/openapi/recipes/broken-backlink-404-equity-reclamation-harvester.json`
- **OAuth 2.1 Discovery (RFC 9728)**: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/recipes/broken-backlink-404-equity-reclamation-harvester`
- **Category**: Market, Pricing & Business Identity (`Technical SEO, Backlink Equity Reclamation & Precision 301 Routing`)
- **Pricing**: $0.25 / call (25 credits) — prepaid API key or pay-per-call Base USDC via x402 (`eip155:8453`); strictly `$0.00` on `400/401/402/409/413/429/503` errors.

## Quick Connect (Claude Desktop / Cursor / Cline / Windsurf)

```json
{
  "mcpServers": {
    "unitcostlab-broken-backlink-404-equity-reclamation-harvester": {
      "url": "https://api.unitcostlab.com/mcp/recipes/broken-backlink-404-equity-reclamation-harvester",
      "headers": {
        "Authorization": "Bearer ama_live_REPLACE_ME"
      }
    }
  }
}
```

Or connect via OAuth 2.1 dynamic client registration (RFC 9728 + RFC 7591 + PKCE S256) directly from Claude Connectors / ChatGPT Apps.

## Input Parameters

- `target_domain` *(required)* — Your domain whose 404/410 broken pages are leaking high-authority backlink equity (e.g. "linear.app").
- `competitor_domain` — Optional competitor domain to harvest broken high-authority resource pages for outreach replacement.
- `known_live_paths` — Optional list of live destination paths on target_domain (e.g. ["/docs/webhooks", "/pricing"]) for exact semantic 301 pairing.
- `max_redirect_rules` — Maximum prioritized 301 redirect rules to emit (default 12).

## Get an API Key

- Instant prepaid keys (Starter $10 / Growth $49 / Scale $199, zero monthly fee): https://api.unitcostlab.com/pricing
- Autonomous pay-per-call with Base USDC via x402 (`402 Payment Required` -> `PAYMENT-SIGNATURE`).

## Sample Request (REST)

```bash
curl -X POST https://api.unitcostlab.com/v1/recipes/broken-backlink-404-equity-reclamation-harvester \
  -H "Authorization: Bearer YOUR_UNITCOSTLAB_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"target_domain":"linear.app","competitor_domain":"atlassian.com","known_live_paths":["/docs/webhooks","/pricing","/changelog"],"max_redirect_rules":12}'
```

## Links

- Documentation & Playground: https://api.unitcostlab.com/docs
- Tool Overview: https://api.unitcostlab.com/recipes/broken-backlink-404-equity-reclamation-harvester
- Standalone Doc Page: https://github.com/unitcostlab/unitcostlab-meta-api/blob/main/docs/recipes/broken-backlink-404-equity-reclamation-harvester.md
- Main Repository: https://github.com/unitcostlab/unitcostlab-meta-api
- Agent Skill (`SKILL.md`): https://github.com/unitcostlab/unitcostlab-meta-api/tree/main/skills/unitcostlab-broken-backlink-404-equity-reclamation-harvester
