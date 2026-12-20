# #23 Citation Integrity

[Catalog](../tools/) · [Home](../../README.md)

Use before journal submission or press handoff to audit academic DOIs or JATS proofs against Crossref/OpenAlex/Europe PMC for retractions, errata, and preprint/trial overlap. Send works with up to 10 DOIs and live=true, or a JATS proof with registry evidence. Returns press_gate holds and per-DOI retraction/lineage alerts to prevent citing retracted papers. $0.05/call ($0 on errors). Live lookup accepts up to 10 DOIs; citation audit only, not peer review.

Check the date and coverage of each source in the response. Some checks require caller-supplied evidence.

- REST · `POST https://api.unitcostlab.com/v1/academic-citation-integrity`
- [Single-tool MCP](https://api.unitcostlab.com/mcp/academic-citation-integrity) · `academic_citation_integrity`
- [OpenAPI](https://api.unitcostlab.com/openapi/academic-citation-integrity.json) · [MCP setup](../../mcp-servers/academic-citation-integrity/README.md) · [Agent skill](../../skills/unitcostlab-academic-citation-integrity/SKILL.md)
- [Apify publisher](https://apify.com/unitcostlab) (check individual listings)

## Input parameters

See the [request schema](https://api.unitcostlab.com/openapi/academic-citation-integrity.json) for nested fields and conditional requirements. Fields marked “conditional or optional” can depend on other inputs.

| Field | Type | Required | Constraints | Description |
| --- | --- | --- | --- | --- |
| `works` | union | yes | — | Array of academic DOI rows or JATS XML proof excerpts to audit for retractions and lineage overlap. |
| `registry_records` | array | conditional or optional | maxItems 400, default [] | Optional offline Crossref, OpenAlex, Europe PMC, or clinical-trial registry records for deterministic checks. |
| `registry_snapshot` | object | conditional or optional | — | Replay registry response bodies captured on one UTC day. Seven-day editorial recheck window. |
| `live` | boolean | conditional or optional | default false | Send up to ten distinct DOIs to Crossref and Europe PMC. A single DOI also checks OpenAlex and up to two linked records. A quoted JATS replacement may request one full Crossref record. |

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
