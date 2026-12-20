# UnitCostLab — Hotel & STR Cross-OTA Pricing Parity & Hidden Complaint Audit (Remote MCP Server)

Use when comparing live hotel and short-term rental nightly rates across Google Hotels, Booking.com and Airbnb plus recent guest complaint risks. Requires destination_or_hotel, check_in and check_out (optional adults, google_maps_place_id). Fuses live Google Hotels, Booking, Airbnb and Google Maps reviews into cheapest channel, OTA spread % and complaint risk. $0.35/call ($0 on errors). Not for US residential real-estate STR vs LTR investment underwriting.

Google Hotels × Booking × Airbnb live nightly parity & hidden complaint audit — $0.35/call.

- **MCP Tool Name**: `audit_hotel_ota_pricing_and_risks`
- **Remote Streamable HTTP MCP Endpoint**: `https://api.unitcostlab.com/mcp/recipes/travel-hotel-pricing-parity-audit`
- **REST Endpoint**: `POST https://api.unitcostlab.com/v1/recipes/travel-hotel-pricing-parity-audit`
- **OpenAPI 3.1 Spec**: `https://api.unitcostlab.com/openapi/recipes/travel-hotel-pricing-parity-audit.json`
- **OAuth 2.1 Discovery (RFC 9728)**: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/recipes/travel-hotel-pricing-parity-audit`
- **Category**: Market, Pricing & Business Identity (`Travel & Hospitality Revenue Intel`)
- **Pricing**: $0.35 / call (35 credits) — prepaid API key or pay-per-call Base USDC via x402 (`eip155:8453`); strictly `$0.00` on `400/401/402/409/413/429/503` errors.

## Quick Connect (Claude Desktop / Cursor / Cline / Windsurf)

```json
{
  "mcpServers": {
    "unitcostlab-travel-hotel-pricing-parity-audit": {
      "url": "https://api.unitcostlab.com/mcp/recipes/travel-hotel-pricing-parity-audit",
      "headers": {
        "Authorization": "Bearer ama_live_REPLACE_ME"
      }
    }
  }
}
```

Or connect via OAuth 2.1 dynamic client registration (RFC 9728 + RFC 7591 + PKCE S256) directly from Claude Connectors / ChatGPT Apps.

## Input Parameters

- `destination_or_hotel` *(required)* — Destination city or hotel name to compare across Booking, Airbnb and Google Hotels (e.g. "Downtown Austin TX" or "Hilton Miami Downtown").
- `check_in` *(required)* — Check-in date in YYYY-MM-DD format (e.g. "2027-02-10").
- `check_out` *(required)* — Check-out date in YYYY-MM-DD format (e.g. "2027-02-13").
- `adults` — Number of adult guests for nightly pricing parity (default 2).
- `google_maps_place_id` — Optional Google Maps place ID or URL to scan recent guest reviews for hidden fees, noise or cleanliness complaints.

## Get an API Key

- Instant prepaid keys (Starter $10 / Growth $49 / Scale $199, zero monthly fee): https://api.unitcostlab.com/pricing
- Autonomous pay-per-call with Base USDC via x402 (`402 Payment Required` -> `PAYMENT-SIGNATURE`).

## Sample Request (REST)

```bash
curl -X POST https://api.unitcostlab.com/v1/recipes/travel-hotel-pricing-parity-audit \
  -H "Authorization: Bearer YOUR_UNITCOSTLAB_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"destination_or_hotel":"Downtown Austin TX","check_in":"2027-02-10","check_out":"2027-02-13","adults":2}'
```

## Links

- Documentation & Playground: https://api.unitcostlab.com/docs
- Tool Overview: https://api.unitcostlab.com/recipes/travel-hotel-pricing-parity-audit
- Standalone Doc Page: https://github.com/unitcostlab/unitcostlab-meta-api/blob/main/docs/recipes/travel-hotel-pricing-parity-audit.md
- Main Repository: https://github.com/unitcostlab/unitcostlab-meta-api
- Agent Skill (`SKILL.md`): https://github.com/unitcostlab/unitcostlab-meta-api/tree/main/skills/unitcostlab-travel-hotel-pricing-parity-audit
