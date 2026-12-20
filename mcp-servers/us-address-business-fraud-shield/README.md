# UnitCostLab — US Merchant Physical Address & Shell-Company Fraud Shield (Remote MCP Server)

Use before onboarding a US merchant to detect virtual mailboxes (CMRA), vacant addresses, young domains and shell-company risk. Requires business_name, domain, and single-line US address (or primary_line/city/state/zip_code). Fuses Lob USPS CMRA, SimilarWeb, Maps, GLEIF LEI, RDAP age and OFAC screening into a 0-100 fraud score. $0.40/call ($0 on errors). Not for non-US postal addresses, consumer credit bureau scores, or personal identity KYC.

Lob USPS/CMRA × SimilarWeb × Maps × GLEIF × RDAP × OFAC merchant fraud shield — $0.40/call.

- **MCP Tool Name**: `shield_us_business_address_fraud`
- **Remote Streamable HTTP MCP Endpoint**: `https://api.unitcostlab.com/mcp/recipes/us-address-business-fraud-shield`
- **REST Endpoint**: `POST https://api.unitcostlab.com/v1/recipes/us-address-business-fraud-shield`
- **OpenAPI 3.1 Spec**: `https://api.unitcostlab.com/openapi/recipes/us-address-business-fraud-shield.json`
- **OAuth 2.1 Discovery (RFC 9728)**: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/recipes/us-address-business-fraud-shield`
- **Category**: Compliance, Identity & Public Alerts (`KYB Onboarding & Merchant Fraud Prevention`)
- **Pricing**: $0.40 / call (40 credits) — prepaid API key or pay-per-call Base USDC via x402 (`eip155:8453`); strictly `$0.00` on `400/401/402/409/413/429/503` errors.

## Quick Connect (Claude Desktop / Cursor / Cline / Windsurf)

```json
{
  "mcpServers": {
    "unitcostlab-us-address-business-fraud-shield": {
      "url": "https://api.unitcostlab.com/mcp/recipes/us-address-business-fraud-shield",
      "headers": {
        "Authorization": "Bearer ama_live_REPLACE_ME"
      }
    }
  }
}
```

Or connect via OAuth 2.1 dynamic client registration (RFC 9728 + RFC 7591 + PKCE S256) directly from Claude Connectors / ChatGPT Apps.

## Input Parameters

- `business_name` *(required)* — Legal or DBA name of the US merchant or counterparty being onboarded (e.g. "Cloudflare Inc").
- `address` — Single-line US mailing address (e.g. "101 Townsend St, San Francisco, CA 94107"). Alternative to supplying separate primary_line, city, state and zip_code.
- `primary_line` — US street address line 1 to verify via USPS/Lob CASS (e.g. "101 Townsend St"). Required if single-line address is omitted.
- `city` — US city name (e.g. "San Francisco"). Required if single-line address is omitted.
- `state` — Two-letter uppercase US state code (e.g. "CA", "DE", "WY"). Required if single-line address is omitted.
- `zip_code` — 5-digit US ZIP or ZIP+4 code (e.g. "94107"). Required if single-line address is omitted.
- `domain` *(required)* — Merchant website root domain for SimilarWeb traffic and RDAP registration-age checks (e.g. "cloudflare.com").
- `google_maps_place` — Optional Google Maps place query or place ID override for storefront review verification.

## Get an API Key

- Instant prepaid keys (Starter $10 / Growth $49 / Scale $199, zero monthly fee): https://api.unitcostlab.com/pricing
- Autonomous pay-per-call with Base USDC via x402 (`402 Payment Required` -> `PAYMENT-SIGNATURE`).

## Sample Request (REST)

```bash
curl -X POST https://api.unitcostlab.com/v1/recipes/us-address-business-fraud-shield \
  -H "Authorization: Bearer YOUR_UNITCOSTLAB_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"business_name":"Cloudflare Inc","primary_line":"101 Townsend St","city":"San Francisco","state":"CA","zip_code":"94107","domain":"cloudflare.com"}'
```

## Links

- Documentation & Playground: https://api.unitcostlab.com/docs
- Tool Overview: https://api.unitcostlab.com/recipes/us-address-business-fraud-shield
- Standalone Doc Page: https://github.com/unitcostlab/unitcostlab-meta-api/blob/main/docs/recipes/us-address-business-fraud-shield.md
- Main Repository: https://github.com/unitcostlab/unitcostlab-meta-api
- Agent Skill (`SKILL.md`): https://github.com/unitcostlab/unitcostlab-meta-api/tree/main/skills/unitcostlab-us-address-business-fraud-shield
