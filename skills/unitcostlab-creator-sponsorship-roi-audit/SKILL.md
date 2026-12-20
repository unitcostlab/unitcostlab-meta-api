---
name: unitcostlab-creator-sponsorship-roi-audit
description: "Creator Sponsorship Fraud, Cross-Platform Reach & Fair-CPM Audit — Use when vetting a TikTok creator before a paid brand sponsorship or affiliate deal for real views, engagement fraud and fair CPM. Requires creator handle (optional quoted_fee_usd, country, benchmark_cpm_usd). Fuses TikTok profile stats, video view dispersion, cross-platform reach and TikTok Shop sales into a fair-rate band and fraud flags. $0.40/call ($0 on errors). Not for paid ad libraries or B2B company due diligence."
homepage: https://api.unitcostlab.com/recipes/creator-sponsorship-roi-audit
metadata:
  author: UnitCostLab
  version: "2.0.0"
  category: seo-geo-creator
  pricing_usd: "0.40"
  mcp_url: https://api.unitcostlab.com/mcp/recipes/creator-sponsorship-roi-audit
  openapi_url: https://api.unitcostlab.com/openapi/recipes/creator-sponsorship-roi-audit.json
---

# Creator Sponsorship Fraud, Cross-Platform Reach & Fair-CPM Audit

Use when vetting a TikTok creator before a paid brand sponsorship or affiliate deal for real views, engagement fraud and fair CPM. Requires creator handle (optional quoted_fee_usd, country, benchmark_cpm_usd). Fuses TikTok profile stats, video view dispersion, cross-platform reach and TikTok Shop sales into a fair-rate band and fraud flags. $0.40/call ($0 on errors). Not for paid ad libraries or B2B company due diligence.

- **Audience**: DTC brand marketers, talent agencies, TikTok Shop operators, and sponsorship-buying agents
- **Domain**: Influencer Marketing & Creator Commerce Diligence
- **Pricing**: 40 credits (`$0.40` per successful HTTP 200 delivery; strictly `$0` on 400/401/402/409/429/503)
- **Latency Target**: 4–12s live multi-source
- **Live Tool Page**: https://api.unitcostlab.com/recipes/creator-sponsorship-roi-audit
- **OpenAPI 3.1**: https://api.unitcostlab.com/openapi/recipes/creator-sponsorship-roi-audit.json

## Option 1 — Remote MCP (Streamable HTTP)

Connect any MCP client (Claude, ChatGPT, Cursor, VS Code, Cline, Windsurf) directly to the dedicated single-tool server:

```json
{
  "mcpServers": {
    "unitcostlab-creator-sponsorship-roi-audit": {
      "url": "https://api.unitcostlab.com/mcp/recipes/creator-sponsorship-roi-audit",
      "headers": {
        "X-UnitCostLab-Source": "skills",
        "Authorization": "Bearer ${UNITCOSTLAB_API_KEY}"
      }
    }
  }
}
```

- MCP Tool Name: `audit_creator_sponsorship_roi`
- Annotations: `readOnlyHint: true`, `destructiveHint: false`, `idempotentHint: true`
- OAuth 2.1 Discovery: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/recipes/creator-sponsorship-roi-audit`

## Option 2 — REST API (Prepaid Key or x402 Base Mainnet USDC)

- **Prepaid API key**: obtain `ama_live_...` at https://api.unitcostlab.com/pricing
- **Autonomous x402 payment**: send unpaid `POST` to receive HTTP `402 Payment Required` with Base Mainnet USDC (`eip155:8453`) exact price and Bazaar discovery metadata, then retry with signed `PAYMENT-SIGNATURE`.

```bash
curl -sS -X POST "https://api.unitcostlab.com/v1/recipes/creator-sponsorship-roi-audit" \
  -H "Content-Type: application/json" \
  -H "X-UnitCostLab-Source: skills" \
  -H "Authorization: Bearer ${UNITCOSTLAB_API_KEY}" \
  -H "Idempotency-Key: $(uuidgen)" \
  -d '{"handle":"mkbhd","quoted_fee_usd":8500,"country":"US","benchmark_cpm_usd":22}'
```

### Example Input JSON

```json
{
  "handle": "mkbhd",
  "quoted_fee_usd": 8500,
  "country": "US",
  "benchmark_cpm_usd": 22
}
```

## Error & Retry Semantics

- `400 VALIDATION_ERROR`: malformed payload — fix input before retrying (`$0` charged).
- `402 PAYMENT_REQUIRED`: either top up credits or settle via x402 Base USDC.
- `409 DUPLICATE_IDEMPOTENCY_KEY`: key already billed — use a fresh `Idempotency-Key` for a new calculation.
- `503 UPSTREAM_UNAVAILABLE`: upstream source unavailable — safe to retry with backoff (`$0` charged).
