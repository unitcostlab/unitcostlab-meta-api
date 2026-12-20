---
name: unitcostlab-academic-citation-integrity
description: "Academic DOI Retraction & Study Lineage Audit — Use before journal or press handoff to audit academic DOIs/JATS proofs via Crossref/OpenAlex/Europe PMC for retractions, errata, and trials. Send works with up to 10 DOIs and live=true, or a JATS proof with registry evidence. Returns press_gate holds and per-DOI retraction/lineage alerts to prevent citing retracted papers. $0.05/call ($0 on errors). Live lookup accepts up to 10 DOIs; citation audit only, not peer review."
homepage: https://api.unitcostlab.com/tools/academic-citation-integrity
metadata:
  author: UnitCostLab
  version: "2.0.0"
  category: devops-software
  pricing_usd: "0.05"
  mcp_url: https://api.unitcostlab.com/mcp/academic-citation-integrity
  openapi_url: https://api.unitcostlab.com/openapi/academic-citation-integrity.json
---

# Academic DOI Retraction & Study Lineage Audit

Use before journal or press handoff to audit academic DOIs/JATS proofs via Crossref/OpenAlex/Europe PMC for retractions, errata, and trials. Send works with up to 10 DOIs and live=true, or a JATS proof with registry evidence. Returns press_gate holds and per-DOI retraction/lineage alerts to prevent citing retracted papers. $0.05/call ($0 on errors). Live lookup accepts up to 10 DOIs; citation audit only, not peer review.

- **Audience**: Review authors, editors and reference managers
- **Domain**: Research integrity
- **Pricing**: 5 credits (`$0.05` per successful HTTP 200 delivery; strictly `$0` on 400/401/402/409/429/503)
- **Latency Target**: <2s snapshot
- **Live Tool Page**: https://api.unitcostlab.com/tools/academic-citation-integrity
- **OpenAPI 3.1**: https://api.unitcostlab.com/openapi/academic-citation-integrity.json

## Option 1 — Remote MCP (Streamable HTTP)

Connect any MCP client (Claude, ChatGPT, Cursor, VS Code, Cline, Windsurf) directly to the dedicated single-tool server:

```json
{
  "mcpServers": {
    "unitcostlab-academic-citation-integrity": {
      "url": "https://api.unitcostlab.com/mcp/academic-citation-integrity",
      "headers": {
        "X-UnitCostLab-Source": "skills",
        "Authorization": "Bearer ${UNITCOSTLAB_API_KEY}"
      }
    }
  }
}
```

- MCP Tool Name: `academic_citation_integrity`
- Annotations: `readOnlyHint: true`, `destructiveHint: false`, `idempotentHint: true`
- OAuth 2.1 Discovery: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/academic-citation-integrity`

## Option 2 — REST API (Prepaid Key or x402 Base Mainnet USDC)

- **Prepaid API key**: obtain `ama_live_...` at https://api.unitcostlab.com/pricing
- **Autonomous x402 payment**: send unpaid `POST` to receive HTTP `402 Payment Required` with Base Mainnet USDC (`eip155:8453`) exact price and Bazaar discovery metadata, then retry with signed `PAYMENT-SIGNATURE`.

```bash
curl -sS -X POST "https://api.unitcostlab.com/v1/academic-citation-integrity" \
  -H "Content-Type: application/json" \
  -H "X-UnitCostLab-Source: skills" \
  -H "Authorization: Bearer ${UNITCOSTLAB_API_KEY}" \
  -H "Idempotency-Key: $(uuidgen)" \
  -d '{"works":[{"doi":"10.1234/preprint","version_of":"10.1234/article"},{"doi":"10.1234/article","trial_id":"NCT00000001","endpoint":"primary"},{"doi":"10.1234/followup","trial_id":"NCT00000001","endpoint":"follow-up"}],"registry_records":[{"doi":"10.1234/article","source":"crossref","signal":"NO_FLAG"}]}'
```

### Example Input JSON

```json
{
  "works": [
    {
      "doi": "10.1234/preprint",
      "version_of": "10.1234/article"
    },
    {
      "doi": "10.1234/article",
      "trial_id": "NCT00000001",
      "endpoint": "primary"
    },
    {
      "doi": "10.1234/followup",
      "trial_id": "NCT00000001",
      "endpoint": "follow-up"
    }
  ],
  "registry_records": [
    {
      "doi": "10.1234/article",
      "source": "crossref",
      "signal": "NO_FLAG"
    }
  ]
}
```

## Error & Retry Semantics

- `400 VALIDATION_ERROR`: malformed payload — fix input before retrying (`$0` charged).
- `402 PAYMENT_REQUIRED`: either top up credits or settle via x402 Base USDC.
- `409 DUPLICATE_IDEMPOTENCY_KEY`: key already billed — use a fresh `Idempotency-Key` for a new calculation.
- `503 UPSTREAM_UNAVAILABLE`: upstream source unavailable — safe to retry with backoff (`$0` charged).
