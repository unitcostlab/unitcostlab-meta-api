# R02: Company & Supplier Live Multi-Source Due Diligence Dossier

[Recipe index](./README.md) · [Supporting API reference](../tools/README.md)

> **UnitCostLab Flagship Live-Data Recipe** · `POST /v1/recipes/company-live-due-diligence` · MCP `audit_company_live_due_diligence` · **25 credits (`$0.25`)** · Errors (`400/401/402/409/413/429/503`) = **`$0.00`**

## Overview

Use when vetting a B2B supplier, vendor or counterparty for KYB before wiring a deposit: LinkedIn headcount/hiring, web traffic, domain age, DNS SPF/DMARC, customs and OFAC/UFLPA sanctions. Supply domain and/or company_name (optional country, include_trade_signals). Fuses LinkedIn, Similarweb, Tendata customs, RDAP & OFAC/UFLPA into a PASS/VERIFY/HOLD verdict. $0.25/call ($0 on errors). Not wire approval; $0 HTTP 503 if feeds fail.

- **Domain**: B2B Counterparty & Supplier Verification
- **Built For**: Procurement agents, AP fraud teams, B2B marketplaces & KYB workflows
- **Latency Target**: 2–6s live multi-source
- **Portal Page**: https://api.unitcostlab.com/recipes/company-live-due-diligence
- **Dedicated Remote MCP**: `https://api.unitcostlab.com/mcp/recipes/company-live-due-diligence`
- **Bundle Remote MCP**: `https://api.unitcostlab.com/mcp/recipes`
- **OpenAPI 3.1 Spec**: https://api.unitcostlab.com/openapi/recipes/company-live-due-diligence.json

## Input Parameters

| Field | Type | Required | Description |
|---|---|---|---|
| `domain` | string | no | Public company website domain to audit (e.g. cloudflare.com). Provide domain and/or company_name. |
| `company_name` | string | no | Legal or trade name of the supplier/counterparty to verify across LinkedIn, sanctions & trade logs. |
| `country` | string | no | Optional 2-letter ISO country code (e.g. CN, US, DE) for context and trade lookup. |
| `include_trade_signals` | boolean | no | Set true to probe zero-cost Tendata customs importer/exporter count when company_name is given. |
| `declared_payee_name` | string | no | Optional bank beneficiary / payee name on the invoice to cross-check against the contracting company. |
| `declared_manufacturer_name` | string | no | Optional claimed producing factory name when different from the contracting exporter. |

## Data Sources & Composition

Delivery requires independent external evidence across multiple live sources. Missing required evidence without a verified fallback returns HTTP 503 at zero charge. Check source provenance, coverage and limitations before acting.

### Live Market Data Sources

- LinkedIn Company Profiles
- Similarweb Web Traffic
- LinkedIn Job Postings
- Tendata Global Trade Directory
- Tendata Customs Shipment Records

### Official, Public & Analytical Sources

- Live DNS (MX/SPF/DMARC)
- Live RDAP Domain Age
- DHS UFLPA & OFAC SDN Sanctions Store

## Example Request

```bash
curl -sS -X POST https://api.unitcostlab.com/v1/recipes/company-live-due-diligence \
  -H "Authorization: Bearer $UNITCOSTLAB_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  --data-raw '{"domain":"cloudflare.com","company_name":"Cloudflare","country":"US","include_trade_signals":true}'
```

## Example Input

```json
{
  "domain": "cloudflare.com",
  "company_name": "Cloudflare",
  "country": "US",
  "include_trade_signals": true
}
```

## Sanitized Sample Output (Illustrative · `$0.00`)

> Illustrative sanitized response schema example (also readable free via MCP resource `unitcostlab://recipes/company-live-due-diligence/sample`). Run a live call for real-time market values.

```json
{
  "verdict": "PASS_LOW_RISK",
  "summary": "Illustrative sanitized R02 (R02 Company Due Diligence) sample report. Call /v1/recipes/company-live-due-diligence for live data.",
  "entity_profile": {
    "input_domain": "example.com",
    "input_company_name": "sample_input_company_name",
    "linkedin_name": "sample_linkedin_name",
    "linkedin_website_domain": "example.com",
    "employee_count": 12,
    "open_jobs_count": 12,
    "monthly_web_visits": 12,
    "global_web_rank": 12,
    "customs_trade_rows": 12
  },
  "infrastructure_and_sanctions": {
    "domain_age_days": 12,
    "mx_valid": false,
    "spf_present": false,
    "dmarc_present": false,
    "sanctions_hit": false,
    "sanctions_lists": [
      "sample_sanctions_lists_0"
    ]
  },
  "cross_source_conflicts": [
    "sample_cross_source_conflicts_0"
  ],
  "coverage_gaps": [
    "Illustrative sanitized sample output. Execute a live call for real-time market values."
  ],
  "counterparty_roles": {
    "contracting_entity": "sample_contracting_entity",
    "declared_payee": "sample_declared_payee",
    "payee_matches_contracting": false,
    "exporter_verified_rows": 12,
    "declared_manufacturer": "sample_declared_manufacturer",
    "unresolved_links": [
      "sample_unresolved_links_0"
    ],
    "conflict_veto": false
  },
  "sources": [
    {
      "source": "LinkedIn Company Profiles",
      "kind": "live_market_data",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    },
    {
      "source": "Similarweb Web Traffic",
      "kind": "live_market_data",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    },
    {
      "source": "Live DNS (MX/SPF/DMARC)",
      "kind": "official_live",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    }
  ],
  "meta": {
    "recipe_id": "R02",
    "schema_version": "1.0",
    "generated_at": "2026-12-20T12:00:00.000Z",
    "latency_ms": 2180,
    "cache_hits": 0,
    "sources_succeeded": 4,
    "sources_total": 4,
    "distinct_providers_succeeded": 2,
    "evidence_grade": "MULTI_SOURCE_FULL",
    "report_id": "R02-sample-001"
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
    "name": "audit_company_live_due_diligence",
    "arguments": {
      "domain": "cloudflare.com",
      "company_name": "Cloudflare",
      "country": "US",
      "include_trade_signals": true
    }
  }
}
```

## Billing & Fail-Closed Contract

- Valid HTTP 200 results debit **25 credits** (`$0.25` list) or settle via x402 Base Mainnet USDC.
- Multi-source verification fails closed with cached/live provenance stamps on every delivered report.
- Validation failures (`400`), auth failures (`401`/`402`), duplicate `Idempotency-Key` (`409`), rate limits (`429`), and unconfigured/unavailable upstream feeds (`503`) always charge **`$0.00`**.
