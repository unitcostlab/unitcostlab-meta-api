---
name: unitcostlab-amazon-asin-profit-compliance
description: "Amazon ASIN Live Profit, FBA Cliff, Tariff & Compliance Audit — Use when auditing an Amazon ASIN for FBA sourcing, live BuyBox competition, FBA size-tier cliffs, US tariffs, CPSC/listing risks, and max FOB. Supply a 10-char Amazon asin or product URL (optional unit_fob_usd, alibaba_1688_url, hts_code, include_reviews). Returns BuyBox offers, 2026 FBA cliff, US tariff stack, compliance risks and stress-tested max FOB ceiling. $0.20/call ($0 on errors). Does not guess live data; $0 HTTP 503 on feed outage."
homepage: https://api.unitcostlab.com/recipes/amazon-asin-profit-compliance
metadata:
  author: UnitCostLab
  version: "2.0.0"
  category: ecommerce-sourcing
  pricing_usd: "0.20"
  mcp_url: https://api.unitcostlab.com/mcp/recipes/amazon-asin-profit-compliance
  openapi_url: https://api.unitcostlab.com/openapi/recipes/amazon-asin-profit-compliance.json
---

# Amazon ASIN Live Profit, FBA Cliff, Tariff & Compliance Audit

Use when auditing an Amazon ASIN for FBA sourcing, live BuyBox competition, FBA size-tier cliffs, US tariffs, CPSC/listing risks, and max FOB. Supply a 10-char Amazon asin or product URL (optional unit_fob_usd, alibaba_1688_url, hts_code, include_reviews). Returns BuyBox offers, 2026 FBA cliff, US tariff stack, compliance risks and stress-tested max FOB ceiling. $0.20/call ($0 on errors). Does not guess live data; $0 HTTP 503 on feed outage.

- **Audience**: Amazon FBA buyers, sourcing agents, brand aggregators & product research bots
- **Domain**: E-Commerce Product Sourcing & Margin Intelligence
- **Pricing**: 20 credits (`$0.20` per successful HTTP 200 delivery; strictly `$0` on 400/401/402/409/429/503)
- **Latency Target**: 2–6s live multi-source
- **Live Tool Page**: https://api.unitcostlab.com/recipes/amazon-asin-profit-compliance
- **OpenAPI 3.1**: https://api.unitcostlab.com/openapi/recipes/amazon-asin-profit-compliance.json

## Option 1 — Remote MCP (Streamable HTTP)

Connect any MCP client (Claude, ChatGPT, Cursor, VS Code, Cline, Windsurf) directly to the dedicated single-tool server:

```json
{
  "mcpServers": {
    "unitcostlab-amazon-asin-profit-compliance": {
      "url": "https://api.unitcostlab.com/mcp/recipes/amazon-asin-profit-compliance",
      "headers": {
        "X-UnitCostLab-Source": "skills",
        "Authorization": "Bearer ${UNITCOSTLAB_API_KEY}"
      }
    }
  }
}
```

- MCP Tool Name: `analyze_amazon_asin_profit_compliance`
- Annotations: `readOnlyHint: true`, `destructiveHint: false`, `idempotentHint: true`
- OAuth 2.1 Discovery: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/recipes/amazon-asin-profit-compliance`

## Option 2 — REST API (Prepaid Key or x402 Base Mainnet USDC)

- **Prepaid API key**: obtain `ama_live_...` at https://api.unitcostlab.com/pricing
- **Autonomous x402 payment**: send unpaid `POST` to receive HTTP `402 Payment Required` with Base Mainnet USDC (`eip155:8453`) exact price and Bazaar discovery metadata, then retry with signed `PAYMENT-SIGNATURE`.

```bash
curl -sS -X POST "https://api.unitcostlab.com/v1/recipes/amazon-asin-profit-compliance" \
  -H "Content-Type: application/json" \
  -H "X-UnitCostLab-Source: skills" \
  -H "Authorization: Bearer ${UNITCOSTLAB_API_KEY}" \
  -H "Idempotency-Key: $(uuidgen)" \
  -d '{"asin":"B0F3PQHWTZ","amazon_domain":"amazon.com","origin_country":"CN","quantity":500,"target_margin_pct":25,"include_reviews":false}'
```

### Example Input JSON

```json
{
  "asin": "B0F3PQHWTZ",
  "amazon_domain": "amazon.com",
  "origin_country": "CN",
  "quantity": 500,
  "target_margin_pct": 25,
  "include_reviews": false
}
```

## Error & Retry Semantics

- `400 VALIDATION_ERROR`: malformed payload — fix input before retrying (`$0` charged).
- `402 PAYMENT_REQUIRED`: either top up credits or settle via x402 Base USDC.
- `409 DUPLICATE_IDEMPOTENCY_KEY`: key already billed — use a fresh `Idempotency-Key` for a new calculation.
- `503 UPSTREAM_UNAVAILABLE`: upstream source unavailable — safe to retry with backoff (`$0` charged).
