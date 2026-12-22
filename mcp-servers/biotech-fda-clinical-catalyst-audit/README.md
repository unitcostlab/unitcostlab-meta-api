# UnitCostLab — Biotech Clinical Trial, FDA Safety, SEC Cash Runway & Options Catalyst Audit (Remote MCP Server)

Use before a biotech FDA PDUFA or clinical trial readout to audit ClinicalTrials.gov status, openFDA recalls, SEC cash runway, and options/short risk. Requires ticker (optional drug_name, nct_id, sponsor_name, issuer_cik). Returns trial phase/readout date, openFDA FAERS/recall flags, SEC XBRL cash runway dilution veto, and options/short positioning. $0.99/call ($0 on errors). Clinical catalyst and dilution risk intelligence only; not medical or investment advice.

ClinicalTrials × openFDA × SEC XBRL cash runway vs readout & options — $0.99/call.

- **MCP Tool Name**: `audit_biotech_fda_clinical_catalyst`
- **Remote Streamable HTTP MCP Endpoint**: `https://api.unitcostlab.com/mcp/recipes/biotech-fda-clinical-catalyst-audit`
- **REST Endpoint**: `POST https://api.unitcostlab.com/v1/recipes/biotech-fda-clinical-catalyst-audit`
- **OpenAPI 3.1 Spec**: `https://api.unitcostlab.com/openapi/recipes/biotech-fda-clinical-catalyst-audit.json`
- **OAuth 2.1 Discovery (RFC 9728)**: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/recipes/biotech-fda-clinical-catalyst-audit`
- **Category**: Compliance, Identity & Public Alerts (`Biotech Equities & Clinical Catalyst Risk Intelligence`)
- **Pricing**: $0.99 / call (99 credits) — prepaid API key or pay-per-call Base USDC via x402 (`eip155:8453`); strictly `$0.00` on `400/401/402/409/413/429/503` errors.

## Quick Connect (Claude Desktop / Cursor / Cline / Windsurf)

```json
{
  "mcpServers": {
    "unitcostlab-biotech-fda-clinical-catalyst-audit": {
      "url": "https://api.unitcostlab.com/mcp/recipes/biotech-fda-clinical-catalyst-audit",
      "headers": {
        "Authorization": "Bearer ama_live_REPLACE_ME"
      }
    }
  }
}
```

Or connect via OAuth 2.1 dynamic client registration (RFC 9728 + RFC 7591 + PKCE S256) directly from Claude Connectors / ChatGPT Apps.

## Input Parameters

- `ticker` *(required)* — US listed biotech or pharma ticker symbol (e.g. "MRNA", "VRTX", "VKTX").
- `drug_name` — Optional brand, generic, or investigational drug name (e.g. "semaglutide", "VK2735") for ClinicalTrials & openFDA lookup.
- `nct_id` — Optional exact ClinicalTrials.gov NCT identifier (e.g. "NCT05254314") to pin the specific pivotal trial.
- `sponsor_name` — Optional expected sponsor company name to verify ClinicalTrials.gov lead-sponsor alignment.
- `issuer_cik` — Optional numeric SEC EDGAR CIK override for XBRL cash-runway extraction.
- `cash_and_equivalents_usd` — Optional caller-supplied cash & marketable securities (USD) override when SEC XBRL cash is missing.
- `quarterly_cash_burn_usd` — Optional caller-supplied quarterly operating cash burn (positive USD number) override.

## Get an API Key

- Instant prepaid keys (Starter $10 / Growth $49 / Scale $199, zero monthly fee): https://api.unitcostlab.com/pricing
- Autonomous pay-per-call with Base USDC via x402 (`402 Payment Required` -> `PAYMENT-SIGNATURE`).

## Sample Request (REST)

```bash
curl -X POST https://api.unitcostlab.com/v1/recipes/biotech-fda-clinical-catalyst-audit \
  -H "Authorization: Bearer YOUR_UNITCOSTLAB_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"ticker":"VRTX","drug_name":"suzetrigine","sponsor_name":"Vertex Pharmaceuticals"}'
```

## Links

- Documentation & Playground: https://api.unitcostlab.com/docs
- Tool Overview: https://api.unitcostlab.com/recipes/biotech-fda-clinical-catalyst-audit
- Standalone Doc Page: https://github.com/unitcostlab/unitcostlab-meta-api/blob/main/docs/recipes/biotech-fda-clinical-catalyst-audit.md
- Main Repository: https://github.com/unitcostlab/unitcostlab-meta-api
- Agent Skill (`SKILL.md`): https://github.com/unitcostlab/unitcostlab-meta-api/tree/main/skills/unitcostlab-biotech-fda-clinical-catalyst-audit
