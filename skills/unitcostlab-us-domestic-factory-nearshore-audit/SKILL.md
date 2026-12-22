---
name: unitcostlab-us-domestic-factory-nearshore-audit
description: "US Domestic Manufacturer & Nearshoring Anti-Reseller Verification Pack — Use when vetting a claimed Made-in-USA factory or US nearshoring supplier to separate real domestic plants from virtual mailboxes and import resellers. Requires company_name, product_or_capability, and single-line us_address. Returns Thomasnet match, USPS CMRA/vacancy check, 12m US import bills, USASpending federal awards, GLEIF LEI, and reseller veto. $0.85/call ($0 on errors). OSINT factory truth audit; pass imports_are_raw_materials=true when imports are raw inputs."
homepage: https://api.unitcostlab.com/recipes/us-domestic-factory-nearshore-audit
metadata:
  author: UnitCostLab
  version: "2.0.0"
  category: ecommerce-sourcing
  pricing_usd: "0.85"
  mcp_url: https://api.unitcostlab.com/mcp/recipes/us-domestic-factory-nearshore-audit
  openapi_url: https://api.unitcostlab.com/openapi/recipes/us-domestic-factory-nearshore-audit.json
---

# US Domestic Manufacturer & Nearshoring Anti-Reseller Verification Pack

Use when vetting a claimed Made-in-USA factory or US nearshoring supplier to separate real domestic plants from virtual mailboxes and import resellers. Requires company_name, product_or_capability, and single-line us_address. Returns Thomasnet match, USPS CMRA/vacancy check, 12m US import bills, USASpending federal awards, GLEIF LEI, and reseller veto. $0.85/call ($0 on errors). OSINT factory truth audit; pass imports_are_raw_materials=true when imports are raw inputs.

- **Audience**: US industrial buyers, defense/federal contractors, and supply-chain teams verifying Made-in-USA manufacturers against hidden import resellers
- **Domain**: US Reshoring, Industrial Sourcing & Buy-American Verification
- **Pricing**: 85 credits (`$0.85` per successful HTTP 200 delivery; strictly `$0` on 400/401/402/409/429/503)
- **Latency Target**: 5–18s live Thomasnet × USPS CASS/CMRA × US customs imports × USASpending × GLEIF
- **Live Tool Page**: https://api.unitcostlab.com/recipes/us-domestic-factory-nearshore-audit
- **OpenAPI 3.1**: https://api.unitcostlab.com/openapi/recipes/us-domestic-factory-nearshore-audit.json

## Option 1 — Remote MCP (Streamable HTTP)

Connect any MCP client (Claude, ChatGPT, Cursor, VS Code, Cline, Windsurf) directly to the dedicated single-tool server:

```json
{
  "mcpServers": {
    "unitcostlab-us-domestic-factory-nearshore-audit": {
      "url": "https://api.unitcostlab.com/mcp/recipes/us-domestic-factory-nearshore-audit",
      "headers": {
        "X-UnitCostLab-Source": "skills",
        "Authorization": "Bearer ${UNITCOSTLAB_API_KEY}"
      }
    }
  }
}
```

- MCP Tool Name: `audit_us_domestic_factory_nearshore`
- Annotations: `readOnlyHint: true`, `destructiveHint: false`, `idempotentHint: true`
- OAuth 2.1 Discovery: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/recipes/us-domestic-factory-nearshore-audit`

## Option 2 — REST API (Prepaid Key or x402 Base Mainnet USDC)

- **Prepaid API key**: obtain `ama_live_...` at https://api.unitcostlab.com/pricing
- **Autonomous x402 payment**: send unpaid `POST` to receive HTTP `402 Payment Required` with Base Mainnet USDC (`eip155:8453`) exact price and Bazaar discovery metadata, then retry with signed `PAYMENT-SIGNATURE`.

```bash
curl -sS -X POST "https://api.unitcostlab.com/v1/recipes/us-domestic-factory-nearshore-audit" \
  -H "Content-Type: application/json" \
  -H "X-UnitCostLab-Source: skills" \
  -H "Authorization: Bearer ${UNITCOSTLAB_API_KEY}" \
  -H "Idempotency-Key: $(uuidgen)" \
  -d '{"company_name":"Proto Labs","product_or_capability":"CNC machining","us_address":"5540 Pioneer Creek Dr, Maple Plain, MN 55359","website_domain":"protolabs.com"}'
```

### Example Input JSON

```json
{
  "company_name": "Proto Labs",
  "product_or_capability": "CNC machining",
  "us_address": "5540 Pioneer Creek Dr, Maple Plain, MN 55359",
  "website_domain": "protolabs.com"
}
```

## Error & Retry Semantics

- `400 VALIDATION_ERROR`: malformed payload — fix input before retrying (`$0` charged).
- `402 PAYMENT_REQUIRED`: either top up credits or settle via x402 Base USDC.
- `409 DUPLICATE_IDEMPOTENCY_KEY`: key already billed — use a fresh `Idempotency-Key` for a new calculation.
- `503 UPSTREAM_UNAVAILABLE`: upstream source unavailable — safe to retry with backoff (`$0` charged).
