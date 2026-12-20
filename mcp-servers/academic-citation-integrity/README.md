# UnitCostLab — Academic DOI Retraction & Study Lineage Audit (Remote MCP Server)

Use before journal submission or press handoff to audit academic DOIs or JATS proofs against Crossref/OpenAlex/Europe PMC for retractions, errata, and preprint/trial overlap. Send works with up to 10 DOIs and live=true, or a JATS proof with registry evidence. Returns press_gate holds and per-DOI retraction/lineage alerts to prevent citing retracted papers. $0.05/call ($0 on errors). Live lookup accepts up to 10 DOIs; citation audit only, not peer review.

Audit academic DOIs & JATS proofs for retractions, errata & preprint/trial overlap ($0.05/call).

- **MCP Tool Name**: `academic_citation_integrity`
- **Remote Streamable HTTP MCP Endpoint**: `https://api.unitcostlab.com/mcp/academic-citation-integrity`
- **REST Endpoint**: `POST https://api.unitcostlab.com/v1/academic-citation-integrity`
- **OpenAPI 3.1 Spec**: `https://api.unitcostlab.com/openapi/academic-citation-integrity.json`
- **OAuth 2.1 Discovery (RFC 9728)**: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/academic-citation-integrity`
- **Category**: Software, Mobile & Research (`Research integrity`)
- **Pricing**: $0.05 / call (5 credits) — prepaid API key or pay-per-call Base USDC via x402 (`eip155:8453`); strictly `$0.00` on `400/401/402/409/413/429/503` errors.

## Quick Connect (Claude Desktop / Cursor / Cline / Windsurf)

```json
{
  "mcpServers": {
    "unitcostlab-academic-citation-integrity": {
      "url": "https://api.unitcostlab.com/mcp/academic-citation-integrity",
      "headers": {
        "Authorization": "Bearer ama_live_REPLACE_ME"
      }
    }
  }
}
```

Or connect via OAuth 2.1 dynamic client registration (RFC 9728 + RFC 7591 + PKCE S256) directly from Claude Connectors / ChatGPT Apps.

## Input Parameters

- `works` *(required)* — Array of academic DOI rows or JATS XML proof excerpts to audit for retractions and lineage overlap.
- `registry_records` — Optional offline Crossref, OpenAlex, Europe PMC, or clinical-trial registry records for deterministic checks.
- `registry_snapshot` — Replay registry response bodies captured on one UTC day. Seven-day editorial recheck window.
- `live` — Send up to ten distinct DOIs to Crossref and Europe PMC. A single DOI also checks OpenAlex and up to two linked records. A quoted JATS replacement may request one full Crossref record.

## Get an API Key

- Instant prepaid keys (Starter $10 / Growth $49 / Scale $199, zero monthly fee): https://api.unitcostlab.com/pricing
- Autonomous pay-per-call with Base USDC via x402 (`402 Payment Required` -> `PAYMENT-SIGNATURE`).

## Sample Request (REST)

```bash
curl -X POST https://api.unitcostlab.com/v1/academic-citation-integrity \
  -H "Authorization: Bearer YOUR_UNITCOSTLAB_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"works":[{"doi":"10.1234/preprint","version_of":"10.1234/article"},{"doi":"10.1234/article","trial_id":"NCT00000001","endpoint":"primary"},{"doi":"10.1234/followup","trial_id":"NCT00000001","endpoint":"follow-up"}],"registry_records":[{"doi":"10.1234/article","source":"crossref","signal":"NO_FLAG"}]}'
```

## Links

- Documentation & Playground: https://api.unitcostlab.com/docs
- Tool Overview: https://api.unitcostlab.com/tools/academic-citation-integrity
- Standalone Doc Page: https://github.com/unitcostlab/unitcostlab-meta-api/blob/main/docs/tools/academic-citation-integrity.md
- Main Repository: https://github.com/unitcostlab/unitcostlab-meta-api
- Agent Skill (`SKILL.md`): https://github.com/unitcostlab/unitcostlab-meta-api/tree/main/skills/unitcostlab-academic-citation-integrity
