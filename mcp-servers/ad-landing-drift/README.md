# UnitCostLab — Paid Ad Copy vs. Landing Page Price, Stock & Promo Auditor (Remote MCP Server)

Use before scaling or pausing Meta, Google, TikTok, or LinkedIn paid ads to verify ad copy price, discount, coupon, free-shipping minimum, expiry, and stock against the landing page. Supply ad claims plus landing page URL or landing_snapshot (and optional target_sku). Returns decision.action (pause/fix/verify), priority_code, and ranked discrepancies to stop wasted spend. $0.06/call ($0 on errors). Visible coupon check is not a live checkout test.

- **MCP Tool Name**: `check_ad_landing_drift`
- **Remote Streamable HTTP MCP Endpoint**: `https://api.unitcostlab.com/mcp/ad-landing-drift`
- **REST Endpoint**: `POST https://api.unitcostlab.com/v1/ad-landing-drift`
- **OpenAPI 3.1 Spec**: `https://api.unitcostlab.com/openapi/ad-landing-drift.json`
- **OAuth 2.1 Discovery (RFC 9728)**: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/ad-landing-drift`
- **Category**: Compliance, HR & Ad QA (`Paid Media QA & Ad-Policy Compliance`)
- **Pricing**: $0.06 / call (6 credits) — prepaid API key or pay-per-call Base USDC via x402 (`eip155:8453`); strictly `$0.00` on `400/401/402/409/413/429/503` errors.

## Quick Connect (Claude Desktop / Cursor / Cline / Windsurf)

```json
{
  "mcpServers": {
    "unitcostlab-ad-landing-drift": {
      "url": "https://api.unitcostlab.com/mcp/ad-landing-drift",
      "headers": {
        "Authorization": "Bearer ama_live_REPLACE_ME"
      }
    }
  }
}
```

Or connect via OAuth 2.1 dynamic client registration (RFC 9728 + RFC 7591 + PKCE S256) directly from Claude Connectors / ChatGPT Apps.

## Input Parameters

- `checkout` — Shopify data with shop.id beside cart and codeDiscountNode.codeDiscount. Bind the same shop and variant in landing_snapshot. One public percentage code, no buyer identifiers.
- `target_market` — Advertised market, e.g. US or US-CA. Supply landing_market from the same capture to compare a local offer.
- `landing_market` — Market observed at the final URL. Never inferred from currency.
- `spoken_promos` — Timestamped transcript codes and the authoritative campaign windows for this market and SKU. Dates are inclusive.
- `ad_platform` — Ad network source: meta, google, tiktok, linkedin, or generic.
- `ad_headline` *(required)* — Ad headline or primary hook text.
- `ad_body` — Ad body copy / CTA text containing offer claims.
- `as_of_date` — Reference ISO date (YYYY-MM-DD) for checking expired promo dates.
- `claimed_offer` — Optional structured ad claims. Missing fields are auto-extracted deterministically from ad_headline + ad_body.
- `target_sku` — Exact advertised SKU for Product/Offer JSON-LD or landing_snapshot.sku. Omit to abstain on ambiguous variants.
- `landing_url` — Public landing page URL (SSRF-guarded live fetch when landing_html/landing_text/landing_snapshot omitted).
- `landing_html` — Optional offline landing page HTML (extracts Product/Offer JSON-LD + visible text).
- `landing_text` — Optional offline landing page visible text.
- `landing_snapshot` — Offline HTML, JSON-LD, or structured landing-page snapshot to compare without live fetching.

## Get an API Key

- Instant prepaid keys (Starter $10 / Growth $49 / Scale $199, zero monthly fee): https://api.unitcostlab.com/pricing
- Autonomous pay-per-call with Base USDC via x402 (`402 Payment Required` -> `PAYMENT-SIGNATURE`).

## Sample Request (REST)

```bash
curl -X POST https://api.unitcostlab.com/v1/ad-landing-drift \
  -H "Authorization: Bearer YOUR_UNITCOSTLAB_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"ad_platform":"meta","as_of_date":"2026-12-20","ad_headline":"$39 Flash Sale — 40% Off + Free Shipping","ad_body":"Use code FLASH40 before 2026-12-15. In stock and ready to ship today!","landing_html":"<html><head><title>AeroDesk Lamp</title><script type=\"application/ld+json\">{\"@context\":\"https://schema.org\",\"@type\":\"Product\",\"name\":\"AeroDesk Lamp\",\"offers\":{\"@type\":\"Offer\",\"price\":\"64.00\",\"priceCurrency\":\"USD\",\"availability\":\"https://schema.org/OutOfStock\"}}</script></head><body><h1>AeroDesk Lamp</h1><p>Price: $64.00 (20% off list). Currently Sold Out.</p><p>Free shipping on orders over $75. Subscription auto-renews monthly.</p></body></html>"}'
```

## Links

- Documentation & Playground: https://api.unitcostlab.com/docs
- Tool Overview: https://api.unitcostlab.com/tools/ad-landing-drift
- Standalone Doc Page: https://github.com/unitcostlab/unitcostlab-meta-api/blob/main/docs/tools/ad-landing-drift.md
- Main Repository: https://github.com/unitcostlab/unitcostlab-meta-api
- Agent Skill (`SKILL.md`): https://github.com/unitcostlab/unitcostlab-meta-api/tree/main/skills/unitcostlab-ad-landing-drift
