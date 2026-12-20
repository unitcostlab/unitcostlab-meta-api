# R11: Patent Prior Art, Claims & Academic Overlap

[Recipe index](./README.md) · [Supporting API reference](../tools/README.md)

> **UnitCostLab Flagship Live-Data Recipe** · `POST /v1/recipes/patent-prior-art-landscape` · MCP `patent_prior_art_landscape` · **20 credits (`$0.20`)** · Upstream Cost Cap `$0.0100` · Errors (`400/401/402/409/413/429/503`) = **`$0.00`**

## Overview

Use when scouting patent prior art, invention claims or competing assignees before filing. Supply invention keywords or a publication number, optionally a patent office. Returns Google Patents leads, priority dates, CPC clusters, claim term hits and related papers by DOI. $0.20/call ($0 on errors). Screening only. No patentability, novelty or freedom-to-operate opinion.

- **Domain**: Patent and literature search
- **Built For**: Inventors, IP researchers and R&D teams
- **Latency Target**: 3–22s live patent search
- **Portal Page**: https://api.unitcostlab.com/recipes/patent-prior-art-landscape
- **Dedicated Remote MCP**: `https://api.unitcostlab.com/mcp/recipes/patent-prior-art-landscape`
- **Bundle Remote MCP**: `https://api.unitcostlab.com/mcp/recipes`
- **OpenAPI 3.1 Spec**: https://api.unitcostlab.com/openapi/recipes/patent-prior-art-landscape.json

## Input Parameters

| Field | Type | Required | Description |
|---|---|---|---|
| `query` | string | yes | Invention keywords or one patent publication number including kind code, e.g. wireless charging or US11303135B2. |
| `country` | string | no | Optional two-letter patent office code, e.g. US, EP or WO. Filters patent hits only. |
| `cutoff_date` | string | no | Optional prior-art cutoff date (YYYY-MM-DD). Excludes patents and academic papers published after this date. |

## Monid Ingredients

Delivery requires two independent external sources. Missing required evidence without a verified fallback returns HTTP 503 at zero charge. Check source receipts, coverage and decision limits before acting.

| Ingredient ID | Provider Endpoint | Role | Unit USD | Locked Route | Purpose |
|---|---|---|---:|---|---|
| `google_patents` | `litescrape:/google/patents` | Required | `$0.00015` | `default` | Google Patents publication search |
| `google_patents_serper` | `anyapi:/google.patents` | Optional | `$0.00099` | `serper` | Patent metadata cross-check using the locked Serper route |

## Free Official Feeds & Local Engines

- Google Patents publication pages
- Crossref
- OpenAlex
- Europe PMC

## Example Request

```bash
curl -sS -X POST https://api.unitcostlab.com/v1/recipes/patent-prior-art-landscape \
  -H "Authorization: Bearer $UNITCOSTLAB_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  --data-raw '{"query":"wireless charging"}'
```

## Example Input

```json
{
  "query": "wireless charging"
}
```

## Remote MCP Invocation

```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "method": "tools/call",
  "params": {
    "name": "patent_prior_art_landscape",
    "arguments": {
      "query": "wireless charging"
    }
  }
}
```

## Billing & Fail-Closed Contract

- Valid HTTP 200 results debit **20 credits** (`$0.20` list) or settle via x402 Base Mainnet USDC.
- Upstream Monid spend is hard-capped at **`$0.0100`** per request (<= 25% of list price) with server-locked routes and TTL caching.
- Validation failures (`400`), auth failures (`401`/`402`), duplicate `Idempotency-Key` (`409`), rate limits (`429`), and unconfigured/unavailable upstream feeds (`503`) always charge **`$0.00`**.
