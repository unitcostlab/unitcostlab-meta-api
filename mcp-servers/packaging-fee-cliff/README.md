# UnitCostLab — Amazon FBA, UPS & FedEx Packaging Fee-Cliff Optimizer (Remote MCP Server)

Use when sizing boxes to escape 2026 US Amazon FBA size-tier jumps or UPS/FedEx Ground AHS, LPS, and DIM-weight cliffs. Supply outer box dimensions (cm or in) and unit weight (kg or lb). Returns factory_outer_mm trim targets, bulge tolerance, annual net savings, and tooling payback. $0.12/call ($0 on errors). Non-apparel US FBA & contiguous-US Ground only; no customs math.

- **MCP Tool Name**: `check_packaging_fee_cliff`
- **Remote Streamable HTTP MCP Endpoint**: `https://api.unitcostlab.com/mcp/packaging-fee-cliff`
- **REST Endpoint**: `POST https://api.unitcostlab.com/v1/packaging-fee-cliff`
- **OpenAPI 3.1 Spec**: `https://api.unitcostlab.com/openapi/packaging-fee-cliff.json`
- **OAuth 2.1 Discovery (RFC 9728)**: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/packaging-fee-cliff`
- **Category**: Trade, Tariffs & Sourcing (`Parcel Logistics & Fulfillment`)
- **Pricing**: $0.12 / call (12 credits) — prepaid API key or pay-per-call Base USDC via x402 (`eip155:8453`); strictly `$0.00` on `400/401/402/409/413/429/503` errors.

## Quick Connect (Claude Desktop / Cursor / Cline / Windsurf)

```json
{
  "mcpServers": {
    "unitcostlab-packaging-fee-cliff": {
      "url": "https://api.unitcostlab.com/mcp/packaging-fee-cliff",
      "headers": {
        "Authorization": "Bearer ama_live_REPLACE_ME"
      }
    }
  }
}
```

Or connect via OAuth 2.1 dynamic client registration (RFC 9728 + RFC 7591 + PKCE S256) directly from Claude Connectors / ChatGPT Apps.

## Input Parameters

- `length_cm` — Outer carton length in centimeters (provide cm or in dimensions).
- `width_cm` — Outer carton width in centimeters (provide cm or in dimensions).
- `height_cm` — Outer carton height in centimeters (provide cm or in dimensions).
- `length_in` — Outer carton length in inches (alternative to length_cm).
- `width_in` — Outer carton width in inches (alternative to width_cm).
- `height_in` — Outer carton height in inches (alternative to height_cm).
- `unit_weight_kg` — Packaged unit weight in kilograms (alternative to unit_weight_lb).
- `unit_weight_lb` — Packaged unit weight in pounds (alternative to unit_weight_kg).
- `channels` — Fulfillment channels to evaluate (e.g., amazon_fba, ups_ground, fedex_ground).
- `unit_price_usd` — US retail price in USD (used for Amazon FBA low-price tier eligibility).
- `zone` — Contiguous-US ground shipping zone band: 2, 3_4, 5_6, or 7_8.
- `ground_zone` — Exact contiguous US Ground zone. Overrides zone. Otherwise compare the lower saving across the zone band.
- `ground_residential` — UPS residential or FedEx Home Delivery. Commercial by default.
- `merchant_quotes` — All-in USD per unit. Supply one quote per channel, or paired design and rate exports to price a shared box across channel volumes.
- `annual_units` — Expected annual unit volume for total savings and tooling payback calculation.
- `tolerance_mm` — Manufacturing/bulge tolerance margin in millimeters to protect against tier drift.
- `min_inner_mm` — Minimum required inner cavity dimensions { length, width, height } in millimeters.
- `wall_thickness_mm` — Per side. Supply min_inner_mm in original axis order.
- `carton_change_usd_per_unit` — Incremental per-unit carton material cost delta in USD after resizing.
- `tooling_cost_usd` — One-time die-cut or mold tooling cost in USD for payback-months calculation.
- `include_fba_fuel_surcharge` — Set true to include FBA fuel/inflation surcharge adjustments where applicable.
- `is_peak_season` — False models regular rates. True models Dec 19, 2026 peak rates for the full quantity.

## Get an API Key

- Instant prepaid keys (Starter $10 / Growth $49 / Scale $199, zero monthly fee): https://api.unitcostlab.com/pricing
- Autonomous pay-per-call with Base USDC via x402 (`402 Payment Required` -> `PAYMENT-SIGNATURE`).

## Sample Request (REST)

```bash
curl -X POST https://api.unitcostlab.com/v1/packaging-fee-cliff \
  -H "Authorization: Bearer YOUR_UNITCOSTLAB_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"length_cm":44.5,"width_cm":34,"height_cm":20.8,"unit_weight_kg":1.4,"channels":["amazon_fba_us","ups_ground","fedex_ground"],"unit_price_usd":29.99,"zone":"5_6","annual_units":12000,"tolerance_mm":2}'
```

## Links

- Documentation & Playground: https://api.unitcostlab.com/docs
- Tool Overview: https://api.unitcostlab.com/tools/packaging-fee-cliff
- Standalone Doc Page: https://github.com/unitcostlab/unitcostlab-meta-api/blob/main/docs/tools/packaging-fee-cliff.md
- Main Repository: https://github.com/unitcostlab/unitcostlab-meta-api
- Agent Skill (`SKILL.md`): https://github.com/unitcostlab/unitcostlab-meta-api/tree/main/skills/unitcostlab-packaging-fee-cliff
