# R41: B2B Org Mail-Pattern, Activity & Funding Reachability Pack

[Recipe index](./README.md) · [Supporting API reference](../tools/README.md)

> **UnitCostLab Flagship Live-Data Recipe** · `POST /v1/recipes/b2b-decision-maker-verify-pack` · MCP `verify_b2b_org_reachability` · **65 credits (`$0.65`)** · Errors (`400/401/402/409/413/429/503`) = **`$0.00`**

## Overview

Use before B2B outbound sequences to verify corporate email patterns, decision makers, DNS MX/SPF/DMARC and funding. Requires root domain (optional company_name, department, linkedin_profile_url). Checks Hunter.io contacts, Apollo and DNS. LinkedIn profile activity or Fundable may supplement the result. $0.65/call ($0 on errors). Not for consumer emails, bulk scraping >10 contacts, or legal KYB sanctions.

- **Domain**: B2B Sales Ops & Outbound Verification
- **Built For**: RevOps teams, enterprise SDRs, and B2B outbound automation agents
- **Latency Target**: 4–14s live Hunter × Apollo × LinkedIn Activity × Fundable × DNS
- **Portal Page**: https://api.unitcostlab.com/recipes/b2b-decision-maker-verify-pack
- **Dedicated Remote MCP**: `https://api.unitcostlab.com/mcp/recipes/b2b-decision-maker-verify-pack`
- **Bundle Remote MCP**: `https://api.unitcostlab.com/mcp/recipes`
- **OpenAPI 3.1 Spec**: https://api.unitcostlab.com/openapi/recipes/b2b-decision-maker-verify-pack.json

## Input Parameters

| Field | Type | Required | Description |
|---|---|---|---|
| `domain` | string | yes | Target B2B company root domain (e.g. "cloudflare.com", "linear.app"). |
| `company_name` | string | no | Optional display name to improve Apollo and Fundable entity matching. |
| `department` | string | no | Optional Hunter.io department filter for decision-maker contact discovery. |
| `linkedin_profile_url` | string | no | Optional personal LinkedIn profile URL (https://www.linkedin.com/in/...) to verify recent posting activity. |

## Data Sources & Composition

Delivery requires independent external evidence across multiple live sources. Missing required evidence without a verified fallback returns HTTP 503 at zero charge. Check source provenance, coverage and limitations before acting.

### Live Market Data Sources

- Corporate Email Pattern Verification
- B2B Organization Firmographics
- Executive Public Profile Activity
- Fundable Startup Profiles

### Official, Public & Analytical Sources

- Live DNS MX, SPF & DMARC mail-deliverability check

## Example Request

```bash
curl -sS -X POST https://api.unitcostlab.com/v1/recipes/b2b-decision-maker-verify-pack \
  -H "Authorization: Bearer $UNITCOSTLAB_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  --data-raw '{"domain":"linear.app","company_name":"Linear","department":"executive"}'
```

## Example Input

```json
{
  "domain": "linear.app",
  "company_name": "Linear",
  "department": "executive"
}
```

## Sanitized Sample Output (Illustrative · `$0.00`)

> Illustrative sanitized response schema example (also readable free via MCP resource `unitcostlab://recipes/b2b-decision-maker-verify-pack/sample`). Run a live call for real-time market values.

```json
{
  "verdict": "HIGH_REACHABILITY_DECISION_READY",
  "domain": "linear.app",
  "company_name": "Linear",
  "reachability_score_0_to_100": 72,
  "summary": "Illustrative sanitized R41 (B2B Reachability Pack) sample report. Call /v1/recipes/b2b-decision-maker-verify-pack for live data.",
  "mail_and_contacts": {
    "email_pattern": "sample_email_pattern",
    "accept_all_catchall": false,
    "decision_makers_found": 12,
    "valid_verified_count": 12,
    "dns_has_mx": false,
    "dns_has_spf": false,
    "dns_has_dmarc": false,
    "top_contacts": [
      {
        "full_name": "sample_full_name",
        "position": "sample_position",
        "department": "executive",
        "seniority": "sample_seniority",
        "email_masked": "sample_email_masked",
        "verification_status": "sample_verification_status",
        "confidence": 12
      }
    ]
  },
  "org_and_activity": {
    "industry": "sample_industry",
    "estimated_employees": 12,
    "annual_revenue_usd": 49.99,
    "total_funding_usd": 49.99,
    "latest_funding_stage": "sample_latest_funding_stage",
    "linkedin_active_recently": false,
    "linkedin_last_activity_days": 12
  },
  "limitations": [
    "Illustrative sanitized sample output. Execute a live call for real-time market values."
  ],
  "sources": [
    {
      "source": "Corporate Email Pattern Verification",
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
      "source": "Live DNS MX, SPF & DMARC mail-deliverability check",
      "kind": "official_live",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    }
  ],
  "meta": {
    "recipe_id": "R41",
    "schema_version": "1.0",
    "generated_at": "2026-12-20T12:00:00.000Z",
    "latency_ms": 2180,
    "cache_hits": 0,
    "sources_succeeded": 4,
    "sources_total": 4,
    "distinct_providers_succeeded": 2,
    "evidence_grade": "MULTI_SOURCE_FULL",
    "report_id": "R41-sample-001"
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
    "name": "verify_b2b_org_reachability",
    "arguments": {
      "domain": "linear.app",
      "company_name": "Linear",
      "department": "executive"
    }
  }
}
```

## Billing & Fail-Closed Contract

- Valid HTTP 200 results debit **65 credits** (`$0.65` list) or settle via x402 Base Mainnet USDC.
- Multi-source verification fails closed with cached/live provenance stamps on every delivered report.
- Validation failures (`400`), auth failures (`401`/`402`), duplicate `Idempotency-Key` (`409`), rate limits (`429`), and unconfigured/unavailable upstream feeds (`503`) always charge **`$0.00`**.
