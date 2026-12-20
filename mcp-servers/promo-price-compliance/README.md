# UnitCostLab — EU Omnibus Art. 6a, UK DMCC & US FTC Promo Price Auditor (Remote MCP Server)

Use before launching strikethrough discounts or progressive markdowns to check EU Omnibus Art. 6a (30-day low, C-330/23), UK DMCC, US FTC, and CA § 17501. Supply 30-day price history, promo price, jurisdiction, and optional ad/landing snapshot. Returns BLOCK/REVIEW/PASS gate, legal reference price, max compliant discount, and display patches. $0.12/call ($0 on errors). Deterministic legal screening; confirm local exemptions separately.

- **MCP Tool Name**: `check_promo_price_compliance`
- **Remote Streamable HTTP MCP Endpoint**: `https://api.unitcostlab.com/mcp/promo-price-compliance`
- **REST Endpoint**: `POST https://api.unitcostlab.com/v1/promo-price-compliance`
- **OpenAPI 3.1 Spec**: `https://api.unitcostlab.com/openapi/promo-price-compliance.json`
- **OAuth 2.1 Discovery (RFC 9728)**: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/promo-price-compliance`
- **Category**: Compliance, HR & Ad QA (`E-Commerce Pricing & Consumer Law`)
- **Pricing**: $0.12 / call (12 credits) — prepaid API key or pay-per-call Base USDC via x402 (`eip155:8453`); strictly `$0.00` on `400/401/402/409/413/429/503` errors.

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

## Input Parameters

- `jurisdiction` — Target market statute: EU_GENERIC, EU_DE, EU_FR, EU_NL, EU_IT, EU_ES, EU_PL, EU_BE, UK, US_FEDERAL, US_CA, or US_NY.
- `offer_id` — Request a joint check. Bind ad and landing_snapshot to this revision, seller, channel, SKU, start day and observation date.
- `seller_id` — Exact trader to screen. Required when the feed includes seller identifiers.
- `channel_id` — One seller and one point of sale.
- `sku` — Exact variant to screen. Required for a feed with SKU labels.
- `product_type` — Product category affecting Omnibus exemptions: tangible_goods, perishable_goods, digital_content_or_service, or service.
- `offer_type` — Promotion mechanic: standard_discount, sitewide_promo_code, rrp_comparison, or subscription_intro.
- `currency` — ISO 4217. Amounts must be representable in the currency’s minor unit.
- `promo_start_date` *(required)* — Local first day of this reduction. For CA, use the advertisement publication date.
- `as_of_date` — Last date of available evidence, defaults to promo_start_date. Future rows are ignored.
- `promo_price` *(required)* — New price, as a number or plain decimal string such as "79.90".
- `claimed_reference_price` — Former price presented as the discount base.
- `claimed_discount_pct` — Percentage points, up to two decimal places.
- `claimed_discount_amount` — Claimed savings, in the same currency as promo_price.
- `landing_snapshot` — Check the linked page for this exact offer in the same call. Supply its actual visible prices and savings independently of the ad.
- `history_mode` — Observations can flag errors only. Supply every daily public low, or an opening price and every effective price change through yesterday without interruptions.
- `price_history` — Local calendar dates. Unlabelled dimensions inherit only in single-scope feeds. Use daily_lows for multiple prices on the same day.
- `price_log_csv` — ERP price changes instead of price_history. Headers sequence,effective_at,seller_id,channel_id,sku,currency,price. Local YYYY-MM-DDTHH:mm:ss. Optional public_price after public codes, jurisdiction, is_promo. Up to 200 rows.
- `store_pages_json` — Array of complete store journal pages {export_id,seller_id,period_from,through_date,current_page,last_page,total,data}. Include opening state and store-wide sequence, effective_at, jurisdiction, currency, channel_id, sku and event price.updated (price), coupon.created (public WooCommerce coupon), coupon.deleted (coupon_id). Local time. Use * for all SKUs.
- `media_order` — Signed placement terms. Check cancellable spend, minimum unit price and guaranteed reduction before commitment.
- `log_range` — Target-specific export control totals from the seller system. Include opening price and every change through this closed day.
- `public_checkout_csv` — Independent public unit quotes only. Headers date,seller_id,channel_id,sku,currency,price. No private offers or customer data. Can refute a floor, never fill gaps.
- `product_launch_date` — First public offer by this seller, excluding relaunches.
- `is_progressive_reduction` — Set true if this markdown is part of an uninterrupted progressive price reduction series.
- `progressive_campaign_start_date` — First reduction in this single uninterrupted campaign.
- `progressive_campaign_end_date` — Last included campaign day. Documents the defined period for French successive reductions.
- `expiry_clearance_disclosed` — DE only. Was impending spoilage or expiry the reason for the markdown and identified to consumers?
- `disclosed_former_price_date` — CA only. Exact date of the prevailing former price clearly and conspicuously stated in the ad.
- `is_personalized_or_loyalty_only` — Set true if the discount is strictly personalized or restricted to loyalty-program members.

## Get an API Key

- Instant prepaid keys (Starter $10 / Growth $49 / Scale $199, zero monthly fee): https://api.unitcostlab.com/pricing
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
- Standalone Doc Page: https://github.com/unitcostlab/unitcostlab-meta-api/blob/main/docs/tools/promo-price-compliance.md
- Main Repository: https://github.com/unitcostlab/unitcostlab-meta-api
- Agent Skill (`SKILL.md`): https://github.com/unitcostlab/unitcostlab-meta-api/tree/main/skills/unitcostlab-promo-price-compliance
