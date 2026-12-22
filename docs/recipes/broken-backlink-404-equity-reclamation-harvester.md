# R80: Broken High-Authority Backlink Equity Reclamation & Competitor-404 Hijack

[Recipe index](./README.md) · [Supporting API reference](../tools/README.md)

> **UnitCostLab Flagship Live-Data Recipe** · `POST /v1/recipes/broken-backlink-404-equity-reclamation-harvester` · MCP `reclaim_high_authority_broken_backlink_equity` · **25 credits (`$0.25`)** · Errors (`400/401/402/409/413/429/503`) = **`$0.00`**

## Overview

Use when reclaiming high-DR 404 broken backlinks after a redesign with precision 301 rules or harvesting competitor dead resource pages. Requires target_domain (optional competitor_domain and known_live_paths). Returns submodular-ranked 404 URLs, referring DR, Cloudflare/Next.js 301 rules, and Soft-404 homepage-dump veto. $0.25/call ($0 on errors). Technical backlink reclamation & 301 mapping only; does not edit DNS or send outreach.

- **Domain**: Technical SEO, Backlink Equity Reclamation & Precision 301 Routing
- **Built For**: SEO leads, growth engineers, and webmasters recovering lost referring-domain authority after site migrations or harvesting competitor 404 resource links
- **Latency Target**: 3–12s live broken backlinks × domain rating × live HTTP 404 probe × submodular 301 mapping
- **Portal Page**: https://api.unitcostlab.com/recipes/broken-backlink-404-equity-reclamation-harvester
- **Dedicated Remote MCP**: `https://api.unitcostlab.com/mcp/recipes/broken-backlink-404-equity-reclamation-harvester`
- **Bundle Remote MCP**: `https://api.unitcostlab.com/mcp/recipes`
- **OpenAPI 3.1 Spec**: https://api.unitcostlab.com/openapi/recipes/broken-backlink-404-equity-reclamation-harvester.json

## Input Parameters

| Field | Type | Required | Description |
|---|---|---|---|
| `target_domain` | string | yes | Your domain whose 404/410 broken pages are leaking high-authority backlink equity (e.g. "linear.app"). |
| `competitor_domain` | string | no | Optional competitor domain to harvest broken high-authority resource pages for outreach replacement. |
| `known_live_paths` | array | no | Optional list of live destination paths on target_domain (e.g. ["/docs/webhooks", "/pricing"]) for exact semantic 301 pairing. |
| `max_redirect_rules` | integer | no | Maximum prioritized 301 redirect rules to emit (default 12). |

## Data Sources & Composition

Delivery requires independent external evidence across multiple live sources. Missing required evidence without a verified fallback returns HTTP 503 at zero charge. Check source provenance, coverage and limitations before acting.

### Live Market Data Sources

- Ahrefs Broken Backlink Index
- Ahrefs Domain Authority Metrics
- Live HTTP Status & On-Page Probe

### Official, Public & Analytical Sources

- Direct HTTP Status & Canonical Redirect Probe

## Example Request

```bash
curl -sS -X POST https://api.unitcostlab.com/v1/recipes/broken-backlink-404-equity-reclamation-harvester \
  -H "Authorization: Bearer $UNITCOSTLAB_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  --data-raw '{"target_domain":"linear.app","competitor_domain":"atlassian.com","known_live_paths":["/docs/webhooks","/pricing","/changelog"],"max_redirect_rules":12}'
```

## Example Input

```json
{
  "target_domain": "linear.app",
  "competitor_domain": "atlassian.com",
  "known_live_paths": [
    "/docs/webhooks",
    "/pricing",
    "/changelog"
  ],
  "max_redirect_rules": 12
}
```

## Sanitized Sample Output (Illustrative · `$0.00`)

> Illustrative sanitized response schema example (also readable free via MCP resource `unitcostlab://recipes/broken-backlink-404-equity-reclamation-harvester/sample`). Run a live call for real-time market values.

```json
{
  "target_domain": "linear.app",
  "competitor_domain": "atlassian.com",
  "verdict": "RECLAIM_VIA_PRECISION_301",
  "hard_veto_triggered": false,
  "hard_veto_code": "SOFT_404_HOMEPAGE_DUMP_VETO",
  "target_domain_rating": 4.4,
  "equity_summary": {
    "own_broken_links_found": 12,
    "competitor_broken_links_found": 12,
    "competitor_audit_status": "AUDITED",
    "total_reclaimable_referring_dr_sum": 15,
    "unmatched_topical_paths_at_soft404_risk": 12,
    "submodular_selected_count": 12,
    "submodular_overlap_dedup_saved_pct": 24.5
  },
  "reclamation_queue": [
    {
      "source_side": "OWN_DOMAIN",
      "broken_url": "https://example.com/public-evidence",
      "broken_path": "sample_broken_path",
      "referring_domain": "example.com",
      "referring_dr": 15,
      "http_status": 12,
      "anchor_text": "sample_anchor_text",
      "matched_live_path": "sample_matched_live_path",
      "destination_http_status": 12,
      "semantic_match_score": 15,
      "reclamation_action": "DEPLOY_EXACT_301_REDIRECT",
      "soft_404_homepage_trap": false
    }
  ],
  "ready_redirect_rules": {
    "cloudflare_redirects": [
      "sample_cloudflare_redirects_0"
    ],
    "nextjs_redirects": [
      {
        "source": "sample_source",
        "destination": "sample_destination",
        "permanent": false
      }
    ]
  },
  "verdict_rationale": "sample_verdict_rationale",
  "recommended_actions": [
    "sample_recommended_actions_0"
  ],
  "sources": [
    {
      "source": "Ahrefs Broken Backlink Index",
      "kind": "live_market_data",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    },
    {
      "source": "Ahrefs Domain Authority Metrics",
      "kind": "live_market_data",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    },
    {
      "source": "Direct HTTP Status & Canonical Redirect Probe",
      "kind": "official_live",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    }
  ],
  "meta": {
    "recipe_id": "R80",
    "schema_version": "1.0",
    "generated_at": "2026-12-20T12:00:00.000Z",
    "latency_ms": 2180,
    "cache_hits": 0,
    "sources_succeeded": 4,
    "sources_total": 4,
    "distinct_providers_succeeded": 2,
    "evidence_grade": "MULTI_SOURCE_FULL",
    "report_id": "R80-sample-001"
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
    "name": "reclaim_high_authority_broken_backlink_equity",
    "arguments": {
      "target_domain": "linear.app",
      "competitor_domain": "atlassian.com",
      "known_live_paths": [
        "/docs/webhooks",
        "/pricing",
        "/changelog"
      ],
      "max_redirect_rules": 12
    }
  }
}
```

## Billing & Fail-Closed Contract

- Valid HTTP 200 results debit **25 credits** (`$0.25` list) or settle via x402 Base Mainnet USDC.
- Multi-source verification fails closed with cached/live provenance stamps on every delivered report.
- Validation failures (`400`), auth failures (`401`/`402`), duplicate `Idempotency-Key` (`409`), rate limits (`429`), and unconfigured/unavailable upstream feeds (`503`) always charge **`$0.00`**.
