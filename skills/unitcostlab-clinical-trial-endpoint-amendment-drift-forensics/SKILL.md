---
name: unitcostlab-clinical-trial-endpoint-amendment-drift-forensics
description: "Biotech Clinical-Trial Silent Primary-Endpoint Switching Forensics — Use before a Phase 2/3 biotech readout to detect primary-endpoint switching, surrogate scale downgrades, or insider sales. Requires nct_id_or_drug (NCT ID or drug name) and sponsor ticker. Compares ClinicalTrials.gov primary vs secondary outcomes, Holm-Bonferroni alpha inflation, literature, and Form 4 sales. $0.85/call ($0 on errors). Clinical trial endpoint drift and insider forensics only; not medical or trading advice."
homepage: https://api.unitcostlab.com/recipes/clinical-trial-endpoint-amendment-drift-forensics
metadata:
  author: UnitCostLab
  version: "2.0.0"
  category: equities-defi
  pricing_usd: "0.85"
  mcp_url: https://api.unitcostlab.com/mcp/recipes/clinical-trial-endpoint-amendment-drift-forensics
  openapi_url: https://api.unitcostlab.com/openapi/recipes/clinical-trial-endpoint-amendment-drift-forensics.json
---

# Biotech Clinical-Trial Silent Primary-Endpoint Switching Forensics

Use before a Phase 2/3 biotech readout to detect primary-endpoint switching, surrogate scale downgrades, or insider sales. Requires nct_id_or_drug (NCT ID or drug name) and sponsor ticker. Compares ClinicalTrials.gov primary vs secondary outcomes, Holm-Bonferroni alpha inflation, literature, and Form 4 sales. $0.85/call ($0 on errors). Clinical trial endpoint drift and insider forensics only; not medical or trading advice.

- **Audience**: Healthcare hedge funds, biotech investors, and pharma BD teams catching late-stage primary-endpoint downgrades and pre-readout insider selling before Phase 3 readouts
- **Domain**: Biotech Clinical Catalyst Forensics & Statistical Multiplicity Audit
- **Pricing**: 85 credits (`$0.85` per successful HTTP 200 delivery; strictly `$0` on 400/401/402/409/429/503)
- **Latency Target**: 4–18s ClinicalTrials v2 protocol × Scholar literature × Form 4 insiders × options/short
- **Live Tool Page**: https://api.unitcostlab.com/recipes/clinical-trial-endpoint-amendment-drift-forensics
- **OpenAPI 3.1**: https://api.unitcostlab.com/openapi/recipes/clinical-trial-endpoint-amendment-drift-forensics.json

## Option 1 — Remote MCP (Streamable HTTP)

Connect any MCP client (Claude, ChatGPT, Cursor, VS Code, Cline, Windsurf) directly to the dedicated single-tool server:

```json
{
  "mcpServers": {
    "unitcostlab-clinical-trial-endpoint-amendment-drift-forensics": {
      "url": "https://api.unitcostlab.com/mcp/recipes/clinical-trial-endpoint-amendment-drift-forensics",
      "headers": {
        "X-UnitCostLab-Source": "skills",
        "Authorization": "Bearer ${UNITCOSTLAB_API_KEY}"
      }
    }
  }
}
```

- MCP Tool Name: `audit_clinical_trial_endpoint_switching_forensics`
- Annotations: `readOnlyHint: true`, `destructiveHint: false`, `idempotentHint: true`
- OAuth 2.1 Discovery: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/recipes/clinical-trial-endpoint-amendment-drift-forensics`

## Option 2 — REST API (Prepaid Key or x402 Base Mainnet USDC)

- **Prepaid API key**: obtain `ama_live_...` at https://api.unitcostlab.com/pricing
- **Autonomous x402 payment**: send unpaid `POST` to receive HTTP `402 Payment Required` with Base Mainnet USDC (`eip155:8453`) exact price and Bazaar discovery metadata, then retry with signed `PAYMENT-SIGNATURE`.

```bash
curl -sS -X POST "https://api.unitcostlab.com/v1/recipes/clinical-trial-endpoint-amendment-drift-forensics" \
  -H "Content-Type: application/json" \
  -H "X-UnitCostLab-Source: skills" \
  -H "Authorization: Bearer ${UNITCOSTLAB_API_KEY}" \
  -H "Idempotency-Key: $(uuidgen)" \
  -d '{"nct_id_or_drug":"NCT05432109","ticker":"SAVA"}'
```

### Example Input JSON

```json
{
  "nct_id_or_drug": "NCT05432109",
  "ticker": "SAVA"
}
```

## Error & Retry Semantics

- `400 VALIDATION_ERROR`: malformed payload — fix input before retrying (`$0` charged).
- `402 PAYMENT_REQUIRED`: either top up credits or settle via x402 Base USDC.
- `409 DUPLICATE_IDEMPOTENCY_KEY`: key already billed — use a fresh `Idempotency-Key` for a new calculation.
- `503 UPSTREAM_UNAVAILABLE`: upstream source unavailable — safe to retry with backoff (`$0` charged).
