# R43: US Merchant Physical Address & Shell-Company Fraud Shield

[Recipe index](./README.md) · [Supporting API reference](../tools/README.md)

> **UnitCostLab Flagship Live-Data Recipe** · `POST /v1/recipes/us-address-business-fraud-shield` · MCP `shield_us_business_address_fraud` · **40 credits (`$0.40`)** · Upstream Cost Cap `$0.0800` · Errors (`400/401/402/409/413/429/503`) = **`$0.00`**

## Overview

Use before onboarding a US merchant or extending B2B credit to detect virtual mailboxes (CMRA), vacant addresses, young domains and shell-company risk. Requires business_name, US primary_line/city/state/zip_code and domain. Fuses Lob USPS CMRA/DPV verification, SimilarWeb visits, Maps reviews, GLEIF LEI, RDAP age and OFAC screening into a 0-100 fraud score. $0.40/call ($0 on errors). Not for non-US postal addresses, consumer credit bureau scores, or personal identity KYC.

- **Domain**: KYB Onboarding & Merchant Fraud Prevention
- **Built For**: Payments risk teams, fintech KYB underwriters, and B2B trade-credit analysts
- **Latency Target**: 4–14s live Lob × SimilarWeb × Google Maps × GLEIF × RDAP × OFAC
- **Portal Page**: https://api.unitcostlab.com/recipes/us-address-business-fraud-shield
- **Dedicated Remote MCP**: `https://api.unitcostlab.com/mcp/recipes/us-address-business-fraud-shield`
- **Bundle Remote MCP**: `https://api.unitcostlab.com/mcp/recipes`
- **OpenAPI 3.1 Spec**: https://api.unitcostlab.com/openapi/recipes/us-address-business-fraud-shield.json

## Input Parameters

| Field | Type | Required | Description |
|---|---|---|---|
| `business_name` | string | yes | Legal or DBA name of the US merchant or counterparty being onboarded (e.g. "Cloudflare Inc"). |
| `primary_line` | string | yes | US street address line 1 to verify via USPS/Lob CASS (e.g. "101 Townsend St"). |
| `city` | string | yes | US city name (e.g. "San Francisco"). |
| `state` | string | yes | Two-letter uppercase US state code (e.g. "CA", "DE", "WY"). |
| `zip_code` | string | yes | 5-digit US ZIP or ZIP+4 code (e.g. "94107"). |
| `domain` | string | yes | Merchant website root domain for SimilarWeb traffic and RDAP registration-age checks (e.g. "cloudflare.com"). |
| `google_maps_place` | string | no | Optional Google Maps place query or place ID override for storefront review verification. |

## Monid Ingredients

Delivery requires two independent external sources. Missing required evidence without a verified fallback returns HTTP 503 at zero charge. Check source receipts, coverage and decision limits before acting.

| Ingredient ID | Provider Endpoint | Role | Unit USD | Locked Route | Purpose |
|---|---|---|---:|---|---|
| `lob_address_verify` | `lob:/addresses/verify` | Required | `$0.05` | `default` | Lob USPS CASS-certified US address verification with DPV deliverability, CMRA virtual-mailbox and residential/commercial flags |
| `similarweb_overview` | `anyapi:/similarweb.overview` | Required | `$0.00081` | `albatross` | Similarweb monthly visits, global rank & traffic footprint (locked route: albatross) |
| `google_maps_reviews` | `crawl4ai:/google/maps-reviews` | Optional | `$0.00014` | `default` | Google Maps review sample for one place |

## Free Official Feeds & Local Engines

- GLEIF LEI Entity API
- RDAP Domain Registration Age
- OFAC/BIS/UFLPA Sanctions Store

## Example Request

```bash
curl -sS -X POST https://api.unitcostlab.com/v1/recipes/us-address-business-fraud-shield \
  -H "Authorization: Bearer $UNITCOSTLAB_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  --data-raw '{"business_name":"Cloudflare Inc","primary_line":"101 Townsend St","city":"San Francisco","state":"CA","zip_code":"94107","domain":"cloudflare.com"}'
```

## Example Input

```json
{
  "business_name": "Cloudflare Inc",
  "primary_line": "101 Townsend St",
  "city": "San Francisco",
  "state": "CA",
  "zip_code": "94107",
  "domain": "cloudflare.com"
}
```

## Remote MCP Invocation

```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "method": "tools/call",
  "params": {
    "name": "shield_us_business_address_fraud",
    "arguments": {
      "business_name": "Cloudflare Inc",
      "primary_line": "101 Townsend St",
      "city": "San Francisco",
      "state": "CA",
      "zip_code": "94107",
      "domain": "cloudflare.com"
    }
  }
}
```

## Billing & Fail-Closed Contract

- Valid HTTP 200 results debit **40 credits** (`$0.40` list) or settle via x402 Base Mainnet USDC.
- Upstream Monid spend is hard-capped at **`$0.0800`** per request (<= 25% of list price) with server-locked routes and TTL caching.
- Validation failures (`400`), auth failures (`401`/`402`), duplicate `Idempotency-Key` (`409`), rate limits (`429`), and unconfigured/unavailable upstream feeds (`503`) always charge **`$0.00`**.
