---
name: unitcostlab-crypto-narrative-mindshare-vs-tvl
description: "Crypto Narrative Mindshare vs On-Chain TVL/Fees Bubble Detector — Use when testing whether a crypto token surge is backed by real on-chain TVL and fees or driven by an unsustainable X narrative bubble. Requires protocol slug and x_handle (optional DeFi category). Fuses X mindshare, X sentiment, DefiLlama category & live TVL/fees, and Surf valuation into a 0-100 bubble risk score. $0.50/call ($0 on errors). Not for token unlock cliff schedules, wallet tracing, or smart-contract security audits."
homepage: https://api.unitcostlab.com/recipes/crypto-narrative-mindshare-vs-tvl
metadata:
  author: UnitCostLab
  version: "2.0.0"
  category: equities-defi
  pricing_usd: "0.50"
  mcp_url: https://api.unitcostlab.com/mcp/recipes/crypto-narrative-mindshare-vs-tvl
  openapi_url: https://api.unitcostlab.com/openapi/recipes/crypto-narrative-mindshare-vs-tvl.json
---

# Crypto Narrative Mindshare vs On-Chain TVL/Fees Bubble Detector

Use when testing whether a crypto token surge is backed by real on-chain TVL and fees or driven by an unsustainable X narrative bubble. Requires protocol slug and x_handle (optional DeFi category). Fuses X mindshare, X sentiment, DefiLlama category & live TVL/fees, and Surf valuation into a 0-100 bubble risk score. $0.50/call ($0 on errors). Not for token unlock cliff schedules, wallet tracing, or smart-contract security audits.

- **Audience**: Crypto hedge funds, token analysts, and digital-asset risk desks
- **Domain**: Crypto Market Structure & Sentiment Divergence
- **Pricing**: 50 credits (`$0.50` per successful HTTP 200 delivery; strictly `$0` on 400/401/402/409/429/503)
- **Latency Target**: 3–12s live X Mindshare/Sentiment × DefiLlama × Surf
- **Live Tool Page**: https://api.unitcostlab.com/recipes/crypto-narrative-mindshare-vs-tvl
- **OpenAPI 3.1**: https://api.unitcostlab.com/openapi/recipes/crypto-narrative-mindshare-vs-tvl.json

## Option 1 — Remote MCP (Streamable HTTP)

Connect any MCP client (Claude, ChatGPT, Cursor, VS Code, Cline, Windsurf) directly to the dedicated single-tool server:

```json
{
  "mcpServers": {
    "unitcostlab-crypto-narrative-mindshare-vs-tvl": {
      "url": "https://api.unitcostlab.com/mcp/recipes/crypto-narrative-mindshare-vs-tvl",
      "headers": {
        "X-UnitCostLab-Source": "skills",
        "Authorization": "Bearer ${UNITCOSTLAB_API_KEY}"
      }
    }
  }
}
```

- MCP Tool Name: `detect_crypto_mindshare_tvl_bubble`
- Annotations: `readOnlyHint: true`, `destructiveHint: false`, `idempotentHint: true`
- OAuth 2.1 Discovery: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/recipes/crypto-narrative-mindshare-vs-tvl`

## Option 2 — REST API (Prepaid Key or x402 Base Mainnet USDC)

- **Prepaid API key**: obtain `ama_live_...` at https://api.unitcostlab.com/pricing
- **Autonomous x402 payment**: send unpaid `POST` to receive HTTP `402 Payment Required` with Base Mainnet USDC (`eip155:8453`) exact price and Bazaar discovery metadata, then retry with signed `PAYMENT-SIGNATURE`.

```bash
curl -sS -X POST "https://api.unitcostlab.com/v1/recipes/crypto-narrative-mindshare-vs-tvl" \
  -H "Content-Type: application/json" \
  -H "X-UnitCostLab-Source: skills" \
  -H "Authorization: Bearer ${UNITCOSTLAB_API_KEY}" \
  -H "Idempotency-Key: $(uuidgen)" \
  -d '{"protocol":"aave","x_handle":"aave","category":"Lending"}'
```

### Example Input JSON

```json
{
  "protocol": "aave",
  "x_handle": "aave",
  "category": "Lending"
}
```

## Error & Retry Semantics

- `400 VALIDATION_ERROR`: malformed payload — fix input before retrying (`$0` charged).
- `402 PAYMENT_REQUIRED`: either top up credits or settle via x402 Base USDC.
- `409 DUPLICATE_IDEMPOTENCY_KEY`: key already billed — use a fresh `Idempotency-Key` for a new calculation.
- `503 UPSTREAM_UNAVAILABLE`: upstream source unavailable — safe to retry with backoff (`$0` charged).
