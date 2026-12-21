# UnitCostLab Spearhead Case Studies & Decision Playbook

Real live-data audit results verified on **2026-12-21** across all **50/50 live-data recipes** (**65/65** end-to-end live cases passing with **0** confidentiality leaks), spotlighting UnitCostLab's five flagship cross-source recipes (**R01**, **R38**, **R20**, **R08**, **R23**), five Tier-2 commercial verification recipes (**R02**, **R16**, **R39**, **R44**, **R43**), and representative live-verified Wave 3/4 recipes — paired with a dedicated **`$1.05` Amazon Sourcing + China Factory Wire-Safety Combo** (`R01 + R38`) and zero-cost outcome feedback loop (`POST /v1/recipes/feedback`).

> **Billing Guarantee**: Every recipe below is strictly fail-closed. Malformed inputs (`400`), auth/quota errors (`401`/`402`/`429`), idempotency conflicts (`409`), and live data-source outages (`503`) charge **`$0.00`**.

---

## 1. The `$1.05` Pre-Wire Due-Diligence Combo (`R01` + `R38`)

Before wiring a `$10,000–$100,000+` purchase order deposit to an overseas supplier, cross-border buyers face two compounding failure modes:
1. **Product-economics / compliance traps** (FBA size-tier fee cliffs, multi-pack unit dilution, USITC 2026 tariffs, CPSC recalls, FCC/FDA/Prop 65 gates).
2. **Counterparty & wire-fraud traps** (trading middlemen posing as direct factories, BIS/UFLPA/OFAC sanctions exposure, offshore shell payees on the Proforma Invoice, or factories manufacturing unrelated categories).

Chain **`R01` (`$0.20`) → `R38` (`$0.85`)** so unprofitable or compliance-blocked ASINs fail fast at Step 1 before you spend `$0.85` vetting a factory.

- **Ready-to-use Agent Skill**: [`ops/distribution/combos/skills/unitcostlab-amazon-factory-due-diligence/SKILL.md`](../ops/distribution/combos/skills/unitcostlab-amazon-factory-due-diligence/SKILL.md)
- **Ready-to-import n8n Workflow**: [`ops/distribution/combos/n8n/amazon-sourcing-factory-audit-combo.workflow.json`](../ops/distribution/combos/n8n/amazon-sourcing-factory-audit-combo.workflow.json)

---

## 2. Verified Live-Data Case Studies (2026-12-21)

### Case A — `R01` Amazon ASIN Live Profit, FBA Cliff & Compliance (`$0.20/call`)

**Data Sources Fused**: Amazon Product Catalog, Amazon Marketplace Offers, Amazon Customer Reviews (optional), U.S. CPSC SaferProducts Recall Database, USITC 2026 HTS Tariff Schedule, UnitCostLab 2026 FBA Fee Cliff & U.S. Compliance Guard.

| Real Live Case (2026-12-21) | Live Retail & Pack Basis | 2026 FBA Fee & Est. Duty | Max FOB Ceiling | Verdict & Decision Value |
|---|---|---|---|---|
| **OXO Good Grips Peeler** (`B00004OCNS`, 1,000 units, 25% target margin) | `$11.19` (1-pack) | `large_standard` `$6.31` · duty `32.5%` | **`$0.00`** | **`AVOID_THIN_OR_NEGATIVE_MARGIN`** — Proves low-ticket items cannot support a 25% net margin after FBA, referral, ACOS, returns & CN tariffs. |
| **2-Pack USB Cable** (`B088NRLMPV`, 800 units, quoted `$3.50` FOB) | `$9.99` (**2-pack → `$5.00/unit`**) | `large_standard` `$5.46` · duty `32.5%` | **`$0.00`** vs `$3.50` quote | **`AVOID_THIN_OR_NEGATIVE_MARGIN`** — Automatically normalized 2-pack title into per-unit economics so buyers never mistake a 2-pack retail price for single-unit margin. |
| **Apple AirPods Pro 2 USB-C** (`B0CHWRXH8B`, 300 units, quoted `$85.00` FOB, reviews ON) | `$262.95` (single-seller graceful fallback) | `large_standard` `$4.62` · duty `12.5%` | **`$111.40`** vs `$85.00` quote | **`COMPLIANCE_HOLD`** (`Risk: HIGH`) — Even with `$26.40/unit` FOB headroom, wireless/lithium battery & regulatory compliance rules block blind sourcing. |
| **Lodge 10.25" Cast Iron Skillet** (`B00006JSUA`, 500 units, 25% target margin) | `$23.38` | `large_standard` `$6.31` · duty `32.5%` | **`$2.23`** | **`COMPLIANCE_HOLD`** (`Risk: HIGH`) — Flags U.S. food-contact / state compliance requirements alongside thin `$2.23` max FOB ceiling. |
| **Repeat Audit on `B00004OCNS`** (Layer 3 Entity Memory) | Same live snapshot | Cached (`25ms`) | `$0.00` | Returns **`meta.entity_history: { status: "PRIOR_VETO_FLAGGED", prior_observations_90d: 1, prior_veto_flags_90d: 1 }`** on repeat calls. |

