# UnitCostLab Meta-API Studio — 12 Deterministic Trade, Compliance, DevSecOps & E-Commerce MCP Tools

**12 deterministic REST & Streamable HTTP MCP (`/mcp`) tools** bundled in one Apify Actor supporting both **Standby Mode** (real-time Remote MCP & HTTP JSON) and **Standard Dataset Run / Apify Public Tasks** mode.

Every tool returns strict, bounded structured JSON (`<= 3 KB` for compact agent tool slots) backed by official regulatory snapshots and deterministic math engines—with **zero charge** on validation errors (`HTTP 400`) or external upstream outages (`HTTP 503`).

---

## Included Tools (12 Live Endpoints)

All tools are billed strictly through **Apify Pay-Per-Event** using a unified `unitcost-credit` unit (`$0.01` per unit), charged **only after a valid result is returned or pushed to the Dataset**.

### Group 1 — Trade, Tariffs & Sourcing Economics

| # | MCP Tool Name | REST Route (Standby) | Apify PPE Units | Typical Latency | What It Does |
| --- | --- | --- | --- | --- | --- |
| 1 | `calculate_cn_us_landed_cost` | `POST /v1/cn-us-landed-cost` | 12 (`$0.12`) | `<150ms` deterministic / `<3s` lookup | 2026 CN/HK→US USITC HTSUS tariff stacking (MFN + Sec. 301 + 9903.05.31 + Sec. 232), CBP FY2027 MPF/HMF, AD/CVD radar & CPSC/FDA/FCC flags |
| 2 | `check_packaging_fee_cliff` | `POST /v1/packaging-fee-cliff` | 12 (`$0.12`) | `<15ms` | 2026 US Amazon FBA & UPS/FedEx Ground dimensional fee-cliff reverse optimizer with bulge tolerance & tooling payback |
| 4 | `audit_china_supplier` | `POST /v1/china-supplier-audit` | 24 (`$0.24`) | `<500ms` | DHS UFLPA / OFAC SDN / BIS sanctions screening + GB 32100 USCC verification & forced-labor risk triage |
| 5 | `verify_product_cert_and_lab` | `POST /v1/cert-lab-verify` | 24 (`$0.24`) | `<800ms` | Live openFDA 510(k) / registration checks + CPSC-accepted lab & UL/FCC certificate fraud screening |
| 9 | `calculate_max_fob_reverse` | `POST /v1/max-fob-reverse-calc` | 3 (`$0.03`) | `<5ms` | Invert target US retail price & net margin % into exact max CN/HK FOB USD, MOQ counter-offer discounts & break-even ROAS |

### Group 2 — Cross-Border, HR & Retail Compliance

| # | MCP Tool Name | REST Route (Standby) | Apify PPE Units | Typical Latency | What It Does |
| --- | --- | --- | --- | --- | --- |
| 3 | `check_us_product_compliance` | `POST /v1/us-compliance-guard` | 12 (`$0.12`) | `<100ms` | 2026-07 CPSC eFiling readiness, EPA/FDA/FTC/Prop 65 listing copy linter & SaferProducts recall matching |
| 6 | `check_us_job_posting_compliance` | `POST /v1/us-job-posting-compliance` | 12 (`$0.12`) | `<20ms` | US multi-state pay transparency statutory audit & ATS vs. job-board salary drift detection |
| 7 | `check_promo_price_compliance` | `POST /v1/promo-price-compliance` | 12 (`$0.12`) | `<15ms` | EU Omnibus Art. 6a (`Aldi Süd C-330/23` 30-day lowest prior price) & UK/US promotional pricing verifier |

### Group 3 — DevSecOps & Mobile Release CI Gates

