# #34 Overseas buyer feedback to sample requirement

[← All 44 UnitCostLab Tools](./README.md) · [Main README](../../README.md) · [Live Interactive Page](https://api.unitcostlab.com/tools/overseas-pain-to-sourcing-brief) · [Single-Tool OpenAPI 3.1](https://api.unitcostlab.com/openapi/overseas-pain-to-sourcing-brief.json) · [Official MCP Registry](https://registry.modelcontextprotocol.io/v0.1/servers/com.unitcostlab.api%2Foverseas-pain-to-sourcing-brief/versions/latest)

> **REST:** `POST https://api.unitcostlab.com/v1/overseas-pain-to-sourcing-brief`  
> **Dedicated Single-Tool MCP:** `https://api.unitcostlab.com/mcp/overseas-pain-to-sourcing-brief` (`overseas_pain_to_sourcing_brief`) · **Full 38-Tool Studio MCP:** `https://api.unitcostlab.com/mcp`  
> **Official MCP Registry:** `com.unitcostlab.api/overseas-pain-to-sourcing-brief` (`v1.6.1`, `status: active`)  
> **Price:** `6 credits` (`$0.06` per valid result; `$0.00` on `400/401/402/413/429/503` errors)  
> **Vertical:** Trade, Tariffs & Sourcing · **Domain:** Product sourcing  
> **Target Audience:** Sourcing agents, product designers and licensed merchandise teams  
> **Latency Target:** <2s snapshot · **Execution Mode:** Pure deterministic local engine

## Overview

Use before paying a factory sample fee to turn overseas buyer complaints into measurable QC specs, pocket/sleeve fit checks, order-vs-quote reconciliation, and IP/artwork screens. Supply product, target_market, requirement, title, and detail (plus optional sample_check/artwork). Returns factory sample check brief, dimensional tolerances, and IP/restock holds before funding samples. $0.06/call ($0 on errors). Preliminary brief & rights screen; not trademark legal clearance.

**Tags:** `sourcing` `sampling` `localization`

## Supported Scenarios (7 Built-In Presets)

- **Translate sleeve fit complaints into a factory check** — Compare measured pocket width with the requested clearance.
- **Deduplicate unboxing feedback across creators** — Remove giveaway entries and repeated authors.
- **Check title omissions against specification copy** — Check buyer synonyms against product details before proposing a new feature.
- **Separate localization objections by market** — Count independent local authors and retain original evidence IDs.
- **Check a museum motif before sampling** — Retain the accession and image-use status alongside sampled catalog saturation.
- **Check a licensed launch window** — Compare local requests, airing date, release date and verified stock.
- **Check a scheduled plush restock before ordering another run** — Compare two local requests with the licensee’s replenishment date before treating a temporary sellout as unmet demand.

## Input Parameters

| Parameter | Type | Required | Constraints / Default | Description |
| :--- | :--- | :---: | :--- | :--- |
| `product` | string | **Yes** | minLen: `1`, maxLen: `128` | Product category or SKU concept being developed for factory sampling. |
| `target_market` | string | **Yes** | minLen: `1`, maxLen: `128` | Destination retail country/market code (e.g., US, DE, JP). |
| `requirement` | string | **Yes** | minLen: `1`, maxLen: `128` | Core functional or dimensional buyer requirement extracted from feedback. |
| `aliases` | array<string> | No | default: `[]`, maxItems: `12` | Alternate names, synonyms, SKUs, or regional spellings to check during matching. |
| `evidence` | array<object ({ id, author, source, market, quote, ... })> \| string | **Yes** | — | De-identified rows or CSV/TSV id,author,source,market,quote. For fit add sku,date or use Ticket ID,Order ID or Order Number,Body,Created At linked to fit.orders. Include SKU on multi-item orders. |
| `title` | string | **Yes** | minLen: `1`, maxLen: `500` | Short title summarizing the buyer complaint cluster or sample change request. |
| `detail` | string | **Yes** | maxLen: `4000` | Detailed buyer feedback notes, failure symptoms, or usage context. |
| `fit` | object ({ as_of, sku, sample_id, batch_id, clearance_mm, ... }) | No | — | Sleeve-to-pocket test. Match SKU with feedback up to 90 days old and readings and paid orders up to 30 days old on as_of. Sample spend only, never production. |
| `sample_check` | object ({ metric, unit, minimum, maximum, observed, ... }) | No | — | Optional dimensional fit and quote-verification parameters (e.g., pocket vs sleeve widths, paid order comparison). |
| `artwork` | object ({ accession, rights_url, work_status, market, sku, ... }) | No | — | Optional artwork, brand, or character-reference metadata for IP/trademark risk screening. |
| `release` | object ({ as_of, airing, official_launch, licensed_market, stock, ... }) | No | — | Optional restock or release-schedule constraints governing sample approval timing. |

## Usage Examples

### 1. REST API (`curl` + Prepaid Bearer Key)

```bash
curl -sS -X POST "https://api.unitcostlab.com/v1/overseas-pain-to-sourcing-brief" \
  -H "Authorization: Bearer ama_live_YOUR_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{
  "product": "9-slot binder",
  "target_market": "US",
  "requirement": "wider pockets",
  "aliases": [
    "sleeve clearance"
  ],
  "evidence": [
    {
      "id": "01",
      "source": "clip-A",
      "market": "US",
      "quote": "Want wider pockets",
      "author": "A"
    },
    {
      "id": "02",
      "source": "clip-B",
      "market": "US",
      "quote": "Need more sleeve clearance",
      "author": "B"
    }
  ],
  "title": "Collector binder",
  "detail": "Nine pockets per page",
  "sample_check": {
    "metric": "净开口宽度",
    "unit": "mm",
    "minimum": 68,
    "observed": 65,
    "procedure": "装入双层卡套，量取每列净开口，满载倒置检查滑落。"
  }
}'
```

### 2. Streamable HTTP MCP (Dedicated Single-Tool `/mcp/overseas-pain-to-sourcing-brief` or Full `/mcp`)

Connect any MCP client (Claude, Cursor, Windsurf, custom agents) to the isolated single-tool server `https://api.unitcostlab.com/mcp/overseas-pain-to-sourcing-brief` (or the full 38-tool gateway `https://api.unitcostlab.com/mcp`) and invoke `overseas_pain_to_sourcing_brief`:

```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "method": "tools/call",
  "params": {
    "name": "overseas_pain_to_sourcing_brief",
    "arguments": {
      "product": "9-slot binder",
      "target_market": "US",
      "requirement": "wider pockets",
      "aliases": [
        "sleeve clearance"
      ],
      "evidence": [
        {
          "id": "01",
          "source": "clip-A",
          "market": "US",
          "quote": "Want wider pockets",
          "author": "A"
        },
        {
          "id": "02",
          "source": "clip-B",
          "market": "US",
          "quote": "Need more sleeve clearance",
          "author": "B"
        }
      ],
      "title": "Collector binder",
      "detail": "Nine pockets per page",
      "sample_check": {
        "metric": "净开口宽度",
        "unit": "mm",
        "minimum": 68,
        "observed": 65,
        "procedure": "装入双层卡套，量取每列净开口，满载倒置检查滑落。"
      }
    }
  }
}
```

### 3. Pay-Per-Request via x402 (Base Mainnet USDC, No Account Needed)

Send the same `POST https://api.unitcostlab.com/v1/overseas-pain-to-sourcing-brief` request without an API key to receive an `HTTP 402` quote for **$0.06 USDC** on Base Mainnet (`eip155:8453`), then retry with your signed `PAYMENT-SIGNATURE` header.

### 4. Run on Apify Store (Pay-Per-Event)

- **Dedicated Vertical Actor:** [UnitCostLab Trade, Tariffs & Sourcing — 10 MCP APIs](https://apify.com/unitcostlab/unitcostlab-trade-sourcing-mcp)
- **Full 38-API Studio Actor:** [UnitCostLab — 38 Trade, Compliance, Research & Market MCP APIs](https://apify.com/unitcostlab/unitcostlab-meta-api)

**Ready-to-Run Apify Public Tasks:**

- [Translate sleeve fit complaints into a factory check](https://apify.com/unitcostlab/unitcostlab-trade-sourcing-mcp/examples/translate-sleeve-fit-complaints-into-a-factory-check) (`unitcostlab-trade-sourcing-mcp`)

## Pricing & Zero-Charge Contract

- **Unit Cost:** `6 credits` (`$0.06`) under the unified `cent_v2` ledger (`1 credit = $0.01`).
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
- [#33 Collectible net bids, grading hurdles and box recovery](./collectible-bid-grading-suite.md) (`8 cr` / `$0.08`)