---

### Case B — `R38` China Factory Customs, 1688 & Sanctions Penetration Pack (`$0.85/call`)

**Data Sources Fused**: Tendata Global Trade Directory, Tendata Customs Shipment Records, 1688 Wholesale Search & Catalog, LinkedIn Company Profiles, GB 32100-2015 USCC Checksum & Industrial-Belt Verifier, DHS UFLPA, OFAC SDN, and U.S. Commerce BIS Consolidated Screening List (`EL`, `UVL`, `MEU`, `DPL`, `CMIC`).

| Real Live Case (2026-12-21) | Live Customs & 1688 Footprint | Compliance & Counterparty Audit | Verdict & Decision Value |
|---|---|---|---|
| **U.S. BIS Entity List Target** (`Huawei Technologies Co., Ltd.`, keyword `路由器`) | `17,297` 12m customs rows · `20` 1688 offers (median `¥217`) | **`sanctions_hit: true`** (`BIS_CMIC`, `BIS_EL`) | **`SANCTIONS_OR_UFLPA_HOLD`** — Heavy customs export volume NEVER overrides U.S. BIS/OFAC/UFLPA sanctions veto. |
| **Wire-Fraud Offshore Payee Probe** (`Anker Innovations Technology Co., Ltd.` invoiced to `Caribbean Horizon Shell Logistics Limited`) | `2` direct 12m customs rows · `20` 1688 offers | **`conflict_veto: true`** (`payee_matches_supplier: false`) + `meta.entity_history: STABLE (n=1)` | **`PAYEE_OR_IDENTITY_CONFLICT_HOLD`** — Escalates supplier-vs-payee conflict directly to a wire-hold verdict pending bank-ownership verification. |
| **Trading Intermediary Probe** (`Shenzhen Global Import & Export Trading Co., Ltd.`, keyword `硅胶厨房用品`) | `20` 1688 offers (median `¥6.69`) | `entity_type_signal: trading_company_indicator` | **`LIKELY_TRADING_MIDDLEMAN`** — Blocks trading company from being certified as a direct export factory. |
| **Large Contract Manufacturer** (`BYD Electronic (International) Company Limited`, keyword `手机电池`) | `20` 1688 offers (median `¥20`) | `entity_type_signal: factory_indicator` · sanctions clear | **`UNVERIFIED_THIN_FOOTPRINT`** — Correctly identifies manufacturer signal (not trading middleman) while transparently flagging unlinked direct customs rows under the HK holding name. |

---

### Case C — `R20` Used Car True Value, History & NHTSA Recall Audit (`$0.40/call`)

**Data Sources Fused**: NHTSA vPIC VIN Decoder, NHTSA Vehicle Recall Database, CARFAX Vehicle Valuation & History Summary, Edmunds Comparable Vehicle Inventory & Market Pricing.

- **2023 Tesla Model 3 Active Dealer VIN** (`5YJ3E1EA5PF572845`, asking `$29,900`, ZIP `94107`):
  - Cross-source fair value benchmark **`~$26,242`** vs `$29,900` ask (**`+13.94%` overpriced**), **`12` NHTSA recalls**, `accidents_reported: false` → **`NEGOTIATE_OVERPRICED`**.
- **2016 Honda Civic Off-CARFAX Private-Party VIN** (`19XFC2F59GE201122`, asking `$18,500`, ZIP `90210`):
  - Gracefully falls back to local Edmunds comparable inventory (**`~$15,789`** fair value, **`+17.17%` overpriced**) + **`5` NHTSA recalls** → **`NEGOTIATE_OVERPRICED`** (explicitly notes CARFAX listing absence and never grants `BUY_GOOD_DEAL` without full history).

---

### Case D — `R08` US Equity Insider Trading vs SEC EDGAR Audit (`$0.25/call`)

**Data Sources Fused**: SEC Form 4 Insider Filings, SEC EDGAR Company Registry & Submissions, Reddit Discussions (optional).