| # | MCP Tool Name | REST Route (Standby) | Apify PPE Units | Typical Latency | What It Does |
| --- | --- | --- | --- | --- | --- |
| 8 | `check_app_sdk_privacy_diff` | `POST /v1/app-sdk-privacy-diff` | 12 (`$0.12`) | `<20ms` | Cross-platform iOS `PrivacyInfo.xcprivacy` & Google Play Data Safety SDK diff auditor for CI pipelines |
| 11 | `audit_oss_package_health` | `POST /v1/oss-package-health-audit` | 4 (`$0.04`) | `<1.5s` | npm & PyPI package health gate combining live OSV.dev vulnerability scans, OpenSSF Scorecard signals & commercial license audit |

### Group 4 — E-Commerce Catalog & Counterparty Intelligence

| # | MCP Tool Name | REST Route (Standby) | Apify PPE Units | Typical Latency | What It Does |
| --- | --- | --- | --- | --- | --- |
| 10 | `check_entity_domain_consistency` | `POST /v1/entity-domain-consistency` | 8 (`$0.08`) | `<2s` | B2B counterparty & payment-fraud check cross-verifying corporate name, payee, email MX/SPF/DMARC, RDAP domain age & sanctions snapshot |
| 12 | `diff_shopify_catalog` | `POST /v1/shopify-catalog-diff` | 5 (`$0.05`) | `<2s` | Stateless Shopify storefront `/products.json` catalog diff returning added/removed SKUs, price changes, discounts & stockout transitions |

---

## Usage Mode 1 — Apify Standby Mode (Remote MCP & REST)

Connect any MCP client (Claude Desktop, Cursor, n8n, LangGraph, CrewAI, or Apify MCP Client) directly to the Standby Actor `/mcp` endpoint using your Apify API token.

- **MCP Endpoint**: `https://<actor-standby-url>/mcp` (Streamable HTTP JSON-RPC 2.0)
- **REST Endpoints**: `POST https://<actor-standby-url>/v1/<tool-slug>`
- **OpenAPI Discovery**: `GET https://<actor-standby-url>/openapi.json`
- **Health Check**: `GET https://<actor-standby-url>/health`

Example Standby REST request:

```bash
curl -X POST "https://<actor-standby-url>/v1/max-fob-reverse-calc" \
  -H "Authorization: Bearer $APIFY_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "retail_price_usd": 44.99,
    "target_net_margin_pct": 22,
    "hts_code": "9503.00.0073",
    "origin_country": "CN",
    "quantity": 1000,
    "shipping_mode": "ocean_lcl"
  }'
```

---

## Usage Mode 2 — Standard Actor Run & Apify Public Tasks (Dataset Output)

Run the Actor directly from Apify Console, Apify API, Apify Schedules, or any saved **Apify Public Task** by passing `{ "tool", "payload" }` in Actor Input:

```json
{
  "tool": "calculate_max_fob_reverse",
  "payload": {
    "retail_price_usd": 44.99,
    "target_net_margin_pct": 22,
    "hts_code": "9503.00.0073",
    "origin_country": "CN",
    "quantity": 1000,
    "shipping_mode": "ocean_lcl"
  }
}
```

For backward compatibility, omitting `tool` and `payload` executes `calculate_cn_us_landed_cost` using top-level input fields.

Every successful Standard Run pushes a structured item to the default Dataset:

```json
{
  "tool": "calculate_max_fob_reverse",
  "route": "/v1/max-fob-reverse-calc",
  "verdict": "FEASIBLE",
  "credits_charged": 3,
  "price_usd": 0.03,
  "latency_ms": 2,
  "output": { "...": "full deterministic JSON report" }
}
```

---

## Pay-Per-Event Billing & Zero-Charge Guarantee

- **Single unified PPE event**: `unitcost-credit` (`$0.01` per unit).
- **Tool rates**: `3` units (`$0.03`) to `24` units (`$0.24`) depending on the tool invoked.
- **Post-success settlement only**: Events are charged strictly **after** a valid calculation succeeds (and after the Dataset item is written in Standard Run mode).
- **Zero-charge failures**: Invalid inputs (`HTTP 400`), schema validation errors, unknown tools, and temporary external upstream timeouts (`HTTP 503`) emit **zero** PPE charge events.
