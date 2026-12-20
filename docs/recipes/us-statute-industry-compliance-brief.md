# R42: US Federal/State Statute & Live Recall Compliance Brief

[Recipe index](./README.md) · [Supporting API reference](../tools/README.md)

> **UnitCostLab Flagship Live-Data Recipe** · `POST /v1/recipes/us-statute-industry-compliance-brief` · MCP `audit_us_statute_compliance_brief` · **55 credits (`$0.55`)** · Errors (`400/401/402/409/413/429/503`) = **`$0.00`**

## Overview

Use when verifying US statute/CFR citations alongside live CPSC/FDA recalls and enforcement alerts. Requires product_or_topic (citations auto-inferred if omitted; optional citations, state, agency_focus). Fuses US statutory text, Exa regulatory guidance and CPSC/openFDA recall APIs into a cited compliance brief. $0.55/call ($0 on errors). Not for formal legal representation, non-US statutory codes, or patent prior-art searches.

- **Domain**: US Legal, Regulatory & Product Safety Compliance
- **Built For**: Compliance counsel, regulatory ops teams, and US consumer/healthcare importers
- **Latency Target**: 4–14s live US Statutes × Exa × CPSC/openFDA compliance brief
- **Portal Page**: https://api.unitcostlab.com/recipes/us-statute-industry-compliance-brief
- **Dedicated Remote MCP**: `https://api.unitcostlab.com/mcp/recipes/us-statute-industry-compliance-brief`
- **Bundle Remote MCP**: `https://api.unitcostlab.com/mcp/recipes`
- **OpenAPI 3.1 Spec**: https://api.unitcostlab.com/openapi/recipes/us-statute-industry-compliance-brief.json

## Input Parameters

| Field | Type | Required | Description |
|---|---|---|---|
| `citations` | array | no | Optional 1 to 4 US federal or state Bluebook statutory/CFR citations (e.g. ["16 C.F.R. 1213", "15 U.S.C. 2063"]). Auto-inferred from product_or_topic when omitted. |
| `product_or_topic` | string | yes | Regulated product category or compliance topic for Exa enforcement search and live CPSC/FDA recall lookup (e.g. "lithium battery infant monitor"). |
| `state` | string | no | Optional lowercase two-letter US state jurisdiction (e.g. "ca", "ny") when resolving state-specific statutory citations. |
| `agency_focus` | string | no | Regulatory recall feed focus: "auto" (checks CPSC + FDA), "cpsc" (consumer goods), "fda" (food/drug/device), or "ftc". |

## Data Sources & Composition

Delivery requires independent external evidence across multiple live sources. Missing required evidence without a verified fallback returns HTTP 503 at zero charge. Check source provenance, coverage and limitations before acting.

### Live Market Data Sources

- U.S. Federal Statutes & CFR Index
- Semantic Web Research Index

### Official, Public & Analytical Sources

- CPSC SaferProducts Official Recalls API
- openFDA Enforcement Reports API

## Example Request

```bash
curl -sS -X POST https://api.unitcostlab.com/v1/recipes/us-statute-industry-compliance-brief \
  -H "Authorization: Bearer $UNITCOSTLAB_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  --data-raw '{"citations":["16 C.F.R. 1213","15 U.S.C. 2063"],"product_or_topic":"bunk bed guardrail consumer safety","agency_focus":"cpsc"}'
```

## Example Input

```json
{
  "citations": [
    "16 C.F.R. 1213",
    "15 U.S.C. 2063"
  ],
  "product_or_topic": "bunk bed guardrail consumer safety",
  "agency_focus": "cpsc"
}
```

## Sanitized Sample Output (Illustrative · `$0.00`)

> Illustrative sanitized response schema example (also readable free via MCP resource `unitcostlab://recipes/us-statute-industry-compliance-brief/sample`). Run a live call for real-time market values.

```json
{
  "verdict": "ACTIVE_RECALL_OR_ENFORCEMENT_RISK",
  "product_or_topic": "bunk bed guardrail consumer safety",
  "summary": "Illustrative sanitized R42 (US Statute & Recall Brief) sample report. Call /v1/recipes/us-statute-industry-compliance-brief for live data.",
  "statute_verification": {
    "requested_count": 12,
    "resolved_count": 12,
    "citations": [
      {
        "citation": "sample_citation",
        "resolved": false,
        "title_or_heading": "sample_title_or_heading",
        "jurisdiction": "sample_jurisdiction",
        "snippet": "sample_snippet"
      }
    ]
  },
  "enforcement_and_recalls": {
    "cpsc_recalls_found": 12,
    "fda_enforcements_found": 12,
    "exa_regulatory_articles": 12,
    "recent_alerts": [
      {
        "source": "sample_source",
        "title": "sample_title",
        "date": "2026-12-20",
        "url": "https://example.com/public-evidence"
      }
    ]
  },
  "limitations": [
    "Illustrative sanitized sample output. Execute a live call for real-time market values."
  ],
  "sources": [
    {
      "source": "U.S. Federal Statutes & CFR Index",
      "kind": "live_market_data",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    },
    {
      "source": "Semantic Web Research Index",
      "kind": "live_market_data",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    },
    {
      "source": "CPSC SaferProducts Official Recalls API",
      "kind": "official_live",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    }
  ],
  "meta": {
    "recipe_id": "R42",
    "schema_version": "1.0",
    "generated_at": "2026-12-20T12:00:00.000Z",
    "latency_ms": 2180,
    "cache_hits": 0,
    "sources_succeeded": 4,
    "sources_total": 4,
    "distinct_providers_succeeded": 2,
    "evidence_grade": "MULTI_SOURCE_FULL",
    "report_id": "R42-sample-001"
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
    "name": "audit_us_statute_compliance_brief",
    "arguments": {
      "citations": [
        "16 C.F.R. 1213",
        "15 U.S.C. 2063"
      ],
      "product_or_topic": "bunk bed guardrail consumer safety",
      "agency_focus": "cpsc"
    }
  }
}
```

## Billing & Fail-Closed Contract

- Valid HTTP 200 results debit **55 credits** (`$0.55` list) or settle via x402 Base Mainnet USDC.
- Multi-source verification fails closed with cached/live provenance stamps on every delivered report.
- Validation failures (`400`), auth failures (`401`/`402`), duplicate `Idempotency-Key` (`409`), rate limits (`429`), and unconfigured/unavailable upstream feeds (`503`) always charge **`$0.00`**.
