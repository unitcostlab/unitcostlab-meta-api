---
name: unitcostlab-food-allergen-recall-qa
description: "Food listing allergens and recall lot QA — Use before shipping or listing packaged foods to catch missing allergen declarations (milk, soy, sesame, nuts), generate GTIN/lot queries, and reconcile openFDA food recalls. Supply listing/label text, allergens, or barcode/lot plus optional up to 5 openFDA pages. Returns missing allergen flags and separates matched recalled lots from uncertain warehouse stock. $0.05/call ($0 on errors). Reconciles supplied label/openFDA records; not FDA clearance or lab testing."
homepage: https://api.unitcostlab.com/tools/food-allergen-recall-qa
metadata:
  author: UnitCostLab
  version: "1.6.1"
  category: compliance-legal
  pricing_usd: "0.05"
  mcp_url: https://api.unitcostlab.com/mcp/food-allergen-recall-qa
  openapi_url: https://api.unitcostlab.com/openapi/food-allergen-recall-qa.json
---

# Food listing allergens and recall lot QA

Use before shipping or listing packaged foods to catch missing allergen declarations (milk, soy, sesame, nuts), generate GTIN/lot queries, and reconcile openFDA food recalls. Supply listing/label text, allergens, or barcode/lot plus optional up to 5 openFDA pages. Returns missing allergen flags and separates matched recalled lots from uncertain warehouse stock. $0.05/call ($0 on errors). Reconciles supplied label/openFDA records; not FDA clearance or lab testing.

- **Audience**: Grocery catalog and store QA teams
- **Domain**: Food catalog quality
- **Pricing**: 5 credits (`$0.05` per successful HTTP 200 delivery; strictly `$0` on 400/401/402/409/429/503)
- **Latency Target**: <2s snapshot
- **Live Tool Page**: https://api.unitcostlab.com/tools/food-allergen-recall-qa
- **OpenAPI 3.1**: https://api.unitcostlab.com/openapi/food-allergen-recall-qa.json

## Option 1 — Remote MCP (Streamable HTTP)

Connect any MCP client (Claude, ChatGPT, Cursor, VS Code, Cline, Windsurf) directly to the dedicated single-tool server:

```json
{
  "mcpServers": {
    "unitcostlab-food-allergen-recall-qa": {
      "url": "https://api.unitcostlab.com/mcp/food-allergen-recall-qa",
      "headers": {
        "Authorization": "Bearer ${UNITCOSTLAB_API_KEY}"
      }
    }
  }
}
```

- MCP Tool Name: `food_allergen_recall_qa`
- Annotations: `readOnlyHint: true`, `destructiveHint: false`, `idempotentHint: true`
- OAuth 2.1 Discovery: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/food-allergen-recall-qa`

## Option 2 — REST API (Prepaid Key or x402 Base Mainnet USDC)

- **Prepaid API key**: obtain `ama_live_...` at https://api.unitcostlab.com/pricing
- **Autonomous x402 payment**: send unpaid `POST` to receive HTTP `402 Payment Required` with Base Mainnet USDC (`eip155:8453`) exact price and Bazaar discovery metadata, then retry with signed `PAYMENT-SIGNATURE`.

```bash
curl -sS -X POST "https://api.unitcostlab.com/v1/food-allergen-recall-qa" \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer ${UNITCOSTLAB_API_KEY}" \
  -H "Idempotency-Key: run-001" \
  -d '{"barcode":"3017620422003","lot":"L-12","label_revision":"2026-11","allergens":["en:milk","en:soybeans","en:nuts"],"listing":"Contains hazelnuts and soy","openfda":[{"recall_number":"EXAMPLE-1","barcodes":["3017620422003"],"lots":["L-12"],"status":"Ongoing"}]}'
```

### Example Input JSON

```json
{
  "barcode": "3017620422003",
  "lot": "L-12",
  "label_revision": "2026-11",
  "allergens": [
    "en:milk",
    "en:soybeans",
    "en:nuts"
  ],
  "listing": "Contains hazelnuts and soy",
  "openfda": [
    {
      "recall_number": "EXAMPLE-1",
      "barcodes": [
        "3017620422003"
      ],
      "lots": [
        "L-12"
      ],
      "status": "Ongoing"
    }
  ]
}
```

## Error & Retry Semantics

- `400 VALIDATION_ERROR`: malformed payload — fix input before retrying (`$0` charged).
- `402 PAYMENT_REQUIRED`: either top up credits or settle via x402 Base USDC.
- `409 DUPLICATE_IDEMPOTENCY_KEY`: key already billed — use a fresh `Idempotency-Key` for a new calculation.
- `503 UPSTREAM_UNAVAILABLE`: upstream source unavailable — safe to retry with backoff (`$0` charged).
