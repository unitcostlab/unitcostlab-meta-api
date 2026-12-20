---
name: unitcostlab-us-address-business-fraud-shield
description: "US Merchant Physical Address & Shell-Company Fraud Shield — Use before onboarding a US merchant to detect virtual mailboxes (CMRA), vacant addresses, young domains and shell-company risk. Requires business_name, domain, and single-line US address (or primary_line/city/state/zip_code). Fuses Lob USPS CMRA, SimilarWeb, Maps, GLEIF LEI, RDAP age and OFAC screening into a 0-100 fraud score. $0.40/call ($0 on errors). Not for non-US postal addresses, consumer credit bureau scores, or personal identity KYC."
homepage: https://api.unitcostlab.com/recipes/us-address-business-fraud-shield
metadata:
  author: UnitCostLab
  version: "2.0.0"
  category: b2b-revops
  pricing_usd: "0.40"
  mcp_url: https://api.unitcostlab.com/mcp/recipes/us-address-business-fraud-shield
  openapi_url: https://api.unitcostlab.com/openapi/recipes/us-address-business-fraud-shield.json
---

# US Merchant Physical Address & Shell-Company Fraud Shield

Use before onboarding a US merchant to detect virtual mailboxes (CMRA), vacant addresses, young domains and shell-company risk. Requires business_name, domain, and single-line US address (or primary_line/city/state/zip_code). Fuses Lob USPS CMRA, SimilarWeb, Maps, GLEIF LEI, RDAP age and OFAC screening into a 0-100 fraud score. $0.40/call ($0 on errors). Not for non-US postal addresses, consumer credit bureau scores, or personal identity KYC.

- **Audience**: Payments risk teams, fintech KYB underwriters, and B2B trade-credit analysts
- **Domain**: KYB Onboarding & Merchant Fraud Prevention
- **Pricing**: 40 credits (`$0.40` per successful HTTP 200 delivery; strictly `$0` on 400/401/402/409/429/503)
- **Latency Target**: 4–14s live Lob × SimilarWeb × Google Maps × GLEIF × RDAP × OFAC
- **Live Tool Page**: https://api.unitcostlab.com/recipes/us-address-business-fraud-shield
- **OpenAPI 3.1**: https://api.unitcostlab.com/openapi/recipes/us-address-business-fraud-shield.json

## Option 1 — Remote MCP (Streamable HTTP)

Connect any MCP client (Claude, ChatGPT, Cursor, VS Code, Cline, Windsurf) directly to the dedicated single-tool server:

```json
{
  "mcpServers": {
    "unitcostlab-us-address-business-fraud-shield": {
      "url": "https://api.unitcostlab.com/mcp/recipes/us-address-business-fraud-shield",
      "headers": {
        "X-UnitCostLab-Source": "skills",
        "Authorization": "Bearer ${UNITCOSTLAB_API_KEY}"
      }
    }
  }
}
```

- MCP Tool Name: `shield_us_business_address_fraud`
- Annotations: `readOnlyHint: true`, `destructiveHint: false`, `idempotentHint: true`
- OAuth 2.1 Discovery: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/recipes/us-address-business-fraud-shield`

## Option 2 — REST API (Prepaid Key or x402 Base Mainnet USDC)

- **Prepaid API key**: obtain `ama_live_...` at https://api.unitcostlab.com/pricing
- **Autonomous x402 payment**: send unpaid `POST` to receive HTTP `402 Payment Required` with Base Mainnet USDC (`eip155:8453`) exact price and Bazaar discovery metadata, then retry with signed `PAYMENT-SIGNATURE`.

```bash
curl -sS -X POST "https://api.unitcostlab.com/v1/recipes/us-address-business-fraud-shield" \
  -H "Content-Type: application/json" \
  -H "X-UnitCostLab-Source: skills" \
  -H "Authorization: Bearer ${UNITCOSTLAB_API_KEY}" \
  -H "Idempotency-Key: $(uuidgen)" \
  -d '{"business_name":"Cloudflare Inc","primary_line":"101 Townsend St","city":"San Francisco","state":"CA","zip_code":"94107","domain":"cloudflare.com"}'
```

### Example Input JSON

```json
{
  "business_name": "Cloudflare Inc",
  "primary_line": "101 Townsend St",
  "city": "San Francisco",
  "state": "CA",
  "zip_code": "94107",
  "domain": "cloudflare.com"
}
```

## Error & Retry Semantics

- `400 VALIDATION_ERROR`: malformed payload — fix input before retrying (`$0` charged).
- `402 PAYMENT_REQUIRED`: either top up credits or settle via x402 Base USDC.
- `409 DUPLICATE_IDEMPOTENCY_KEY`: key already billed — use a fresh `Idempotency-Key` for a new calculation.
- `503 UPSTREAM_UNAVAILABLE`: upstream source unavailable — safe to retry with backoff (`$0` charged).
