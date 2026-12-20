# UnitCostLab — EU Omnibus Art. 6a, UK DMCC & US FTC Promo Price Auditor (Remote MCP Server)

Check strikethrough discounts, reference prices and progressive markdowns for one seller, SKU and channel. Audit the ad and optional landing_snapshot in one call. Apply EU Omnibus Art. 6a (30-day low, CJEU Aldi Süd C-330/23) or screen former-price evidence under UK DMCC, US FTC Guides and California B&P Code § 17501. Returns release_gate, display or price patches and conditional recheck dates. Use check_ad_landing_drift for stock, shipping and expiry, or diff_shopify_catalog for Shopify competitor changes. Verify legal applicability separately.

- **MCP Tool Name**: `check_promo_price_compliance`
- **Remote Streamable HTTP MCP Endpoint**: `https://api.unitcostlab.com/mcp/promo-price-compliance`
- **REST Endpoint**: `POST https://api.unitcostlab.com/v1/promo-price-compliance`
- **OpenAPI 3.1 Spec**: `https://api.unitcostlab.com/openapi/promo-price-compliance.json`
- **OAuth 2.1 Discovery (RFC 9728)**: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/promo-price-compliance`
- **Category**: Compliance, HR & Ad QA (`E-Commerce Pricing & Consumer Law`)
- **Pricing**: $0.12 / call (12 credits) — prepaid API key or pay-per-call Base USDC via x402 (`eip155:8453`).

## Quick Connect (Claude Desktop / Cursor / Cline / Windsurf)

```json
{
  "mcpServers": {
    "unitcostlab-promo-price-compliance": {
      "url": "https://api.unitcostlab.com/mcp/promo-price-compliance",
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
curl -X POST https://api.unitcostlab.com/v1/promo-price-compliance \
  -H "Authorization: Bearer YOUR_UNITCOSTLAB_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"jurisdiction":"EU_DE","channel_id":"de_webshop","product_type":"tangible_goods","offer_type":"standard_discount","currency":"EUR","promo_start_date":"2026-12-20","promo_price":72,"history_mode":"complete_changes","claimed_reference_price":100,"claimed_discount_pct":28,"price_history":[{"date":"2026-11-20","price":100,"channel_id":"de_webshop"},{"date":"2026-11-25","price":100,"channel_id":"de_webshop"},{"date":"2026-12-02","price":80,"channel_id":"de_webshop","is_promo":true},{"date":"2026-12-10","price":100,"channel_id":"de_webshop"},{"date":"2026-12-04","price":65,"channel_id":"fr_webshop"}]}'
```

## Links

- Documentation & Playground: https://api.unitcostlab.com/docs
- Tool Overview: https://api.unitcostlab.com/tools/promo-price-compliance
- Main Repository: https://github.com/unitcostlab/unitcostlab-meta-api
- Agent Skill (`SKILL.md`): https://github.com/unitcostlab/unitcostlab-meta-api/tree/main/skills/unitcostlab-promo-price-compliance
