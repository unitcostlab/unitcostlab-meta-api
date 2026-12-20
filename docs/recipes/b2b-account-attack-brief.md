# R18: B2B Enterprise Account Attack Brief (Tech Stack × Funding × Hiring × G2)

[Recipe index](./README.md) · [Supporting API reference](../tools/README.md)

> **UnitCostLab Flagship Live-Data Recipe** · `POST /v1/recipes/b2b-account-attack-brief` · MCP `build_b2b_account_attack_brief` · **60 credits (`$0.60`)** · Upstream Cost Cap `$0.1200` · Errors (`400/401/402/409/413/429/503`) = **`$0.00`**

## Overview

Use before outbound enterprise sales or ABM pitches to map a target company tech stack, funding runway, hiring focus and buyer pain. Requires company domain (optional company_name and product_pitch_category). Fuses DataForSEO tech stack, Fundable funding, LinkedIn headcount/jobs, G2 reviews and Ahrefs DR into a targeted attack brief. $0.60/call ($0 on errors). Not for KYB supplier sanctions screening or personal lead emails.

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

## Monid Ingredients

Delivery requires two independent external sources. Missing required evidence without a verified fallback returns HTTP 503 at zero charge. Check source receipts, coverage and decision limits before acting.

| Ingredient ID | Provider Endpoint | Role | Unit USD | Locked Route | Purpose |
|---|---|---|---:|---|---|
| `dataforseo_domain_tech` | `dataforseo:/domain/domain-technologies` | Required | `$0.012` | `default` | DataForSEO detected domain technology stack tree (CMS, analytics, CRM, CDN, ecommerce, ads) |
| `linkedin_company` | `litescrape:/linkedin/company` | Required | `$0.00015` | `default` | LinkedIn company profile, employee headcount, HQ & website consistency |
| `similarweb_overview` | `anyapi:/similarweb.overview` | Required | `$0.00081` | `albatross` | Similarweb monthly visits, global rank & traffic footprint (locked route: albatross) |
| `g2_profile` | `everyinfra:/g2/profile` | Required | `$0.001389` | `default` | G2 SaaS product rating, review count & category positioning |
| `fundable_company` | `fundable:/company` | Optional | `$0.06` | `default` | Fundable company profile: funding rounds, total raised, latest valuation, investors and headcount |
| `ahrefs_domain_rating` | `ahrefs:/site-explorer/domain-rating` | Optional | `$0.00129` | `default` | Ahrefs Domain Rating (0-100) and global link-authority rank for a target domain |
| `linkedin_jobs` | `litescrape:/linkedin/jobs` | Optional | `$0.00015` | `default` | Active LinkedIn job postings as live operational hiring signal |

## Free Official Feeds & Local Engines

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
- Upstream Monid spend is hard-capped at **`$0.1200`** per request (<= 25% of list price) with server-locked routes and TTL caching.
- Validation failures (`400`), auth failures (`401`/`402`), duplicate `Idempotency-Key` (`409`), rate limits (`429`), and unconfigured/unavailable upstream feeds (`503`) always charge **`$0.00`**.
