# R02: Company & Supplier Live Multi-Source Due Diligence Recipe

[Recipe index](./README.md) · [Supporting API reference](../tools/README.md)

> **UnitCostLab Flagship Live-Data Recipe** · `POST /v1/recipes/company-live-due-diligence` · MCP `audit_company_live_due_diligence` · **25 credits (`$0.25`)** · Upstream Cost Cap `$0.0250` · Errors (`400/401/402/409/413/429/503`) = **`$0.00`**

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

## Monid Ingredients

Delivery requires two independent external sources. Missing required evidence without a verified fallback returns HTTP 503 at zero charge. Check source receipts, coverage and decision limits before acting.

| Ingredient ID | Provider Endpoint | Role | Unit USD | Locked Route | Purpose |
|---|---|---|---:|---|---|
| `linkedin_company` | `litescrape:/linkedin/company` | Required | `$0.00015` | `default` | LinkedIn company profile, employee headcount, HQ & website consistency |
| `similarweb_overview` | `anyapi:/similarweb.overview` | Required | `$0.00081` | `albatross` | Similarweb monthly visits, global rank & traffic footprint (locked route: albatross) |
| `linkedin_jobs` | `litescrape:/linkedin/jobs` | Optional | `$0.00015` | `default` | Active LinkedIn job postings as live operational hiring signal |
| `tendata_company_list` | `tendata:/v2/company/list` | Optional | `$0` | `default` | Tendata zero-cost importer/exporter directory match |
| `tendata_row_count` | `tendata:/v2/trade/row-count` | Optional | `$0` | `default` | Tendata zero-cost customs bill-of-lading activity count probe |

## Free Official Feeds & Local Engines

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
- Upstream Monid spend is hard-capped at **`$0.0250`** per request (<= 25% of list price) with server-locked routes and TTL caching.
- Validation failures (`400`), auth failures (`401`/`402`), duplicate `Idempotency-Key` (`409`), rate limits (`429`), and unconfigured/unavailable upstream feeds (`503`) always charge **`$0.00`**.
