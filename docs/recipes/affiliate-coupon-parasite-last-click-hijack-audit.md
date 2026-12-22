# R82: DTC Affiliate Coupon-Site & Browser-Extension Last-Click Hijack Audit

[Recipe index](./README.md) · [Supporting API reference](../tools/README.md)

> **UnitCostLab Flagship Live-Data Recipe** · `POST /v1/recipes/affiliate-coupon-parasite-last-click-hijack-audit` · MCP `audit_affiliate_coupon_extension_last_click_hijack` · **35 credits (`$0.35`)** · Errors (`400/401/402/409/413/429/503`) = **`$0.00`**

## Overview

Use when DTC affiliate payouts spike without incremental revenue to detect coupon-extension last-click hijacking and leaked codes. Requires brand_name and brand_domain (optional tracked_creator_codes). Returns coupon-parasite SERP share, leaked creator codes, margin bleed USD, and checkout hardening steps. $0.35/call ($0 on errors). Coupon-parasite attribution leak audit only; no private Shopify admin access.

- **Domain**: DTC Affiliate Margin Protection, Attribution Integrity & Creator Code Leak Detection
- **Built For**: DTC ecommerce founders, performance marketers, and affiliate managers stopping coupon browser extensions from stealing last-click commissions
- **Latency Target**: 4–16s live promo-code SERP audit × anchor profile × creator code leak detection
- **Portal Page**: https://api.unitcostlab.com/recipes/affiliate-coupon-parasite-last-click-hijack-audit
- **Dedicated Remote MCP**: `https://api.unitcostlab.com/mcp/recipes/affiliate-coupon-parasite-last-click-hijack-audit`
- **Bundle Remote MCP**: `https://api.unitcostlab.com/mcp/recipes`
- **OpenAPI 3.1 Spec**: https://api.unitcostlab.com/openapi/recipes/affiliate-coupon-parasite-last-click-hijack-audit.json

## Input Parameters

| Field | Type | Required | Description |
|---|---|---|---|
| `brand_name` | string | yes | DTC or SaaS brand name being audited for coupon-site last-click commission theft (e.g. "FableHush"). |
| `brand_domain` | string | yes | Official brand domain (e.g. "fablehush.com"). |
| `tracked_creator_codes` | array | no | Optional private creator/influencer promo codes to check for public leakage onto coupon scrapers (e.g. ["SARAH20"]). |
| `affiliate_commission_rate_pct` | number | no | Current affiliate payout commission rate percentage (default 12%). |
| `coupon_affiliate_order_share_pct` | number | no | Optional observed share (%) of affiliate orders attributed to coupon sites/extensions from your affiliate dashboard. |
| `monthly_affiliate_gmv_usd` | number | no | Optional monthly affiliate-attributed GMV in USD to quantify commission leakage. |

## Data Sources & Composition

Delivery requires independent external evidence across multiple live sources. Missing required evidence without a verified fallback returns HTTP 503 at zero charge. Check source provenance, coverage and limitations before acting.

### Live Market Data Sources

- Google Search Results
- Ahrefs Anchor Text Profile
- TikTok Hashtag Posts

### Official, Public & Analytical Sources


## Example Request

```bash
curl -sS -X POST https://api.unitcostlab.com/v1/recipes/affiliate-coupon-parasite-last-click-hijack-audit \
  -H "Authorization: Bearer $UNITCOSTLAB_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  --data-raw '{"brand_name":"FableHush","brand_domain":"fablehush.com","tracked_creator_codes":["SARAH20","VIP15"],"affiliate_commission_rate_pct":12,"monthly_affiliate_gmv_usd":150000}'
```

## Example Input

```json
{
  "brand_name": "FableHush",
  "brand_domain": "fablehush.com",
  "tracked_creator_codes": [
    "SARAH20",
    "VIP15"
  ],
  "affiliate_commission_rate_pct": 12,
  "monthly_affiliate_gmv_usd": 150000
}
```

## Sanitized Sample Output (Illustrative · `$0.00`)

> Illustrative sanitized response schema example (also readable free via MCP resource `unitcostlab://recipes/affiliate-coupon-parasite-last-click-hijack-audit/sample`). Run a live call for real-time market values.

```json
{
  "brand_name": "FableHush",
  "brand_domain": "fablehush.com",
  "verdict": "FREEZE_COUPON_COMMISSIONS_VETO",
  "hard_veto_triggered": false,
  "hard_veto_code": "COUPON_EXTENSION_ATTRIBUTION_THEFT_VETO",
  "hijack_metrics": {
    "serp_results_audited": 12,
    "coupon_parasite_serp_count": 12,
    "coupon_parasite_serp_share_pct": 24.5,
    "coupon_anchor_backlink_share_pct": 24.5,
    "hijack_estimation_basis": "OBSERVED_DASHBOARD_ORDER_SHARE",
    "estimated_last_click_hijack_share_pct": 24.5,
    "estimated_monthly_margin_bleed_usd": 49.99,
    "organic_tiktok_creator_posts_sampled": 12
  },
  "parasite_sites": [
    {
      "rank": 12,
      "domain": "example.com",
      "url": "https://example.com/public-evidence",
      "title": "sample_title",
      "parasite_type": "KNOWN_COUPON_EXTENSION_OR_SCRAPER",
      "leaked_codes_detected": [
        "sample_leaked_codes_detected_0"
      ]
    }
  ],
  "leaked_creator_codes": [
    {
      "code": "sample_code",
      "found_on_domains": [
        "example.com"
      ],
      "action": "REVOKE_AND_ROTATE_TO_SINGLE_USE_DYNAMIC"
    }
  ],
  "checkout_hardening_prescription": [
    "sample_checkout_hardening_presc"
  ],
  "verdict_rationale": "sample_verdict_rationale",
  "sources": [
    {
      "source": "Google Search Results",
      "kind": "live_market_data",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    },
    {
      "source": "Ahrefs Anchor Text Profile",
      "kind": "live_market_data",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    }
  ],
  "meta": {
    "recipe_id": "R82",
    "schema_version": "1.0",
    "generated_at": "2026-12-20T12:00:00.000Z",
    "latency_ms": 2180,
    "cache_hits": 0,
    "sources_succeeded": 3,
    "sources_total": 3,
    "distinct_providers_succeeded": 2,
    "evidence_grade": "MULTI_SOURCE_FULL",
    "report_id": "R82-sample-001"
  }
}
```

## Remote MCP Invocation

```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "method": "tools/call",
  "params": {
    "name": "audit_affiliate_coupon_extension_last_click_hijack",
    "arguments": {
      "brand_name": "FableHush",
      "brand_domain": "fablehush.com",
      "tracked_creator_codes": [
        "SARAH20",
        "VIP15"
      ],
      "affiliate_commission_rate_pct": 12,
      "monthly_affiliate_gmv_usd": 150000
    }
  }
}
```

## Billing & Fail-Closed Contract

- Valid HTTP 200 results debit **35 credits** (`$0.35` list) or settle via x402 Base Mainnet USDC.
- Multi-source verification fails closed with cached/live provenance stamps on every delivered report.
- Validation failures (`400`), auth failures (`401`/`402`), duplicate `Idempotency-Key` (`409`), rate limits (`429`), and unconfigured/unavailable upstream feeds (`503`) always charge **`$0.00`**.
