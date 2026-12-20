# #4 China & HK Supplier Due Diligence, USCC, UFLPA & OFAC Screener

[← All 44 UnitCostLab Tools](./README.md) · [Main README](../../README.md) · [Live Interactive Page](https://api.unitcostlab.com/tools/china-supplier-audit) · [Single-Tool OpenAPI 3.1](https://api.unitcostlab.com/openapi/china-supplier-audit.json) · [Official MCP Registry](https://registry.modelcontextprotocol.io/v0.1/servers/com.unitcostlab.api%2Fchina-supplier-audit/versions/latest)

> **REST:** `POST https://api.unitcostlab.com/v1/china-supplier-audit`  
> **Dedicated Single-Tool MCP:** `https://api.unitcostlab.com/mcp/china-supplier-audit` (`audit_china_supplier`) · **Full 38-Tool Studio MCP:** `https://api.unitcostlab.com/mcp`  
> **Official MCP Registry:** `com.unitcostlab.api/china-supplier-audit` (`v1.6.1`, `status: active`)  
> **Price:** `24 credits` (`$0.24` per valid result; `$0.00` on `400/401/402/413/429/503` errors)  
> **Vertical:** Trade, Tariffs & Sourcing · **Domain:** Supply-Chain Due Diligence  
> **Target Audience:** Procurement agents, risk officers & B2B sourcing platforms  
> **Latency Target:** <50ms local / 4s GLEIF timeout · **Execution Mode:** Deterministic rules + optional live zero-cost official APIs

## Overview

Use before wiring a deposit to a China/HK factory or trader to check 18-digit GB 32100 USCC, proxy-export risk, and DHS UFLPA/OFAC/BIS/CMIC sanctions. Supply supplier_name (plus optional USCC, exporter/beneficiary names, or business_scope). Returns risk verdict, sanctions/50%-rule hits, factory-vs-trader check, and evidence gaps. $0.24/call ($0 on errors). Screening only; not legal clearance or on-site audit.

**Tags:** `china-sourcing` `hong-kong-supplier` `supplier-due-diligence` `uflpa-sanctions` `ofac-screening` `bis-entity-list` `uscc-validator` `gleif` `factory-audit` `trading-company-check` `supply-chain-risk`

## Supported Scenarios (2 Built-In Presets)

- **DHS UFLPA & OFAC SDN China Supplier Pre-Deposit Screen** — Compare seller, payee, exporter, factory and direct owners. Distinguish DHS and OFAC matches from BIS and CMIC review before a deposit.
- **China GB 32100 USCC & Factory vs. Trading Company Audit** — Compare a seller USCC with GLEIF legal names using verify_registration. Verify factory status, ownership and proxy exports separately.

## Input Parameters

| Parameter | Type | Required | Constraints / Default | Description |
| :--- | :--- | :---: | :--- | :--- |
| `supplier_name` | string | **Yes** | minLen: `2`, maxLen: `200` | Primary Chinese or English legal name of the supplier/seller being audited. |
| `payment_documents` | object ({ invoice, registration, bank, wire, mandate, ... }) | No | — | Compare mainland corporate deposits locally. Redacted English/Chinese fields, one-record CSV/TSV or a single table. Use YYYY-MM-DD, USD/EUR/CNY/HKD and opaque beneficiary refs only. No account numbers, people or contact details. |
| `supplier_name_en` | string | No | minLen: `2`, maxLen: `200` | Optional English trade or legal name of the supplier for sanctions matching. |
| `beneficiary_name` | string | No | minLen: `2`, maxLen: `200` | Corporate payee only. No bank numbers. |
| `exporter_name` | string | No | minLen: `2`, maxLen: `200` | Named exporter of record if different from the seller (screens R13 proxy-export gaps). |
| `manufacturer_name` | string | No | minLen: `2`, maxLen: `200` | Actual manufacturing factory name if different from the trading company. |
| `beneficiary_uscc` | string | No | — | 18-digit China Unified Social Credit Code (GB 32100) of the payment beneficiary. |
| `exporter_uscc` | string | No | — | 18-digit China USCC of the exporter of record. |
| `manufacturer_uscc` | string | No | — | 18-digit China USCC of the manufacturing factory. |
| `verify_registration` | boolean | No | default: `false` | Send only the seller USCC to GLEIF. Compare current LEI legal names. Limited coverage, not GSXT. |
| `owners` | array<object ({ name, uscc, share_pct })> | No | minItems: `1`, maxItems: `8` | Direct corporate owners of the supplier, one row per owner. No individuals or indirect shares. Local screening only. |
| `include_trade_signals` | boolean | No | default: `false` | Opt in to send only the supplier name to Monid/Tendata for candidate and prior-year import-line counts. Requires configured gateway. |
| `uscc` | string | No | — | 18-character China Unified Social Credit Code (GB 32100-2015). |
| `city_or_address` | string | No | minLen: `2`, maxLen: `240` | Registered city, province, or factory address (screens high-risk regions). |
| `business_scope` | string | No | minLen: `2`, maxLen: `800` | Registered Chinese/English business scope text to distinguish factory vs trading company. |
| `product_category` | string | No | minLen: `2`, maxLen: `80` | Product category being sourced (flags high-scrutiny UFLPA/export-control sectors). |
| `claimed_certifications` | array<string> | No | default: `[]`, maxItems: `12` | List of certifications claimed by the supplier (e.g., ISO 9001, BSCI, UL). |
| `claimed_direct_us_exports` | boolean | No | default: `false` | Set true if the supplier claims direct US export history under its own license. |
| `provided_bol_count` | integer \| null | No | min: `0`, max: `100000` | Caller assertion only. Never verifies direct exporting. |

## Usage Examples

### 1. REST API (`curl` + Prepaid Bearer Key)

```bash
curl -sS -X POST "https://api.unitcostlab.com/v1/china-supplier-audit" \
  -H "Authorization: Bearer ama_live_YOUR_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{
  "supplier_name": "东莞市华创精密模塑制造有限公司",
  "supplier_name_en": "Dongguan Huachuang Precision Molding Manufacturing Co., Ltd.",
  "uscc": "91441900MA51ABCD10",
  "city_or_address": "Dongguan, Guangdong",
  "business_scope": "塑料制品生产、注塑加工、开模、玩具及包装组装、ISO9001",
  "product_category": "molding",
  "claimed_certifications": [
    "ISO 9001",
    "BSCI"
  ],
  "claimed_direct_us_exports": false,
  "provided_bol_count": 0
}'
```

### 2. Streamable HTTP MCP (Dedicated Single-Tool `/mcp/china-supplier-audit` or Full `/mcp`)

Connect any MCP client (Claude, Cursor, Windsurf, custom agents) to the isolated single-tool server `https://api.unitcostlab.com/mcp/china-supplier-audit` (or the full 38-tool gateway `https://api.unitcostlab.com/mcp`) and invoke `audit_china_supplier`:

```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "method": "tools/call",
  "params": {
    "name": "audit_china_supplier",
    "arguments": {
      "supplier_name": "东莞市华创精密模塑制造有限公司",
      "supplier_name_en": "Dongguan Huachuang Precision Molding Manufacturing Co., Ltd.",
      "uscc": "91441900MA51ABCD10",
      "city_or_address": "Dongguan, Guangdong",
      "business_scope": "塑料制品生产、注塑加工、开模、玩具及包装组装、ISO9001",
      "product_category": "molding",
      "claimed_certifications": [
        "ISO 9001",
        "BSCI"
      ],
      "claimed_direct_us_exports": false,
      "provided_bol_count": 0
    }
  }
}
```

### 3. Pay-Per-Request via x402 (Base Mainnet USDC, No Account Needed)

Send the same `POST https://api.unitcostlab.com/v1/china-supplier-audit` request without an API key to receive an `HTTP 402` quote for **$0.24 USDC** on Base Mainnet (`eip155:8453`), then retry with your signed `PAYMENT-SIGNATURE` header.

### 4. Run on Apify Store (Pay-Per-Event)

- **Dedicated Vertical Actor:** [UnitCostLab Trade, Tariffs & Sourcing — 10 MCP APIs](https://apify.com/unitcostlab/unitcostlab-trade-sourcing-mcp)
- **Full 38-API Studio Actor:** [UnitCostLab — 38 Trade, Compliance, Research & Market MCP APIs](https://apify.com/unitcostlab/unitcostlab-meta-api)

**Ready-to-Run Apify Public Tasks:**

- [DHS UFLPA & OFAC SDN China Supplier Pre-Deposit Screen](https://apify.com/unitcostlab/unitcostlab-meta-api/examples/dhs-uflpa-ofac-sdn-china-supplier-pre-deposit-screen) (`unitcostlab-meta-api`)
- [China GB 32100 USCC & Factory vs. Trading Company Audit](https://apify.com/unitcostlab/unitcostlab-trade-sourcing-mcp/examples/china-gb-32100-uscc-factory-vs-trading-company-audit) (`unitcostlab-trade-sourcing-mcp`)

## Pricing & Zero-Charge Contract

- **Unit Cost:** `24 credits` (`$0.24`) under the unified `cent_v2` ledger (`1 credit = $0.01`).
- **Zero Charge on Failures:** Invalid requests (`HTTP 400`), auth/quota rejections (`401`/`402`), payload limits (`413`), rate limits (`429`), and upstream outages (`503`) always cost **`$0.00`**.
- **Idempotency:** Pass an `Idempotency-Key` header on REST requests to prevent duplicate charges on network retries.

## Related Tools in Trade, Tariffs & Sourcing

- [#1 China to US Landed Cost, Tariff, Freight & Margin Calculator](./cn-us-landed-cost.md) (`12 cr` / `$0.12`)
- [#2 Amazon FBA, UPS & FedEx Packaging Fee-Cliff Optimizer](./packaging-fee-cliff.md) (`12 cr` / `$0.12`)
- [#5 UL, FCC, FDA 510(k)/UDI & CPSC Lab Certificate Verifier](./cert-lab-verify.md) (`24 cr` / `$0.24`)
- [#9 Reverse Max FOB Ceiling & Supplier MOQ Counteroffer Solver](./max-fob-reverse-calc.md) (`3 cr` / `$0.03`)
- [#16 Multi-Pack, Weight, Volume & FX Unit-Price Comparator](./unit-price-normalize.md) (`3 cr` / `$0.03`)
- [#21 1688 MOQ, Purchase Ceiling & Break-Even Sell-Through](./wholesale-1688-moq-margin-room.md) (`8 cr` / `$0.08`)
- [#31 Bill of lading search scope and cost preview](./customs-bol-budget-probe.md) (`4 cr` / `$0.04`)
- [#33 Collectible net bids, grading hurdles and box recovery](./collectible-bid-grading-suite.md) (`8 cr` / `$0.08`)
- [#34 Overseas buyer feedback to sample requirement](./overseas-pain-to-sourcing-brief.md) (`6 cr` / `$0.06`)
