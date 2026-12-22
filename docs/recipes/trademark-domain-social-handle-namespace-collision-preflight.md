# R86: New Brand/Product Name Trademark, Domain, Package-Registry & GEO Collision Gate

[Recipe index](./README.md) · [Supporting API reference](../tools/README.md)

> **UnitCostLab Flagship Live-Data Recipe** · `POST /v1/recipes/trademark-domain-social-handle-namespace-collision-preflight` · MCP `preflight_new_product_name_trademark_domain_package_collision` · **50 credits (`$0.50`)** · Errors (`400/401/402/409/413/429/503`) = **`$0.00`**

## Overview

Use before naming a startup or SaaS product to check RDAP domains, App Store, npm/PyPI squatting, SERP hygiene, and brand collisions. Requires proposed_brand_name and software_or_goods_class. Returns 6-dimension namespace collision matrix, npm/PyPI hijack risk, SERP/LLM check, and rebrand veto. $0.50/call ($0 on errors). Multi-namespace naming preflight only; not a formal USPTO attorney opinion.

- **Domain**: Brand Naming Clearance, RDAP Domain, App Store, npm/PyPI & SERP Hygiene
- **Built For**: Founders, product managers, and IP teams validating a new brand or developer-tool name across 6 namespaces before launch or trademark filing
- **Latency Target**: 5–22s live RDAP × npm/PyPI × Apple App Store × brand search × Google SERP × LLM prior
- **Portal Page**: https://api.unitcostlab.com/recipes/trademark-domain-social-handle-namespace-collision-preflight
- **Dedicated Remote MCP**: `https://api.unitcostlab.com/mcp/recipes/trademark-domain-social-handle-namespace-collision-preflight`
- **Bundle Remote MCP**: `https://api.unitcostlab.com/mcp/recipes`
- **OpenAPI 3.1 Spec**: https://api.unitcostlab.com/openapi/recipes/trademark-domain-social-handle-namespace-collision-preflight.json

## Input Parameters

| Field | Type | Required | Description |
|---|---|---|---|
| `proposed_brand_name` | string | yes | Candidate brand, startup, or software product name to preflight across 6 namespaces (e.g. "Cursor"). |
| `software_or_goods_class` | string | yes | Product category or Nice trademark class (e.g. "AI developer software Class 9 / 42"). |
| `preferred_tlds` | array | no | Up to 3 TLDs to inspect via authoritative RDAP (default ["com", "ai"]). |
| `check_package_registries` | boolean | no | Whether to check npm and PyPI root package availability for developer/software supply-chain collisions (default true). |

## Data Sources & Composition

Delivery requires independent external evidence across multiple live sources. Missing required evidence without a verified fallback returns HTTP 503 at zero charge. Check source provenance, coverage and limitations before acting.

### Live Market Data Sources

- Google Search Results
- Global Brand Identity Directory
- Apple App Store Catalog Search
- ChatGPT Live Answer

### Official, Public & Analytical Sources

- Authoritative RDAP Domain Registration Lookup
- npm Package Registry API
- PyPI Package JSON API
- GitHub Namespace Lookup API

## Example Request

```bash
curl -sS -X POST https://api.unitcostlab.com/v1/recipes/trademark-domain-social-handle-namespace-collision-preflight \
  -H "Authorization: Bearer $UNITCOSTLAB_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  --data-raw '{"proposed_brand_name":"Cursor","software_or_goods_class":"AI developer software Class 9 / 42","preferred_tlds":["com","ai"],"check_package_registries":true}'
```

## Example Input

```json
{
  "proposed_brand_name": "Cursor",
  "software_or_goods_class": "AI developer software Class 9 / 42",
  "preferred_tlds": [
    "com",
    "ai"
  ],
  "check_package_registries": true
}
```

## Sanitized Sample Output (Illustrative · `$0.00`)

