---
name: unitcostlab-academic-citation-integrity
description: "Use before journal submission or press handoff to audit academic DOIs or JATS proofs against Crossref/OpenAlex/Europe PMC for retractions, errata, and preprint/trial overlap. Send works with up to 10 DOIs and live=true, or a JATS proof with registry evidence. Returns press_gate holds and per-DOI retraction/lineage alerts to prevent citing retracted papers. $0.05/call ($0 on errors). Live lookup accepts up to 10 DOIs; citation audit only, not peer review."
homepage: https://api.unitcostlab.com/tools/academic-citation-integrity
metadata:
  author: UnitCostLab
  version: "2.0.0"
  pricing_usd: "0.05"
  mcp_url: https://api.unitcostlab.com/mcp/academic-citation-integrity
  openapi_url: https://api.unitcostlab.com/openapi/academic-citation-integrity.json
---

# Citation Integrity

Use before journal submission or press handoff to audit academic DOIs or JATS proofs against Crossref/OpenAlex/Europe PMC for retractions, errata, and preprint/trial overlap. Send works with up to 10 DOIs and live=true, or a JATS proof with registry evidence. Returns press_gate holds and per-DOI retraction/lineage alerts to prevent citing retracted papers. $0.05/call ($0 on errors). Live lookup accepts up to 10 DOIs; citation audit only, not peer review.

Check the date and coverage of each source in the response. Some checks require caller-supplied evidence.

Use `academic_citation_integrity` with [Streamable HTTP](https://api.unitcostlab.com/mcp/academic-citation-integrity) or send `POST https://api.unitcostlab.com/v1/academic-citation-integrity`. Store the UnitCostLab prepaid key in the client's credential store and send it as a Bearer token. Obtain approval before a billable call.

[Parameters](https://github.com/unitcostlab/unitcostlab-meta-api/blob/main/docs/tools/academic-citation-integrity.md) · [OpenAPI](https://api.unitcostlab.com/openapi/academic-citation-integrity.json) · [Pricing](https://api.unitcostlab.com/pricing)

## Example request body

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
