# #7 EU Omnibus Art. 6a, UK DMCC & US FTC Promo Price Auditor

[← All 44 UnitCostLab Tools](./README.md) · [Main README](../../README.md) · [Live Interactive Page](https://api.unitcostlab.com/tools/promo-price-compliance) · [Single-Tool OpenAPI 3.1](https://api.unitcostlab.com/openapi/promo-price-compliance.json) · [Official MCP Registry](https://registry.modelcontextprotocol.io/v0.1/servers/com.unitcostlab.api%2Fpromo-price-compliance/versions/latest)

> **REST:** `POST https://api.unitcostlab.com/v1/promo-price-compliance`  
> **Dedicated Single-Tool MCP:** `https://api.unitcostlab.com/mcp/promo-price-compliance` (`check_promo_price_compliance`) · **Full 38-Tool Studio MCP:** `https://api.unitcostlab.com/mcp`  
> **Official MCP Registry:** `com.unitcostlab.api/promo-price-compliance` (`v1.6.1`, `status: active`)  
> **Price:** `12 credits` (`$0.12` per valid result; `$0.00` on `400/401/402/413/429/503` errors)  
> **Vertical:** Compliance, HR & Ad QA · **Domain:** E-Commerce Pricing & Consumer Law  
> **Target Audience:** DTC storefronts, Shopify/ERP campaign schedulers & EU/UK/US merchandising agents  
> **Latency Target:** <25ms deterministic · **Execution Mode:** Pure deterministic local engine

## Overview

Use before launching strikethrough discounts or progressive markdowns to check EU Omnibus Art. 6a (30-day low, C-330/23), UK DMCC, US FTC, and CA § 17501. Supply 30-day price history, promo price, jurisdiction, and optional ad/landing snapshot. Returns BLOCK/REVIEW/PASS gate, legal reference price, max compliant discount, and display patches. $0.12/call ($0 on errors). Deterministic legal screening; confirm local exemptions separately.

**Tags:** `eu-omnibus` `omnibus-directive` `pricing-compliance` `strikethrough-pricing` `reference-price` `fake-discount` `aldi-sud-c-330-23` `ecommerce-promotions` `ftc-pricing` `california-17501` `uk-dmcc`

## Supported Scenarios (2 Built-In Presets)

- **EU Omnibus Art. 6a & CJEU C-330/23 30-Day Lowest Price Calculator** — Check a German promotion against the same channel’s 30-day low. Compare keeping the sale price with keeping the discount.
- **California § 17501 Three-Month Former Price Check** — Check evidence for a $99 former price. Two observations at $69 cannot prove a prevailing market price.

## Input Parameters

| Parameter | Type | Required | Constraints / Default | Description |
| :--- | :--- | :---: | :--- | :--- |
| `jurisdiction` | enum (`EU_GENERIC`, `EU_DE`, `EU_FR`, `EU_NL`, `EU_IT`, `EU_ES`, ...) | No | default: `"EU_GENERIC"` | Target market statute: EU_GENERIC, EU_DE, EU_FR, EU_NL, EU_IT, EU_ES, EU_PL, EU_BE, UK, US_FEDERAL, US_CA, or US_NY. |
| `offer_id` | string | No | minLen: `1`, maxLen: `80` | Request a joint check. Bind ad and landing_snapshot to this revision, seller, channel, SKU, start day and observation date. |
| `seller_id` | string | No | minLen: `1`, maxLen: `80` | Exact trader to screen. Required when the feed includes seller identifiers. |
| `channel_id` | string | No | default: `"default_webshop"`, minLen: `1`, maxLen: `80` | One seller and one point of sale. |
| `sku` | string | No | minLen: `1`, maxLen: `80` | Exact variant to screen. Required for a feed with SKU labels. |
| `product_type` | enum (`tangible_goods`, `perishable_goods`, `digital_content_or_service`, `service`) | No | default: `"tangible_goods"` | Product category affecting Omnibus exemptions: tangible_goods, perishable_goods, digital_content_or_service, or service. |
| `offer_type` | enum (`standard_discount`, `sitewide_promo_code`, `rrp_comparison`, `subscription_intro`) | No | default: `"standard_discount"` | Promotion mechanic: standard_discount, sitewide_promo_code, rrp_comparison, or subscription_intro. |
| `currency` | string | No | default: `"EUR"` | ISO 4217. Amounts must be representable in the currency’s minor unit. |
| `promo_start_date` | string | **Yes** | format: `date` | Local first day of this reduction. For CA, use the advertisement publication date. |
| `as_of_date` | string | No | format: `date` | Last date of available evidence, defaults to promo_start_date. Future rows are ignored. |
| `promo_price` | number \| string | **Yes** | — | New price, as a number or plain decimal string such as "79.90". |
| `claimed_reference_price` | number \| string | No | — | Former price presented as the discount base. |
| `claimed_discount_pct` | number | No | min: `0`, max: `100` | Percentage points, up to two decimal places. |
| `claimed_discount_amount` | number \| string | No | — | Claimed savings, in the same currency as promo_price. |
| `landing_snapshot` | object ({ seller_id, channel_id, sku, observed_on, promo_start_date, ... }) | No | — | Check the linked page for this exact offer in the same call. Supply its actual visible prices and savings independently of the ad. |
| `history_mode` | enum (`observations`, `daily_lows`, `complete_changes`) | No | default: `"observations"` | Observations can flag errors only. Supply every daily public low, or an opening price and every effective price change through yesterday without interruptions. |
| `price_history` | array<object ({ date, jurisdiction, price, seller_id, channel_id, ... })> | No | default: `[]`, maxItems: `200` | Local calendar dates. Unlabelled dimensions inherit only in single-scope feeds. Use daily_lows for multiple prices on the same day. |
| `price_log_csv` | string | No | minLen: `1`, maxLen: `24000` | ERP price changes instead of price_history. Headers sequence,effective_at,seller_id,channel_id,sku,currency,price. Local YYYY-MM-DDTHH:mm:ss. Optional public_price after public codes, jurisdiction, is_promo. Up to 200 rows. |
| `store_pages_json` | string | No | minLen: `1`, maxLen: `28000` | Array of complete store journal pages {export_id,seller_id,period_from,through_date,current_page,last_page,total,data}. Include opening state and store-wide sequence, effective_at, jurisdiction, currency, channel_id, sku and event price.updated (price), coupon.created (public WooCommerce coupon), coupon.deleted (coupon_id). Local time. Use * for all SKUs. |
| `media_order` | object ({ seller_id, channel_id, sku, currency, promo_start_date, ... }) | No | — | Signed placement terms. Check cancellable spend, minimum unit price and guaranteed reduction before commitment. |
| `log_range` | object ({ first_sequence, last_sequence, through_date }) | No | — | Target-specific export control totals from the seller system. Include opening price and every change through this closed day. |
| `public_checkout_csv` | string | No | minLen: `1`, maxLen: `24000` | Independent public unit quotes only. Headers date,seller_id,channel_id,sku,currency,price. No private offers or customer data. Can refute a floor, never fill gaps. |
| `product_launch_date` | string | No | format: `date` | First public offer by this seller, excluding relaunches. |
| `is_progressive_reduction` | boolean | No | default: `false` | Set true if this markdown is part of an uninterrupted progressive price reduction series. |
| `progressive_campaign_start_date` | string | No | format: `date` | First reduction in this single uninterrupted campaign. |
| `progressive_campaign_end_date` | string | No | format: `date` | Last included campaign day. Documents the defined period for French successive reductions. |
| `expiry_clearance_disclosed` | boolean | No | — | DE only. Was impending spoilage or expiry the reason for the markdown and identified to consumers? |
| `disclosed_former_price_date` | string | No | format: `date` | CA only. Exact date of the prevailing former price clearly and conspicuously stated in the ad. |
| `is_personalized_or_loyalty_only` | boolean | No | default: `false` | Set true if the discount is strictly personalized or restricted to loyalty-program members. |

## Usage Examples

### 1. REST API (`curl` + Prepaid Bearer Key)

```bash
curl -sS -X POST "https://api.unitcostlab.com/v1/promo-price-compliance" \
  -H "Authorization: Bearer ama_live_YOUR_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{
  "jurisdiction": "EU_DE",
  "channel_id": "de_webshop",
  "product_type": "tangible_goods",
  "offer_type": "standard_discount",
  "currency": "EUR",
  "promo_start_date": "2026-12-20",
  "promo_price": 72,
  "history_mode": "complete_changes",
  "claimed_reference_price": 100,
  "claimed_discount_pct": 28,
  "price_history": [
    {
      "date": "2026-11-20",
      "price": 100,
      "channel_id": "de_webshop"
    },
    {
      "date": "2026-11-25",
      "price": 100,
      "channel_id": "de_webshop"
    },
    {
      "date": "2026-12-02",
      "price": 80,
      "channel_id": "de_webshop",
      "is_promo": true
    },
    {
      "date": "2026-12-10",
      "price": 100,
      "channel_id": "de_webshop"
    },
    {
      "date": "2026-12-04",
      "price": 65,
      "channel_id": "fr_webshop"
    }
  ]
}'
```

### 2. Streamable HTTP MCP (Dedicated Single-Tool `/mcp/promo-price-compliance` or Full `/mcp`)

Connect any MCP client (Claude, Cursor, Windsurf, custom agents) to the isolated single-tool server `https://api.unitcostlab.com/mcp/promo-price-compliance` (or the full 38-tool gateway `https://api.unitcostlab.com/mcp`) and invoke `check_promo_price_compliance`:

```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "method": "tools/call",
  "params": {
    "name": "check_promo_price_compliance",
    "arguments": {
      "jurisdiction": "EU_DE",
      "channel_id": "de_webshop",
      "product_type": "tangible_goods",
      "offer_type": "standard_discount",
      "currency": "EUR",
      "promo_start_date": "2026-12-20",
      "promo_price": 72,
      "history_mode": "complete_changes",
      "claimed_reference_price": 100,
      "claimed_discount_pct": 28,
      "price_history": [
        {
          "date": "2026-11-20",
          "price": 100,
          "channel_id": "de_webshop"
        },
        {
          "date": "2026-11-25",
          "price": 100,
          "channel_id": "de_webshop"
        },
        {
          "date": "2026-12-02",
          "price": 80,
          "channel_id": "de_webshop",
          "is_promo": true
        },
        {
          "date": "2026-12-10",
          "price": 100,
          "channel_id": "de_webshop"
        },
        {
          "date": "2026-12-04",
          "price": 65,
          "channel_id": "fr_webshop"
        }
      ]
    }
  }
}
```

### 3. Pay-Per-Request via x402 (Base Mainnet USDC, No Account Needed)

Send the same `POST https://api.unitcostlab.com/v1/promo-price-compliance` request without an API key to receive an `HTTP 402` quote for **$0.12 USDC** on Base Mainnet (`eip155:8453`), then retry with your signed `PAYMENT-SIGNATURE` header.

### 4. Run on Apify Store (Pay-Per-Event)

- **Dedicated Vertical Actor:** [UnitCostLab Compliance, HR & Ad QA — 9 MCP APIs](https://apify.com/unitcostlab/unitcostlab-compliance-legal-mcp)
- **Full 38-API Studio Actor:** [UnitCostLab — 38 Trade, Compliance, Research & Market MCP APIs](https://apify.com/unitcostlab/unitcostlab-meta-api)

**Ready-to-Run Apify Public Tasks:**

- [EU Omnibus Art. 6a 30-Day Lowest Promo Price Calculator](https://apify.com/unitcostlab/unitcostlab-compliance-legal-mcp/examples/eu-omnibus-art-6a-30-day-lowest-promo-price-calculator) (`unitcostlab-compliance-legal-mcp`)

## Pricing & Zero-Charge Contract

- **Unit Cost:** `12 credits` (`$0.12`) under the unified `cent_v2` ledger (`1 credit = $0.01`).
- **Zero Charge on Failures:** Invalid requests (`HTTP 400`), auth/quota rejections (`401`/`402`), payload limits (`413`), rate limits (`429`), and upstream outages (`503`) always cost **`$0.00`**.
- **Idempotency:** Pass an `Idempotency-Key` header on REST requests to prevent duplicate charges on network retries.

## Related Tools in Compliance, HR & Ad QA

- [#3 US Product Compliance, CPSC eFiling & Listing Copy Linter](./us-compliance-guard.md) (`12 cr` / `$0.12`)
- [#6 US Pay Transparency & ATS-to-Job-Board Salary Compliance Gate](./us-job-posting-compliance.md) (`12 cr` / `$0.12`)
- [#14 Job Listing Official ATS & Remote Geo-Limit Verifier](./job-board-verify.md) (`6 cr` / `$0.06`)
- [#15 Paid Ad Copy vs. Landing Page Price, Stock & Promo Auditor](./ad-landing-drift.md) (`6 cr` / `$0.06`)
- [#25 LEI, EU VAT & Corporate Lineage Screening](./eu-global-entity-kyb-graph.md) (`8 cr` / `$0.08`)
- [#35 Vehicle campaigns, complaint timing and EV payback](./vehicle-recall-complaint-roi.md) (`6 cr` / `$0.06`)
- [#36 Food listing allergens and recall lot QA](./food-allergen-recall-qa.md) (`5 cr` / `$0.05`)
- [#38 Venue weather alert overlap](./outdoor-event-weather-guard.md) (`4 cr` / `$0.04`)
