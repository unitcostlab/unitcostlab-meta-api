# R71: Fintech & Financial Institution CFPB Complaint Stability & Enforcement Audit

[Recipe index](./README.md) · [Supporting API reference](../tools/README.md)

> **UnitCostLab Flagship Live-Data Recipe** · `POST /v1/recipes/fintech-consumer-complaint-stability-audit` · MCP `audit_fintech_complaint_stability` · **55 credits (`$0.55`)** · Errors (`400/401/402/409/413/429/503`) = **`$0.00`**

## Overview

Use when vetting a US fintech, neobank, or lender for CFPB complaint surges, account-freeze defects, and federal enforcement exposure. Requires company_name (optional domain, app_store_id, google_play_id). Returns CFPB CUSUM surge, Hill defect concentration, enforcement hits, and Holm-Bonferroni risk verdict. $0.55/call ($0 on errors). Consumer finance complaint-stability diagnostics only; not legal counsel.

- **Domain**: Consumer Finance Regulatory Risk, Product Reliability & BaaS Due Diligence
- **Built For**: BaaS bank partners, fintech investors, and enterprise compliance teams monitoring CFPB complaint surges and enforcement risk
- **Latency Target**: 5–24s live CFPB Complaints API × federal enforcement index × Trustpilot × Reddit/App reviews
- **Portal Page**: https://api.unitcostlab.com/recipes/fintech-consumer-complaint-stability-audit
- **Dedicated Remote MCP**: `https://api.unitcostlab.com/mcp/recipes/fintech-consumer-complaint-stability-audit`
- **Bundle Remote MCP**: `https://api.unitcostlab.com/mcp/recipes`
- **OpenAPI 3.1 Spec**: https://api.unitcostlab.com/openapi/recipes/fintech-consumer-complaint-stability-audit.json

## Input Parameters

| Field | Type | Required | Description |
|---|---|---|---|
| `company_name` | string | yes | US fintech, bank, lender, or consumer financial institution name (e.g. "Chime", "Robinhood", "SoFi", "PayPal"). |
| `domain` | string | no | Optional primary consumer domain for Trustpilot review sentiment cross-check (e.g. "chime.com"). |
| `app_store_id` | string | no | Optional Apple App Store numeric product ID for iOS 1-star outage/freeze monitoring. |
| `google_play_id` | string | no | Optional Google Play package ID (e.g. "com.onedebit.chime") for Android review cross-check. |
| `include_federal_enforcement` | boolean | no | Whether to query federal CFPB/FTC/FDIC/OCC enforcement & supervisory action records (default true). |

## Data Sources & Composition

Delivery requires independent external evidence across multiple live sources. Missing required evidence without a verified fallback returns HTTP 503 at zero charge. Check source provenance, coverage and limitations before acting.

### Live Market Data Sources

- Semantic Web Research Index
- Reddit Discussions
- US Regulatory Statutes & Enforcement Actions
- Trustpilot Business Review Summary
- Apple App Store Reviews
- Google Play Store Reviews

### Official, Public & Analytical Sources

- CFPB Consumer Complaint Database Official API v1
- Deterministic CUSUM surge drift, Hill defect-diversity, and Holm-Bonferroni FWER kernels

## Example Request

```bash
curl -sS -X POST https://api.unitcostlab.com/v1/recipes/fintech-consumer-complaint-stability-audit \
  -H "Authorization: Bearer $UNITCOSTLAB_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  --data-raw '{"company_name":"Chime","domain":"chime.com","include_federal_enforcement":true}'
```

## Example Input

```json
{
  "company_name": "Chime",
  "domain": "chime.com",
  "include_federal_enforcement": true
}
```

## Sanitized Sample Output (Illustrative · `$0.00`)

> Illustrative sanitized response schema example (also readable free via MCP resource `unitcostlab://recipes/fintech-consumer-complaint-stability-audit/sample`). Run a live call for real-time market values.

```json
{
  "verdict": "REGULATORY_ENFORCEMENT_AND_SURGE_ALERT",
  "company_name": "Chime",
  "summary": "Illustrative sanitized R71 (Fintech Complaint Audit) sample report. Call /v1/recipes/fintech-consumer-complaint-stability-audit for live data.",
  "cfpb_complaint_telemetry": {
    "total_matched_complaints": 12,
    "sampled_recent_complaints": 12,
    "untimely_response_pct": 24.5,
    "monetary_relief_pct": 24.5,
    "monthly_cusum_surge_triggered": false,
    "monthly_cusum_normalized_peak": 15,
    "issue_effective_diversity_d1": 15,
    "top_issue_category": "sample_top_issue_category",
    "top_issue_share_pct": 24.5,
    "issue_concentration_band": "CRITICAL_SINGLE_POINT"
  },
  "regulatory_and_consumer_channels": {
    "federal_enforcement_hits": 12,
    "enforcement_web_press_hits": 12,
    "trustpilot_rating": 4.4,
    "app_1star_share_pct": 24.5,
    "reddit_freeze_chatter_pct": 24.5
  },
  "holm_bonferroni_gate": {
    "tested_channels": 12,
    "raw_adverse_p05_count": 12,
    "holm_adverse_significant_count": 12
  },
  "risk_flags": [
    "Illustrative sanitized sample output. Execute a live call for real-time market values."
  ],
  "limitations": [
    "Illustrative sanitized sample output. Execute a live call for real-time market values."
  ],
  "sources": [
    {
      "source": "Semantic Web Research Index",
      "kind": "live_market_data",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    },
    {
      "source": "Reddit Discussions",
      "kind": "live_market_data",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    },
    {
      "source": "CFPB Consumer Complaint Database Official API v1",
      "kind": "official_live",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    }
  ],
  "meta": {
    "recipe_id": "R71",
    "schema_version": "1.0",
    "generated_at": "2026-12-20T12:00:00.000Z",
    "latency_ms": 2180,
    "cache_hits": 0,
    "sources_succeeded": 4,
    "sources_total": 4,
    "distinct_providers_succeeded": 2,
    "evidence_grade": "MULTI_SOURCE_FULL",
    "report_id": "R71-sample-001"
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
    "name": "audit_fintech_complaint_stability",
    "arguments": {
      "company_name": "Chime",
      "domain": "chime.com",
      "include_federal_enforcement": true
    }
  }
}
```

## Billing & Fail-Closed Contract

- Valid HTTP 200 results debit **55 credits** (`$0.55` list) or settle via x402 Base Mainnet USDC.
- Multi-source verification fails closed with cached/live provenance stamps on every delivered report.
- Validation failures (`400`), auth failures (`401`/`402`), duplicate `Idempotency-Key` (`409`), rate limits (`429`), and unconfigured/unavailable upstream feeds (`503`) always charge **`$0.00`**.
