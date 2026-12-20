# R43: US Merchant Physical Address & Shell-Company Fraud Shield

[Recipe index](./README.md) · [Supporting API reference](../tools/README.md)

> **UnitCostLab Flagship Live-Data Recipe** · `POST /v1/recipes/us-address-business-fraud-shield` · MCP `shield_us_business_address_fraud` · **40 credits (`$0.40`)** · Errors (`400/401/402/409/413/429/503`) = **`$0.00`**

## Overview

Use before onboarding a US merchant to detect virtual mailboxes (CMRA), vacant addresses, young domains and shell-company risk. Requires business_name, domain, and single-line US address (or primary_line/city/state/zip_code). Fuses Lob USPS CMRA, SimilarWeb, Maps, GLEIF LEI, RDAP age and OFAC screening into a 0-100 fraud score. $0.40/call ($0 on errors). Not for non-US postal addresses, consumer credit bureau scores, or personal identity KYC.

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
| `address` | string | no | Single-line US mailing address (e.g. "101 Townsend St, San Francisco, CA 94107"). Alternative to supplying separate primary_line, city, state and zip_code. |
| `primary_line` | string | no | US street address line 1 to verify via USPS/Lob CASS (e.g. "101 Townsend St"). Required if single-line address is omitted. |
| `city` | string | no | US city name (e.g. "San Francisco"). Required if single-line address is omitted. |
| `state` | string | no | Two-letter uppercase US state code (e.g. "CA", "DE", "WY"). Required if single-line address is omitted. |
| `zip_code` | string | no | 5-digit US ZIP or ZIP+4 code (e.g. "94107"). Required if single-line address is omitted. |
| `domain` | string | yes | Merchant website root domain for SimilarWeb traffic and RDAP registration-age checks (e.g. "cloudflare.com"). |
| `google_maps_place` | string | no | Optional Google Maps place query or place ID override for storefront review verification. |

## Data Sources & Composition

Delivery requires independent external evidence across multiple live sources. Missing required evidence without a verified fallback returns HTTP 503 at zero charge. Check source provenance, coverage and limitations before acting.

### Live Market Data Sources

- USPS Address Deliverability Verification
- Similarweb Web Traffic
- Google Maps Business Reviews

### Official, Public & Analytical Sources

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

## Sanitized Sample Output (Illustrative · `$0.00`)

> Illustrative sanitized response schema example (also readable free via MCP resource `unitcostlab://recipes/us-address-business-fraud-shield/sample`). Run a live call for real-time market values.

```json
{
  "verdict": "VERIFIED_PHYSICAL_MERCHANT",
  "business_name": "Cloudflare Inc",
  "fraud_risk_score_0_to_100": 72,
  "summary": "Illustrative sanitized R43 (US Merchant Fraud Shield) sample report. Call /v1/recipes/us-address-business-fraud-shield for live data.",
  "address_verification": {
    "standardized_address": "sample_standardized_address",
    "deliverability": "sample_deliverability",
    "cmra_virtual_mailbox": false,
    "vacant_flag": false,
    "residential_or_commercial": "sample_residential_or_commercia"
  },
  "digital_and_entity_footprint": {
    "similarweb_monthly_visits": 12,
    "google_maps_reviews_sampled": 12,
    "rdap_domain_age_days": 12,
    "gleif_lei_found": false,
    "sanctions_hit": false
  },
  "risk_flags": [
    "Illustrative sanitized sample output. Execute a live call for real-time market values."
  ],
  "limitations": [
    "Illustrative sanitized sample output. Execute a live call for real-time market values."
  ],
  "sources": [
    {
      "source": "USPS Address Deliverability Verification",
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
      "source": "GLEIF LEI Entity API",
      "kind": "official_live",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    }
  ],
  "meta": {
    "recipe_id": "R43",
    "schema_version": "1.0",
    "generated_at": "2026-12-20T12:00:00.000Z",
    "latency_ms": 2180,
    "cache_hits": 0,
    "sources_succeeded": 4,
    "sources_total": 4,
    "distinct_providers_succeeded": 2,
    "evidence_grade": "MULTI_SOURCE_FULL",
    "report_id": "R43-sample-001"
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
- Multi-source verification fails closed with cached/live provenance stamps on every delivered report.
- Validation failures (`400`), auth failures (`401`/`402`), duplicate `Idempotency-Key` (`409`), rate limits (`429`), and unconfigured/unavailable upstream feeds (`503`) always charge **`$0.00`**.
