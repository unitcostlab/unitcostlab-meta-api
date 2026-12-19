# UnitCostLab Meta-API — China/HK → US Landed Cost, 2026 Tariff & Compliance Engine

[![Live API](https://img.shields.io/badge/API-api.unitcostlab.com-f2a33f?style=flat-square)](https://api.unitcostlab.com/healthz)
[![OpenAPI 3.1](https://img.shields.io/badge/OpenAPI-3.1.0-2ea44f?style=flat-square)](https://api.unitcostlab.com/openapi.json)
[![MCP](https://img.shields.io/badge/MCP-Streamable%20HTTP-6f42c1?style=flat-square)](https://api.unitcostlab.com/mcp)
[![x402](https://img.shields.io/badge/x402-Base%20USDC-0052ff?style=flat-square)](https://api.unitcostlab.com/)
[![USITC](https://img.shields.io/badge/USITC-2026HTSRev24%20(9%2C627%20lines)-0366d6?style=flat-square)](https://api.unitcostlab.com/healthz)

Deterministic **2026 China & Hong Kong → United States** landed cost, stacked tariff, CBP FY2027 customs fee, volumetric weight freight, and CPSC/FDA/FCC compliance Meta-API & Remote MCP Server built for AI agents, sourcing copilots, and cross-border e-commerce pipelines.

Replaces **5 manual customs & sourcing steps** in **one deterministic `<1.5s` call** returning a compact **1–3 KB JSON** payload (token-budget friendly for LLM agents).

---

## Live Portal & Endpoints (`https://api.unitcostlab.com`)

- **Official Meta-API Studio Portal**: [`https://api.unitcostlab.com`](https://api.unitcostlab.com) (browsers see the interactive portal; `Accept: text/markdown` returns Markdown; default/JSON clients receive the machine discovery JSON)
- **Docs & Schema Reference**: [`https://api.unitcostlab.com/docs`](https://api.unitcostlab.com/docs)
- **Pricing & Prepaid Credit Packs**: [`https://api.unitcostlab.com/pricing`](https://api.unitcostlab.com/pricing)
- **AI Discovery**: [`/llms.txt`](https://api.unitcostlab.com/llms.txt) · [`/.well-known/webmcp.json`](https://api.unitcostlab.com/.well-known/webmcp.json) · [`/openapi.json`](https://api.unitcostlab.com/openapi.json) · [`/monid-connector.json`](https://api.unitcostlab.com/monid-connector.json)

| Endpoint | Method | Auth / Billing | Purpose |
| :--- | :---: | :--- | :--- |
| `/v1/cn-us-landed-cost` | `POST` | Bearer Key / `x402` Base USDC (`$0.12`) | **#1 Live** CN/HK → US landed cost & compliance engine |
| `/mcp` | `POST` | Bearer Key / Apify Standby PPE (`$0.12`) | Stateless Streamable HTTP MCP (`calculate_cn_us_landed_cost`) |
| `/v1/account/balance` | `GET` | Bearer Key (Free) | Check remaining prepaid credits & consumption |
| `/openapi.json` | `GET` | Public (Free) | Full OpenAPI 3.1 specification |
| `/monid-connector.json` | `GET` | Public (Free) | Monid declarative connector manifest |
| `/llms.txt` | `GET` | Public (Free) | Machine index for AI agents & crawlers |
| `/.well-known/webmcp.json` | `GET` | Public (Free) | WebMCP tool manifest |
| `/healthz` | `GET` | Public (Free) | Live status & active USITC HTSUS schedule version |

**Roadmap Meta-APIs** (listed transparently as Planned on the portal):
- `#2 POST /v1/china-supplier-audit` *(Planned · Next)* — Factory vs. trading-company verification, export-record gap detection, ITA/BIS screening & 1688 red flags
- `#3 POST /v1/ip-merch-sourcing-guard` *(Planned · Roadmap)* — Combined tariff + factory risk guard for custom merchandise sourcing runs

> **Zero-Charge Guarantee**: Invalid requests (`HTTP 400`, e.g., unsupported origin corridor or missing fields) and upstream failures (`HTTP 503`) **never charge** across all four billing rails (x402, Stripe Credits, Apify PPE, Monid).

---

## What One Call Calculates

1. **USITC HTSUS 10-Digit Classification**:
   - **Mode A (Known HTS Code)**: Instant deterministic lookup (`<1ms` server time, `$0` upstream cost) against 9,627 live official USITC `2026HTSRev24` lines stored in SQLite + FTS5.
   - **Mode B (Natural-Language Description)**: Bounded FTS5 candidate recall + optional low-cost LLM disambiguation with 7-day L1 semantic caching and top alternative HTS codes + rate deltas.
2. **2026 Stacked US-China Tariff Engine**:
   - Column 1 MFN base rate
   - Section 301 Lists 1–4A (`7.5%` / `25%` / `50%` / `100%`)
   - July 2026 Section 301 Forced Labor Tariff (`+12.5%` — `9903.05.31` for CN, `9903.05.43` for HK)
   - Section 232 steel & aluminum duties
   - Explicit confirmation that IEEPA tariffs terminated Feb 20, 2026 (`ieepa_status: "TERMINATED_2026_02_20"`)
3. **CBP FY2027 Clearance & Fee Rules**:
   - Confirms Section 321 `$800` De Minimis is **suspended** (`de_minimis_eligible: false`)
   - Formal Entry trigger detection (`>= $2,500`, Section 301, or PGA)
   - Exact MPF (`0.3464%`, `$34.58` min floor / `$670.86` max cap) and ocean HMF (`0.125%`)
4. **Volumetric Weight & Packaging Optimization**:
   - Detects dimensional weight penalties across `express_air`, `air_freight`, `ocean_lcl`, and `ocean_fcl`
   - Computes exact carton-height compression hints grounded in real carrier rate cards (respecting minimum chargeable weight floors and step increments)
5. **PGA Compliance & Live CPSC Recall Alerts**:
   - Flags CPSC (including `16 CFR Part 1200` plush age-grade override), FDA, FCC, DOT/PHMSA (`UN38.3` lithium battery), and USDA/APHIS triggers
   - Pulls live recent US CPSC product recall counts & top hazard summaries (`saferproducts.gov`, cached 24h with graceful timeout fallback)

---

## Quick Usage

### 1. REST API (`curl`)

```bash
curl -X POST https://api.unitcostlab.com/v1/cn-us-landed-cost \
  -H "Authorization: Bearer ama_live_YOUR_KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "origin_country": "CN",
    "product_description": "plush toy pendant with keychain for claw machine",
    "unit_fob_usd": 4.2,
    "quantity": 1200,
    "shipping_mode": "express_air",
    "carton_weight_kg": 12,
    "carton_dimensions_cm": [50, 40, 40],
    "carton_count": 10
  }'
```

### 2. Remote MCP Server (Claude Desktop / Cursor / Windsurf / Agents)

```json
{
  "mcpServers": {
    "unitcostlab": {
      "url": "https://api.unitcostlab.com/mcp",
      "headers": {
        "Authorization": "Bearer ama_live_YOUR_KEY"
      }
    }
  }
}
```

### 3. Architecture: One Core, Four Shells

Built on **TypeScript + Node.js 24 + Hono + Zod + native `node:sqlite` FTS5**:
- **Shell 1 — x402 + Bazaar**: Base Mainnet USDC (`eip155:8453`, `$0.12 / call`, post-200 settlement)
- **Shell 2 — Stripe Prepaid Credit Packs**: `$10` (85 calls) / `$49` (460 calls) / `$199` (2,100 calls) with HMAC-verified webhook + self-serve `/checkout/success` key claim
- **Shell 3 — Apify Standby MCP + Pay-Per-Event**: Dockerized Standby server charging `landed-cost-calc` (`$0.12`) strictly after valid tool execution
- **Shell 4 — Monid Provider**: Declarative TypeScript connector in [`monid-connector/`](./monid-connector/)

---

## Local Development & Verification

```bash
npm install
npm run sync:hts          # Sync live USITC 2026HTSRev24 (20 high-frequency chapters -> SQLite FTS5)
npm run typecheck         # TypeScript strict check
npm run build             # Compile to dist/
npm test                  # 29 golden regression, portal & four-shell integration tests
npm run bench             # Latency & payload size benchmark
npm start                 # Run server (default http://localhost:8787)
```

---

## Disclaimer

Deterministic engineering estimate based on published USITC HTSUS and CBP FY2027 fee schedules. Excludes company-specific antidumping/countervailing duty (AD/CVD) orders and does not constitute a binding U.S. Customs and Border Protection ruling.

Built by **[UnitCostLab](https://unitcostlab.com)**.
