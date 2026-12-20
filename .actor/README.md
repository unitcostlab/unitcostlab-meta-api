# UnitCostLab Meta-API Studio — 38 synchronous REST and MCP tools

Use **Standby Mode** for real-time Streamable HTTP MCP (`/mcp`) and REST requests. Use **Standard Dataset Runs** or **Apify Public Tasks** for structured Dataset results.

Each tool returns structured JSON with a response limit. The four #9–12 samples fit within 3 KiB each. Invalid requests (400), oversized requests or reports (413) and required upstream outages (503) incur no usage charge.

---

## Which Tool Should My Agent Call? (Quick Intent Router)

- **US import tariffs, freight & margin from a known FOB quote?** → `calculate_cn_us_landed_cost` (`$0.12`)
- **Trim carton millimeters to avoid Amazon FBA or UPS/FedEx AHS/LPS surcharges?** → `check_packaging_fee_cliff` (`$0.12`)
- **Check US product safety, 2026-07 CPSC eFiling, recalls & Amazon listing claims?** → `check_us_product_compliance` (`$0.12`)
- **Screen a China/HK factory or trader (USCC, DHS UFLPA, OFAC SDN, BIS, 50% rule)?** → `audit_china_supplier` (`$0.24`)
- **Verify supplier UL/FCC/openFDA 510(k)/UDI or CPSC lab certificates?** → `verify_product_cert_and_lab` (`$0.24`)
- **Audit employer US job postings against 18 state pay-transparency statutes & ATS drift?** → `check_us_job_posting_compliance` (`$0.12`)
- **Verify EU Omnibus Art. 6a (30-day low), UK DMCC or US FTC/CA § 17501 discounts?** → `check_promo_price_compliance` (`$0.12`)
- **Gate iOS/Android/Flutter/RN releases for PrivacyInfo.xcprivacy & Play Data Safety diffs?** → `check_app_sdk_privacy_diff` (`$0.12`)
- **Reverse-solve max FOB bid from a target retail margin & compare MOQ quotes?** → `calculate_max_fob_reverse` (`$0.03`)
- **Verify a global B2B wire payee, changed bank instructions, email & RDAP domain age?** → `check_entity_domain_consistency` (`$0.08`)
- **Check npm or PyPI packages for OSV CVEs, slopsquatting, copyleft licenses & OpenSSF score?** → `audit_oss_package_health` (`$0.04`)
- **Diff two Shopify catalog snapshots for competitor price drops, promos & stockouts?** → `diff_shopify_catalog` (`$0.05`)
- **How much will the renewal cost with the same seats and usage?** → `diff_saas_pricing` (`$0.05`)
- **Is this job still listed by the employer and open to this location?** → `verify_job_board_listing` (`$0.06`)
- **Should I pause this ad or fix its destination?** → `check_ad_landing_drift` (`$0.06`)
- **Which pack costs least for the quantity I need?** → `normalize_unit_prices` (`$0.03`)
- **Which citations need replacement or a check of the claim?** → `check_citation_freshness` (`$0.05`)
- **Will the venue stay open for the whole visit?** → `check_local_hours_holiday` (`$0.03`)
- **Which keywords should share an existing page?** → `analyze_serp_intent_overlap` (`$0.04`)
- **Which topics recur independently across platforms?** → `analyze_cross_platform_topics` (`$0.04`)
- **1688 MOQ, Purchase Ceiling & Break-Even Sell-Through** → `wholesale_1688_moq_margin_room` (`$0.08`)
- **Return Ticket, Listing Copy & Batch Inspection Triage** → `return_vs_rewrite_triage` (`$0.06`)
- **Academic DOI Retraction & Study Lineage Audit** → `academic_citation_integrity` (`$0.05`)
- **Branch Review Drop & Menu Price Check** → `local_review_inflection` (`$0.04`)
- **LEI, EU VAT & Corporate Lineage Screening** → `eu_global_entity_kyb_graph` (`$0.08`)
- **App release review triage by region and platform** → `app_market_review_triage` (`$0.05`)
- **Challenge tutorial, FAQ and spare part gaps** → `tutorial_faq_gap_falsifier` (`$0.05`)
- **Brand vs channel checkout price and availability** → `brand_channel_price_gap` (`$0.05`)
- **Major version upgrade and release evidence** → `oss_major_upgrade_risk` (`$0.04`)
- **Incremental place enrichment and duplicate review** → `place_dedupe_increment` (`$0.04`)
- **Bill of lading search scope and cost preview** → `customs_bol_budget_probe` (`$0.04`)
- **AI crawler and structured data readiness** → `ai_site_readiness_audit` (`$0.05`)
- **Collectible net bids, grading hurdles and box recovery** → `collectible_bid_grading_suite` (`$0.08`)
- **Overseas buyer feedback to sample requirement** → `overseas_pain_to_sourcing_brief` (`$0.06`)
- **Vehicle campaigns, complaint timing and EV payback** → `vehicle_recall_complaint_roi` (`$0.06`)
- **Food listing allergens and recall lot QA** → `food_allergen_recall_qa` (`$0.05`)
- **Music recording identity and artist page audit** → `music_catalog_split_audit` (`$0.05`)
- **Venue weather alert overlap** → `outdoor_event_weather_guard` (`$0.04`)

