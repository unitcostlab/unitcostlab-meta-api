# UnitCostLab — Shopify DTC Brand Full X-Ray (Traffic × Ads × Stack × Catalog × Trust) (Remote MCP Server)

Use when running a full competitive X-ray on a Shopify or DTC ecommerce brand across traffic, ads, tech stack, catalog and Trustpilot. Requires domain (optional brand_name, country). Fuses SimilarWeb, Meta/Google/TikTok ads, domain tech-stack detection, Trustpilot and /products.json into a growth & risk X-ray. $0.60/call ($0 on errors). Not for B2B SaaS account attack briefs or Amazon ASIN FBA fee modeling.

SimilarWeb × Meta/Google/TikTok ads × tech stack × Trustpilot × /products.json — $0.60/call.

- **MCP Tool Name**: `xray_shopify_dtc_brand`
- **Remote Streamable HTTP MCP Endpoint**: `https://api.unitcostlab.com/mcp/recipes/shopify-dtc-brand-xray`
- **REST Endpoint**: `POST https://api.unitcostlab.com/v1/recipes/shopify-dtc-brand-xray`
- **OpenAPI 3.1 Spec**: `https://api.unitcostlab.com/openapi/recipes/shopify-dtc-brand-xray.json`
- **OAuth 2.1 Discovery (RFC 9728)**: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/recipes/shopify-dtc-brand-xray`
- **Category**: Market, Pricing & Business Identity (`DTC Ecommerce Intelligence`)
- **Pricing**: $0.60 / call (60 credits) — prepaid API key or pay-per-call Base USDC via x402 (`eip155:8453`); strictly `$0.00` on `400/401/402/409/413/429/503` errors.

## Quick Connect (Claude Desktop / Cursor / Cline / Windsurf)

```json
{
  "mcpServers": {
    "unitcostlab-shopify-dtc-brand-xray": {
      "url": "https://api.unitcostlab.com/mcp/recipes/shopify-dtc-brand-xray",
      "headers": {
        "Authorization": "Bearer ama_live_REPLACE_ME"
      }
    }
  }
}
```

Or connect via OAuth 2.1 dynamic client registration (RFC 9728 + RFC 7591 + PKCE S256) directly from Claude Connectors / ChatGPT Apps.

## Input Parameters

- `domain` *(required)* — Shopify or DTC brand root domain to X-ray (e.g. "allbirds.com" or "gymshark.com").
- `brand_name` — Optional brand name override for Meta and TikTok ad-library searches.
- `country` — Two-letter ISO country code for active ad-library probes (default "US").

## Get an API Key

- Instant prepaid keys (Starter $10 / Growth $49 / Scale $199, zero monthly fee): https://api.unitcostlab.com/pricing
- Autonomous pay-per-call with Base USDC via x402 (`402 Payment Required` -> `PAYMENT-SIGNATURE`).

## Sample Request (REST)

```bash
curl -X POST https://api.unitcostlab.com/v1/recipes/shopify-dtc-brand-xray \
  -H "Authorization: Bearer YOUR_UNITCOSTLAB_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"domain":"allbirds.com","brand_name":"Allbirds","country":"US"}'
```

## Links

- Documentation & Playground: https://api.unitcostlab.com/docs
- Tool Overview: https://api.unitcostlab.com/recipes/shopify-dtc-brand-xray
- Standalone Doc Page: https://github.com/unitcostlab/unitcostlab-meta-api/blob/main/docs/recipes/shopify-dtc-brand-xray.md
- Main Repository: https://github.com/unitcostlab/unitcostlab-meta-api
- Agent Skill (`SKILL.md`): https://github.com/unitcostlab/unitcostlab-meta-api/tree/main/skills/unitcostlab-shopify-dtc-brand-xray
