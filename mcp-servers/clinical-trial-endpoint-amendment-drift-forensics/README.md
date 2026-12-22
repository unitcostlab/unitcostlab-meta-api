# UnitCostLab — Biotech Clinical-Trial Silent Primary-Endpoint Switching Forensics (Remote MCP Server)

Use before a Phase 2/3 biotech readout to detect primary-endpoint switching, surrogate scale downgrades, or insider sales. Requires nct_id_or_drug (NCT ID or drug name) and sponsor ticker. Compares ClinicalTrials.gov primary vs secondary outcomes, Holm-Bonferroni alpha inflation, literature, and Form 4 sales. $0.85/call ($0 on errors). Clinical trial endpoint drift and insider forensics only; not medical or trading advice.

ClinicalTrials v2 endpoint-drift × Holm-Bonferroni multiplicity × Form 4 insider sales — $0.85/call.

- **MCP Tool Name**: `audit_clinical_trial_endpoint_switching_forensics`
- **Remote Streamable HTTP MCP Endpoint**: `https://api.unitcostlab.com/mcp/recipes/clinical-trial-endpoint-amendment-drift-forensics`
- **REST Endpoint**: `POST https://api.unitcostlab.com/v1/recipes/clinical-trial-endpoint-amendment-drift-forensics`
- **OpenAPI 3.1 Spec**: `https://api.unitcostlab.com/openapi/recipes/clinical-trial-endpoint-amendment-drift-forensics.json`
- **OAuth 2.1 Discovery (RFC 9728)**: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/recipes/clinical-trial-endpoint-amendment-drift-forensics`
- **Category**: Market, Pricing & Business Identity (`Biotech Clinical Catalyst Forensics & Statistical Multiplicity Audit`)
- **Pricing**: $0.85 / call (85 credits) — prepaid API key or pay-per-call Base USDC via x402 (`eip155:8453`); strictly `$0.00` on `400/401/402/409/413/429/503` errors.

## Quick Connect (Claude Desktop / Cursor / Cline / Windsurf)

```json
{
  "mcpServers": {
    "unitcostlab-clinical-trial-endpoint-amendment-drift-forensics": {
      "url": "https://api.unitcostlab.com/mcp/recipes/clinical-trial-endpoint-amendment-drift-forensics",
      "headers": {
        "Authorization": "Bearer ama_live_REPLACE_ME"
      }
    }
  }
}
```

Or connect via OAuth 2.1 dynamic client registration (RFC 9728 + RFC 7591 + PKCE S256) directly from Claude Connectors / ChatGPT Apps.

## Input Parameters

- `nct_id_or_drug` *(required)* — ClinicalTrials.gov NCT identifier (e.g. "NCT05432109") or investigational drug name.
- `ticker` *(required)* — Sponsor biotech public ticker symbol (e.g. "SAVA", "BIIB", "MRNA").
- `cik` — Optional SEC CIK for insider Form 4 lookup (auto-resolved from ticker when omitted).
- `original_primary_endpoint` — Optional baseline primary endpoint from earlier protocol/press release to compare against live registry primary outcomes.
- `reported_p_values` — Optional raw unadjusted p-values reported across co-primary/subgroup endpoints to compute exact Holm-Bonferroni adjusted minimum p-value.

## Get an API Key

- Instant prepaid keys (Starter $10 / Growth $49 / Scale $199, zero monthly fee): https://api.unitcostlab.com/pricing
- Autonomous pay-per-call with Base USDC via x402 (`402 Payment Required` -> `PAYMENT-SIGNATURE`).

## Sample Request (REST)

```bash
curl -X POST https://api.unitcostlab.com/v1/recipes/clinical-trial-endpoint-amendment-drift-forensics \
  -H "Authorization: Bearer YOUR_UNITCOSTLAB_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"nct_id_or_drug":"NCT05432109","ticker":"SAVA"}'
```

## Links

- Documentation & Playground: https://api.unitcostlab.com/docs
- Tool Overview: https://api.unitcostlab.com/recipes/clinical-trial-endpoint-amendment-drift-forensics
- Standalone Doc Page: https://github.com/unitcostlab/unitcostlab-meta-api/blob/main/docs/recipes/clinical-trial-endpoint-amendment-drift-forensics.md
- Main Repository: https://github.com/unitcostlab/unitcostlab-meta-api
- Agent Skill (`SKILL.md`): https://github.com/unitcostlab/unitcostlab-meta-api/tree/main/skills/unitcostlab-clinical-trial-endpoint-amendment-drift-forensics
