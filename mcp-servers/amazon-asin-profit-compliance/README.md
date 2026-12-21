# UnitCostLab — Amazon ASIN Live Profit, FBA Cliff, Tariff & Compliance Audit (Remote MCP Server)

Use when auditing an Amazon ASIN for FBA sourcing, live BuyBox competition, FBA size-tier cliffs, US tariffs, CPSC/listing risks, and max FOB. Supply a 10-char Amazon asin or product URL (optional unit_fob_usd, alibaba_1688_url, hts_code, include_reviews). Returns BuyBox offers, 2026 FBA cliff, US tariff stack, compliance risks and stress-tested max FOB ceiling. $0.20/call ($0 on errors). Does not guess live data; $0 HTTP 503 on feed outage.

Fuse live Amazon ASIN offers, 2026 FBA cliffs, US tariffs & compliance into max FOB ($0.20/call).

- **MCP Tool Name**: `analyze_amazon_asin_profit_compliance`
- **Remote Streamable HTTP MCP Endpoint**: `https://api.unitcostlab.com/mcp/recipes/amazon-asin-profit-compliance`
- **REST Endpoint**: `POST https://api.unitcostlab.com/v1/recipes/amazon-asin-profit-compliance`
- **OpenAPI 3.1 Spec**: `https://api.unitcostlab.com/openapi/recipes/amazon-asin-profit-compliance.json`
- **OAuth 2.1 Discovery (RFC 9728)**: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/recipes/amazon-asin-profit-compliance`
- **Category**: Trade, Tariffs & Sourcing (`E-Commerce Product Sourcing & Margin Intelligence`)
- **Pricing**: $0.20 / call (20 credits) — prepaid API key or pay-per-call Base USDC via x402 (`eip155:8453`); strictly `$0.00` on `400/401/402/409/413/429/503` errors.

## Quick Connect (Claude Desktop / Cursor / Cline / Windsurf)

```json
{
  "mcpServers": {
    "unitcostlab-amazon-asin-profit-compliance": {
      "url": "https://api.unitcostlab.com/mcp/recipes/amazon-asin-profit-compliance",
      "headers": {
        "Authorization": "Bearer ama_live_REPLACE_ME"
      }
    }
  }
}
```

Or connect via OAuth 2.1 dynamic client registration (RFC 9728 + RFC 7591 + PKCE S256) directly from Claude Connectors / ChatGPT Apps.

## Input Parameters

- `asin` *(required)* — 10-character Amazon ASIN or official Amazon product URL (e.g. B0F3PQHWTZ or https://www.amazon.com/dp/B0F3PQHWTZ).
- `amazon_domain` — Target Amazon marketplace domain (default: amazon.com).
- `origin_country` — Manufacturing/export origin country for 2026 US tariff stacking (CN or HK).
- `unit_fob_usd` — Confirmed factory FOB cost per unit in USD. Omit for a conditional ceiling. A 1688 listing alone cannot qualify a test order.
- `alibaba_1688_url` — Optional 1688.com product URL to fetch live Chinese factory tier pricing.
- `hts_code` — Optional 6/8/10-digit USITC HTSUS tariff code. If omitted, inferred from live Amazon product title.
- `quantity` — Planned purchase order quantity for landed duty and CBP MPF/HMF modeling (default: 500).
- `target_margin_pct` — Target net contribution margin percentage used to reverse-solve max allowable FOB (default: 25).
- `referral_fee_pct` — Amazon marketplace referral fee percentage (default: 15).
- `include_reviews` — Set true to also fetch live Amazon customer reviews and cluster return/defect pain points.
- `pack_units` — Optional number of identical units per retail pack (defaults to 1, or auto-detected from multi-pack title) to normalize per-unit retail price and max FOB.
- `previous_report_id` — Optional prior R01 report_id to compute delta changes in retail price, duty rate, and net margin.
- `compare_previous` — When true, automatically compares against the latest cached R01 snapshot for this ASIN.

## Get an API Key

- Instant prepaid keys (Starter $10 / Growth $49 / Scale $199, zero monthly fee): https://api.unitcostlab.com/pricing
- Autonomous pay-per-call with Base USDC via x402 (`402 Payment Required` -> `PAYMENT-SIGNATURE`).

## Sample Request (REST)

```bash
curl -X POST https://api.unitcostlab.com/v1/recipes/amazon-asin-profit-compliance \
  -H "Authorization: Bearer YOUR_UNITCOSTLAB_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"asin":"B0F3PQHWTZ","amazon_domain":"amazon.com","origin_country":"CN","quantity":500,"target_margin_pct":25,"include_reviews":false}'
```

## Links

- Documentation & Playground: https://api.unitcostlab.com/docs
- Tool Overview: https://api.unitcostlab.com/recipes/amazon-asin-profit-compliance
- Standalone Doc Page: https://github.com/unitcostlab/unitcostlab-meta-api/blob/main/docs/recipes/amazon-asin-profit-compliance.md
- Main Repository: https://github.com/unitcostlab/unitcostlab-meta-api
- Agent Skill (`SKILL.md`): https://github.com/unitcostlab/unitcostlab-meta-api/tree/main/skills/unitcostlab-amazon-asin-profit-compliance
