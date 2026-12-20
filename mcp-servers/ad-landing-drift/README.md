# UnitCostLab — Paid Ad Copy vs. Landing Page Price, Stock & Promo Auditor (Remote MCP Server)

Decide whether to pause a paid ad, fix a claim, or verify missing evidence. Compare price and currency, discount conditions, coupon visibility, free-shipping minimums, expiry and stock against a public landing page or snapshot. Set target_sku for variants. Distinguishes JSON-LD vs visible copy conflicts and missing evidence from confirmed ad drift. Returns decision.action, priority_code and ranked fixes. A visible coupon is not a checkout test. For historical reference prices use check_promo_price_compliance.

- **MCP Tool Name**: `check_ad_landing_drift`
- **Remote Streamable HTTP MCP Endpoint**: `https://api.unitcostlab.com/mcp/ad-landing-drift`
- **REST Endpoint**: `POST https://api.unitcostlab.com/v1/ad-landing-drift`
- **OpenAPI 3.1 Spec**: `https://api.unitcostlab.com/openapi/ad-landing-drift.json`
- **OAuth 2.1 Discovery (RFC 9728)**: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/ad-landing-drift`
- **Category**: Compliance, HR & Ad QA (`Paid Media QA & Ad-Policy Compliance`)
- **Pricing**: $0.06 / call (6 credits) — prepaid API key or pay-per-call Base USDC via x402 (`eip155:8453`).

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

## Get an API Key

- Instant prepaid keys (Starter $9 / Growth $29 / Scale $99, zero monthly fee): https://api.unitcostlab.com/docs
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
- Main Repository: https://github.com/unitcostlab/unitcostlab-meta-api
- Agent Skill (`SKILL.md`): https://github.com/unitcostlab/unitcostlab-meta-api/tree/main/skills/unitcostlab-ad-landing-drift