- **`AAPL` (90-day live run)**: **`-$169,160,767`** EDGAR-verified net open-market insider sales across **20 matched filings** (excluding non-open-market option exercises, gifts, RSUs, and tax withholding).
- **`NVDA` (90-day live run)**: **`-$9,496,008`** EDGAR-verified net open-market insider sales across **4 matched filings**.

---

### Case E — `R23` AI Model Cost, Quality & Speed Pareto Router (`$0.35/call`)

**Data Sources Fused**: Artificial Analysis LLM Benchmarks & Cost/Latency, OpenRouter Live Model Pricing Catalog, LMArena Model Leaderboard.

- **Coding Workload SLA** (`max_blended_usd_per_1m: $5`, `min_tokens_per_sec: 60`, `250M tokens/month`):
  - Scanned **435 live endpoints** (**341 meeting SLA**), detected **50 models** with >3x pricing divergence between leaderboard metadata and live OpenRouter pricing, and enforced the conservative higher price against budget → **`PARETO_OPTIMAL_FOUND`** (`8.0s` live latency).

---

### Tier-2 Live-Verified Commercial Audit Recipes (2026-12-21)

| Recipe | Price | Data Sources Fused | Live Verified Case & Outcome |
|---|---|---|---|
| **`R02` B2B Counterparty & Payee KYB Shield** | `$0.25/call` | LinkedIn Company & Jobs, Similarweb Traffic, Live DNS/RDAP Registration, U.S. OFAC/BIS/UFLPA Sanctions | **Cloudflare** (`cloudflare.com`) → **`PASS_LOW_RISK`** (`5.4s`). **Stripe** invoiced to unrelated offshore payee (`Offshore Mirage Logistics LLC`) → **`VERIFY_CONFLICTS`** (`conflict_veto: true`, blocking `PASS_LOW_RISK`). |
| **`R16` China Viral Trend to Global Arbitrage** | `$0.50/call` | Xiaohongshu (RED), Douyin Mall, 1688 Wholesale, Amazon, Walmart, Google Shopping, Live ECB FX | **Aligned Category** (`磁吸手机支架` → `magnetic phone stand desk`): 20 Xiaohongshu notes (`70,427` engagement), 1688 median `$0.81` vs Amazon `$18.99` → **`HIGH_ARBITRAGE_OPPORTUNITY`** (`30.81x` spec-matched multiple, `61.75%` est. gross margin). **Adversarial Mismatch** (`硅胶冰格` vs `silicone phone stand`): 20 Xiaohongshu notes, 1688 `$0.69` vs Amazon `$15.47` → **`LIMITED_EVIDENCE`** (blocks false cross-category arbitrage). |
| **`R39` Hotel & STR Cross-OTA Pricing Parity** | `$0.35/call` | Google Hotels, Booking.com, Airbnb, Optional Google Maps Guest Reviews | **Downtown Austin TX (3 nights)**: All three live OTA channels normalized (`Google Hotels $189/n`, `Booking.com $96.25/n`, `Airbnb $186.83/n`) with strict same-building & rate-terms guard (`LIMITED_EVIDENCE` when room-level cancellation/tax parity is unconfirmed). **Hilton Miami Downtown (3 nights)**: Live Booking.com (`$195/n`) & Airbnb (`$244.33/n`) normalized cleanly (`5.6s`). |
| **`R44` Web3 & AI Engineering Comp Radar** | `$0.45/call` | Web3.career, Wellfound, Built In US Benchmarks, Surf Project Funding, GitHub Public Org API | **Coinbase** (`Software Engineer`, San Francisco): **`HEALTHY_COMPETITIVE_BANDS`** (`$202,000` median, `100%` remote, excluded **34** off-function/wrong-city listings). **Uniswap** (`Solidity Engineer`, New York): **`HEALTHY_COMPETITIVE_BANDS`** (`$224,500` median across 6 matched New York engineering roles benchmarked against live New York Software Engineer market bands). |
| **`R43` US Physical Merchant Address Fraud Shield** | `$0.45/call` | USPS CASS/DPV Deliverability & CMRA/Vacancy Verification, GLEIF LEI Headquarters Registry, Similarweb Traffic, RDAP Domain Age, OFAC/BIS/UFLPA Sanctions | **Cloudflare HQ** (`101 Townsend St, San Francisco, CA 94107`): **`VERIFIED_PHYSICAL_MERCHANT`** (`0/100` fraud risk; USPS `deliverable` with SuiteLink handling, `CMRA=false`, `vacant=false`, active `GLEIF LEI=true`, `77.6M` visits in `2.9s`). **SF Virtual Mailbox Probe**: **`VIRTUAL_MAILBOX_OR_CMRA_CAUTION`** (`30/100` risk; USPS `CMRA=true` flag triggered in `3.9s`). |

