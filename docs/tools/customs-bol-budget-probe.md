# #31 Bill of lading search scope and cost preview

[← All 44 UnitCostLab Tools](./README.md) · [Main README](../../README.md) · [Live Interactive Page](https://api.unitcostlab.com/tools/customs-bol-budget-probe) · [OpenAPI 3.1](https://api.unitcostlab.com/openapi.json)

> **REST:** `POST https://api.unitcostlab.com/v1/customs-bol-budget-probe`  
> **MCP Tool:** `customs_bol_budget_probe` (Streamable HTTP `https://api.unitcostlab.com/mcp`)  
> **Price:** `4 credits` (`$0.04` per valid result; `$0.00` on `400/401/402/413/429/503` errors)  
> **Vertical:** Trade, Tariffs & Sourcing · **Domain:** Trade data procurement  
> **Target Audience:** Import researchers purchasing shipment data  
> **Latency Target:** <2s snapshot · **Execution Mode:** Pure deterministic local engine

## Overview

Use local HTS candidates, result counts and flat or source-tier quotes to size a shipment search, including worst-case record costs. No purchase is made.

**Tags:** `hts` `usitc` `bill-of-lading`

## Supported Scenarios (3 Built-In Presets)

- **Price shipment details before checkout** — Estimate the last partial page as a full billing unit.
- **Request a shipment data quote before approving the budget** — Use local HTS candidates to narrow a plush toy search. Leave both cost estimates open until the vendor supplies a rate.
- **Reopen a shipment search after the filter removes every row** — Check whether the unfiltered charger records fit a per-row budget when the narrow query returns no leads.

## Input Parameters

| Parameter | Type | Required | Constraints / Default | Description |
| :--- | :--- | :---: | :--- | :--- |
| `description` | string | **Yes** | minLen: `1`, maxLen: `500` | — |
| `broad_total` | integer | **Yes** | min: `0`, max: `100000000` | — |
| `narrow_total` | integer | **Yes** | min: `0`, max: `100000000` | — |
| `budget_usd` | number | **Yes** | min: `0`, max: `10000000` | — |
| `fee` | object ({ unit_usd, rows_per_unit }) | No | — | Object with fields: `unit_usd`, `rows_per_unit`. |
| `tendata` | object ({ as_of, tier_a_usd, tier_b_usd, standard_usd, broad, ... }) | No | — | Tendata per-source quote. Units are by source dataset, not origin or destination. Omit unknown splits to use the highest rate. |

## Usage Examples

### 1. REST API (`curl` + Prepaid Bearer Key)

```bash
curl -sS -X POST "https://api.unitcostlab.com/v1/customs-bol-budget-probe" \
  -H "Authorization: Bearer ama_live_YOUR_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{
  "description": "playing cards",
  "broad_total": 2300,
  "narrow_total": 73,
  "budget_usd": 2,
  "fee": {
    "unit_usd": 0.5,
    "rows_per_unit": 25
  }
}'
```

### 2. Streamable HTTP MCP (`POST /mcp`)

Connect any MCP client (Claude, Cursor, Windsurf, custom agents) to `https://api.unitcostlab.com/mcp` and invoke `customs_bol_budget_probe`:

```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "method": "tools/call",
  "params": {
    "name": "customs_bol_budget_probe",
    "arguments": {
      "description": "playing cards",
      "broad_total": 2300,
      "narrow_total": 73,
      "budget_usd": 2,
      "fee": {
        "unit_usd": 0.5,
        "rows_per_unit": 25
      }
    }
  }
}
```

### 3. Pay-Per-Request via x402 (Base Mainnet USDC, No Account Needed)

Send the same `POST https://api.unitcostlab.com/v1/customs-bol-budget-probe` request without an API key to receive an `HTTP 402` quote for **$0.04 USDC** on Base Mainnet (`eip155:8453`), then retry with your signed `PAYMENT-SIGNATURE` header.

### 4. Run on Apify Store (Pay-Per-Event)

- **Dedicated Vertical Actor:** [UnitCostLab Trade, Tariffs & Sourcing — 10 MCP APIs](https://apify.com/unitcostlab/unitcostlab-trade-sourcing-mcp)
- **Full 38-API Studio Actor:** [UnitCostLab — 38 Trade, Compliance, Research & Market MCP APIs](https://apify.com/unitcostlab/unitcostlab-meta-api)

**Ready-to-Run Apify Public Tasks:**

- [Price shipment details before checkout](https://apify.com/unitcostlab/unitcostlab-trade-sourcing-mcp/examples/price-shipment-details-before-checkout) (`unitcostlab-trade-sourcing-mcp`)

## Pricing & Zero-Charge Contract

- **Unit Cost:** `4 credits` (`$0.04`) under the unified `cent_v2` ledger (`1 credit = $0.01`).
- **Zero Charge on Failures:** Invalid requests (`HTTP 400`), auth/quota rejections (`401`/`402`), payload limits (`413`), rate limits (`429`), and upstream outages (`503`) always cost **`$0.00`**.
- **Idempotency:** Pass an `Idempotency-Key` header on REST requests to prevent duplicate charges on network retries.

## Related Tools in Trade, Tariffs & Sourcing

- [#1 China to US Landed Cost, Tariff, Freight & Margin Calculator](./cn-us-landed-cost.md) (`12 cr` / `$0.12`)
- [#2 Amazon FBA, UPS & FedEx Packaging Fee-Cliff Optimizer](./packaging-fee-cliff.md) (`12 cr` / `$0.12`)
- [#4 China & HK Supplier Due Diligence, USCC, UFLPA & OFAC Screener](./china-supplier-audit.md) (`24 cr` / `$0.24`)
- [#5 UL, FCC, FDA 510(k)/UDI & CPSC Lab Certificate Verifier](./cert-lab-verify.md) (`24 cr` / `$0.24`)
- [#9 Reverse Max FOB Ceiling & Supplier MOQ Counteroffer Solver](./max-fob-reverse-calc.md) (`3 cr` / `$0.03`)
- [#16 Multi-Pack, Weight, Volume & FX Unit-Price Comparator](./unit-price-normalize.md) (`3 cr` / `$0.03`)
- [#21 1688 MOQ, Purchase Ceiling & Break-Even Sell-Through](./wholesale-1688-moq-margin-room.md) (`8 cr` / `$0.08`)
- [#33 Collectible net bids, grading hurdles and box recovery](./collectible-bid-grading-suite.md) (`8 cr` / `$0.08`)
- [#34 Overseas buyer feedback to sample requirement](./overseas-pain-to-sourcing-brief.md) (`6 cr` / `$0.06`)