> Illustrative sanitized response schema example (also readable free via MCP resource `unitcostlab://recipes/trademark-domain-social-handle-namespace-collision-preflight/sample`). Run a live call for real-time market values.

```json
{
  "proposed_brand_name": "Cursor",
  "canonical_slug": "sample_canonical_slug",
  "software_or_goods_class": "AI developer software Class 9 / 42",
  "verdict": "REBRAND_BEFORE_LAUNCH_VETO",
  "hard_veto_triggered": false,
  "hard_veto_code": "NAMESPACE_COLLISION_REBRAND_VETO",
  "namespace_coverage": {
    "checked_clear": [
      "sample_checked_clear_0"
    ],
    "collision_detected": [
      "sample_collision_detected_0"
    ],
    "unverified_not_queried": [
      "sample_unverified_not_queried_0"
    ],
    "formal_trademark_registry_checked": false,
    "legal_trademark_review_required": false
  },
  "six_dimension_matrix": {
    "domain_rdap": [
      {
        "domain": "example.com",
        "registered": false,
        "registrar": "sample_registrar",
        "created_at": "sample_created_at"
      }
    ],
    "package_registries": {
      "npm_taken": false,
      "npm_owner_or_desc": "sample_npm_owner_or_desc",
      "pypi_taken": false,
      "pypi_owner_or_desc": "sample_pypi_owner_or_desc",
      "github_org_or_user_taken": false,
      "github_owner_or_desc": "sample_github_owner_or_desc",
      "supply_chain_typosquat_risk": false
    },
    "app_store_collisions": [
      {
        "app_title": "sample_app_title",
        "developer": "sample_developer",
        "exact_name_collision": false
      }
    ],
    "brand_directory_matches": [
      {
        "name": "sample_name",
        "domain": "example.com",
        "exact_match": false
      }
    ],
    "serp_semantic_hygiene": {
      "serp_results_checked": 12,
      "exact_brand_hits_in_top10": 12,
      "adult_or_grey_contamination_detected": false,
      "contaminated_snippets": [
        "sample_contaminated_snippets_0"
      ]
    },
    "llm_prior_association": {
      "checked": false,
      "existing_entity_recognized": false,
      "contamination_flag": false,
      "summary_excerpt": "sample_summary_excerpt"
    }
  },
  "defensive_lock_checklist": [
    "sample_defensive_lock_checklist"
  ],
  "verdict_rationale": "sample_verdict_rationale",
  "sources": [
    {
      "source": "Google Search Results",
      "kind": "live_market_data",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    },
    {
      "source": "Global Brand Identity Directory",
      "kind": "live_market_data",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    },
    {
      "source": "Authoritative RDAP Domain Registration Lookup",
      "kind": "official_live",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    }
  ],
  "meta": {
    "recipe_id": "R86",
    "schema_version": "1.0",
    "generated_at": "2026-12-20T12:00:00.000Z",
    "latency_ms": 2180,
    "cache_hits": 0,
    "sources_succeeded": 4,
    "sources_total": 4,
    "distinct_providers_succeeded": 2,
    "evidence_grade": "MULTI_SOURCE_FULL",
    "report_id": "R86-sample-001"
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
    "name": "preflight_new_product_name_trademark_domain_package_collision",
    "arguments": {
      "proposed_brand_name": "Cursor",
      "software_or_goods_class": "AI developer software Class 9 / 42",
      "preferred_tlds": [
        "com",
        "ai"
      ],
      "check_package_registries": true
    }
  }
}
```

## Billing & Fail-Closed Contract

- Valid HTTP 200 results debit **50 credits** (`$0.50` list) or settle via x402 Base Mainnet USDC.
- Multi-source verification fails closed with cached/live provenance stamps on every delivered report.
- Validation failures (`400`), auth failures (`401`/`402`), duplicate `Idempotency-Key` (`409`), rate limits (`429`), and unconfigured/unavailable upstream feeds (`503`) always charge **`$0.00`**.
