# #28 Brand vs channel checkout price and availability

[← All 44 UnitCostLab Tools](./README.md) · [Main README](../../README.md) · [Live Interactive Page](https://api.unitcostlab.com/tools/brand-channel-price-gap) · [Single-Tool OpenAPI 3.1](https://api.unitcostlab.com/openapi/brand-channel-price-gap.json) · [Official MCP Registry](https://registry.modelcontextprotocol.io/v0.1/servers/com.unitcostlab.api%2Fbrand-channel-price-gap/versions/latest)

> **REST:** `POST https://api.unitcostlab.com/v1/brand-channel-price-gap`  
> **Dedicated Single-Tool MCP:** `https://api.unitcostlab.com/mcp/brand-channel-price-gap` (`brand_channel_price_gap`) · **Full 38-Tool Studio MCP:** `https://api.unitcostlab.com/mcp`  
> **Official MCP Registry:** `com.unitcostlab.api/brand-channel-price-gap` (`v1.6.1`, `status: active`)  
> **Price:** `5 credits` (`$0.05` per valid result; `$0.00` on `400/401/402/413/429/503` errors)  
> **Vertical:** Market, Pricing & Content Intel · **Domain:** Channel pricing  
> **Target Audience:** Brand managers and fulfillment operators  
> **Latency Target:** <2s snapshot · **Execution Mode:** Pure deterministic local engine

## Overview

Use when comparing delivered checkout totals (price, shipping, tax, stock, delivery date) for the same SKU across a brand DTC site and retail channels for single or split orders. Supply brand offer and channels offers (or dated draft order with needed_by date). Returns decision.action and execution.quote_rows showing the cheapest compliant single or split checkout. $0.05/call ($0 on errors). Undated offers are estimates only; no live checkout.

**Tags:** `shopify` `pricing` `availability`

## Supported Scenarios (5 Built-In Presets)

- **Compare a Shopify SKU with dealer checkout** — Separate public and membership prices.
- **Find delivery when the brand store is out** — Do not count pickup-only stock as available for shipping.
- **Review preorder substitutions before a deadline** — Return only confirmed compatible alternatives for buyer review.
- **Check whether freight erases a lower clay price** — Compare identical clay bags going to one destination. Check whether the dealer still costs less once shipping is included.
- **Find an exact filter twin pack before a service visit** — Exclude a different seat design and a single filter. Ask for delivery confirmation before relying on the undated twin pack.

## Input Parameters

| Parameter | Type | Required | Constraints / Default | Description |
| :--- | :--- | :---: | :--- | :--- |
| `brand` | object ({ seller, variant, pack, postcode, currency, ... }) | No | — | Brand DTC storefront offer object (SKU, unit price, shipping, tax, stock, delivery date). |
| `channels` | array<object ({ seller, variant, pack, postcode, currency, ... })> | No | minItems: `1`, maxItems: `200` | Array of competing retail channel offers for the same SKU and pack size. |
| `needed_by` | string | No | format: `date` | Target delivery deadline in YYYY-MM-DD format used to disqualify slow shipping options. |
| `as_of` | string | No | format: `date-time` | Replay instant, default now. Dated quotes require capture and expiry. The offset does not set the destination zone. |
| `delivery_time_zone` | string | No | minLen: `1`, maxLen: `64` | IANA destination zone for calendar days. JP defaults to Asia/Tokyo. Omit elsewhere only for unambiguous dates. |
| `order` | object ({ sku, pack, quantity, country_code, postcode, ... }) | No | — | Instead of brand and channels, send redacted draft orders with needed_by. Quantity is packs. Budget excludes the API fee. |

## Usage Examples

### 1. REST API (`curl` + Prepaid Bearer Key)

```bash
curl -sS -X POST "https://api.unitcostlab.com/v1/brand-channel-price-gap" \
  -H "Authorization: Bearer ama_live_YOUR_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{
  "brand": {
    "seller": "Shopify",
    "variant": "ink-black",
    "pack": 2,
    "postcode": "78701",
    "currency": "USD",
    "checkout": 20,
    "shipping": 0,
    "status": "deliverable"
  },
  "channels": [
    {
      "seller": "Partner",
      "variant": "ink-black",
      "pack": 2,
      "postcode": "78701",
      "currency": "USD",
      "checkout": 16,
      "shipping": 1,
      "status": "deliverable"
    },
    {
      "seller": "Club",
      "variant": "ink-black",
      "pack": 2,
      "postcode": "78701",
      "currency": "USD",
      "checkout": 16,
      "shipping": 1,
      "status": "deliverable",
      "member_only": true
    }
  ]
}'
```

### 2. Streamable HTTP MCP (Dedicated Single-Tool `/mcp/brand-channel-price-gap` or Full `/mcp`)

Connect any MCP client (Claude, Cursor, Windsurf, custom agents) to the isolated single-tool server `https://api.unitcostlab.com/mcp/brand-channel-price-gap` (or the full 38-tool gateway `https://api.unitcostlab.com/mcp`) and invoke `brand_channel_price_gap`:

```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "method": "tools/call",
  "params": {
    "name": "brand_channel_price_gap",
    "arguments": {
      "brand": {
        "seller": "Shopify",
        "variant": "ink-black",
        "pack": 2,
        "postcode": "78701",
        "currency": "USD",
        "checkout": 20,
        "shipping": 0,
        "status": "deliverable"
      },
      "channels": [
        {
          "seller": "Partner",
          "variant": "ink-black",
          "pack": 2,
          "postcode": "78701",
          "currency": "USD",
          "checkout": 16,
          "shipping": 1,
          "status": "deliverable"
        },
        {
          "seller": "Club",
          "variant": "ink-black",
          "pack": 2,
          "postcode": "78701",
          "currency": "USD",
          "checkout": 16,
          "shipping": 1,
          "status": "deliverable",
          "member_only": true
        }
      ]
    }
  }
}
```

### 3. Pay-Per-Request via x402 (Base Mainnet USDC, No Account Needed)

Send the same `POST https://api.unitcostlab.com/v1/brand-channel-price-gap` request without an API key to receive an `HTTP 402` quote for **$0.05 USDC** on Base Mainnet (`eip155:8453`), then retry with your signed `PAYMENT-SIGNATURE` header.

### 4. Run on Apify Store (Pay-Per-Event)

- **Dedicated Vertical Actor:** [UnitCostLab Market, Pricing & Intel — 12 MCP APIs](https://apify.com/unitcostlab/unitcostlab-ecommerce-intel-mcp)
- **Full 38-API Studio Actor:** [UnitCostLab — 38 Trade, Compliance, Research & Market MCP APIs](https://apify.com/unitcostlab/unitcostlab-meta-api)

**Ready-to-Run Apify Public Tasks:**

- [Compare a Shopify SKU with dealer checkout](https://apify.com/unitcostlab/unitcostlab-ecommerce-intel-mcp/examples/compare-a-shopify-sku-with-dealer-checkout) (`unitcostlab-ecommerce-intel-mcp`)

## Pricing & Zero-Charge Contract

- **Unit Cost:** `5 credits` (`$0.05`) under the unified `cent_v2` ledger (`1 credit = $0.01`).
- **Zero Charge on Failures:** Invalid requests (`HTTP 400`), auth/quota rejections (`401`/`402`), payload limits (`413`), rate limits (`429`), and upstream outages (`503`) always cost **`$0.00`**.
- **Idempotency:** Pass an `Idempotency-Key` header on REST requests to prevent duplicate charges on network retries.

## Related Tools in Market, Pricing & Content Intel

- [#10 B2B Vendor Payee, Email Domain, RDAP Age & Sanctions Check](./entity-domain-consistency.md) (`8 cr` / `$0.08`)
- [#12 Shopify Store Catalog Price, Promo & Stockout Diff API](./shopify-catalog-diff.md) (`5 cr` / `$0.05`)
- [#13 SaaS Pricing Hike, Per-Seat Shift & Shrinkflation Detector](./saas-pricing-diff.md) (`5 cr` / `$0.05`)
- [#18 Local Business Hours vs. Map Conflict & Holiday Risk Checker](./local-hours-holiday-check.md) (`3 cr` / `$0.03`)
- [#19 SERP Intent Overlap & Keyword Merge vs. Split Clustering API](./serp-intent-overlap.md) (`4 cr` / `$0.04`)
- [#20 Cross-Platform Topic Echo & Independent Signal Check](./cross-platform-topic-echo.md) (`4 cr` / `$0.04`)
- [#22 Return Ticket, Listing Copy & Batch Inspection Triage](./return-vs-rewrite-triage.md) (`6 cr` / `$0.06`)
- [#24 Branch Review Drop & Menu Price Check](./local-review-inflection.md) (`4 cr` / `$0.04`)
- [#27 Challenge tutorial, FAQ and spare part gaps](./tutorial-faq-gap-falsifier.md) (`5 cr` / `$0.05`)
- [#30 Incremental place enrichment and duplicate review](./place-dedupe-increment.md) (`4 cr` / `$0.04`)
- [#37 Music recording identity and artist page audit](./music-catalog-split-audit.md) (`5 cr` / `$0.05`)
