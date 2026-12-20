# R48: Enterprise External Tech-Stack CVE & Supply-Chain Exposure Audit

[Recipe index](./README.md) · [Supporting API reference](../tools/README.md)

> **UnitCostLab Flagship Live-Data Recipe** · `POST /v1/recipes/enterprise-cyber-supplychain-exposure` · MCP `audit_enterprise_techstack_cve_exposure` · **55 credits (`$0.55`)** · Errors (`400/401/402/409/413/429/503`) = **`$0.00`**

## Overview

Use when auditing third-party vendor external tech stacks, TLS certificate expiry, DNS SPF/DMARC and OSV.dev CVEs. Requires enterprise domain (optional up to 3 npm_packages). Fuses live tech-stack detection, TLS/DNS security checks and OSV.dev advisories into a 0-100 exposure score. $0.55/call ($0 on errors). Not for active penetration testing, port scanning, or private-repo SBOM audits.

- **Domain**: Third-Party Cyber Risk & Vendor Security
- **Built For**: CISOs, TPRM vendor-security analysts, and cyber insurance underwriters
- **Latency Target**: 5–18s live Tech Stack × TLS/DNS Security × OSV.dev
- **Portal Page**: https://api.unitcostlab.com/recipes/enterprise-cyber-supplychain-exposure
- **Dedicated Remote MCP**: `https://api.unitcostlab.com/mcp/recipes/enterprise-cyber-supplychain-exposure`
- **Bundle Remote MCP**: `https://api.unitcostlab.com/mcp/recipes`
- **OpenAPI 3.1 Spec**: https://api.unitcostlab.com/openapi/recipes/enterprise-cyber-supplychain-exposure.json

## Input Parameters

| Field | Type | Required | Description |
|---|---|---|---|
| `domain` | string | yes | Target enterprise external web domain to scan for tech stack, TLS/SSL posture and DNS security records (e.g. "okta.com", "cloudflare.com"). |
| `npm_packages` | array | no | Optional list of up to 3 public npm dependencies (e.g. ["lodash", "next"]) to cross-check live OSV.dev advisories. |

## Data Sources & Composition

Delivery requires independent external evidence across multiple live sources. Missing required evidence without a verified fallback returns HTTP 503 at zero charge. Check source provenance, coverage and limitations before acting.

### Live Market Data Sources

- Web Technology Stack Detection
- Live TLS/SSL Certificate Probe
- Live DNS & Email Auth Probe

### Official, Public & Analytical Sources

- Native Node TLS Handshake Probe
- Native DNS MX/SPF/_dmarc/NS/CAA Security Probe
- Google OSV.dev / deps.dev Open Source Vulnerability API

## Example Request

```bash
curl -sS -X POST https://api.unitcostlab.com/v1/recipes/enterprise-cyber-supplychain-exposure \
  -H "Authorization: Bearer $UNITCOSTLAB_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  --data-raw '{"domain":"cloudflare.com","npm_packages":["react@18.3.1"]}'
```

## Example Input

```json
{
  "domain": "cloudflare.com",
  "npm_packages": [
    "react@18.3.1"
  ]
}
```

## Sanitized Sample Output (Illustrative · `$0.00`)

> Illustrative sanitized response schema example (also readable free via MCP resource `unitcostlab://recipes/enterprise-cyber-supplychain-exposure/sample`). Run a live call for real-time market values.

```json
{
  "verdict": "LOW_EXTERNAL_EXPOSURE",
  "domain": "cloudflare.com",
  "exposure_score_0_to_100": 72,
  "summary": "Illustrative sanitized R48 (Cyber & CVE Exposure) sample report. Call /v1/recipes/enterprise-cyber-supplychain-exposure for live data.",
  "external_posture": {
    "technologies_detected": 12,
    "key_stack_sample": [
      "sample_key_stack_sample_0"
    ],
    "ssl_valid": false,
    "ssl_days_remaining": 12,
    "ssl_issuer": "sample_ssl_issuer",
    "dns_has_spf": false,
    "dns_has_dmarc": false,
    "dns_nameserver_count": 12
  },
  "supply_chain_advisories": {
    "packages_requested": [
      "sample_packages_requested_0"
    ],
    "packages_checked": [
      "sample_packages_checked_0"
    ],
    "packages_unavailable": [
      "sample_packages_unavailable_0"
    ],
    "osv_advisories_found": 12,
    "sample_advisory_ids": [
      "sample_sample_advisory_ids_0"
    ]
  },
  "risk_flags": [
    "Illustrative sanitized sample output. Execute a live call for real-time market values."
  ],
  "limitations": [
    "Illustrative sanitized sample output. Execute a live call for real-time market values."
  ],
  "sources": [
    {
      "source": "Web Technology Stack Detection",
      "kind": "live_market_data",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    },
    {
      "source": "Live TLS/SSL Certificate Probe",
      "kind": "live_market_data",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    },
    {
      "source": "Native Node TLS Handshake Probe",
      "kind": "official_live",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    }
  ],
  "meta": {
    "recipe_id": "R48",
    "schema_version": "1.0",
    "generated_at": "2026-12-20T12:00:00.000Z",
    "latency_ms": 2180,
    "cache_hits": 0,
    "sources_succeeded": 4,
    "sources_total": 4,
    "distinct_providers_succeeded": 2,
    "evidence_grade": "MULTI_SOURCE_FULL",
    "report_id": "R48-sample-001"
  }
}
```

## Remote MCP Invocation

```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "method": "tools/call",
  "params": {
    "name": "audit_enterprise_techstack_cve_exposure",
    "arguments": {
      "domain": "cloudflare.com",
      "npm_packages": [
        "react@18.3.1"
      ]
    }
  }
}
```

## Billing & Fail-Closed Contract

- Valid HTTP 200 results debit **55 credits** (`$0.55` list) or settle via x402 Base Mainnet USDC.
- Multi-source verification fails closed with cached/live provenance stamps on every delivered report.
- Validation failures (`400`), auth failures (`401`/`402`), duplicate `Idempotency-Key` (`409`), rate limits (`429`), and unconfigured/unavailable upstream feeds (`503`) always charge **`$0.00`**.
