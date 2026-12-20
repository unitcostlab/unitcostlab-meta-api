---
name: unitcostlab-tutorial-faq-gap-falsifier
description: "Challenge tutorial, FAQ and spare part gaps — Use before paying to write a new tutorial, FAQ, or spare-part guide to test whether existing help-center docs under aliases already cover it (reuse, repair, translate, or commission). Supply request topic, target language, and first_pass/second_pass doc candidates or help-center HTML. Returns reuse/repair/translate/commission verdict and verified coverage gaps to save content spend. $0.05/call ($0 on errors). Web discovery finds leads only; does not auto-publish docs."
homepage: https://api.unitcostlab.com/tools/tutorial-faq-gap-falsifier
metadata:
  author: UnitCostLab
  version: "1.6.1"
  category: ecommerce-intel
  pricing_usd: "0.05"
  mcp_url: https://api.unitcostlab.com/mcp/tutorial-faq-gap-falsifier
  openapi_url: https://api.unitcostlab.com/openapi/tutorial-faq-gap-falsifier.json
---

# Challenge tutorial, FAQ and spare part gaps

Use before paying to write a new tutorial, FAQ, or spare-part guide to test whether existing help-center docs under aliases already cover it (reuse, repair, translate, or commission). Supply request topic, target language, and first_pass/second_pass doc candidates or help-center HTML. Returns reuse/repair/translate/commission verdict and verified coverage gaps to save content spend. $0.05/call ($0 on errors). Web discovery finds leads only; does not auto-publish docs.

- **Audience**: Support editors and product teams
- **Domain**: Content and catalog research
- **Pricing**: 5 credits (`$0.05` per successful HTTP 200 delivery; strictly `$0` on 400/401/402/409/429/503)
- **Latency Target**: <2s snapshot
- **Live Tool Page**: https://api.unitcostlab.com/tools/tutorial-faq-gap-falsifier
- **OpenAPI 3.1**: https://api.unitcostlab.com/openapi/tutorial-faq-gap-falsifier.json

## Option 1 — Remote MCP (Streamable HTTP)

Connect any MCP client (Claude, ChatGPT, Cursor, VS Code, Cline, Windsurf) directly to the dedicated single-tool server:

```json
{
  "mcpServers": {
    "unitcostlab-tutorial-faq-gap-falsifier": {
      "url": "https://api.unitcostlab.com/mcp/tutorial-faq-gap-falsifier",
      "headers": {
        "Authorization": "Bearer ${UNITCOSTLAB_API_KEY}"
      }
    }
  }
}
```

- MCP Tool Name: `tutorial_faq_gap_falsifier`
- Annotations: `readOnlyHint: true`, `destructiveHint: false`, `idempotentHint: true`
- OAuth 2.1 Discovery: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/tutorial-faq-gap-falsifier`

## Option 2 — REST API (Prepaid Key or x402 Base Mainnet USDC)

- **Prepaid API key**: obtain `ama_live_...` at https://api.unitcostlab.com/pricing
- **Autonomous x402 payment**: send unpaid `POST` to receive HTTP `402 Payment Required` with Base Mainnet USDC (`eip155:8453`) exact price and Bazaar discovery metadata, then retry with signed `PAYMENT-SIGNATURE`.

```bash
curl -sS -X POST "https://api.unitcostlab.com/v1/tutorial-faq-gap-falsifier" \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer ${UNITCOSTLAB_API_KEY}" \
  -H "Idempotency-Key: run-001" \
  -d '{"request":"install offline","aliases":["air gap setup"],"language":"en","version":"v3","author_ids":["a","b","a"],"first_pass":[],"second_pass":[{"id":"t1","title":"Air gap setup","language":"en","version":"v3","covers_request":true}]}'
```

### Example Input JSON

```json
{
  "request": "install offline",
  "aliases": [
    "air gap setup"
  ],
  "language": "en",
  "version": "v3",
  "author_ids": [
    "a",
    "b",
    "a"
  ],
  "first_pass": [],
  "second_pass": [
    {
      "id": "t1",
      "title": "Air gap setup",
      "language": "en",
      "version": "v3",
      "covers_request": true
    }
  ]
}
```

## Error & Retry Semantics

- `400 VALIDATION_ERROR`: malformed payload — fix input before retrying (`$0` charged).
- `402 PAYMENT_REQUIRED`: either top up credits or settle via x402 Base USDC.
- `409 DUPLICATE_IDEMPOTENCY_KEY`: key already billed — use a fresh `Idempotency-Key` for a new calculation.
- `503 UPSTREAM_UNAVAILABLE`: upstream source unavailable — safe to retry with backoff (`$0` charged).
