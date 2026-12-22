# UnitCostLab — DTC Affiliate Coupon-Site & Browser-Extension Last-Click Hijack Audit (Remote MCP Server)

Use when DTC affiliate payouts spike without incremental revenue to detect coupon-extension last-click hijacking and leaked codes. Requires brand_name and brand_domain (optional tracked_creator_codes). Returns coupon-parasite SERP share, leaked creator codes, margin bleed USD, and checkout hardening steps. $0.35/call ($0 on errors). Coupon-parasite attribution leak audit only; no private Shopify admin access.

Brand promo-code SERP audit × anchor profile × leaked creator code veto — $0.35/call.

- **MCP Tool Name**: `audit_affiliate_coupon_extension_last_click_hijack`
- **Remote Streamable HTTP MCP Endpoint**: `https://api.unitcostlab.com/mcp/recipes/affiliate-coupon-parasite-last-click-hijack-audit`
- **REST Endpoint**: `POST https://api.unitcostlab.com/v1/recipes/affiliate-coupon-parasite-last-click-hijack-audit`
- **OpenAPI 3.1 Spec**: `https://api.unitcostlab.com/openapi/recipes/affiliate-coupon-parasite-last-click-hijack-audit.json`
- **OAuth 2.1 Discovery (RFC 9728)**: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/recipes/affiliate-coupon-parasite-last-click-hijack-audit`
- **Category**: Market, Pricing & Business Identity (`DTC Affiliate Margin Protection, Attribution Integrity & Creator Code Leak Detection`)
- **Pricing**: $0.35 / call (35 credits) — prepaid API key or pay-per-call Base USDC via x402 (`eip155:8453`); strictly `$0.00` on `400/401/402/409/413/429/503` errors.

## Quick Connect (Claude Desktop / Cursor / Cline / Windsurf)

```json
{
  "mcpServers": {
    "unitcostlab-affiliate-coupon-parasite-last-click-hijack-audit": {
      "url": "https://api.unitcostlab.com/mcp/recipes/affiliate-coupon-parasite-last-click-hijack-audit",
      "headers": {
        "Authorization": "Bearer ama_live_REPLACE_ME"
      }
    }
  }
}
```

Or connect via OAuth 2.1 dynamic client registration (RFC 9728 + RFC 7591 + PKCE S256) directly from Claude Connectors / ChatGPT Apps.

## Input Parameters

- `brand_name` *(required)* — DTC or SaaS brand name being audited for coupon-site last-click commission theft (e.g. "FableHush").
- `brand_domain` *(required)* — Official brand domain (e.g. "fablehush.com").
- `tracked_creator_codes` — Optional private creator/influencer promo codes to check for public leakage onto coupon scrapers (e.g. ["SARAH20"]).
- `affiliate_commission_rate_pct` — Current affiliate payout commission rate percentage (default 12%).
- `coupon_affiliate_order_share_pct` — Optional observed share (%) of affiliate orders attributed to coupon sites/extensions from your affiliate dashboard.
- `monthly_affiliate_gmv_usd` — Optional monthly affiliate-attributed GMV in USD to quantify commission leakage.

## Get an API Key

- Instant prepaid keys (Starter $10 / Growth $49 / Scale $199, zero monthly fee): https://api.unitcostlab.com/pricing
- Autonomous pay-per-call with Base USDC via x402 (`402 Payment Required` -> `PAYMENT-SIGNATURE`).

## Sample Request (REST)

```bash
curl -X POST https://api.unitcostlab.com/v1/recipes/affiliate-coupon-parasite-last-click-hijack-audit \
  -H "Authorization: Bearer YOUR_UNITCOSTLAB_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"brand_name":"FableHush","brand_domain":"fablehush.com","tracked_creator_codes":["SARAH20","VIP15"],"affiliate_commission_rate_pct":12,"monthly_affiliate_gmv_usd":150000}'
```

## Links

- Documentation & Playground: https://api.unitcostlab.com/docs
- Tool Overview: https://api.unitcostlab.com/recipes/affiliate-coupon-parasite-last-click-hijack-audit
- Standalone Doc Page: https://github.com/unitcostlab/unitcostlab-meta-api/blob/main/docs/recipes/affiliate-coupon-parasite-last-click-hijack-audit.md
- Main Repository: https://github.com/unitcostlab/unitcostlab-meta-api
- Agent Skill (`SKILL.md`): https://github.com/unitcostlab/unitcostlab-meta-api/tree/main/skills/unitcostlab-affiliate-coupon-parasite-last-click-hijack-audit
