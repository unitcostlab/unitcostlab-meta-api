# #19 SERP Intent Overlap & Keyword Merge vs. Split Clustering API

[← All 44 UnitCostLab Tools](./README.md) · [Main README](../../README.md) · [Live Interactive Page](https://api.unitcostlab.com/tools/serp-intent-overlap) · [Single-Tool OpenAPI 3.1](https://api.unitcostlab.com/openapi/serp-intent-overlap.json) · [Official MCP Registry](https://registry.modelcontextprotocol.io/v0.1/servers/com.unitcostlab.api%2Fserp-intent-overlap/versions/latest)

> **REST:** `POST https://api.unitcostlab.com/v1/serp-intent-overlap`  
> **Dedicated Single-Tool MCP:** `https://api.unitcostlab.com/mcp/serp-intent-overlap` (`analyze_serp_intent_overlap`) · **Full 38-Tool Studio MCP:** `https://api.unitcostlab.com/mcp`  
> **Official MCP Registry:** `com.unitcostlab.api/serp-intent-overlap` (`v1.6.1`, `status: active`)  
> **Price:** `4 credits` (`$0.04` per valid result; `$0.00` on `400/401/402/413/429/503` errors)  
> **Vertical:** Market, Pricing & Content Intel · **Domain:** SEO Architecture & Content Operations  
> **Target Audience:** SEO platforms, programmatic content pipelines & growth marketing agents  
> **Latency Target:** <15ms offline / optional web comparison subject to provider latency · **Execution Mode:** Deterministic rules + optional live zero-cost official APIs

## Overview

Use when planning SEO pages for 2–15 keywords by comparing SERP URL/host overlap to decide merge-vs-split architecture and avoid cannibalization. Supply 2–15 keyword SERP result lists (plus optional site_domain and page clicks). Returns decision.action, validated page clusters, and held_keywords flagging conflicting rankings. $0.04/call ($0 on errors). Offline deterministic clustering unless web_check requests 2–4 queries.

**Tags:** `seo` `serp-clustering` `keyword-clustering` `keyword-intent` `search-intent` `seo-architecture` `programmatic-seo` `url-overlap` `content-ops` `cannibalization`

## Supported Scenarios (3 Built-In Presets)

- **Batch SERP URL Overlap & Merge vs. Split Page Clustering ($0.04)** — Strip utm/gclid tracking noise, cluster synonymous tariff keywords into one page, and split FBA box limits into a dedicated page.
- **SERP Clustering with Minimum-Sample Abstention Guard** — Demonstrate safe INSUFFICIENT_SAMPLE abstention when scraped SERP URL lists fall below min_urls_per_query.
- **Retest a keyword cluster against another day** — Hold an apparent page merge when a second organic sample from the same market shows different intent.

## Input Parameters

| Parameter | Type | Required | Constraints / Default | Description |
| :--- | :--- | :---: | :--- | :--- |
| `as_of` | string | No | format: `date-time` | Evaluation instant for exports, defaults to now. |
| `migration` | object ({ retire_pages, max_exposed_clicks, capture_quote, search_console }) | No | — | Search Console web keys in order: query, page, country, device, optionally date. With one ranking use 14–31 complete daily records per query and page for a historical traffic screen. This does not establish repeated ranking agreement. |
| `response_detail` | enum (`auto`, `full`) | No | default: `"auto"` | Auto returns all pair scores in compact_pairs for large batches. Full keeps the expanded pairwise_matrix and URL samples. |
| `web_check` | object ({ country_code, language_code }) | No | — | Optional live second sample via TinyFish web search, 2–4 keywords. Sends only the keywords and locale through Monid. Requires a configured host. Does not replace the primary engine ranking. |
| `site_domain` | string | No | maxLen: `253` | Optional domain you control. Identify which existing page ranks for most terms in each cluster, including subdomains. No request is made. |
| `queries` | array<object ({ keyword, urls, comparison_urls, search_performance })> \| array<object ({ search_parameters, search_metadata, organic_results })> | **Yes** | — | 2–15 ranked queries, or an unordered batch of SerpApi JSON exports for those queries. Use one or two captures per keyword. |
| `merge_threshold` | number | No | default: `0.35`, min: `0.1`, max: `0.95` | Exact-URL Jaccard threshold at or above which two keywords share one target page. |
| `split_threshold` | number | No | default: `0.1`, min: `0`, max: `0.5` | Exact-URL Jaccard threshold at or below which two keywords require separate pages. |
| `min_urls_per_query` | integer | No | default: `5`, min: `2`, max: `10` | Minimum unique valid URLs per query required before recommending merge/split (otherwise abstains). |

## Usage Examples

### 1. REST API (`curl` + Prepaid Bearer Key)

```bash
curl -sS -X POST "https://api.unitcostlab.com/v1/serp-intent-overlap" \
  -H "Authorization: Bearer ama_live_YOUR_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{
  "merge_threshold": 0.35,
  "split_threshold": 0.1,
  "min_urls_per_query": 5,
  "queries": [
    {
      "keyword": "china to us tariff calculator",
      "urls": [
        "https://hts.usitc.gov/search?utm_source=google",
        "https://api.unitcostlab.com/tools/cn-us-landed-cost",
        "https://www.trade.gov/tariff-tools",
        "https://www.cbp.gov/trade/programs-administration/determining-duty-rates",
        "https://www.flexport.com/glossary/landed-cost/",
        "https://www.shopify.com/blog/landed-cost"
      ]
    },
    {
      "keyword": "import duty calculator china to usa",
      "urls": [
        "https://hts.usitc.gov/search",
        "https://api.unitcostlab.com/tools/cn-us-landed-cost?gclid=abc123",
        "https://www.trade.gov/tariff-tools",
        "https://www.cbp.gov/trade/programs-administration/determining-duty-rates",
        "https://www.simplyduty.com/import-calculator/",
        "https://www.freightos.com/freight-resources/customs-duty-calculator/"
      ]
    },
    {
      "keyword": "amazon fba box size limits 2026",
      "urls": [
        "https://sellercentral.amazon.com/help/hub/reference/G201105770",
        "https://api.unitcostlab.com/tools/packaging-fee-cliff",
        "https://www.ups.com/us/en/support/shipping-support/shipping-costs-rates.page",
        "https://www.fedex.com/en-us/shipping/rate-changes.html",
        "https://www.junglescout.com/resources/articles/amazon-fba-fees/",
        "https://www.helium10.com/blog/amazon-fba-size-tiers/"
      ]
    }
  ]
}'
```

### 2. Streamable HTTP MCP (Dedicated Single-Tool `/mcp/serp-intent-overlap` or Full `/mcp`)

Connect any MCP client (Claude, Cursor, Windsurf, custom agents) to the isolated single-tool server `https://api.unitcostlab.com/mcp/serp-intent-overlap` (or the full 38-tool gateway `https://api.unitcostlab.com/mcp`) and invoke `analyze_serp_intent_overlap`:

```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "method": "tools/call",
  "params": {
    "name": "analyze_serp_intent_overlap",
    "arguments": {
      "merge_threshold": 0.35,
      "split_threshold": 0.1,
      "min_urls_per_query": 5,
      "queries": [
        {
          "keyword": "china to us tariff calculator",
          "urls": [
            "https://hts.usitc.gov/search?utm_source=google",
            "https://api.unitcostlab.com/tools/cn-us-landed-cost",
            "https://www.trade.gov/tariff-tools",
            "https://www.cbp.gov/trade/programs-administration/determining-duty-rates",
            "https://www.flexport.com/glossary/landed-cost/",
            "https://www.shopify.com/blog/landed-cost"
          ]
        },
        {
          "keyword": "import duty calculator china to usa",
          "urls": [
            "https://hts.usitc.gov/search",
            "https://api.unitcostlab.com/tools/cn-us-landed-cost?gclid=abc123",
            "https://www.trade.gov/tariff-tools",
            "https://www.cbp.gov/trade/programs-administration/determining-duty-rates",
            "https://www.simplyduty.com/import-calculator/",
            "https://www.freightos.com/freight-resources/customs-duty-calculator/"
          ]
        },
        {
          "keyword": "amazon fba box size limits 2026",
          "urls": [
            "https://sellercentral.amazon.com/help/hub/reference/G201105770",
            "https://api.unitcostlab.com/tools/packaging-fee-cliff",
            "https://www.ups.com/us/en/support/shipping-support/shipping-costs-rates.page",
            "https://www.fedex.com/en-us/shipping/rate-changes.html",
            "https://www.junglescout.com/resources/articles/amazon-fba-fees/",
            "https://www.helium10.com/blog/amazon-fba-size-tiers/"
          ]
        }
      ]
    }
  }
}
```

### 3. Pay-Per-Request via x402 (Base Mainnet USDC, No Account Needed)

Send the same `POST https://api.unitcostlab.com/v1/serp-intent-overlap` request without an API key to receive an `HTTP 402` quote for **$0.04 USDC** on Base Mainnet (`eip155:8453`), then retry with your signed `PAYMENT-SIGNATURE` header.

### 4. Run on Apify Store (Pay-Per-Event)

- **Dedicated Vertical Actor:** [UnitCostLab Market, Pricing & Intel — 12 MCP APIs](https://apify.com/unitcostlab/unitcostlab-ecommerce-intel-mcp)
- **Full 38-API Studio Actor:** [UnitCostLab — 38 Trade, Compliance, Research & Market MCP APIs](https://apify.com/unitcostlab/unitcostlab-meta-api)

**Ready-to-Run Apify Public Tasks:**

- [Batch SERP URL Overlap & Merge vs. Split Page Clustering](https://apify.com/unitcostlab/unitcostlab-ecommerce-intel-mcp/examples/batch-serp-url-overlap-merge-vs-split-page-clustering) (`unitcostlab-ecommerce-intel-mcp`)

## Pricing & Zero-Charge Contract

- **Unit Cost:** `4 credits` (`$0.04`) under the unified `cent_v2` ledger (`1 credit = $0.01`).
- **Zero Charge on Failures:** Invalid requests (`HTTP 400`), auth/quota rejections (`401`/`402`), payload limits (`413`), rate limits (`429`), and upstream outages (`503`) always cost **`$0.00`**.
- **Idempotency:** Pass an `Idempotency-Key` header on REST requests to prevent duplicate charges on network retries.

## Related Tools in Market, Pricing & Content Intel

- [#10 B2B Vendor Payee, Email Domain, RDAP Age & Sanctions Check](./entity-domain-consistency.md) (`8 cr` / `$0.08`)
- [#12 Shopify Store Catalog Price, Promo & Stockout Diff API](./shopify-catalog-diff.md) (`5 cr` / `$0.05`)
- [#13 SaaS Pricing Hike, Per-Seat Shift & Shrinkflation Detector](./saas-pricing-diff.md) (`5 cr` / `$0.05`)
- [#18 Local Business Hours vs. Map Conflict & Holiday Risk Checker](./local-hours-holiday-check.md) (`3 cr` / `$0.03`)
- [#20 Cross-Platform Topic Echo & Independent Signal Check](./cross-platform-topic-echo.md) (`4 cr` / `$0.04`)
- [#22 Return Ticket, Listing Copy & Batch Inspection Triage](./return-vs-rewrite-triage.md) (`6 cr` / `$0.06`)
- [#24 Branch Review Drop & Menu Price Check](./local-review-inflection.md) (`4 cr` / `$0.04`)
- [#27 Challenge tutorial, FAQ and spare part gaps](./tutorial-faq-gap-falsifier.md) (`5 cr` / `$0.05`)
- [#28 Brand vs channel checkout price and availability](./brand-channel-price-gap.md) (`5 cr` / `$0.05`)
- [#30 Incremental place enrichment and duplicate review](./place-dedupe-increment.md) (`4 cr` / `$0.04`)
- [#37 Music recording identity and artist page audit](./music-catalog-split-audit.md) (`5 cr` / `$0.05`)
