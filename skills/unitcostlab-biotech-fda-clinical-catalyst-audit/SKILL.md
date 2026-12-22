---
name: unitcostlab-biotech-fda-clinical-catalyst-audit
description: "Biotech Clinical Trial, FDA Safety, SEC Cash Runway & Options Catalyst Audit — Use before a biotech FDA PDUFA or clinical trial readout to audit ClinicalTrials.gov status, openFDA recalls, SEC cash runway, and options/short risk. Requires ticker (optional drug_name, nct_id, sponsor_name, issuer_cik). Returns trial phase/readout date, openFDA FAERS/recall flags, SEC XBRL cash runway dilution veto, and options/short positioning. $0.99/call ($0 on errors). Clinical catalyst and dilution risk intelligence only; not medical or investment advice."
homepage: https://api.unitcostlab.com/recipes/biotech-fda-clinical-catalyst-audit
metadata:
  author: UnitCostLab
  version: "2.0.0"
  category: equities-defi
  pricing_usd: "0.99"
  mcp_url: https://api.unitcostlab.com/mcp/recipes/biotech-fda-clinical-catalyst-audit
  openapi_url: https://api.unitcostlab.com/openapi/recipes/biotech-fda-clinical-catalyst-audit.json
---

# Biotech Clinical Trial, FDA Safety, SEC Cash Runway & Options Catalyst Audit

Use before a biotech FDA PDUFA or clinical trial readout to audit ClinicalTrials.gov status, openFDA recalls, SEC cash runway, and options/short risk. Requires ticker (optional drug_name, nct_id, sponsor_name, issuer_cik). Returns trial phase/readout date, openFDA FAERS/recall flags, SEC XBRL cash runway dilution veto, and options/short positioning. $0.99/call ($0 on errors). Clinical catalyst and dilution risk intelligence only; not medical or investment advice.

- **Audience**: Healthcare investors, biotech hedge funds, and pharma BD teams auditing PDUFA/Phase 3 catalysts for cash-runway dilution and safety traps
- **Domain**: Biotech Equities & Clinical Catalyst Risk Intelligence
- **Pricing**: 99 credits (`$0.99` per successful HTTP 200 delivery; strictly `$0` on 400/401/402/409/429/503)
- **Latency Target**: 5–24s live ClinicalTrials.gov × openFDA × SEC XBRL × Nasdaq options/short
- **Live Tool Page**: https://api.unitcostlab.com/recipes/biotech-fda-clinical-catalyst-audit
- **OpenAPI 3.1**: https://api.unitcostlab.com/openapi/recipes/biotech-fda-clinical-catalyst-audit.json

## Option 1 — Remote MCP (Streamable HTTP)

Connect any MCP client (Claude, ChatGPT, Cursor, VS Code, Cline, Windsurf) directly to the dedicated single-tool server:

```json
{
  "mcpServers": {
    "unitcostlab-biotech-fda-clinical-catalyst-audit": {
      "url": "https://api.unitcostlab.com/mcp/recipes/biotech-fda-clinical-catalyst-audit",
      "headers": {
        "X-UnitCostLab-Source": "skills",
        "Authorization": "Bearer ${UNITCOSTLAB_API_KEY}"
      }
    }
  }
}
```

- MCP Tool Name: `audit_biotech_fda_clinical_catalyst`
- Annotations: `readOnlyHint: true`, `destructiveHint: false`, `idempotentHint: true`
- OAuth 2.1 Discovery: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/recipes/biotech-fda-clinical-catalyst-audit`

## Option 2 — REST API (Prepaid Key or x402 Base Mainnet USDC)

- **Prepaid API key**: obtain `ama_live_...` at https://api.unitcostlab.com/pricing
- **Autonomous x402 payment**: send unpaid `POST` to receive HTTP `402 Payment Required` with Base Mainnet USDC (`eip155:8453`) exact price and Bazaar discovery metadata, then retry with signed `PAYMENT-SIGNATURE`.

```bash
curl -sS -X POST "https://api.unitcostlab.com/v1/recipes/biotech-fda-clinical-catalyst-audit" \
  -H "Content-Type: application/json" \
  -H "X-UnitCostLab-Source: skills" \
  -H "Authorization: Bearer ${UNITCOSTLAB_API_KEY}" \
  -H "Idempotency-Key: $(uuidgen)" \
  -d '{"ticker":"VRTX","drug_name":"suzetrigine","sponsor_name":"Vertex Pharmaceuticals"}'
```

### Example Input JSON

```json
{
  "ticker": "VRTX",
  "drug_name": "suzetrigine",
  "sponsor_name": "Vertex Pharmaceuticals"
}
```

## Error & Retry Semantics

- `400 VALIDATION_ERROR`: malformed payload — fix input before retrying (`$0` charged).
- `402 PAYMENT_REQUIRED`: either top up credits or settle via x402 Base USDC.
- `409 DUPLICATE_IDEMPOTENCY_KEY`: key already billed — use a fresh `Idempotency-Key` for a new calculation.
- `503 UPSTREAM_UNAVAILABLE`: upstream source unavailable — safe to retry with backoff (`$0` charged).
