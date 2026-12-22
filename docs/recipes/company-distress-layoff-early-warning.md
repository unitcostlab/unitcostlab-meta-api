# R67: Company Operational Distress, Restructuring & Layoff Early-Warning Radar

[Recipe index](./README.md) · [Supporting API reference](../tools/README.md)

> **UnitCostLab Flagship Live-Data Recipe** · `POST /v1/recipes/company-distress-layoff-early-warning` · MCP `audit_company_distress_layoff_risk` · **79 credits (`$0.79`)** · Errors (`400/401/402/409/413/429/503`) = **`$0.00`**

## Overview

Use before signing an enterprise vendor contract or executive offer to test multi-channel layoff and distress signals under Holm-Bonferroni FWER. Requires company_name and domain (optional ticker, issuer_cik). Returns confirmed vs noise-rejected distress verdict, ATS/hiring/traffic/SEC 8-K 2.05 telemetry, and Holm p-values. $0.79/call ($0 on errors). Operational distress and layoff signals only; not credit rating or legal advice.

- **Domain**: Enterprise Counterparty Credit, Hiring Freeze & Restructuring Risk
- **Built For**: Enterprise buyers, job candidates, and credit/equity analysts vetting companies for silent layoffs or operational distress
- **Latency Target**: 5–22s live ATS × LinkedIn × Apollo × Indeed × traffic × SEC 8-K Item 2.05
- **Portal Page**: https://api.unitcostlab.com/recipes/company-distress-layoff-early-warning
- **Dedicated Remote MCP**: `https://api.unitcostlab.com/mcp/recipes/company-distress-layoff-early-warning`
- **Bundle Remote MCP**: `https://api.unitcostlab.com/mcp/recipes`
- **OpenAPI 3.1 Spec**: https://api.unitcostlab.com/openapi/recipes/company-distress-layoff-early-warning.json

## Input Parameters

| Field | Type | Required | Description |
|---|---|---|---|
| `company_name` | string | yes | Company legal or brand name to audit for operational distress and layoff risk (e.g. "Intel", "Snowflake", "Block"). |
| `domain` | string | yes | Primary company web domain (e.g. "intel.com", "snowflake.com"). |
| `ticker` | string | no | Optional US stock ticker to unlock official SEC EDGAR 8-K Item 2.05 restructuring filings, Form 4, and news. |
| `issuer_cik` | string | no | Optional numeric SEC EDGAR CIK override. |
| `ats_board_slug` | string | no | Optional Greenhouse or Lever job board slug override (defaults to company domain stem). |
| `ats_platform` | string | no | ATS job board probe mode: "auto" (both Greenhouse and Lever), "greenhouse", or "lever". |
| `linkedin_slug` | string | no | Optional LinkedIn company slug override. |
| `historical_headcount_series` | array | no | Optional historical quarterly/monthly headcount or open-req series to run CUSUM contraction drift testing. |

## Data Sources & Composition

Delivery requires independent external evidence across multiple live sources. Missing required evidence without a verified fallback returns HTTP 503 at zero charge. Check source provenance, coverage and limitations before acting.

### Live Market Data Sources

- LinkedIn Job Postings
- B2B Organization Firmographics
- Similarweb Web Traffic
- Greenhouse Corporate ATS Job Board
- Lever Corporate ATS Job Board
- LinkedIn Company Profiles
- Indeed Employee Reviews
- SEC Form 4 Insider Filings
- Finviz News & Sentiment

### Official, Public & Analytical Sources

- SEC EDGAR Submissions API (Form 8-K Item 2.05 restructuring & Item 5.02 exec departures)
- Deterministic Holm-Bonferroni FWER, CUSUM drift, and Manski bounds kernels

## Example Request

```bash
curl -sS -X POST https://api.unitcostlab.com/v1/recipes/company-distress-layoff-early-warning \
  -H "Authorization: Bearer $UNITCOSTLAB_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  --data-raw '{"company_name":"Intel","domain":"intel.com","ticker":"INTC"}'
```

## Example Input

```json
{
  "company_name": "Intel",
  "domain": "intel.com",
  "ticker": "INTC"
}
```

## Sanitized Sample Output (Illustrative · `$0.00`)

> Illustrative sanitized response schema example (also readable free via MCP resource `unitcostlab://recipes/company-distress-layoff-early-warning/sample`). Run a live call for real-time market values.

```json
{
  "verdict": "HIGH_DISTRESS_CONFIRMED",
  "company_name": "Intel",
  "domain": "intel.com",
  "summary": "Illustrative sanitized R67 (Distress & Layoff Radar) sample report. Call /v1/recipes/company-distress-layoff-early-warning for live data.",
  "orthogonal_telemetry": {
    "estimated_headcount": 12,
    "ats_open_roles": 12,
    "linkedin_active_jobs": 12,
    "openings_per_1000_employees": 15,
    "indeed_layoff_mention_pct": 24.5,
    "web_monthly_visits": 12,
    "web_traffic_mom_pct": 24.5,
    "sec_8k_item_205_count_180d": 12,
    "sec_8k_item_502_count_180d": 12,
    "insider_net_usd": 49.99
  },
  "holm_bonferroni_audit": {
    "family_wise_alpha": 15,
    "tested_channels": 12,
    "raw_adverse_p05_count": 12,
    "holm_adverse_significant_count": 12,
    "channels": [
      {
        "id": "sample_id",
        "raw_p_value": 15,
        "adjusted_p_value": 15,
        "significant": false,
        "direction": "ADVERSE"
      }
    ]
  },
  "drift_and_partial_id": {
    "cusum_contraction_triggered": false,
    "cusum_normalized_peak": 15,
    "observed_channels": 12,
    "unobserved_channels": 12,
    "manski_distress_lower_0_100": 15,
    "manski_distress_upper_0_100": 15,
    "highest_voi_missing_channel": "sample_highest_voi_missing_chan"
  },
  "risk_flags": [
    "Illustrative sanitized sample output. Execute a live call for real-time market values."
  ],
  "limitations": [
    "Illustrative sanitized sample output. Execute a live call for real-time market values."
  ],
  "sources": [
    {
      "source": "LinkedIn Job Postings",
      "kind": "live_market_data",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    },
    {
      "source": "B2B Organization Firmographics",
      "kind": "live_market_data",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    },
    {
      "source": "SEC EDGAR Submissions API (Form 8-K Item 2.05 restructuring & Item 5.02 exec departures)",
      "kind": "official_live",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    }
  ],
  "meta": {
    "recipe_id": "R67",
    "schema_version": "1.0",
    "generated_at": "2026-12-20T12:00:00.000Z",
    "latency_ms": 2180,
    "cache_hits": 0,
    "sources_succeeded": 4,
    "sources_total": 4,
    "distinct_providers_succeeded": 2,
    "evidence_grade": "MULTI_SOURCE_FULL",
    "report_id": "R67-sample-001"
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
    "name": "audit_company_distress_layoff_risk",
    "arguments": {
      "company_name": "Intel",
      "domain": "intel.com",
      "ticker": "INTC"
    }
  }
}
```

## Billing & Fail-Closed Contract

- Valid HTTP 200 results debit **79 credits** (`$0.79` list) or settle via x402 Base Mainnet USDC.
- Multi-source verification fails closed with cached/live provenance stamps on every delivered report.
- Validation failures (`400`), auth failures (`401`/`402`), duplicate `Idempotency-Key` (`409`), rate limits (`429`), and unconfigured/unavailable upstream feeds (`503`) always charge **`$0.00`**.
