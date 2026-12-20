# R18: B2B Enterprise Account Attack Brief (Tech Stack × Funding × Hiring × G2)

[Recipe index](./README.md) · [Supporting API reference](../tools/README.md)

> **UnitCostLab Flagship Live-Data Recipe** · `POST /v1/recipes/b2b-account-attack-brief` · MCP `build_b2b_account_attack_brief` · **60 credits (`$0.60`)** · Errors (`400/401/402/409/413/429/503`) = **`$0.00`**

## Overview

Use before outbound enterprise sales or ABM pitches to map a target company tech stack, funding runway, hiring focus and buyer pain. Requires company domain (optional company_name and product_pitch_category). Fuses domain tech-stack detection, Fundable funding, LinkedIn headcount/jobs, G2 reviews and Ahrefs DR into a targeted attack brief. $0.60/call ($0 on errors). Not for KYB supplier sanctions screening or personal lead emails.

- **Domain**: B2B Revenue Intelligence & ABM Research
- **Built For**: Enterprise AEs, RevOps teams, B2B growth marketers, and autonomous outbound sales agents
- **Latency Target**: 4–14s live multi-source
- **Portal Page**: https://api.unitcostlab.com/recipes/b2b-account-attack-brief
- **Dedicated Remote MCP**: `https://api.unitcostlab.com/mcp/recipes/b2b-account-attack-brief`
- **Bundle Remote MCP**: `https://api.unitcostlab.com/mcp/recipes`
- **OpenAPI 3.1 Spec**: https://api.unitcostlab.com/openapi/recipes/b2b-account-attack-brief.json

## Input Parameters

| Field | Type | Required | Description |
|---|---|---|---|
| `domain` | string | yes | Target B2B enterprise account website domain (e.g. "datadoghq.com" or "cloudflare.com"). |
| `company_name` | string | no | Optional display or legal name of the target account (defaults to domain label). |
| `product_pitch_category` | string | no | Optional solution category you are pitching (e.g. "observability", "CRM", "payments") to tailor displacement hooks. |
| `active_rfp_notice` | string | no | Optional verified active RFP or public procurement notice for this account, which overrides low-priority momentum baselines. |

## Data Sources & Composition

Delivery requires independent external evidence across multiple live sources. Missing required evidence without a verified fallback returns HTTP 503 at zero charge. Check source provenance, coverage and limitations before acting.

### Live Market Data Sources

- Web Technology Stack Detection
- LinkedIn Company Profiles
- Similarweb Web Traffic
- G2 Software Profile
- Fundable Startup Profiles
- Ahrefs Domain Authority Metrics
- LinkedIn Job Postings

### Official, Public & Analytical Sources

- Deterministic enterprise buying-window & outbound displacement hook engine

## Example Request

```bash
curl -sS -X POST https://api.unitcostlab.com/v1/recipes/b2b-account-attack-brief \
  -H "Authorization: Bearer $UNITCOSTLAB_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  --data-raw '{"domain":"cloudflare.com","company_name":"Cloudflare","product_pitch_category":"observability"}'
```

## Example Input

```json
{
  "domain": "cloudflare.com",
  "company_name": "Cloudflare",
  "product_pitch_category": "observability"
}
```

## Sanitized Sample Output (Illustrative · `$0.00`)

> Illustrative sanitized response schema example (also readable free via MCP resource `unitcostlab://recipes/b2b-account-attack-brief/sample`). Run a live call for real-time market values.

```json
{
  "verdict": "HIGH_PRIORITY_BUYING_WINDOW",
  "domain": "cloudflare.com",
  "company_name": "Cloudflare",
  "summary": "Sanitized illustrative sample: 3,950+ staff, 84 open engineering/security roles, DR 93 and active enterprise stack signals indicate an open procurement window.",
  "account_intelligence": {
    "employee_count": 3950,
    "open_jobs_count": 84,
    "hiring_departments": [
      "Engineering",
      "Security",
      "Enterprise Sales"
    ],
    "total_funding_usd": 332000000,
    "latest_round": "Post-IPO",
    "latest_valuation_usd": 32000000000,
    "domain_rating": 93,
    "monthly_web_visits": 41200000,
    "g2_rating": 4.7,
    "g2_reviews": 3120
  },
  "tech_stack": {
    "detected_count": 28,
    "technologies": [
      "Cloudflare Workers",
      "Salesforce",
      "Marketo",
      "Snowflake",
      "Okta"
    ],
    "categories": [
      "CDN & Edge",
      "CRM",
      "Marketing Automation",
      "Data Warehouse",
      "IAM"
    ]
  },
  "outbound_hooks": [
    "Active hiring in Security & Enterprise Sales signals Q1/Q2 tooling budget expansion.",
    "G2 reviewer notes cite multi-account policy management complexity—lead with automated governance."
  ],
  "limitations": [
    "Illustrative sanitized sample output. Run a live call for current hiring and tech-stack signals."
  ],
  "sources": [
    {
      "source": "Web Technology Stack Detection",
      "kind": "live_market_data",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    },
    {
      "source": "LinkedIn Company Profiles",
      "kind": "live_market_data",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    },
    {
      "source": "Similarweb Traffic Estimates",
      "kind": "live_market_data",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    },
    {
      "source": "G2 Product & Reviews",
      "kind": "live_market_data",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    }
  ],
  "meta": {
    "recipe_id": "R18",
    "schema_version": "1.0",
    "generated_at": "2026-12-20T12:00:00.000Z",
    "latency_ms": 2180,
    "cache_hits": 0,
    "sources_succeeded": 4,
    "sources_total": 4,
    "distinct_providers_succeeded": 3,
    "evidence_grade": "MULTI_SOURCE_FULL",
    "report_id": "R18-sample-001"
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
    "name": "build_b2b_account_attack_brief",
    "arguments": {
      "domain": "cloudflare.com",
      "company_name": "Cloudflare",
      "product_pitch_category": "observability"
    }
  }
}
```

## Billing & Fail-Closed Contract

- Valid HTTP 200 results debit **60 credits** (`$0.60` list) or settle via x402 Base Mainnet USDC.
- Multi-source verification fails closed with cached/live provenance stamps on every delivered report.
- Validation failures (`400`), auth failures (`401`/`402`), duplicate `Idempotency-Key` (`409`), rate limits (`429`), and unconfigured/unavailable upstream feeds (`503`) always charge **`$0.00`**.
