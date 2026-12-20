---
name: unitcostlab-patent-prior-art-landscape
description: "Use when scouting patent prior art, invention claims or competing assignees before filing. Supply invention keywords or a publication number, optionally a patent office. Returns Google Patents leads, priority dates, CPC clusters, claim term hits and related papers by DOI. $0.20/call ($0 on errors). Screening only. No patentability, novelty or freedom-to-operate opinion. The first release check returned HTTP 503. A repeat request succeeded."
homepage: https://api.unitcostlab.com/recipes/patent-prior-art-landscape
metadata:
  author: UnitCostLab
  version: "2.0.0"
  pricing_usd: "0.20"
  mcp_url: https://api.unitcostlab.com/mcp/recipes/patent-prior-art-landscape
  openapi_url: https://api.unitcostlab.com/openapi/recipes/patent-prior-art-landscape.json
---

# Patent Prior Art

Use when scouting patent prior art, invention claims or competing assignees before filing. Supply invention keywords or a publication number, optionally a patent office. Returns Google Patents leads, priority dates, CPC clusters, claim term hits and related papers by DOI. $0.20/call ($0 on errors). Screening only. No patentability, novelty or freedom-to-operate opinion.

**Verified call**. The first release check returned HTTP 503. A repeat request succeeded. Required source failures may return HTTP 503 at no charge. Optional evidence can be missing.

Use `patent_prior_art_landscape` with [Streamable HTTP](https://api.unitcostlab.com/mcp/recipes/patent-prior-art-landscape) or send `POST https://api.unitcostlab.com/v1/recipes/patent-prior-art-landscape`. Store the UnitCostLab prepaid key in the client's credential store and send it as a Bearer token. Obtain approval before a billable call.

[Parameters](https://github.com/unitcostlab/unitcostlab-meta-api/blob/main/docs/recipes/patent-prior-art-landscape.md) · [OpenAPI](https://api.unitcostlab.com/openapi/recipes/patent-prior-art-landscape.json) · [Pricing](https://api.unitcostlab.com/pricing)

## Example request body

```json
{
  "query": "wireless charging"
}
```
