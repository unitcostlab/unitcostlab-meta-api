# R11: Patent Prior Art, Claims & Academic Overlap

[Recipe index](./README.md) · [Supporting API reference](../tools/README.md)

> **UnitCostLab Flagship Live-Data Recipe** · `POST /v1/recipes/patent-prior-art-landscape` · MCP `patent_prior_art_landscape` · **20 credits (`$0.20`)** · Errors (`400/401/402/409/413/429/503`) = **`$0.00`**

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

## Data Sources & Composition

Delivery requires independent external evidence across multiple live sources. Missing required evidence without a verified fallback returns HTTP 503 at zero charge. Check source provenance, coverage and limitations before acting.

### Live Market Data Sources

- Google Patents

### Official, Public & Analytical Sources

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

## Sanitized Sample Output (Illustrative · `$0.00`)

> Illustrative sanitized response schema example (also readable free via MCP resource `unitcostlab://recipes/patent-prior-art-landscape/sample`). Run a live call for real-time market values.

```json
{
  "summary": "Illustrative sanitized R11 (R11 Patent Prior Art) sample report. Call /v1/recipes/patent-prior-art-landscape for live data.",
  "query": "wireless charging",
  "country": "us",
  "data_freshness": {
    "patent_search_at": "sample_patent_search_at",
    "cross_check_at": "sample_cross_check_at"
  },
  "publications_found": 15,
  "cross_checked": 15,
  "conflicts": [
    "sample_conflicts_0"
  ],
  "earliest_priority": "sample_earliest_priority",
  "publications": [
    {
      "publication_number": "sample_publication_number",
      "title": "sample_title",
      "url": "https://example.com/public-evidence",
      "priority_date": "2026-12-20",
      "published_on": "sample_published_on",
      "assignee": "sample_assignee",
      "cross_checked": false,
      "cpc": [
        "sample_cpc_0"
      ],
      "best_claim": {
        "number": 15,
        "terms": [
          "sample_terms_0"
        ]
      }
    }
  ],
  "clusters": {
    "priority_year": [
      {
        "key": "sample_key",
        "count": 15
      }
    ],
    "cpc": [
      {
        "key": "sample_key",
        "count": 15
      }
    ],
    "assignee": [
      {
        "key": "sample_key",
        "count": 15
      }
    ]
  },
  "academic_overlap": [
    {
      "doi": "sample_doi",
      "title": "sample_title",
      "sources": [
        "sample_sources_0"
      ],
      "shared_terms": [
        "sample_shared_terms_0"
      ],
      "publication_number": "sample_publication_number"
    }
  ],
  "limitations": [
    "Illustrative sanitized sample output. Execute a live call for real-time market values."
  ],
  "sources": [
    {
      "source": "Google Patents",
      "kind": "live_market_data",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    },
    {
      "source": "Google Patents publication pages",
      "kind": "official_live",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    }
  ],
  "meta": {
    "recipe_id": "R11",
    "schema_version": "1.0",
    "generated_at": "2026-12-20T12:00:00.000Z",
    "latency_ms": 2180,
    "cache_hits": 0,
    "sources_succeeded": 4,
    "sources_total": 4,
    "distinct_providers_succeeded": 2,
    "evidence_grade": "MULTI_SOURCE_FULL",
    "report_id": "R11-sample-001"
  }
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
- Multi-source verification fails closed with cached/live provenance stamps on every delivered report.
- Validation failures (`400`), auth failures (`401`/`402`), duplicate `Idempotency-Key` (`409`), rate limits (`429`), and unconfigured/unavailable upstream feeds (`503`) always charge **`$0.00`**.
