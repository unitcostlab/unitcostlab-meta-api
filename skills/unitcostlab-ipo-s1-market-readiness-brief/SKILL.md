---
name: unitcostlab-ipo-s1-market-readiness-brief
description: "Pre-IPO S-1 Narrative vs Live Customer, Traffic & Morale Reality — Use before investing in an upcoming IPO or pre-IPO shares to verify IPO calendar and S-1 status vs live demand. Requires company_name and domain (optional ticker, sec_cik, g2_url, app_store_id). Fuses StockAnalysis IPO pricing, SEC S-1 dates, SimilarWeb visits, G2/App Store and Indeed into a readiness verdict. $0.85/call ($0 on errors). Not for post-IPO earnings models, prospectus drafting, or investment advice."
homepage: https://api.unitcostlab.com/recipes/ipo-s1-market-readiness-brief
metadata:
  author: UnitCostLab
  version: "2.0.0"
  category: equities-defi
  pricing_usd: "0.85"
  mcp_url: https://api.unitcostlab.com/mcp/recipes/ipo-s1-market-readiness-brief
  openapi_url: https://api.unitcostlab.com/openapi/recipes/ipo-s1-market-readiness-brief.json
---

# Pre-IPO S-1 Narrative vs Live Customer, Traffic & Morale Reality

Use before investing in an upcoming IPO or pre-IPO shares to verify IPO calendar and S-1 status vs live demand. Requires company_name and domain (optional ticker, sec_cik, g2_url, app_store_id). Fuses StockAnalysis IPO pricing, SEC S-1 dates, SimilarWeb visits, G2/App Store and Indeed into a readiness verdict. $0.85/call ($0 on errors). Not for post-IPO earnings models, prospectus drafting, or investment advice.

- **Audience**: IPO syndicate investors, crossover funds, equity research analysts, and late-stage employees
- **Domain**: Capital Markets & Pre-IPO Diligence
- **Pricing**: 85 credits (`$0.85` per successful HTTP 200 delivery; strictly `$0` on 400/401/402/409/429/503)
- **Latency Target**: 5–14s live multi-source
- **Live Tool Page**: https://api.unitcostlab.com/recipes/ipo-s1-market-readiness-brief
- **OpenAPI 3.1**: https://api.unitcostlab.com/openapi/recipes/ipo-s1-market-readiness-brief.json

## Option 1 — Remote MCP (Streamable HTTP)

Connect any MCP client (Claude, ChatGPT, Cursor, VS Code, Cline, Windsurf) directly to the dedicated single-tool server:

```json
{
  "mcpServers": {
    "unitcostlab-ipo-s1-market-readiness-brief": {
      "url": "https://api.unitcostlab.com/mcp/recipes/ipo-s1-market-readiness-brief",
      "headers": {
        "X-UnitCostLab-Source": "skills",
        "Authorization": "Bearer ${UNITCOSTLAB_API_KEY}"
      }
    }
  }
}
```

- MCP Tool Name: `audit_ipo_s1_market_readiness`
- Annotations: `readOnlyHint: true`, `destructiveHint: false`, `idempotentHint: true`
- OAuth 2.1 Discovery: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/recipes/ipo-s1-market-readiness-brief`

## Option 2 — REST API (Prepaid Key or x402 Base Mainnet USDC)

- **Prepaid API key**: obtain `ama_live_...` at https://api.unitcostlab.com/pricing
- **Autonomous x402 payment**: send unpaid `POST` to receive HTTP `402 Payment Required` with Base Mainnet USDC (`eip155:8453`) exact price and Bazaar discovery metadata, then retry with signed `PAYMENT-SIGNATURE`.

```bash
curl -sS -X POST "https://api.unitcostlab.com/v1/recipes/ipo-s1-market-readiness-brief" \
  -H "Content-Type: application/json" \
  -H "X-UnitCostLab-Source: skills" \
  -H "Authorization: Bearer ${UNITCOSTLAB_API_KEY}" \
  -H "Idempotency-Key: $(uuidgen)" \
  -d '{"company_name":"Klarna","domain":"klarna.com","ticker":"KLAR"}'
```

### Example Input JSON

```json
{
  "company_name": "Klarna",
  "domain": "klarna.com",
  "ticker": "KLAR"
}
```

## Error & Retry Semantics

- `400 VALIDATION_ERROR`: malformed payload — fix input before retrying (`$0` charged).
- `402 PAYMENT_REQUIRED`: either top up credits or settle via x402 Base USDC.
- `409 DUPLICATE_IDEMPOTENCY_KEY`: key already billed — use a fresh `Idempotency-Key` for a new calculation.
- `503 UPSTREAM_UNAVAILABLE`: upstream source unavailable — safe to retry with backoff (`$0` charged).
