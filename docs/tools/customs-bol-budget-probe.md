# #31 Bill of lading search scope and cost preview

[← All 44 UnitCostLab Tools](./README.md) · [Main README](../../README.md) · [Live Interactive Page](https://api.unitcostlab.com/tools/customs-bol-budget-probe) · [Single-Tool OpenAPI 3.1](https://api.unitcostlab.com/openapi/customs-bol-budget-probe.json) · [Official MCP Registry](https://registry.modelcontextprotocol.io/v0.1/servers/com.unitcostlab.api%2Fcustoms-bol-budget-probe/versions/latest)

> **REST:** `POST https://api.unitcostlab.com/v1/customs-bol-budget-probe`  
> **Dedicated Single-Tool MCP:** `https://api.unitcostlab.com/mcp/customs-bol-budget-probe` (`customs_bol_budget_probe`) · **Full 38-Tool Studio MCP:** `https://api.unitcostlab.com/mcp`  
> **Official MCP Registry:** `com.unitcostlab.api/customs-bol-budget-probe` (`v1.6.1`, `status: active`)  
> **Price:** `4 credits` (`$0.04` per valid result; `$0.00` on `400/401/402/413/429/503` errors)  
> **Vertical:** Trade, Tariffs & Sourcing · **Domain:** Trade data procurement  
> **Target Audience:** Import researchers purchasing shipment data  
> **Latency Target:** <2s snapshot · **Execution Mode:** Pure deterministic local engine

## Overview

Use before spending paid credits on Tendata or bill-of-lading (BOL) trade databases to match local HTS filters and size a fixed-page export budget. Supply product description plus saved count requests or broad/narrow totals and fee schedule. Returns candidate HTS filters, subset vs peak page credit holds, and safe query budget. $0.04/call ($0 on errors). Never buys or fetches live BOL rows; manual totals are estimates only.

**Tags:** `hts` `usitc` `bill-of-lading`

## Supported Scenarios (3 Built-In Presets)

- **Price shipment details before checkout** — Estimate the last partial page as a full billing unit.
- **Request a shipment data quote before approving the budget** — Use local HTS candidates to narrow a plush toy search. Leave both cost estimates open until the vendor supplies a rate.
- **Reopen a shipment search after the filter removes every row** — Check whether the unfiltered charger records fit a per-row budget when the narrow query returns no leads.

## Input Parameters

| Parameter | Type | Required | Constraints / Default | Description |
| :--- | :--- | :---: | :--- | :--- |
| `description` | string | **Yes** | minLen: `1`, maxLen: `500` | Product description used to resolve candidate USITC HTS codes and narrow BOL query scope. |
| `broad_total` | integer | No | min: `0`, max: `100000000` | Estimated total row count returned by the broad unfiltered BOL search query. |
| `narrow_total` | integer | No | min: `0`, max: `100000000` | Estimated total row count returned after applying HTS or counterparty filters. |
| `budget_usd` | number | **Yes** | min: `0`, max: `10000000` | Available downstream funds, excluding this API call. |
| `fee` | object ({ unit_usd, rows_per_unit }) | No | — | Optional trade-data provider pricing schedule (credits/USD per page, rows per page, budget cap). |
| `tendata` | object ({ as_of, valid_through, tier_a_usd, tier_b_usd, standard_usd, ... }) | No | — | Tendata per-source quote. Units are by source dataset, not origin or destination. Omit unknown splits to use the highest rate. |
| `probes` | object ({ as_of, runs, quote, max_requests }) | No | — | Two saved zero-cost row-count runs in either order. Same completed window and HS6, captured within 15 minutes of each other and within 24 hours of as_of. Supply a dated detail tariff. No network requests. |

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

### 2. Streamable HTTP MCP (Dedicated Single-Tool `/mcp/customs-bol-budget-probe` or Full `/mcp`)

Connect any MCP client (Claude, Cursor, Windsurf, custom agents) to the isolated single-tool server `https://api.unitcostlab.com/mcp/customs-bol-budget-probe` (or the full 38-tool gateway `https://api.unitcostlab.com/mcp`) and invoke `customs_bol_budget_probe`:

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
