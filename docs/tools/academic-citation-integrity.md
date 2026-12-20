# #23 Academic DOI Retraction & Study Lineage Audit

[← All 44 UnitCostLab Tools](./README.md) · [Main README](../../README.md) · [Live Interactive Page](https://api.unitcostlab.com/tools/academic-citation-integrity) · [Single-Tool OpenAPI 3.1](https://api.unitcostlab.com/openapi/academic-citation-integrity.json) · [Official MCP Registry](https://registry.modelcontextprotocol.io/v0.1/servers/com.unitcostlab.api%2Facademic-citation-integrity/versions/latest)

> **REST:** `POST https://api.unitcostlab.com/v1/academic-citation-integrity`  
> **Dedicated Single-Tool MCP:** `https://api.unitcostlab.com/mcp/academic-citation-integrity` (`academic_citation_integrity`) · **Full 38-Tool Studio MCP:** `https://api.unitcostlab.com/mcp`  
> **Official MCP Registry:** `com.unitcostlab.api/academic-citation-integrity` (`v1.6.1`, `status: active`)  
> **Price:** `5 credits` (`$0.05` per valid result; `$0.00` on `400/401/402/413/429/503` errors)  
> **Vertical:** DevSecOps, Mobile & RAG · **Domain:** Research integrity  
> **Target Audience:** Review authors, editors and reference managers  
> **Latency Target:** <2s snapshot · **Execution Mode:** Deterministic rules + optional live zero-cost official APIs

## Overview

Use before journal submission or press handoff to audit academic DOIs or JATS proofs against Crossref/OpenAlex/Europe PMC for retractions, errata, and preprint/trial overlap. Supply works (up to 10 live DOIs or JATS proof rows) and optional registry_records. Returns press_gate holds and per-DOI retraction/lineage alerts to prevent citing retracted papers. $0.05/call ($0 on errors). Live lookup accepts up to 10 DOIs; citation audit only, not peer review.

**Tags:** `doi` `retraction` `NCT` `preprint` `citation`

## Supported Scenarios (4 Built-In Presets)

- **Group preprints and trial reports** — Identify linked versions without collapsing different endpoints of the same study.
- **Audit a DOI across three registries** — Escalate a retraction conflict and disregard a different DOI in the same result set.
- **Separate figure corrections from editorial concerns** — Send one figure back for an update check and flag the paper with an expression of concern for editorial review even when it also has a correction.
- **Build a retry list for unverified references** — Collapse repeated DOI spellings. Queue the reference with only an outage and a missing record for another check, keeping an unflagged reference separate.

## Input Parameters

| Parameter | Type | Required | Constraints / Default | Description |
| :--- | :--- | :---: | :--- | :--- |
| `works` | array<object ({ doi, version_of, trial_id, endpoint })> \| object ({ jats_xml, proof_at, lock_at, previous_jats_xml, previous_proof_at }) | **Yes** | — | Array of academic DOI rows or JATS XML proof excerpts to audit for retractions and lineage overlap. |
| `registry_records` | array<object ({ doi, source, signal, observed_on })> | No | default: `[]`, maxItems: `400` | Optional offline Crossref, OpenAlex, Europe PMC, or clinical-trial registry records for deterministic checks. |
| `registry_snapshot` | object ({ observed_on, crossref, openalex, europepmc }) | No | — | Replay registry response bodies captured on one UTC day. Seven-day editorial recheck window. |
| `live` | boolean | No | default: `false` | Send up to ten distinct DOIs to Crossref and Europe PMC. A single DOI also checks OpenAlex and up to two linked records. A quoted JATS replacement may request one full Crossref record. |

## Usage Examples

### 1. REST API (`curl` + Prepaid Bearer Key)

```bash
curl -sS -X POST "https://api.unitcostlab.com/v1/academic-citation-integrity" \
  -H "Authorization: Bearer ama_live_YOUR_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{
  "works": [
    {
      "doi": "10.1234/preprint",
      "version_of": "10.1234/article"
    },
    {
      "doi": "10.1234/article",
      "trial_id": "NCT00000001",
      "endpoint": "primary"
    },
    {
      "doi": "10.1234/followup",
      "trial_id": "NCT00000001",
      "endpoint": "follow-up"
    }
  ],
  "registry_records": [
    {
      "doi": "10.1234/article",
      "source": "crossref",
      "signal": "NO_FLAG"
    }
  ]
}'
```

### 2. Streamable HTTP MCP (Dedicated Single-Tool `/mcp/academic-citation-integrity` or Full `/mcp`)

Connect any MCP client (Claude, Cursor, Windsurf, custom agents) to the isolated single-tool server `https://api.unitcostlab.com/mcp/academic-citation-integrity` (or the full 38-tool gateway `https://api.unitcostlab.com/mcp`) and invoke `academic_citation_integrity`:

```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "method": "tools/call",
  "params": {
    "name": "academic_citation_integrity",
    "arguments": {
      "works": [
        {
          "doi": "10.1234/preprint",
          "version_of": "10.1234/article"
        },
        {
          "doi": "10.1234/article",
          "trial_id": "NCT00000001",
          "endpoint": "primary"
        },
        {
          "doi": "10.1234/followup",
          "trial_id": "NCT00000001",
          "endpoint": "follow-up"
        }
      ],
      "registry_records": [
        {
          "doi": "10.1234/article",
          "source": "crossref",
          "signal": "NO_FLAG"
        }
      ]
    }
  }
}
```

### 3. Pay-Per-Request via x402 (Base Mainnet USDC, No Account Needed)

Send the same `POST https://api.unitcostlab.com/v1/academic-citation-integrity` request without an API key to receive an `HTTP 402` quote for **$0.05 USDC** on Base Mainnet (`eip155:8453`), then retry with your signed `PAYMENT-SIGNATURE` header.

### 4. Run on Apify Store (Pay-Per-Event)

- **Dedicated Vertical Actor:** [UnitCostLab DevSecOps, Mobile & RAG — 7 MCP APIs](https://apify.com/unitcostlab/unitcostlab-devops-software-mcp)
- **Full 38-API Studio Actor:** [UnitCostLab — 38 Trade, Compliance, Research & Market MCP APIs](https://apify.com/unitcostlab/unitcostlab-meta-api)

**Ready-to-Run Apify Public Tasks:**

- [Group preprints and trial reports](https://apify.com/unitcostlab/unitcostlab-devops-software-mcp/examples/group-preprints-and-trial-reports) (`unitcostlab-devops-software-mcp`)

## Pricing & Zero-Charge Contract

- **Unit Cost:** `5 credits` (`$0.05`) under the unified `cent_v2` ledger (`1 credit = $0.01`).
- **Zero Charge on Failures:** Invalid requests (`HTTP 400`), auth/quota rejections (`401`/`402`), payload limits (`413`), rate limits (`429`), and upstream outages (`503`) always cost **`$0.00`**.
- **Idempotency:** Pass an `Idempotency-Key` header on REST requests to prevent duplicate charges on network retries.

## Related Tools in DevSecOps, Mobile & RAG

- [#8 iOS & Android App SDK Privacy Manifest & Store Label Diff](./app-sdk-privacy-diff.md) (`12 cr` / `$0.12`)
- [#11 npm & PyPI Package Security (OSV), License & Health Gate](./oss-package-health-audit.md) (`4 cr` / `$0.04`)
- [#17 RAG & Web Citation Link-Rot, Quote & Number Drift Verifier](./citation-freshness-check.md) (`5 cr` / `$0.05`)
- [#26 App release review triage by region and platform](./app-market-review-triage.md) (`5 cr` / `$0.05`)
- [#29 Major version upgrade and release evidence](./oss-major-upgrade-risk.md) (`4 cr` / `$0.04`)
- [#32 AI crawler and structured data readiness](./ai-site-readiness-audit.md) (`5 cr` / `$0.05`)