### Full-Catalog 50/50 Live Verification Highlights (2026-12-21)

Every synchronous recipe from **`R01` through `R50`** (**50/50 recipes**, **65/65 live cases**) passed end-to-end live verification on **2026-12-21** within strict payload caps and with **0** confidentiality leaks. Representative non-flagship live highlights:

| Recipe | Price | Live Verified Case & Outcome |
|---|---|---|
| **`R09` US Retail Channel Arbitrage** | `$0.20/call` | **Casio `FX-9910CW`** (`5/6` sources): Amazon US `$24.89` (`B0G66NC732`, seller-confirmed) vs Casio America / Staples via Google Shopping → **`SPREAD_OBSERVED`**. |
| **`R13` US STR vs LTR Property Underwrite** | `$0.85/call` | **Austin, TX (`zpid 29505949`)** (`6/6` sources, `7.1s`): FRED 30yr rate `7.15%`, PITI `$2,964.62/mo`, LTR net `-$1,018.82/mo` vs STR@60% net `+$564.10/mo` across **18 live Airbnb comps** (`$251.33/night` median, `50.41%` break-even occ) → **`STR_ADVANTAGE`**. |
| **`R14` US Equity Alt-Data Divergence** | `$0.99/call` | **`DUOL` (Duolingo)** (`9/10` sources, `15.5s`): Wall Street consensus `29.41` vs Alt-Data reality `28.59` (Form 4 `1B/24S`, Finviz `16+/2-`, social `2+/0-`) → **`ALIGNED_BULLISH`**. |
| **`R31` Douyin Trend to TikTok Shop Arbitrage** | `$0.50/call` | **`磁吸充电宝` → `magnetic power bank`** (`6/6` sources): 3 live Douyin SKUs, 1688 median FOB `$5.83` (`5.83x` retail multiple), US Trends `1.27x` → **`HIGH_ALPHA_ARBITRAGE`**. |
| **`R35` Xiaohongshu Seeding ROI Audit** | `$0.45/call` | **`物理防晒霜`** (`6/6` sources, `14.1s`): XHS store median `¥23.8` vs Taobao `¥72` (`-66.94%`), 20 buyer reviews (`0%` negative), transparently flagged as observable sentiment only (no unverified order attribution). |
| **`R40` AI-Resistant SEO Keyword Gap** | `$0.55/call` | **`linear.app`** (`5/5` sources, `13.3s`): Live `DR=86`, per-keyword AI Overview probes, and full Ahrefs keyword volume/KD/CPC blueprint → **`MIXED_SELECTIVE_TARGETS`**. |

---

## 3. Repeat Entity Memory & Free Outcome Calibration

### Automatic 90-Day Entity Stability (`meta.entity_history`)

Starting on the second observation of the same entity (ASIN, supplier, VIN, ticker, or domain) within 90 days, responses automatically include a privacy-safe aggregate stability block:

```json
"entity_history": {
  "prior_observations_90d": 2,
  "prior_veto_flags_90d": 1,
  "prior_verdict_flips_90d": 1,
  "status": "VERDICT_FLIPPED"
}
```

- `STABLE`: Prior runs had no vetoes and no verdict flips.
- `PRIOR_VETO_FLAGGED`: At least one prior run in the past 90 days triggered a compliance, sanctions, or margin veto.
- `VERDICT_FLIPPED`: The entity's verdict changed across observations (e.g., supplier catalog or pricing shifted materially).

### Free Outcome Calibration Endpoint (`POST /v1/recipes/feedback`, `$0.00`)

Close the decision loop after an order, wire, or investment settles using your prepaid `ama_live_...` API key:

```bash
curl -sS -X POST "https://api.unitcostlab.com/v1/recipes/feedback" \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer ${UNITCOSTLAB_API_KEY}" \
  -d '{
    "recipe_id": "R01",
    "report_id": "rep_from_meta_report_id",
    "outcome_status": "PREVENTED_BAD_DEAL",
    "estimated_loss_avoided_usd": 12000,
    "notes": "Skipped order after FBA cliff and tariff stack showed $0 max FOB."
  }'
```

---

## 4. Quick Links

- **Live Recipe Catalog**: https://api.unitcostlab.com/recipes
- **OpenAPI 3.1 (All 50 Recipes)**: https://api.unitcostlab.com/openapi/recipes.json
- **Remote MCP Endpoint**: https://api.unitcostlab.com/mcp/recipes
- **Prepaid Credits & x402 Base USDC**: https://api.unitcostlab.com/pricing
