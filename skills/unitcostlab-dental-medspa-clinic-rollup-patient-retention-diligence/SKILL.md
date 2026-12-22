---
name: unitcostlab-dental-medspa-clinic-rollup-patient-retention-diligence
description: "Clinic & MedSpa Roll-Up Key-Practitioner Dependency & Patient-Churn Audit — Use when underwriting a dental, medspa, or vet clinic roll-up to measure key-doctor review dependency and PE earn-out lockup risk. Requires clinic_name_and_city and clinic_domain (optional founder_or_lead_doctor_name). Returns practitioner Hill diversity, top-doctor share %, institutional traffic mix, staff churn flags, and earn-out veto. $0.45/call ($0 on errors). Clinic roll-up key-person & retention diligence only; no HIPAA EHR access."
homepage: https://api.unitcostlab.com/recipes/dental-medspa-clinic-rollup-patient-retention-diligence
metadata:
  author: UnitCostLab
  version: "2.0.0"
  category: realestate-local
  pricing_usd: "0.45"
  mcp_url: https://api.unitcostlab.com/mcp/recipes/dental-medspa-clinic-rollup-patient-retention-diligence
  openapi_url: https://api.unitcostlab.com/openapi/recipes/dental-medspa-clinic-rollup-patient-retention-diligence.json
---

# Clinic & MedSpa Roll-Up Key-Practitioner Dependency & Patient-Churn Audit

Use when underwriting a dental, medspa, or vet clinic roll-up to measure key-doctor review dependency and PE earn-out lockup risk. Requires clinic_name_and_city and clinic_domain (optional founder_or_lead_doctor_name). Returns practitioner Hill diversity, top-doctor share %, institutional traffic mix, staff churn flags, and earn-out veto. $0.45/call ($0 on errors). Clinic roll-up key-person & retention diligence only; no HIPAA EHR access.

- **Audience**: Healthcare PE roll-up funds, DSO acquirers, and M&A brokers quantifying founder-doctor personal goodwill dependency before signing all-cash clinic buyouts
- **Domain**: Healthcare Roll-Up M&A Diligence, Key-Practitioner Concentration & Earn-Out Sizing
- **Pricing**: 45 credits (`$0.45` per successful HTTP 200 delivery; strictly `$0` on 400/401/402/409/429/503)
- **Latency Target**: 4–18s live Google Maps/Yelp patient reviews × organic keyword mix × staff reviews × Hill concentration
- **Live Tool Page**: https://api.unitcostlab.com/recipes/dental-medspa-clinic-rollup-patient-retention-diligence
- **OpenAPI 3.1**: https://api.unitcostlab.com/openapi/recipes/dental-medspa-clinic-rollup-patient-retention-diligence.json

## Option 1 — Remote MCP (Streamable HTTP)

Connect any MCP client (Claude, ChatGPT, Cursor, VS Code, Cline, Windsurf) directly to the dedicated single-tool server:

```json
{
  "mcpServers": {
    "unitcostlab-dental-medspa-clinic-rollup-patient-retention-diligence": {
      "url": "https://api.unitcostlab.com/mcp/recipes/dental-medspa-clinic-rollup-patient-retention-diligence",
      "headers": {
        "X-UnitCostLab-Source": "skills",
        "Authorization": "Bearer ${UNITCOSTLAB_API_KEY}"
      }
    }
  }
}
```

- MCP Tool Name: `audit_medical_dental_clinic_acquisition_keyperson_churn_risk`
- Annotations: `readOnlyHint: true`, `destructiveHint: false`, `idempotentHint: true`
- OAuth 2.1 Discovery: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/recipes/dental-medspa-clinic-rollup-patient-retention-diligence`

## Option 2 — REST API (Prepaid Key or x402 Base Mainnet USDC)

- **Prepaid API key**: obtain `ama_live_...` at https://api.unitcostlab.com/pricing
- **Autonomous x402 payment**: send unpaid `POST` to receive HTTP `402 Payment Required` with Base Mainnet USDC (`eip155:8453`) exact price and Bazaar discovery metadata, then retry with signed `PAYMENT-SIGNATURE`.

```bash
curl -sS -X POST "https://api.unitcostlab.com/v1/recipes/dental-medspa-clinic-rollup-patient-retention-diligence" \
  -H "Content-Type: application/json" \
  -H "X-UnitCostLab-Source: skills" \
  -H "Authorization: Bearer ${UNITCOSTLAB_API_KEY}" \
  -H "Idempotency-Key: $(uuidgen)" \
  -d '{"clinic_name_and_city":"Tend Dental New York","clinic_domain":"hellotend.com","asking_ebitda_multiple":7}'
```

### Example Input JSON

```json
{
  "clinic_name_and_city": "Tend Dental New York",
  "clinic_domain": "hellotend.com",
  "asking_ebitda_multiple": 7
}
```

## Error & Retry Semantics

- `400 VALIDATION_ERROR`: malformed payload — fix input before retrying (`$0` charged).
- `402 PAYMENT_REQUIRED`: either top up credits or settle via x402 Base USDC.
- `409 DUPLICATE_IDEMPOTENCY_KEY`: key already billed — use a fresh `Idempotency-Key` for a new calculation.
- `503 UPSTREAM_UNAVAILABLE`: upstream source unavailable — safe to retry with backoff (`$0` charged).