---

## Included Tools (38 Endpoints)

All tools use **Apify Pay-Per-Event** at `$0.01` per `unitcost-credit` unit. Charges apply **only after a valid result is returned or pushed to the Dataset**.

### Group 1 — Trade, Tariffs & Sourcing

| # | MCP Tool Name | REST Route (Standby) | Apify PPE Units | Latency Target | What It Does |
| --- | --- | --- | --- | --- | --- |
| 1 | `calculate_cn_us_landed_cost` | `POST /v1/cn-us-landed-cost` | 12 (`$0.12`) | `<150ms` deterministic / `<3s` lookup | 2026 CN/HK→US USITC HTSUS tariff stacking (MFN + Sec. 301 + 9903.05.31 + Sec. 232), CBP FY2027 MPF/HMF, AD/CVD radar & CPSC/FDA/FCC flags |
| 2 | `check_packaging_fee_cliff` | `POST /v1/packaging-fee-cliff` | 12 (`$0.12`) | `<15ms` | 2026 US Amazon FBA & UPS/FedEx Ground dimensional fee-cliff reverse optimizer with bulge tolerance & tooling payback |
| 4 | `audit_china_supplier` | `POST /v1/china-supplier-audit` | 24 (`$0.24`) | `<500ms` | DHS UFLPA / OFAC SDN / BIS sanctions screening + GB 32100 USCC verification & forced-labor risk triage |
| 5 | `verify_product_cert_and_lab` | `POST /v1/cert-lab-verify` | 24 (`$0.24`) | `<800ms` | Live openFDA 510(k) / registration checks + CPSC-accepted lab & UL/FCC certificate fraud screening |
| 9 | `calculate_max_fob_reverse` | `POST /v1/max-fob-reverse-calc` | 3 (`$0.03`) | Local | Set a whole-cent FOB counteroffer. Compare minimum sales by MOQ, required retail price, freight alternatives and net savings from resizing. |
| 16 | `normalize_unit_prices` | `POST /v1/unit-price-normalize` | 3 (`$0.03`) | Offline or optional FX quote | Find the lowest checkout cost with minimum orders, quantity caps, tax and delivery. Check whether an extra pack earns free shipping. Optional FX uses [free European Central Bank rates](https://www.ecb.europa.eu/stats/eurofxref/eurofxref-daily.xml). |
| 21 | `wholesale_1688_moq_margin_room` | `POST /v1/wholesale-1688-moq-margin-room` | 8 (`$0.08`) | `<2s snapshot` | Choose a same-SKU order under a landed cash budget and sales cap. Read decision.action, target units and break-even sales after freight, losses, commissions and returns. US quotes use the reverse FOB engine. Supply import costs for other markets. |
| 31 | `customs_bol_budget_probe` | `POST /v1/customs-bol-budget-probe` | 4 (`$0.04`) | `<2s snapshot` | Use local HTS candidates, result counts and flat or source-tier quotes to size a shipment search, including worst-case record costs. No purchase is made. |
| 33 | `collectible_bid_grading_suite` | `POST /v1/collectible-bid-grading-suite` | 8 (`$0.08`) | `<2s snapshot` | Use matched realized sales to cap a dealer offer after fees, returns and shipping. Model grading hurdles, sell-through, reissue exposure and verified alternative printings. |
| 34 | `overseas_pain_to_sourcing_brief` | `POST /v1/overseas-pain-to-sourcing-brief` | 6 (`$0.06`) | `<2s snapshot` | Check measurable sample tolerances against independent local requests. Flag conflicting feedback, licensing restrictions and scheduled restocks before commissioning a run. |

### Group 2 — Compliance, HR & Ad QA

| # | MCP Tool Name | REST Route (Standby) | Apify PPE Units | Latency Target | What It Does |
| --- | --- | --- | --- | --- | --- |
| 3 | `check_us_product_compliance` | `POST /v1/us-compliance-guard` | 12 (`$0.12`) | `<100ms` | 2026-07 CPSC eFiling readiness, EPA/FDA/FTC/Prop 65 listing copy linter & SaferProducts recall matching |
| 6 | `check_us_job_posting_compliance` | `POST /v1/us-job-posting-compliance` | 12 (`$0.12`) | `<20ms` | US multi-state pay transparency statutory audit & ATS vs. job-board salary drift detection |
| 7 | `check_promo_price_compliance` | `POST /v1/promo-price-compliance` | 12 (`$0.12`) | `<15ms` | EU Omnibus Art. 6a (`Aldi Süd C-330/23` 30-day lowest prior price) & UK/US promotional pricing verifier |
| 14 | `verify_job_board_listing` | `POST /v1/job-board-verify` | 6 (`$0.06`) | Snapshot or live ATS | Match the official posting ID and deadline. Separate remote work eligibility from the office address and flag incomplete boards or conflicting listings. |
| 15 | `check_ad_landing_drift` | `POST /v1/ad-landing-drift` | 6 (`$0.06`) | Snapshot or live landing page | Check the advertised variant, public price and stock. Separate member and old prices, verify coupon conditions and flag conflicts before pausing an ad. |
| 25 | `eu_global_entity_kyb_graph` | `POST /v1/eu-global-entity-kyb-graph` | 8 (`$0.08`) | `<2s snapshot` | Check a payee and claimed direct parent against LEIs, VAT holder, UK history, domain and local sanctions data. Read decision.action for the next verification. A name alone cannot confirm identity. Stale or incomplete sanctions data stops the check. |
| 35 | `vehicle_recall_complaint_roi` | `POST /v1/vehicle-recall-complaint-roi` | 6 (`$0.06`) | `<2s snapshot` | Prioritize model-year recalls for VIN checks, time pre-campaign complaints, compare source medians and find the charging mix that recovers an EV premium within ownership_years. |
| 36 | `food_allergen_recall_qa` | `POST /v1/food-allergen-recall-qa` | 5 (`$0.05`) | `<2s snapshot` | Separate allergen declarations, trace warnings and contradictory claims. Check the GTIN and lot against supplied openFDA notices before reviewing the package. |
| 38 | `outdoor_event_weather_guard` | `POST /v1/outdoor-event-weather-guard` | 4 (`$0.04`) | `<2s snapshot` | Find the highest-priority overlap between an event and NWS alerts. Use a supplied snapshot or opt in to an official US point lookup. Missing coverage stays unknown. |

### Group 3 — DevSecOps, Mobile & RAG

| # | MCP Tool Name | REST Route (Standby) | Apify PPE Units | Latency Target | What It Does |
| --- | --- | --- | --- | --- | --- |
| 8 | `check_app_sdk_privacy_diff` | `POST /v1/app-sdk-privacy-diff` | 12 (`$0.12`) | `<20ms` | Cross-platform iOS `PrivacyInfo.xcprivacy` & Google Play Data Safety SDK diff auditor for CI pipelines |
| 11 | `audit_oss_package_health` | `POST /v1/oss-package-health-audit` | 4 (`$0.04`) | Offline or live | Check exact npm and PyPI releases against OSV, license policy and maintenance evidence. Compare stable upgrades in the same batch. Use extended_report for up to 16 KiB. |
| 17 | `check_citation_freshness` | `POST /v1/citation-freshness-check` | 5 (`$0.05`) | Snapshots or bounded parallel fetches | Check 1–10 sources for broken links, stale quotes, negated figures or values from the wrong table row. Compare Crossref and Europe PMC notices by DOI. |
| 23 | `academic_citation_integrity` | `POST /v1/academic-citation-integrity` | 5 (`$0.05`) | `<2s snapshot` | Prioritize retraction, update and duplicate-study checks. Keep each DOI and trial endpoint separate. Use snapshots or check up to ten distinct DOIs in one live batch. Read decision.action and citation_index first. |
| 26 | `app_market_review_triage` | `POST /v1/app-market-review-triage` | 5 (`$0.05`) | `<2s snapshot` | Triage release-specific reviews, device complaints and missing features. Optionally verify iOS storefront versions with Apple. Read decision.action to separate observed differences from regions worth investigating. |
| 29 | `oss_major_upgrade_risk` | `POST /v1/oss-major-upgrade-risk` | 4 (`$0.04`) | `<2s snapshot` | Isolate new migration blockers and find the first published patch worth retesting. Supply registry versions or opt in to official npm verification. |
| 32 | `ai_site_readiness_audit` | `POST /v1/ai-site-readiness-audit` | 5 (`$0.05`) | `<2s snapshot` | Separate root crawl rules from homepage noindex, sitemap XML and JSON-LD issues using snapshots or public HTTPS files. These checks cannot establish indexing. |

### Group 4 — Market, Pricing & Content Intel

| # | MCP Tool Name | REST Route (Standby) | Apify PPE Units | Latency Target | What It Does |
| --- | --- | --- | --- | --- | --- |
| 10 | `check_entity_domain_consistency` | `POST /v1/entity-domain-consistency` | 8 (`$0.08`) | Local or live | Flag changed payees and lookalike Reply-To domains. Review DNS, RDAP, website and sanctions evidence before a wire. No payment authorization. |
| 12 | `diff_shopify_catalog` | `POST /v1/shopify-catalog-diff` | 5 (`$0.05`) | Snapshot or live | Compare matched prices and the basket in stock both times. Separate promotions and stockouts from missing pages in authorized Shopify exports. |
| 13 | `diff_saas_pricing` | `POST /v1/saas-pricing-diff` | 5 (`$0.05`) | Offline or live vendor page | Reprice the same seats and usage under both contracts. Check billed blocks against invoices and find the discount or usage cap that preserves the budget. |
| 18 | `check_local_hours_holiday` | `POST /v1/local-hours-holiday-check` | 3 (`$0.03`) | Snapshot or live calendar and hours | Plan a continuous visit across split shifts, seasonal hours and holidays. See the earliest arrival, latest feasible start and finish, including daylight saving checks. |
| 19 | `analyze_serp_intent_overlap` | `POST /v1/serp-intent-overlap` | 4 (`$0.04`) | Offline or optional web check | Cluster only when all keyword pairs agree. Compare two rankings and optional first-party page clicks to catch competing targets before consolidation. |
| 20 | `analyze_cross_platform_topics` | `POST /v1/cross-platform-topic-echo` | 4 (`$0.04`) | Offline or optional live search | Exclude reposts and known cross-posting authors. Require repeat mentions on different dates and see how many more independent reports are needed. |
| 22 | `return_vs_rewrite_triage` | `POST /v1/return-vs-rewrite-triage` | 6 (`$0.06`) | `<2s snapshot` | Route de-identified returns to inspection, listing edits or review. Match the version at purchase, count one defect per linked order and keep verified evidence ahead of reposts. Read decision.action and tickets. |
| 24 | `local_review_inflection` | `POST /v1/local-review-inflection` | 4 (`$0.04`) | `<2s snapshot` | Prioritize branch visits and chain issues using time-stamped reviews against lifetime and prior-window ratings. Check dated receipts against the applicable menu. Read decision.action and affected branch indexes. |
| 27 | `tutorial_faq_gap_falsifier` | `POST /v1/tutorial-faq-gap-falsifier` | 5 (`$0.05`) | `<2s snapshot` | Choose whether to reuse, update, translate or investigate a tutorial, FAQ or replacement part. Check language, aliases, model and version. Optional Monid web discovery finds leads for manual verification. |
| 28 | `brand_channel_price_gap` | `POST /v1/brand-channel-price-gap` | 5 (`$0.05`) | `<2s snapshot` | Choose a public, deliverable offer by total cost for the exact variant and pack. Check both delivery dates before claiming savings. Read decision.action and channel_index. Substitutions require manual review. |
| 30 | `place_dedupe_increment` | `POST /v1/place-dedupe-increment` | 4 (`$0.04`) | `<2s snapshot` | Compare up to 2,000 places by source and ID, isolate conflicting branches and calculate how many skips recover the lookup cost. Large results pack two statuses per character. |
| 37 | `music_catalog_split_audit` | `POST /v1/music-catalog-split-audit` | 5 (`$0.05`) | `<2s snapshot` | Check release delivery by ISRC, track version and platform artist ID. Separate a possible second recording code from a remix, title-only candidate or duplicate delivery. |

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
    "shipping_mode": "ocean_lcl",
    "freight_per_unit_usd": 0.95,
    "fulfillment_fee_usd": 12.93,
    "supplier_quotes": [{ "moq": 1000, "quoted_fob_usd": 6.15 }]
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
    "shipping_mode": "ocean_lcl",
    "freight_per_unit_usd": 0.95,
    "fulfillment_fee_usd": 12.93,
    "supplier_quotes": [{ "moq": 1000, "quoted_fob_usd": 6.15 }]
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
