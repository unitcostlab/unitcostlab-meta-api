# R48: Enterprise External Tech-Stack CVE & Supply-Chain Exposure Audit

[Recipe index](./README.md) · [Supporting API reference](../tools/README.md)

> **UnitCostLab Flagship Live-Data Recipe** · `POST /v1/recipes/enterprise-cyber-supplychain-exposure` · MCP `audit_enterprise_techstack_cve_exposure` · **55 credits (`$0.55`)** · Upstream Cost Cap `$0.1100` · Errors (`400/401/402/409/413/429/503`) = **`$0.00`**

## Overview

Use when auditing third-party vendor external tech stacks, TLS certificate expiry, DNS SPF/DMARC and OSV.dev CVEs. Requires enterprise domain (optional up to 3 npm_packages). Fuses DataForSEO tech stack, Strale SSL/DNS checks and OSV.dev advisories into a 0-100 exposure score. $0.55/call ($0 on errors). Not for active penetration testing, port scanning, or private-repo SBOM audits.

- **Domain**: Third-Party Cyber Risk & Vendor Security
- **Built For**: CISOs, TPRM vendor-security analysts, and cyber insurance underwriters
- **Latency Target**: 5–18s live DataForSEO Tech × Strale SSL/DNS × OSV.dev
- **Portal Page**: https://api.unitcostlab.com/recipes/enterprise-cyber-supplychain-exposure
- **Dedicated Remote MCP**: `https://api.unitcostlab.com/mcp/recipes/enterprise-cyber-supplychain-exposure`
- **Bundle Remote MCP**: `https://api.unitcostlab.com/mcp/recipes`
- **OpenAPI 3.1 Spec**: https://api.unitcostlab.com/openapi/recipes/enterprise-cyber-supplychain-exposure.json

## Input Parameters

| Field | Type | Required | Description |
|---|---|---|---|
| `domain` | string | yes | Target enterprise external web domain to scan for tech stack, TLS/SSL posture and DNS security records (e.g. "okta.com", "cloudflare.com"). |
| `npm_packages` | array | no | Optional list of up to 3 public npm dependencies (e.g. ["lodash", "next"]) to cross-check live OSV.dev advisories. |

## Monid Ingredients

Delivery requires two independent external sources. Missing required evidence without a verified fallback returns HTTP 503 at zero charge. Check source receipts, coverage and decision limits before acting.

| Ingredient ID | Provider Endpoint | Role | Unit USD | Locked Route | Purpose |
|---|---|---|---:|---|---|
| `dataforseo_domain_tech` | `dataforseo:/domain/domain-technologies` | Required | `$0.012` | `default` | DataForSEO detected domain technology stack tree (CMS, analytics, CRM, CDN, ecommerce, ads) |
| `strale_ssl_check` | `api.strale.io:/x402/ssl-check` | Required | `$0.0324` | `default` | Strale external TLS/SSL certificate validity, expiry days, protocol version and issuer audit |
| `strale_dns_lookup` | `api.strale.io:/x402/dns-lookup` | Required | `$0.0324` | `default` | Strale external DNS record enumeration (A, AAAA, MX, NS, TXT/SPF/DMARC) for cyber exposure checks |

## Free Official Feeds & Local Engines

- Google OSV.dev Open Source Vulnerability API

## Example Request

```bash
curl -sS -X POST https://api.unitcostlab.com/v1/recipes/enterprise-cyber-supplychain-exposure \
  -H "Authorization: Bearer $UNITCOSTLAB_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  --data-raw '{"domain":"cloudflare.com","npm_packages":["react"]}'
```

## Example Input

```json
{
  "domain": "cloudflare.com",
  "npm_packages": [
    "react"
  ]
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
        "react"
      ]
    }
  }
}
```

## Billing & Fail-Closed Contract

- Valid HTTP 200 results debit **55 credits** (`$0.55` list) or settle via x402 Base Mainnet USDC.
- Upstream Monid spend is hard-capped at **`$0.1100`** per request (<= 25% of list price) with server-locked routes and TTL caching.
- Validation failures (`400`), auth failures (`401`/`402`), duplicate `Idempotency-Key` (`409`), rate limits (`429`), and unconfigured/unavailable upstream feeds (`503`) always charge **`$0.00`**.
