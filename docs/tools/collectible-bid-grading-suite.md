# #33 Collectible net bids, grading hurdles and box recovery

[← All 44 UnitCostLab Tools](./README.md) · [Main README](../../README.md) · [Live Interactive Page](https://api.unitcostlab.com/tools/collectible-bid-grading-suite) · [Single-Tool OpenAPI 3.1](https://api.unitcostlab.com/openapi/collectible-bid-grading-suite.json) · [Official MCP Registry](https://registry.modelcontextprotocol.io/v0.1/servers/com.unitcostlab.api%2Fcollectible-bid-grading-suite/versions/latest)

> **REST:** `POST https://api.unitcostlab.com/v1/collectible-bid-grading-suite`  
> **Dedicated Single-Tool MCP:** `https://api.unitcostlab.com/mcp/collectible-bid-grading-suite` (`collectible_bid_grading_suite`) · **Full 38-Tool Studio MCP:** `https://api.unitcostlab.com/mcp`  
> **Official MCP Registry:** `com.unitcostlab.api/collectible-bid-grading-suite` (`v1.6.1`, `status: active`)  
> **Price:** `8 credits` (`$0.08` per valid result; `$0.00` on `400/401/402/413/429/503` errors)  
> **Vertical:** Trade, Tariffs & Sourcing · **Domain:** Collectibles and resale  
> **Target Audience:** Card dealers, blind-box retailers and used merchandise buyers  
> **Latency Target:** <2s snapshot · **Execution Mode:** Pure deterministic local engine

## Overview

Use before bidding on trading cards (Pokemon/TCG/sports), blind boxes, or collectibles to cap dealer offers after fees, PSA/BGS grading hurdles, returns, and reprint risk. Supply analysis object with realized sales comps, active listings, fees, and optional grading odds. Returns max dealer bid cap, PSA grading EV hurdle, blind-box recovery, and reissue flags. $0.08/call ($0 on errors). Deterministic math on supplied comps; no live eBay/TCG scraping.

**Tags:** `trading-cards` `grading` `blind-box` `resale`

## Supported Scenarios (8 Built-In Presets)

- **Estimate a PSA card bid after selling costs** — Filter grade and language before computing the grading break-even rate.
- **Price unsold blind-box pieces** — Count only confirmed proceeds and show the loss if remaining stock never sells.
- **Normalize card language spreads** — Use buyer-confirmed artwork matching and deduct import and FX expenses.
- **Review alternate foil printings** — Withhold a spread while finish and condition are unconfirmed.
- **Compare inventory values around a reissue** — Compare a single variant with a contemporaneous control.
- **Review refurbished device acquisition economics** — Subtract the repair and inspection bill from matched used sales.
- **Hold a PSA 9 bid when mixed editions inflate the sales sample** — Remove the foreign edition, the higher grade and the wrong card number before deciding whether an English PSA 9 has enough sales to quote.
- **Decide whether to hold common figures after selling the chase** — Check whether one confirmed rare figure sale covers the case after fees, returns and shipping, with no assumed revenue from the eleven common figures.

## Input Parameters

| Parameter | Type | Required | Constraints / Default | Description |
| :--- | :--- | :---: | :--- | :--- |
| `analysis` | any \| object ({ type, selling_fee_pct, return_loss_pct, shipping_cost_usd, box_cost_usd, ... }) \| object ({ type, selling_fee_pct, return_loss_pct, shipping_cost_usd, comparison, ... }) \| object ({ type, announcement_day, variant, control, sales, ... }) | **Yes** | — | Structured analysis payload selecting mode (bid cap, grading hurdle, blind-box recovery, or refurb) with matched sales comps and active listings. |

## Usage Examples

### 1. REST API (`curl` + Prepaid Bearer Key)

```bash
curl -sS -X POST "https://api.unitcostlab.com/v1/collectible-bid-grading-suite" \
  -H "Authorization: Bearer ama_live_YOUR_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{
  "analysis": {
    "type": "card",
    "tcgdex_card_id": "demo-215",
    "name": "Aurora",
    "local_id": "215",
    "usd_cny": 7.25,
    "selling_fee_pct": 13.25,
    "shipping_cost_usd": 9,
    "return_loss_pct": 2,
    "safety_haircut_pct": 12,
    "sold_comps": [
      {
        "item_id": "0",
        "title": "Aurora 215/300 PSA 10",
        "price_usd": 1180
      },
      {
        "item_id": "1",
        "title": "Aurora 215/300 PSA 10",
        "price_usd": 1210
      },
      {
        "item_id": "2",
        "title": "Aurora 215/300 PSA 10",
        "price_usd": 1250
      },
      {
        "item_id": "3",
        "title": "Aurora 215/300 PSA 10",
        "price_usd": 1150
      },
      {
        "item_id": "4",
        "title": "Aurora 215/300 PSA 10",
        "price_usd": 1290
      }
    ],
    "ask_comps": [
      {
        "title": "Aurora 215/300 PSA 10",
        "price_usd": 1380
      },
      {
        "title": "Aurora 215/300 PSA 10",
        "price_usd": 1450
      },
      {
        "title": "Aurora 215/300 PSA 10",
        "price_usd": 1599
      }
    ],
    "grading_scenario": {
      "raw_card_cost_usd": 820,
      "grading_and_shipping_fee_usd": 75,
      "psa9_expected_sale_usd": 890
    }
  }
}'
```

### 2. Streamable HTTP MCP (Dedicated Single-Tool `/mcp/collectible-bid-grading-suite` or Full `/mcp`)

Connect any MCP client (Claude, Cursor, Windsurf, custom agents) to the isolated single-tool server `https://api.unitcostlab.com/mcp/collectible-bid-grading-suite` (or the full 38-tool gateway `https://api.unitcostlab.com/mcp`) and invoke `collectible_bid_grading_suite`:

```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "method": "tools/call",
  "params": {
    "name": "collectible_bid_grading_suite",
    "arguments": {
      "analysis": {
        "type": "card",
        "tcgdex_card_id": "demo-215",
        "name": "Aurora",
        "local_id": "215",
        "usd_cny": 7.25,
        "selling_fee_pct": 13.25,
        "shipping_cost_usd": 9,
        "return_loss_pct": 2,
        "safety_haircut_pct": 12,
        "sold_comps": [
          {
            "item_id": "0",
            "title": "Aurora 215/300 PSA 10",
            "price_usd": 1180
          },
          {
            "item_id": "1",
            "title": "Aurora 215/300 PSA 10",
            "price_usd": 1210
          },
          {
            "item_id": "2",
            "title": "Aurora 215/300 PSA 10",
            "price_usd": 1250
          },
          {
            "item_id": "3",
            "title": "Aurora 215/300 PSA 10",
            "price_usd": 1150
          },
          {
            "item_id": "4",
            "title": "Aurora 215/300 PSA 10",
            "price_usd": 1290
          }
        ],
        "ask_comps": [
          {
            "title": "Aurora 215/300 PSA 10",
            "price_usd": 1380
          },
          {
            "title": "Aurora 215/300 PSA 10",
            "price_usd": 1450
          },
          {
            "title": "Aurora 215/300 PSA 10",
            "price_usd": 1599
          }
        ],
        "grading_scenario": {
          "raw_card_cost_usd": 820,
          "grading_and_shipping_fee_usd": 75,
          "psa9_expected_sale_usd": 890
        }
      }
    }
  }
}
```

### 3. Pay-Per-Request via x402 (Base Mainnet USDC, No Account Needed)

Send the same `POST https://api.unitcostlab.com/v1/collectible-bid-grading-suite` request without an API key to receive an `HTTP 402` quote for **$0.08 USDC** on Base Mainnet (`eip155:8453`), then retry with your signed `PAYMENT-SIGNATURE` header.

### 4. Run on Apify Store (Pay-Per-Event)

- **Dedicated Vertical Actor:** [UnitCostLab Trade, Tariffs & Sourcing — 10 MCP APIs](https://apify.com/unitcostlab/unitcostlab-trade-sourcing-mcp)
- **Full 38-API Studio Actor:** [UnitCostLab — 38 Trade, Compliance, Research & Market MCP APIs](https://apify.com/unitcostlab/unitcostlab-meta-api)

**Ready-to-Run Apify Public Tasks:**

- [Estimate a PSA card bid after selling costs](https://apify.com/unitcostlab/unitcostlab-trade-sourcing-mcp/examples/estimate-a-psa-card-bid-after-selling-costs) (`unitcostlab-trade-sourcing-mcp`)

## Pricing & Zero-Charge Contract

- **Unit Cost:** `8 credits` (`$0.08`) under the unified `cent_v2` ledger (`1 credit = $0.01`).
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
- [#31 Bill of lading search scope and cost preview](./customs-bol-budget-probe.md) (`4 cr` / `$0.04`)
- [#34 Overseas buyer feedback to sample requirement](./overseas-pain-to-sourcing-brief.md) (`6 cr` / `$0.06`)
