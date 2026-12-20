---
name: unitcostlab-vc-fund-dry-powder-thesis-radar
description: "VC Fund Dry Powder, Recent Deals & Thesis Fit Radar — Use before pitching VCs to identify funds with freshly closed dry powder, verify lead-deal pace and check sector thesis alignment. Requires investor_name (optional stage, industry, country, closed_since). Returns fresh fund closes, SEC Form D filings, lead-deal pace, sector thesis fit and pitch-readiness verdict. $0.75/call ($0 on errors). Not for evaluating an individual startup target or auditing public-market hedge fund 13F/13D filings."
homepage: https://api.unitcostlab.com/recipes/vc-fund-dry-powder-thesis-radar
metadata:
  author: UnitCostLab
  version: "2.0.0"
  category: b2b-revops
  pricing_usd: "0.75"
  mcp_url: https://api.unitcostlab.com/mcp/recipes/vc-fund-dry-powder-thesis-radar
  openapi_url: https://api.unitcostlab.com/openapi/recipes/vc-fund-dry-powder-thesis-radar.json
---

# VC Fund Dry Powder, Recent Deals & Thesis Fit Radar

Use before pitching VCs to identify funds with freshly closed dry powder, verify lead-deal pace and check sector thesis alignment. Requires investor_name (optional stage, industry, country, closed_since). Returns fresh fund closes, SEC Form D filings, lead-deal pace, sector thesis fit and pitch-readiness verdict. $0.75/call ($0 on errors). Not for evaluating an individual startup target or auditing public-market hedge fund 13F/13D filings.

- **Audience**: Startup founders raising Seed–Series B, IR advisors, and placement agents
- **Domain**: Fundraising Intelligence & VC Investor Targeting
- **Pricing**: 75 credits (`$0.75` per successful HTTP 200 delivery; strictly `$0` on 400/401/402/409/429/503)
- **Latency Target**: 5–16s live VC Funds × Fundable × Surf × YC × SEC Form D
- **Live Tool Page**: https://api.unitcostlab.com/recipes/vc-fund-dry-powder-thesis-radar
- **OpenAPI 3.1**: https://api.unitcostlab.com/openapi/recipes/vc-fund-dry-powder-thesis-radar.json

## Option 1 — Remote MCP (Streamable HTTP)

Connect any MCP client (Claude, ChatGPT, Cursor, VS Code, Cline, Windsurf) directly to the dedicated single-tool server:

```json
{
  "mcpServers": {
    "unitcostlab-vc-fund-dry-powder-thesis-radar": {
      "url": "https://api.unitcostlab.com/mcp/recipes/vc-fund-dry-powder-thesis-radar",
      "headers": {
        "X-UnitCostLab-Source": "skills",
        "Authorization": "Bearer ${UNITCOSTLAB_API_KEY}"
      }
    }
  }
}
```

- MCP Tool Name: `scan_vc_fund_dry_powder_thesis`
- Annotations: `readOnlyHint: true`, `destructiveHint: false`, `idempotentHint: true`
- OAuth 2.1 Discovery: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/recipes/vc-fund-dry-powder-thesis-radar`

## Option 2 — REST API (Prepaid Key or x402 Base Mainnet USDC)

- **Prepaid API key**: obtain `ama_live_...` at https://api.unitcostlab.com/pricing
- **Autonomous x402 payment**: send unpaid `POST` to receive HTTP `402 Payment Required` with Base Mainnet USDC (`eip155:8453`) exact price and Bazaar discovery metadata, then retry with signed `PAYMENT-SIGNATURE`.

```bash
curl -sS -X POST "https://api.unitcostlab.com/v1/recipes/vc-fund-dry-powder-thesis-radar" \
  -H "Content-Type: application/json" \
  -H "X-UnitCostLab-Source: skills" \
  -H "Authorization: Bearer ${UNITCOSTLAB_API_KEY}" \
  -H "Idempotency-Key: $(uuidgen)" \
  -d '{"investor_name":"a16z","stage":"seed","industry":"ai_ml","country":"United States"}'
```

### Example Input JSON

```json
{
  "investor_name": "a16z",
  "stage": "seed",
  "industry": "ai_ml",
  "country": "United States"
}
```

## Error & Retry Semantics

- `400 VALIDATION_ERROR`: malformed payload — fix input before retrying (`$0` charged).
- `402 PAYMENT_REQUIRED`: either top up credits or settle via x402 Base USDC.
- `409 DUPLICATE_IDEMPOTENCY_KEY`: key already billed — use a fresh `Idempotency-Key` for a new calculation.
- `503 UPSTREAM_UNAVAILABLE`: upstream source unavailable — safe to retry with backoff (`$0` charged).
