# UnitCostLab — Clinic & MedSpa Roll-Up Key-Practitioner Dependency & Patient-Churn Audit (Remote MCP Server)

Use when underwriting a dental, medspa, or vet clinic roll-up to measure key-doctor review dependency and PE earn-out lockup risk. Requires clinic_name_and_city and clinic_domain (optional founder_or_lead_doctor_name). Returns practitioner Hill diversity, top-doctor share %, institutional traffic mix, staff churn flags, and earn-out veto. $0.45/call ($0 on errors). Clinic roll-up key-person & retention diligence only; no HIPAA EHR access.

Patient review doctor concentration × organic keyword mix × PE earn-out veto — $0.45/call.

- **MCP Tool Name**: `audit_medical_dental_clinic_acquisition_keyperson_churn_risk`
- **Remote Streamable HTTP MCP Endpoint**: `https://api.unitcostlab.com/mcp/recipes/dental-medspa-clinic-rollup-patient-retention-diligence`
- **REST Endpoint**: `POST https://api.unitcostlab.com/v1/recipes/dental-medspa-clinic-rollup-patient-retention-diligence`
- **OpenAPI 3.1 Spec**: `https://api.unitcostlab.com/openapi/recipes/dental-medspa-clinic-rollup-patient-retention-diligence.json`
- **OAuth 2.1 Discovery (RFC 9728)**: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/recipes/dental-medspa-clinic-rollup-patient-retention-diligence`
- **Category**: Market, Pricing & Business Identity (`Healthcare Roll-Up M&A Diligence, Key-Practitioner Concentration & Earn-Out Sizing`)
- **Pricing**: $0.45 / call (45 credits) — prepaid API key or pay-per-call Base USDC via x402 (`eip155:8453`); strictly `$0.00` on `400/401/402/409/413/429/503` errors.

## Quick Connect (Claude Desktop / Cursor / Cline / Windsurf)

```json
{
  "mcpServers": {
    "unitcostlab-dental-medspa-clinic-rollup-patient-retention-diligence": {
      "url": "https://api.unitcostlab.com/mcp/recipes/dental-medspa-clinic-rollup-patient-retention-diligence",
      "headers": {
        "Authorization": "Bearer ama_live_REPLACE_ME"
      }
    }
  }
}
```

Or connect via OAuth 2.1 dynamic client registration (RFC 9728 + RFC 7591 + PKCE S256) directly from Claude Connectors / ChatGPT Apps.

## Input Parameters

- `clinic_name_and_city` *(required)* — Target dental, medspa, or vet clinic name plus city (e.g. "Tend Dental New York").
- `clinic_domain` *(required)* — Clinic official website domain (e.g. "hellotend.com").
- `founder_or_lead_doctor_name` — Optional selling founder or star practitioner name to measure personal-goodwill dependency (e.g. "Dr. Chen").
- `yelp_place_id` — Optional Yelp business alias/ID for cross-platform patient sentiment audit.
- `asking_ebitda_multiple` — Optional seller asking EV/EBITDA multiple (e.g. 6.5) to compute risk-adjusted earn-out structure.

## Get an API Key

- Instant prepaid keys (Starter $10 / Growth $49 / Scale $199, zero monthly fee): https://api.unitcostlab.com/pricing
- Autonomous pay-per-call with Base USDC via x402 (`402 Payment Required` -> `PAYMENT-SIGNATURE`).

## Sample Request (REST)

```bash
curl -X POST https://api.unitcostlab.com/v1/recipes/dental-medspa-clinic-rollup-patient-retention-diligence \
  -H "Authorization: Bearer YOUR_UNITCOSTLAB_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"clinic_name_and_city":"Tend Dental New York","clinic_domain":"hellotend.com","asking_ebitda_multiple":7}'
```

## Links

- Documentation & Playground: https://api.unitcostlab.com/docs
- Tool Overview: https://api.unitcostlab.com/recipes/dental-medspa-clinic-rollup-patient-retention-diligence
- Standalone Doc Page: https://github.com/unitcostlab/unitcostlab-meta-api/blob/main/docs/recipes/dental-medspa-clinic-rollup-patient-retention-diligence.md
- Main Repository: https://github.com/unitcostlab/unitcostlab-meta-api
- Agent Skill (`SKILL.md`): https://github.com/unitcostlab/unitcostlab-meta-api/tree/main/skills/unitcostlab-dental-medspa-clinic-rollup-patient-retention-diligence
