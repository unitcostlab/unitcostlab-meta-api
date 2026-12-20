# #15 Paid Ad Copy vs. Landing Page Price, Stock & Promo Auditor

[← All 44 UnitCostLab Tools](./README.md) · [Main README](../../README.md) · [Live Interactive Page](https://api.unitcostlab.com/tools/ad-landing-drift) · [Single-Tool OpenAPI 3.1](https://api.unitcostlab.com/openapi/ad-landing-drift.json) · [Official MCP Registry](https://registry.modelcontextprotocol.io/v0.1/servers/com.unitcostlab.api%2Fad-landing-drift/versions/latest)

> **REST:** `POST https://api.unitcostlab.com/v1/ad-landing-drift`  
> **Dedicated Single-Tool MCP:** `https://api.unitcostlab.com/mcp/ad-landing-drift` (`check_ad_landing_drift`) · **Full 38-Tool Studio MCP:** `https://api.unitcostlab.com/mcp`  
> **Official MCP Registry:** `com.unitcostlab.api/ad-landing-drift` (`v1.6.1`, `status: active`)  
> **Price:** `6 credits` (`$0.06` per valid result; `$0.00` on `400/401/402/413/429/503` errors)  
> **Vertical:** Compliance, HR & Ad QA · **Domain:** Paid Media QA & Ad-Policy Compliance  
> **Target Audience:** Performance marketing agencies, DTC growth teams & ad-monitoring agents  
> **Latency Target:** <25ms snapshot / <4s live landing URL · **Execution Mode:** Deterministic rules + optional live zero-cost official APIs

## Overview

Use before scaling or pausing Meta, Google, TikTok, or LinkedIn paid ads to verify ad copy price, discount, coupon, free-shipping minimum, expiry, and stock against the landing page. Supply ad claims plus landing page URL or landing_snapshot (and optional target_sku). Returns decision.action (pause/fix/verify), priority_code, and ranked discrepancies to stop wasted spend. $0.06/call ($0 on errors). Visible coupon check is not a live checkout test.

**Tags:** `ad-compliance` `ad-policy` `landing-page` `landing-page-qa` `meta-ads` `google-ads` `tiktok-ads` `wasted-ad-spend` `out-of-stock-check` `cro` `paid-media` `promo-audit`

## Supported Scenarios (4 Built-In Presets)

- **Meta/Google Ad Price, Out-of-Stock & Expired Promo Conflict Audit ($0.06)** — Flag critical ad waste when a $39 / 40% off ad links to a $64 sold-out landing page with hidden $75 free-shipping minimum.
- **Paid Ad Pre-Launch Offer Alignment Verification** — Verify structured landing snapshot matches ad price, discount, visible promo code, stock status, and free shipping promise.
- **Review a regional Shopify offer for the advertised variant** — Align the destination market and SKU before comparing prices on a sold-out variant.
- **Locate an expired promo code in a video transcript** — Return exact timestamps for active and expired codes from the campaign ledger. No purchase is attempted.

## Input Parameters

| Parameter | Type | Required | Constraints / Default | Description |
| :--- | :--- | :---: | :--- | :--- |
| `checkout` | object ({ as_of_at, landing_captured_at, variant_id, cart_json, discount_json }) | No | — | Shopify data with shop.id beside cart and codeDiscountNode.codeDiscount. Bind the same shop and variant in landing_snapshot. One public percentage code, no buyer identifiers. |
| `target_market` | string | No | — | Advertised market, e.g. US or US-CA. Supply landing_market from the same capture to compare a local offer. |
| `landing_market` | string | No | — | Market observed at the final URL. Never inferred from currency. |
| `spoken_promos` | object ({ mentions, campaigns }) | No | — | Timestamped transcript codes and the authoritative campaign windows for this market and SKU. Dates are inclusive. |
| `ad_platform` | enum (`meta`, `google`, `tiktok`, `linkedin`, `generic`) | No | default: `"generic"` | Ad network source: meta, google, tiktok, linkedin, or generic. |
| `ad_headline` | string | **Yes** | minLen: `2`, maxLen: `300` | Ad headline or primary hook text. |
| `ad_body` | string | No | maxLen: `2000` | Ad body copy / CTA text containing offer claims. |
| `as_of_date` | string | No | format: `date` | Reference ISO date (YYYY-MM-DD) for checking expired promo dates. |
| `claimed_offer` | object ({ price, price_qualifier, currency, discount_pct, discount_qualifier, ... }) | No | — | Optional structured ad claims. Missing fields are auto-extracted deterministically from ad_headline + ad_body. |
| `target_sku` | string | No | minLen: `1`, maxLen: `100` | Exact advertised SKU for Product/Offer JSON-LD or landing_snapshot.sku. Omit to abstain on ambiguous variants. |
| `landing_url` | string | No | maxLen: `600`, format: `uri` | Public landing page URL (SSRF-guarded live fetch when landing_html/landing_text/landing_snapshot omitted). |
| `landing_html` | string | No | minLen: `10`, maxLen: `120000` | Optional offline landing page HTML (extracts Product/Offer JSON-LD + visible text). |
| `landing_text` | string | No | minLen: `10`, maxLen: `60000` | Optional offline landing page visible text. |
| `landing_snapshot` | object ({ sku, variant_id, shop_id, shop_host, market, ... }) \| string | No | — | Offline HTML, JSON-LD, or structured landing-page snapshot to compare without live fetching. |

## Usage Examples

### 1. REST API (`curl` + Prepaid Bearer Key)

```bash
curl -sS -X POST "https://api.unitcostlab.com/v1/ad-landing-drift" \
  -H "Authorization: Bearer ama_live_YOUR_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{
  "ad_platform": "meta",
  "as_of_date": "2026-12-20",
  "ad_headline": "$39 Flash Sale — 40% Off + Free Shipping",
  "ad_body": "Use code FLASH40 before 2026-12-15. In stock and ready to ship today!",
  "landing_html": "<html><head><title>AeroDesk Lamp</title><script type=\"application/ld+json\">{\"@context\":\"https://schema.org\",\"@type\":\"Product\",\"name\":\"AeroDesk Lamp\",\"offers\":{\"@type\":\"Offer\",\"price\":\"64.00\",\"priceCurrency\":\"USD\",\"availability\":\"https://schema.org/OutOfStock\"}}</script></head><body><h1>AeroDesk Lamp</h1><p>Price: $64.00 (20% off list). Currently Sold Out.</p><p>Free shipping on orders over $75. Subscription auto-renews monthly.</p></body></html>"
}'
```

### 2. Streamable HTTP MCP (Dedicated Single-Tool `/mcp/ad-landing-drift` or Full `/mcp`)

Connect any MCP client (Claude, Cursor, Windsurf, custom agents) to the isolated single-tool server `https://api.unitcostlab.com/mcp/ad-landing-drift` (or the full 38-tool gateway `https://api.unitcostlab.com/mcp`) and invoke `check_ad_landing_drift`:

```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "method": "tools/call",
  "params": {
    "name": "check_ad_landing_drift",
    "arguments": {
      "ad_platform": "meta",
      "as_of_date": "2026-12-20",
      "ad_headline": "$39 Flash Sale — 40% Off + Free Shipping",
      "ad_body": "Use code FLASH40 before 2026-12-15. In stock and ready to ship today!",
      "landing_html": "<html><head><title>AeroDesk Lamp</title><script type=\"application/ld+json\">{\"@context\":\"https://schema.org\",\"@type\":\"Product\",\"name\":\"AeroDesk Lamp\",\"offers\":{\"@type\":\"Offer\",\"price\":\"64.00\",\"priceCurrency\":\"USD\",\"availability\":\"https://schema.org/OutOfStock\"}}</script></head><body><h1>AeroDesk Lamp</h1><p>Price: $64.00 (20% off list). Currently Sold Out.</p><p>Free shipping on orders over $75. Subscription auto-renews monthly.</p></body></html>"
    }
  }
}
```

### 3. Pay-Per-Request via x402 (Base Mainnet USDC, No Account Needed)

Send the same `POST https://api.unitcostlab.com/v1/ad-landing-drift` request without an API key to receive an `HTTP 402` quote for **$0.06 USDC** on Base Mainnet (`eip155:8453`), then retry with your signed `PAYMENT-SIGNATURE` header.

### 4. Run on Apify Store (Pay-Per-Event)

- **Dedicated Vertical Actor:** [UnitCostLab Compliance, HR & Ad QA — 9 MCP APIs](https://apify.com/unitcostlab/unitcostlab-compliance-legal-mcp)
- **Full 38-API Studio Actor:** [UnitCostLab — 38 Trade, Compliance, Research & Market MCP APIs](https://apify.com/unitcostlab/unitcostlab-meta-api)

**Ready-to-Run Apify Public Tasks:**

- [Meta & Google Ad Price, Stockout & Expired Promo Drift Audit](https://apify.com/unitcostlab/unitcostlab-compliance-legal-mcp/examples/meta-google-ad-price-stockout-expired-promo-drift-audit) (`unitcostlab-compliance-legal-mcp`)

## Pricing & Zero-Charge Contract

- **Unit Cost:** `6 credits` (`$0.06`) under the unified `cent_v2` ledger (`1 credit = $0.01`).
- **Zero Charge on Failures:** Invalid requests (`HTTP 400`), auth/quota rejections (`401`/`402`), payload limits (`413`), rate limits (`429`), and upstream outages (`503`) always cost **`$0.00`**.
- **Idempotency:** Pass an `Idempotency-Key` header on REST requests to prevent duplicate charges on network retries.

## Related Tools in Compliance, HR & Ad QA

- [#3 US Product Compliance, CPSC eFiling & Listing Copy Linter](./us-compliance-guard.md) (`12 cr` / `$0.12`)
- [#6 US Pay Transparency & ATS-to-Job-Board Salary Compliance Gate](./us-job-posting-compliance.md) (`12 cr` / `$0.12`)
- [#7 EU Omnibus Art. 6a, UK DMCC & US FTC Promo Price Auditor](./promo-price-compliance.md) (`12 cr` / `$0.12`)
- [#14 Job Listing Official ATS & Remote Geo-Limit Verifier](./job-board-verify.md) (`6 cr` / `$0.06`)
- [#25 LEI, EU VAT & Corporate Lineage Screening](./eu-global-entity-kyb-graph.md) (`8 cr` / `$0.08`)
- [#35 Vehicle campaigns, complaint timing and EV payback](./vehicle-recall-complaint-roi.md) (`6 cr` / `$0.06`)
- [#36 Food listing allergens and recall lot QA](./food-allergen-recall-qa.md) (`5 cr` / `$0.05`)
- [#38 Venue weather alert overlap](./outdoor-event-weather-guard.md) (`4 cr` / `$0.04`)
