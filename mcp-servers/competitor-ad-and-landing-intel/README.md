# UnitCostLab — Competitor Live Ad Library & Landing-Page Offer Drift Audit (Remote MCP Server)

Use when auditing a competitor’s live Meta, Google, or TikTok ads, ranking long-running creatives, and checking landing-page price, promo, or stock drift. Supply brand_or_domain (optional country, platforms, verify_landing_pages). Returns the current ad inventory, creative age, common hooks and verified landing-page mismatches. $0.20/call ($0 on errors). One snapshot cannot prove spend growth. HTTP 503 costs $0.

Pull live Meta/Google/TikTok ads, rank hooks & verify landing-page offer drift ($0.20/call).

- **MCP Tool Name**: `audit_competitor_ads_and_landing`
- **Remote Streamable HTTP MCP Endpoint**: `https://api.unitcostlab.com/mcp/recipes/competitor-ad-and-landing-intel`
- **REST Endpoint**: `POST https://api.unitcostlab.com/v1/recipes/competitor-ad-and-landing-intel`
- **OpenAPI 3.1 Spec**: `https://api.unitcostlab.com/openapi/recipes/competitor-ad-and-landing-intel.json`
- **OAuth 2.1 Discovery (RFC 9728)**: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/recipes/competitor-ad-and-landing-intel`
- **Category**: Market, Pricing & Business Identity (`Paid Media Intelligence & Conversion QA`)
- **Pricing**: $0.20 / call (20 credits) — prepaid API key or pay-per-call Base USDC via x402 (`eip155:8453`); strictly `$0.00` on `400/401/402/409/413/429/503` errors.

## Quick Connect (Claude Desktop / Cursor / Cline / Windsurf)

```json
{
  "mcpServers": {
    "unitcostlab-competitor-ad-and-landing-intel": {
      "url": "https://api.unitcostlab.com/mcp/recipes/competitor-ad-and-landing-intel",
      "headers": {
        "Authorization": "Bearer ama_live_REPLACE_ME"
      }
    }
  }
}
```

Or connect via OAuth 2.1 dynamic client registration (RFC 9728 + RFC 7591 + PKCE S256) directly from Claude Connectors / ChatGPT Apps.

## Input Parameters

- `brand_or_domain` *(required)* — Competitor brand name or public domain to audit across live ad libraries (e.g. "ridge.com" or "Ridge Wallet").
- `country` — Two-letter ISO country code for live ad library filtering (default: US).
- `platforms` — Ad libraries to query in parallel: meta, google, and/or tiktok (default: ["meta", "google"]).
- `verify_landing_pages` — Set true to fetch up to 2 unique public ad landing pages and audit live price, stock, and promo drift.
- `previous_report_id` — Optional prior R03 report_id to compute delta changes in active ad volume and landing-page drift.
- `compare_previous` — When true, automatically compares against the latest cached R03 snapshot for this brand.

## Get an API Key

- Instant prepaid keys (Starter $10 / Growth $49 / Scale $199, zero monthly fee): https://api.unitcostlab.com/pricing
- Autonomous pay-per-call with Base USDC via x402 (`402 Payment Required` -> `PAYMENT-SIGNATURE`).

## Sample Request (REST)

```bash
curl -X POST https://api.unitcostlab.com/v1/recipes/competitor-ad-and-landing-intel \
  -H "Authorization: Bearer YOUR_UNITCOSTLAB_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"brand_or_domain":"ridge.com","country":"US","platforms":["meta","google"],"verify_landing_pages":true}'
```

## Links

- Documentation & Playground: https://api.unitcostlab.com/docs
- Tool Overview: https://api.unitcostlab.com/recipes/competitor-ad-and-landing-intel
- Standalone Doc Page: https://github.com/unitcostlab/unitcostlab-meta-api/blob/main/docs/recipes/competitor-ad-and-landing-intel.md
- Main Repository: https://github.com/unitcostlab/unitcostlab-meta-api
- Agent Skill (`SKILL.md`): https://github.com/unitcostlab/unitcostlab-meta-api/tree/main/skills/unitcostlab-competitor-ad-and-landing-intel
