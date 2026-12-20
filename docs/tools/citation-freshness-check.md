# #17 RAG & Web Citation Link-Rot, Quote & Number Drift Verifier

[← All 44 UnitCostLab Tools](./README.md) · [Main README](../../README.md) · [Live Interactive Page](https://api.unitcostlab.com/tools/citation-freshness-check) · [Single-Tool OpenAPI 3.1](https://api.unitcostlab.com/openapi/citation-freshness-check.json) · [Official MCP Registry](https://registry.modelcontextprotocol.io/v0.1/servers/com.unitcostlab.api%2Fcitation-freshness-check/versions/latest)

> **REST:** `POST https://api.unitcostlab.com/v1/citation-freshness-check`  
> **Dedicated Single-Tool MCP:** `https://api.unitcostlab.com/mcp/citation-freshness-check` (`check_citation_freshness`) · **Full 38-Tool Studio MCP:** `https://api.unitcostlab.com/mcp`  
> **Official MCP Registry:** `com.unitcostlab.api/citation-freshness-check` (`v1.6.0`, `status: active`)  
> **Price:** `5 credits` (`$0.05` per valid result; `$0.00` on `400/401/402/413/429/503` errors)  
> **Vertical:** DevSecOps, Mobile & RAG · **Domain:** RAG Knowledge Ops & Fact Verification  
> **Target Audience:** AI research agents, RAG knowledge-base maintainers, editorial & compliance teams  
> **Latency Target:** <25ms offline / <5s bounded parallel live fetch · **Execution Mode:** Deterministic rules + optional live zero-cost official APIs

## Overview

Prioritize repairs for 1–10 RAG, report or documentation citations. Check public URLs or snapshots for broken destinations, blocked access, changed titles, quotes, exact figures and deprecation notices. Use expected_figures to bind amounts or rates to a nearby label. Optional include_doi_checks compares Crossref and Europe PMC signals for the exact DOI. Returns decision.priority_order and a per-item action. Matching a page does not establish that a claim is true. Set include_live_fetch=false for offline checks.

**Tags:** `citations` `citation-verification` `rag` `knowledge-base` `link-rot` `broken-links` `quote-verification` `hallucination-check` `ai-grounding` `fact-checking` `content-freshness`

## Supported Scenarios (3 Built-In Presets)

- **Batch RAG Citation Link-Rot, Quote & Number Drift Verifier ($0.05)** — Verify fresh quotes, detect deprecated pricing figures ($29 -> $49), and isolate HTTP 404 dead citations in one call.
- **Detect Paywalled & Cross-Domain Redirected Source Citations** — Flag off-domain redirects and paywall/access blocks before an AI summary or compliance document relies on stale citations.
- **Locate stale numeric claims in a knowledge base** — Distinguish an actual price change from formatting and an upstream timeout. Return the affected sentence locator.

## Input Parameters

| Parameter | Type | Required | Constraints / Default | Description |
| :--- | :--- | :---: | :--- | :--- |
| `print_order` | object ({ draft_sha256, captured_at, lock_at, cancel_before, proof_lead_minutes, ... }) | No | — | Auto-release print order. Exact UTF-8 Markdown SHA-256, inclusive proof completion at lock, exclusive cancellation deadline. Flat setup plus units, one currency. No action is sent. |
| `draft_markdown` | string | No | minLen: `1`, maxLen: `24000` | Excerpt with one literal [quoted claim](https://source#section) per supplied URL. Only URLs listed in citations are checked. |
| `as_of` | string | No | format: `date-time` | Editorial cutoff. Undated, future and expired snapshots are held. |
| `max_age_hours` | integer | No | min: `1`, max: `720` | Maximum page age at cutoff. Defaults to 24 hours. |
| `include_doi_checks` | boolean | No | default: `false` | Opt in to two public registry queries per batch. Only DOIs are sent to Crossref and Europe PMC. Requires include_live_fetch=true. |
| `include_live_fetch` | boolean | No | default: `true` | Fetch live public URLs (SSRF-guarded, bounded parallel) for items lacking offline current_html/current_text/current_http_status. |
| `citations` | array<object ({ captured_at, sentence_ref, id, url, doi, ... })> | **Yes** | minItems: `1`, maxItems: `10` | List of items containing: `captured_at`, `sentence_ref`, `id`, `url`, `doi`, `claimed_title`, `expected_quote`, `expected_numbers`. |

## Usage Examples

### 1. REST API (`curl` + Prepaid Bearer Key)

```bash
curl -sS -X POST "https://api.unitcostlab.com/v1/citation-freshness-check" \
  -H "Authorization: Bearer ama_live_YOUR_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{
  "include_live_fetch": false,
  "citations": [
    {
      "id": "cit-cpsc-rule",
      "url": "https://docs.example.org/cpsc-efiling-2026",
      "claimed_title": "CPSC eFiling 2026 Timeline",
      "expected_quote": "mandatory eFiling starts July 8, 2026",
      "expected_numbers": [
        "2026",
        "July 8"
      ],
      "current_http_status": 200,
      "current_html": "<html><head><title>CPSC eFiling 2026 Timeline</title><link rel=\"canonical\" href=\"https://docs.example.org/cpsc-efiling-2026\"></head><body><p>Under the final rule, mandatory eFiling starts July 8, 2026 for standard imports.</p></body></html>"
    },
    {
      "id": "cit-vendor-price",
      "url": "https://vendor.example.com/pricing",
      "claimed_title": "Starter Plan Pricing",
      "expected_quote": "Starter plan is $29 per month",
      "expected_numbers": [
        "$29"
      ],
      "expected_figures": [
        {
          "context": "Starter plan",
          "value": "$29"
        }
      ],
      "current_http_status": 200,
      "current_html": "<html><head><title>Updated 2026 Enterprise Plans</title></head><body><p>Notice: Legacy Starter tier deprecated. Starter plan is now $49 per seat.</p></body></html>"
    },
    {
      "id": "cit-old-spec",
      "url": "https://spec.example.net/v1-archive",
      "claimed_title": "v1 Specification",
      "current_http_status": 404
    }
  ]
}'
```

### 2. Streamable HTTP MCP (Dedicated Single-Tool `/mcp/citation-freshness-check` or Full `/mcp`)

Connect any MCP client (Claude, Cursor, Windsurf, custom agents) to the isolated single-tool server `https://api.unitcostlab.com/mcp/citation-freshness-check` (or the full 38-tool gateway `https://api.unitcostlab.com/mcp`) and invoke `check_citation_freshness`:

```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "method": "tools/call",
  "params": {
    "name": "check_citation_freshness",
    "arguments": {
      "include_live_fetch": false,
      "citations": [
        {
          "id": "cit-cpsc-rule",
          "url": "https://docs.example.org/cpsc-efiling-2026",
          "claimed_title": "CPSC eFiling 2026 Timeline",
          "expected_quote": "mandatory eFiling starts July 8, 2026",
          "expected_numbers": [
            "2026",
            "July 8"
          ],
          "current_http_status": 200,
          "current_html": "<html><head><title>CPSC eFiling 2026 Timeline</title><link rel=\"canonical\" href=\"https://docs.example.org/cpsc-efiling-2026\"></head><body><p>Under the final rule, mandatory eFiling starts July 8, 2026 for standard imports.</p></body></html>"
        },
        {
          "id": "cit-vendor-price",
          "url": "https://vendor.example.com/pricing",
          "claimed_title": "Starter Plan Pricing",
          "expected_quote": "Starter plan is $29 per month",
          "expected_numbers": [
            "$29"
          ],
          "expected_figures": [
            {
              "context": "Starter plan",
              "value": "$29"
            }
          ],
          "current_http_status": 200,
          "current_html": "<html><head><title>Updated 2026 Enterprise Plans</title></head><body><p>Notice: Legacy Starter tier deprecated. Starter plan is now $49 per seat.</p></body></html>"
        },
        {
          "id": "cit-old-spec",
          "url": "https://spec.example.net/v1-archive",
          "claimed_title": "v1 Specification",
          "current_http_status": 404
        }
      ]
    }
  }
}
```

### 3. Pay-Per-Request via x402 (Base Mainnet USDC, No Account Needed)

Send the same `POST https://api.unitcostlab.com/v1/citation-freshness-check` request without an API key to receive an `HTTP 402` quote for **$0.05 USDC** on Base Mainnet (`eip155:8453`), then retry with your signed `PAYMENT-SIGNATURE` header.

### 4. Run on Apify Store (Pay-Per-Event)

- **Dedicated Vertical Actor:** [UnitCostLab DevSecOps, Mobile & RAG — 7 MCP APIs](https://apify.com/unitcostlab/unitcostlab-devops-software-mcp)
- **Full 38-API Studio Actor:** [UnitCostLab — 38 Trade, Compliance, Research & Market MCP APIs](https://apify.com/unitcostlab/unitcostlab-meta-api)

**Ready-to-Run Apify Public Tasks:**

- [Batch RAG Citation Link-Rot, Quote & Number Drift Verifier](https://apify.com/unitcostlab/unitcostlab-devops-software-mcp/examples/batch-rag-citation-link-rot-quote-number-drift-verifier) (`unitcostlab-devops-software-mcp`)

## Pricing & Zero-Charge Contract

- **Unit Cost:** `5 credits` (`$0.05`) under the unified `cent_v2` ledger (`1 credit = $0.01`).
- **Zero Charge on Failures:** Invalid requests (`HTTP 400`), auth/quota rejections (`401`/`402`), payload limits (`413`), rate limits (`429`), and upstream outages (`503`) always cost **`$0.00`**.
- **Idempotency:** Pass an `Idempotency-Key` header on REST requests to prevent duplicate charges on network retries.

## Related Tools in DevSecOps, Mobile & RAG

- [#8 iOS & Android App SDK Privacy Manifest & Store Label Diff](./app-sdk-privacy-diff.md) (`12 cr` / `$0.12`)
- [#11 npm & PyPI Package Security (OSV), License & Health Gate](./oss-package-health-audit.md) (`4 cr` / `$0.04`)
- [#23 Academic DOI Retraction & Study Lineage Audit](./academic-citation-integrity.md) (`5 cr` / `$0.05`)
- [#26 App release review triage by region and platform](./app-market-review-triage.md) (`5 cr` / `$0.05`)
- [#29 Major version upgrade and release evidence](./oss-major-upgrade-risk.md) (`4 cr` / `$0.04`)
- [#32 AI crawler and structured data readiness](./ai-site-readiness-audit.md) (`5 cr` / `$0.05`)
