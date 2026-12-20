# #32 AI crawler and structured data readiness

[← All 44 UnitCostLab Tools](./README.md) · [Main README](../../README.md) · [Live Interactive Page](https://api.unitcostlab.com/tools/ai-site-readiness-audit) · [Single-Tool OpenAPI 3.1](https://api.unitcostlab.com/openapi/ai-site-readiness-audit.json) · [Official MCP Registry](https://registry.modelcontextprotocol.io/v0.1/servers/com.unitcostlab.api%2Fai-site-readiness-audit/versions/latest)

> **REST:** `POST https://api.unitcostlab.com/v1/ai-site-readiness-audit`  
> **Dedicated Single-Tool MCP:** `https://api.unitcostlab.com/mcp/ai-site-readiness-audit` (`ai_site_readiness_audit`) · **Full 38-Tool Studio MCP:** `https://api.unitcostlab.com/mcp`  
> **Official MCP Registry:** `com.unitcostlab.api/ai-site-readiness-audit` (`v1.6.1`, `status: active`)  
> **Price:** `5 credits` (`$0.05` per valid result; `$0.00` on `400/401/402/413/429/503` errors)  
> **Vertical:** DevSecOps, Mobile & RAG · **Domain:** Public website publishing  
> **Target Audience:** Web publishers and SEO teams  
> **Latency Target:** <2s snapshot · **Execution Mode:** Deterministic rules + optional live zero-cost official APIs

## Overview

Use when diagnosing why ChatGPT, Claude, or Perplexity cannot crawl a site by auditing HTTPS redirects, robots.txt (GPTBot/ClaudeBot), llms.txt, canonicals, sitemaps, and JSON-LD. Supply domain (plus live=true for public probes or an offline snapshot object). Returns prioritized crawler blockers, header/canonical conflicts, and structured-data fixes. $0.05/call ($0 on errors). Crawlability audit only; no indexing or ranking guarantee.

**Tags:** `robots` `llms.txt` `json-ld` `rdap`

## Supported Scenarios (3 Built-In Presets)

- **Audit public files for AI crawler access** — Distinguish explicit root blocks, missing files and unreadable content.
- **Retry an incomplete robots file before changing crawler rules** — A partial file ends with a wildcard block. Collect the complete rules before deciding whether either bot needs an exception.
- **Check sitemap redirects and lost structured data after a store move** — Inspect the redirected sitemap and a homepage template missing its schema type while the search crawler has no observed root block.

## Input Parameters

| Parameter | Type | Required | Constraints / Default | Description |
| :--- | :--- | :---: | :--- | :--- |
| `domain` | string | **Yes** | maxLen: `253` | Public HTTPS domain or host to audit (e.g., docs.example.com). |
| `live` | boolean | No | default: `false` | Set true to perform live public HTTP/DNS checks; false evaluates supplied offline snapshots only. |
| `snapshot` | object ({ dns_public, rdap, robots, llms, home, ... }) | No | — | Caller-supplied offline snapshot object to audit deterministically without live network requests. |
| `publish` | object ({ bot, path, keep_blocked, require_rendered, commitment }) | No | — | One public HTTPS path. Check the access bot and any bots that must remain excluded at every hop. Attach same-host responses in snapshot.pages. |
| `bots` | array<string> | No | default: `["GPTBot","OAI-SearchBot","Google-Extended"]`, minItems: `1`, maxItems: `10` | Optional list of AI crawler user-agents to evaluate against robots.txt (e.g., GPTBot, ClaudeBot, PerplexityBot). |

## Usage Examples

### 1. REST API (`curl` + Prepaid Bearer Key)

```bash
curl -sS -X POST "https://api.unitcostlab.com/v1/ai-site-readiness-audit" \
  -H "Authorization: Bearer ama_live_YOUR_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{
  "domain": "example.com",
  "snapshot": {
    "dns_public": true,
    "rdap": "OK",
    "robots": {
      "status": 200,
      "body": "User-agent: GPTBot\nDisallow: /\nUser-agent: *\nAllow: /"
    },
    "llms": {
      "status": 200,
      "body": "# Example\n## Docs\n- [Help](https://example.com/help)"
    },
    "home": {
      "status": 200,
      "body": "<script type=\"application/ld+json\">{\"@context\":\"https://schema.org\",\"@type\":\"Organization\"}</script>"
    },
    "sitemap": {
      "status": 404,
      "body": ""
    }
  }
}'
```

### 2. Streamable HTTP MCP (Dedicated Single-Tool `/mcp/ai-site-readiness-audit` or Full `/mcp`)

Connect any MCP client (Claude, Cursor, Windsurf, custom agents) to the isolated single-tool server `https://api.unitcostlab.com/mcp/ai-site-readiness-audit` (or the full 38-tool gateway `https://api.unitcostlab.com/mcp`) and invoke `ai_site_readiness_audit`:

```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "method": "tools/call",
  "params": {
    "name": "ai_site_readiness_audit",
    "arguments": {
      "domain": "example.com",
      "snapshot": {
        "dns_public": true,
        "rdap": "OK",
        "robots": {
          "status": 200,
          "body": "User-agent: GPTBot\nDisallow: /\nUser-agent: *\nAllow: /"
        },
        "llms": {
          "status": 200,
          "body": "# Example\n## Docs\n- [Help](https://example.com/help)"
        },
        "home": {
          "status": 200,
          "body": "<script type=\"application/ld+json\">{\"@context\":\"https://schema.org\",\"@type\":\"Organization\"}</script>"
        },
        "sitemap": {
          "status": 404,
          "body": ""
        }
      }
    }
  }
}
```

### 3. Pay-Per-Request via x402 (Base Mainnet USDC, No Account Needed)

Send the same `POST https://api.unitcostlab.com/v1/ai-site-readiness-audit` request without an API key to receive an `HTTP 402` quote for **$0.05 USDC** on Base Mainnet (`eip155:8453`), then retry with your signed `PAYMENT-SIGNATURE` header.

### 4. Run on Apify Store (Pay-Per-Event)

- **Dedicated Vertical Actor:** [UnitCostLab DevSecOps, Mobile & RAG — 7 MCP APIs](https://apify.com/unitcostlab/unitcostlab-devops-software-mcp)
- **Full 38-API Studio Actor:** [UnitCostLab — 38 Trade, Compliance, Research & Market MCP APIs](https://apify.com/unitcostlab/unitcostlab-meta-api)

**Ready-to-Run Apify Public Tasks:**

- [Audit public files for AI crawler access](https://apify.com/unitcostlab/unitcostlab-devops-software-mcp/examples/audit-public-files-for-ai-crawler-access) (`unitcostlab-devops-software-mcp`)

## Pricing & Zero-Charge Contract

- **Unit Cost:** `5 credits` (`$0.05`) under the unified `cent_v2` ledger (`1 credit = $0.01`).
- **Zero Charge on Failures:** Invalid requests (`HTTP 400`), auth/quota rejections (`401`/`402`), payload limits (`413`), rate limits (`429`), and upstream outages (`503`) always cost **`$0.00`**.
- **Idempotency:** Pass an `Idempotency-Key` header on REST requests to prevent duplicate charges on network retries.

## Related Tools in DevSecOps, Mobile & RAG

- [#8 iOS & Android App SDK Privacy Manifest & Store Label Diff](./app-sdk-privacy-diff.md) (`12 cr` / `$0.12`)
- [#11 npm & PyPI Package Security (OSV), License & Health Gate](./oss-package-health-audit.md) (`4 cr` / `$0.04`)
- [#17 RAG & Web Citation Link-Rot, Quote & Number Drift Verifier](./citation-freshness-check.md) (`5 cr` / `$0.05`)
- [#23 Academic DOI Retraction & Study Lineage Audit](./academic-citation-integrity.md) (`5 cr` / `$0.05`)
- [#26 App release review triage by region and platform](./app-market-review-triage.md) (`5 cr` / `$0.05`)
- [#29 Major version upgrade and release evidence](./oss-major-upgrade-risk.md) (`4 cr` / `$0.04`)
