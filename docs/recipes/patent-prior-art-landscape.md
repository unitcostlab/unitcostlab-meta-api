# R11 Patent Prior Art

[Catalog](../tools/) · [Home](../../README.md)

Use when scouting patent prior art, invention claims or competing assignees before filing. Supply invention keywords or a publication number, optionally a patent office. Returns Google Patents leads, priority dates, CPC clusters, claim term hits and related papers by DOI. $0.20/call ($0 on errors). Screening only. No patentability, novelty or freedom-to-operate opinion.

**Verified call**. The first release check returned HTTP 503. A repeat request succeeded. Required source failures may return HTTP 503 at no charge. Optional evidence can be missing.

- REST · `POST https://api.unitcostlab.com/v1/recipes/patent-prior-art-landscape`
- [Single-tool MCP](https://api.unitcostlab.com/mcp/recipes/patent-prior-art-landscape) · `patent_prior_art_landscape`
- [OpenAPI](https://api.unitcostlab.com/openapi/recipes/patent-prior-art-landscape.json) · [MCP setup](../../mcp-servers/patent-prior-art-landscape/README.md) · [Agent skill](../../skills/unitcostlab-patent-prior-art-landscape/SKILL.md)
- [Apify publisher](https://apify.com/unitcostlab) (check individual listings)

## Input parameters

See the [request schema](https://api.unitcostlab.com/openapi/recipes/patent-prior-art-landscape.json) for nested fields and conditional requirements. Fields marked “conditional or optional” can depend on other inputs.

| Field | Type | Required | Constraints | Description |
| --- | --- | --- | --- | --- |
| `query` | string | yes | minLength 2, maxLength 160 | Invention keywords or one patent publication number including kind code, e.g. wireless charging or US11303135B2. |
| `country` | string | conditional or optional | — | Optional two-letter patent office code, e.g. US, EP or WO. Filters patent hits only. |

## Example request body

```json
{
  "query": "wireless charging"
}
```
