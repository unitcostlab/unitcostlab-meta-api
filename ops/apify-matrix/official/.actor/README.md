For multi-source checks, see [UnitCostLab Live-Data Recipes](https://apify.com/unitcostlab/unitcostlab-live-data-recipes).

# UnitCostLab Trade & Official Data Checks $0.03–$0.24

Connect to `/mcp` for all 16 tools. In Standby, authenticate with an Apify token. Call `tools/list` to check required fields or read `GET /openapi.json`. For REST, send just the payload object to the chosen endpoint.

## Dataset Run example

Choose a tool in Apify Console or submit an input object like this. Replace the example with your own request.

```json
{
  "tool": "calculate_cn_us_landed_cost",
  "payload": {
    "hts_code": "9504.40.0000",
    "origin_country": "CN",
    "destination_country": "US",
    "unit_fob_usd": 2.4,
    "quantity": 500,
    "shipping_mode": "express_air",
    "unit_weight_kg": 0.08,
    "carton_cm": {
      "length": 50,
      "width": 40,
      "height": 30
    },
    "units_per_carton": 100,
    "target_audience": "adult_collectible_14plus",
    "include_cpsc_recalls": false,
    "compare_shipping": true,
    "other_costs_usd": 150,
    "pricing": {
      "sale_price_usd": 12.99,
      "selling_fee_pct": 15,
      "fulfillment_per_unit_usd": 2.5,
      "sellable_units": 480,
      "target_margin_pct": 30
    }
  }
}
```

A successful run writes one Dataset item with tool, route, verdict, price_usd, credits_charged, latency_ms and output. The OUTPUT record summarizes delivery. If settlement is unconfirmed, check the Actor run before retrying.

## Choose a tool

| ID | MCP tool | REST route | PPE units | Task and input |
| --- | --- | --- | --- | --- |
| #1 | `calculate_cn_us_landed_cost` | `POST /v1/cn-us-landed-cost` | 12 (`$0.12`) | China/HK -> US landed cost, HTSUS 2026 tariffs, Sec 301/232, CBP fees, AD/CVD or carrier comparison. Supply unit_fob_usd, quantity, and an HTS code or English/Chinese product description. |
| #3 | `check_us_product_compliance` | `POST /v1/us-compliance-guard` | 12 (`$0.12`) | Screen US product listing claims, CPSC eFiling, CPC certificate triggers & model/GTIN recalls. Supply product_description (plus optional brand, model, UPC, or listing copy). |
| #4 | `audit_china_supplier` | `POST /v1/china-supplier-audit` | 24 (`$0.24`) | Screen Chinese suppliers, payees, owners or 18-digit USCCs against DHS UFLPA, OFAC SDN & BIS. Supply supplier_name (plus optional USCC, exporter/beneficiary names, or business_scope). |
| #5 | `verify_product_cert_and_lab` | `POST /v1/cert-lab-verify` | 24 (`$0.24`) | Forensically verify FDA 510(k)/recalls, UL certificate scope, FCC IDs & CPSC test-lab accreditation. Supply certificate/lab fields (product_scope, lab_name, FCC/FDA/UL IDs, holder vs manufacturer). |
| #10 | `check_entity_domain_consistency` | `POST /v1/entity-domain-consistency` | 8 (`$0.08`) | Detect B2B BEC/payee swaps, free webmail, sanctions & newly registered RDAP/DNS domains. Supply claimed_entity_name plus website_domain, contact_email, or payee_or_beneficiary_name. |
| #11 | `audit_oss_package_health` | `POST /v1/oss-package-health-audit` | 4 (`$0.04`) | Audit exact npm/PyPI package versions for OSV CVEs, SPDX copyleft policy & deps.dev health. Supply packages array (ecosystem npm/pypi, name, exact version or candidate upgrades). |
| #12 | `diff_shopify_catalog` | `POST /v1/shopify-catalog-diff` | 5 (`$0.05`) | Diff Shopify storefront snapshots/URLs for SKU launches, in-stock price cuts, promos & stockouts. Supply baseline_products and current_products arrays (or authorized store_domain). |
| #13 | `diff_saas_pricing` | `POST /v1/saas-pricing-diff` | 5 (`$0.05`) | Compare SaaS renewal costs at the same usage and find the discount needed to stay on budget. Send current.pricing_url or USD plans/HTML. Add a baseline for changes and a roster, floor and cutoff for seat_review. |
| #14 | `verify_job_board_listing` | `POST /v1/job-board-verify` | 6 (`$0.06`) | Check a job ID, deadline and remote work limits against the employer’s official ATS feed. Supply official ATS board/company details, claimed title/ID, and optional applicant location. |
| #17 | `check_citation_freshness` | `POST /v1/citation-freshness-check` | 5 (`$0.05`) | Prioritize repairs for broken links, changed quotes and drifted figures across 1–10 web citations. Supply 1–10 URL or snapshot citations with optional quotes or figures. |
| #18 | `check_local_hours_holiday` | `POST /v1/local-hours-holiday-check` | 3 (`$0.03`) | Check whether a visit fits official store hours, split shifts, map conflicts and holidays. Send business_name, target_date and official_url or a schedule. Add target_time for a visit. |
| #23 | `academic_citation_integrity` | `POST /v1/academic-citation-integrity` | 5 (`$0.05`) | Audit academic DOIs and JATS proofs for retractions, errata, trials and press holds. Send works with up to 10 DOIs and live=true, or a JATS proof with registry evidence. |
| #25 | `eu_global_entity_kyb_graph` | `POST /v1/eu-global-entity-kyb-graph` | 8 (`$0.08`) | Verify EU/UK corporate payees via GLEIF LEI, parent lineage, VIES VAT and sanctions. Send payee_name, LEI or EU VAT ID and live=true for lookup. UK records need a snapshot. |
| #26 | `app_market_review_triage` | `POST /v1/app-market-review-triage` | 5 (`$0.05`) | Fetch iOS reviews by app ID or triage App Store and Google Play release complaints. Send app_id with live_ios_reviews country codes, stores or rollout data. |
| #32 | `ai_site_readiness_audit` | `POST /v1/ai-site-readiness-audit` | 5 (`$0.05`) | Audit robots.txt, llms.txt, redirects, canonicals, sitemaps & JSON-LD for AI crawler readiness. Supply domain (plus live=true for public probes or an offline snapshot object). |
| #38 | `outdoor_event_weather_guard` | `POST /v1/outdoor-event-weather-guard` | 4 (`$0.04`) | Match US NWS weather alert polygons/UGC zones against outdoor event and curfew hours. Send US venue coordinates, country, ISO starts/ends, time_zone and live_nws=true or an alert snapshot. |

## Billing

One `unitcost-credit` costs $0.01. Each successful tool call costs $0.03–$0.24, as listed above. Standby charges after validating the result. Dataset Runs charge after the item is written. Discovery, invalid input, required-source outages and failed Dataset writes incur no PPE charge.
