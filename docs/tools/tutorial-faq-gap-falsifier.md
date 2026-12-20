# #27 Challenge tutorial, FAQ and spare part gaps

[← All 44 UnitCostLab Tools](./README.md) · [Main README](../../README.md) · [Live Interactive Page](https://api.unitcostlab.com/tools/tutorial-faq-gap-falsifier) · [Single-Tool OpenAPI 3.1](https://api.unitcostlab.com/openapi/tutorial-faq-gap-falsifier.json) · [Official MCP Registry](https://registry.modelcontextprotocol.io/v0.1/servers/com.unitcostlab.api%2Ftutorial-faq-gap-falsifier/versions/latest)

> **REST:** `POST https://api.unitcostlab.com/v1/tutorial-faq-gap-falsifier`  
> **Dedicated Single-Tool MCP:** `https://api.unitcostlab.com/mcp/tutorial-faq-gap-falsifier` (`tutorial_faq_gap_falsifier`) · **Full 38-Tool Studio MCP:** `https://api.unitcostlab.com/mcp`  
> **Official MCP Registry:** `com.unitcostlab.api/tutorial-faq-gap-falsifier` (`v1.6.1`, `status: active`)  
> **Price:** `5 credits` (`$0.05` per valid result; `$0.00` on `400/401/402/413/429/503` errors)  
> **Vertical:** Market, Pricing & Content Intel · **Domain:** Content and catalog research  
> **Target Audience:** Support editors and product teams  
> **Latency Target:** <2s snapshot · **Execution Mode:** Deterministic rules + optional live zero-cost official APIs

## Overview

Use before paying to write a new tutorial, FAQ, or spare-part guide to test whether existing help-center docs under aliases already cover it (reuse, repair, translate, or commission). Supply request topic, target language, and first_pass/second_pass doc candidates or help-center HTML. Returns reuse/repair/translate/commission verdict and verified coverage gaps to save content spend. $0.05/call ($0 on errors). Web discovery finds leads only; does not auto-publish docs.

**Tags:** `faq` `support` `parts`

## Supported Scenarios (7 Built-In Presets)

- **Retest a tutorial gap under alternate terminology** — Withdraw a proposed guide if an existing alias covers the request.
- **Audit FAQ coverage for the current release** — Do not count an obsolete answer.
- **Find a compatible replacement part** — Check the manufacturer part number and compatibility list.
- **Deduplicate reposts across short and long video search** — Match original video IDs and filter by publication language.
- **Retest a proposed utility against existing tools** — Flag missing second-search evidence.
- **Reuse a printer guide only for the right model and firmware** — Choose the existing field guide for the installed printer. Exclude a guide for a sibling model and an older reset procedure before assigning a new tutorial.
- **Decide whether a calibration FAQ needs translation** — Check the English results for actual instructions. A glossary entry and a manual in another language leave a possible translation need for review.

## Input Parameters

| Parameter | Type | Required | Constraints / Default | Description |
| :--- | :--- | :---: | :--- | :--- |
| `request` | string | **Yes** | minLen: `1`, maxLen: `128` | User question, support ticket topic, or suspected missing tutorial/FAQ subject. |
| `aliases` | array<string> | No | maxItems: `20` | Alternate names, synonyms, SKUs, or regional spellings to check during matching. |
| `language` | string | **Yes** | minLen: `1`, maxLen: `128` | Target BCP-47 language code for the requested guide (e.g., en, fr, de, ja). |
| `version` | string | No | minLen: `1`, maxLen: `128` | Optional software or firmware version scope for the procedure. |
| `model` | string | No | minLen: `1`, maxLen: `128` | Optional hardware product model or spare-part number. |
| `author_ids` | array<string> | No | default: `[]`, maxItems: `300` | Optional list of internal/verified author IDs used to filter authoritative documentation. |
| `first_pass` | array<object ({ id, title, version, language, compatible_with, ... })> | No | maxItems: `100` | Initial search results or existing help-center articles found under the primary query. |
| `second_pass` | array<object ({ id, title, version, language, compatible_with, ... })> | No | maxItems: `100` | Alias/synonym second-pass search results used to falsify an apparent documentation gap. |
| `helpdesk` | object ({ captured_at, reference, tickets, forms, catalog, ... }) | No | — | Alternative to pre-reviewed results. Uses the supplied private corpus only, with exports up to seven days old. |
| `web_check` | object ({ country_code }) | No | — | Only for unresolved requests. Send public request, first alias, model, version and locale to the configured TinyFish search. Never include private data. |

## Usage Examples

### 1. REST API (`curl` + Prepaid Bearer Key)

```bash
curl -sS -X POST "https://api.unitcostlab.com/v1/tutorial-faq-gap-falsifier" \
  -H "Authorization: Bearer ama_live_YOUR_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{
  "request": "install offline",
  "aliases": [
    "air gap setup"
  ],
  "language": "en",
  "version": "v3",
  "author_ids": [
    "a",
    "b",
    "a"
  ],
  "first_pass": [],
  "second_pass": [
    {
      "id": "t1",
      "title": "Air gap setup",
      "language": "en",
      "version": "v3",
      "covers_request": true
    }
  ]
}'
```

### 2. Streamable HTTP MCP (Dedicated Single-Tool `/mcp/tutorial-faq-gap-falsifier` or Full `/mcp`)

Connect any MCP client (Claude, Cursor, Windsurf, custom agents) to the isolated single-tool server `https://api.unitcostlab.com/mcp/tutorial-faq-gap-falsifier` (or the full 38-tool gateway `https://api.unitcostlab.com/mcp`) and invoke `tutorial_faq_gap_falsifier`:

```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "method": "tools/call",
  "params": {
    "name": "tutorial_faq_gap_falsifier",
    "arguments": {
      "request": "install offline",
      "aliases": [
        "air gap setup"
      ],
      "language": "en",
      "version": "v3",
      "author_ids": [
        "a",
        "b",
        "a"
      ],
      "first_pass": [],
      "second_pass": [
        {
          "id": "t1",
          "title": "Air gap setup",
          "language": "en",
          "version": "v3",
          "covers_request": true
        }
      ]
    }
  }
}
```

### 3. Pay-Per-Request via x402 (Base Mainnet USDC, No Account Needed)

Send the same `POST https://api.unitcostlab.com/v1/tutorial-faq-gap-falsifier` request without an API key to receive an `HTTP 402` quote for **$0.05 USDC** on Base Mainnet (`eip155:8453`), then retry with your signed `PAYMENT-SIGNATURE` header.

### 4. Run on Apify Store (Pay-Per-Event)

- **Dedicated Vertical Actor:** [UnitCostLab Market, Pricing & Intel — 12 MCP APIs](https://apify.com/unitcostlab/unitcostlab-ecommerce-intel-mcp)
- **Full 38-API Studio Actor:** [UnitCostLab — 38 Trade, Compliance, Research & Market MCP APIs](https://apify.com/unitcostlab/unitcostlab-meta-api)

**Ready-to-Run Apify Public Tasks:**

- [Retest a tutorial gap under alternate terminology](https://apify.com/unitcostlab/unitcostlab-ecommerce-intel-mcp/examples/retest-a-tutorial-gap-under-alternate-terminology) (`unitcostlab-ecommerce-intel-mcp`)

## Pricing & Zero-Charge Contract

- **Unit Cost:** `5 credits` (`$0.05`) under the unified `cent_v2` ledger (`1 credit = $0.01`).
- **Zero Charge on Failures:** Invalid requests (`HTTP 400`), auth/quota rejections (`401`/`402`), payload limits (`413`), rate limits (`429`), and upstream outages (`503`) always cost **`$0.00`**.
- **Idempotency:** Pass an `Idempotency-Key` header on REST requests to prevent duplicate charges on network retries.

## Related Tools in Market, Pricing & Content Intel

- [#10 B2B Vendor Payee, Email Domain, RDAP Age & Sanctions Check](./entity-domain-consistency.md) (`8 cr` / `$0.08`)
- [#12 Shopify Store Catalog Price, Promo & Stockout Diff API](./shopify-catalog-diff.md) (`5 cr` / `$0.05`)
- [#13 SaaS Pricing Hike, Per-Seat Shift & Shrinkflation Detector](./saas-pricing-diff.md) (`5 cr` / `$0.05`)
- [#18 Local Business Hours vs. Map Conflict & Holiday Risk Checker](./local-hours-holiday-check.md) (`3 cr` / `$0.03`)
- [#19 SERP Intent Overlap & Keyword Merge vs. Split Clustering API](./serp-intent-overlap.md) (`4 cr` / `$0.04`)
- [#20 Cross-Platform Topic Echo & Independent Signal Check](./cross-platform-topic-echo.md) (`4 cr` / `$0.04`)
- [#22 Return Ticket, Listing Copy & Batch Inspection Triage](./return-vs-rewrite-triage.md) (`6 cr` / `$0.06`)
- [#24 Branch Review Drop & Menu Price Check](./local-review-inflection.md) (`4 cr` / `$0.04`)
- [#28 Brand vs channel checkout price and availability](./brand-channel-price-gap.md) (`5 cr` / `$0.05`)
- [#30 Incremental place enrichment and duplicate review](./place-dedupe-increment.md) (`4 cr` / `$0.04`)
- [#37 Music recording identity and artist page audit](./music-catalog-split-audit.md) (`5 cr` / `$0.05`)
