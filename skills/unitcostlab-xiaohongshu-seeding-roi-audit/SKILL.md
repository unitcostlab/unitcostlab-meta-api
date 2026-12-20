---
name: unitcostlab-xiaohongshu-seeding-roi-audit
description: "Xiaohongshu Seeding Authenticity & Taobao Price-Band Audit — Use when auditing China Xiaohongshu seeding authenticity, store buyer reviews and Taobao/Tmall price-band leakage for a consumer product. Requires Chinese keyword (optional 24-char Xiaohongshu product_id, tmall_only). Fuses Xiaohongshu notes, store SKU details, buyer reviews and Taobao prices into seeding ratio, review risk and ROI verdict. $0.45/call ($0 on errors). Not for US TikTok Shop arbitrage or Amazon FBA landed-cost modeling."
homepage: https://api.unitcostlab.com/recipes/xiaohongshu-seeding-roi-audit
metadata:
  author: UnitCostLab
  version: "2.0.0"
  category: ecommerce-intel
  pricing_usd: "0.45"
  mcp_url: https://api.unitcostlab.com/mcp/recipes/xiaohongshu-seeding-roi-audit
  openapi_url: https://api.unitcostlab.com/openapi/recipes/xiaohongshu-seeding-roi-audit.json
---

# Xiaohongshu Seeding Authenticity & Taobao Price-Band Audit

Use when auditing China Xiaohongshu seeding authenticity, store buyer reviews and Taobao/Tmall price-band leakage for a consumer product. Requires Chinese keyword (optional 24-char Xiaohongshu product_id, tmall_only). Fuses Xiaohongshu notes, store SKU details, buyer reviews and Taobao prices into seeding ratio, review risk and ROI verdict. $0.45/call ($0 on errors). Not for US TikTok Shop arbitrage or Amazon FBA landed-cost modeling.

- **Audience**: China consumer brands, Xiaohongshu growth agencies, and retail investors
- **Domain**: China Consumer & Social Commerce Intel
- **Pricing**: 45 credits (`$0.45` per successful HTTP 200 delivery; strictly `$0` on 400/401/402/409/429/503)
- **Latency Target**: 8–22s live Xiaohongshu × Taobao audit
- **Live Tool Page**: https://api.unitcostlab.com/recipes/xiaohongshu-seeding-roi-audit
- **OpenAPI 3.1**: https://api.unitcostlab.com/openapi/recipes/xiaohongshu-seeding-roi-audit.json

## Option 1 — Remote MCP (Streamable HTTP)

Connect any MCP client (Claude, ChatGPT, Cursor, VS Code, Cline, Windsurf) directly to the dedicated single-tool server:

```json
{
  "mcpServers": {
    "unitcostlab-xiaohongshu-seeding-roi-audit": {
      "url": "https://api.unitcostlab.com/mcp/recipes/xiaohongshu-seeding-roi-audit",
      "headers": {
        "Authorization": "Bearer ${UNITCOSTLAB_API_KEY}"
      }
    }
  }
}
```

- MCP Tool Name: `audit_xiaohongshu_seeding_roi`
- Annotations: `readOnlyHint: true`, `destructiveHint: false`, `idempotentHint: true`
- OAuth 2.1 Discovery: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/recipes/xiaohongshu-seeding-roi-audit`

## Option 2 — REST API (Prepaid Key or x402 Base Mainnet USDC)

- **Prepaid API key**: obtain `ama_live_...` at https://api.unitcostlab.com/pricing
- **Autonomous x402 payment**: send unpaid `POST` to receive HTTP `402 Payment Required` with Base Mainnet USDC (`eip155:8453`) exact price and Bazaar discovery metadata, then retry with signed `PAYMENT-SIGNATURE`.

```bash
curl -sS -X POST "https://api.unitcostlab.com/v1/recipes/xiaohongshu-seeding-roi-audit" \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer ${UNITCOSTLAB_API_KEY}" \
  -H "Idempotency-Key: $(uuidgen)" \
  -d '{"keyword":"物理防晒霜","tmall_only":false}'
```

### Example Input JSON

```json
{
  "keyword": "物理防晒霜",
  "tmall_only": false
}
```

## Error & Retry Semantics

- `400 VALIDATION_ERROR`: malformed payload — fix input before retrying (`$0` charged).
- `402 PAYMENT_REQUIRED`: either top up credits or settle via x402 Base USDC.
- `409 DUPLICATE_IDEMPOTENCY_KEY`: key already billed — use a fresh `Idempotency-Key` for a new calculation.
- `503 UPSTREAM_UNAVAILABLE`: upstream source unavailable — safe to retry with backoff (`$0` charged).
