# R42: US Federal/State Statute & Live Recall Compliance Brief

[Recipe index](./README.md) · [Supporting API reference](../tools/README.md)

> **UnitCostLab Flagship Live-Data Recipe** · `POST /v1/recipes/us-statute-industry-compliance-brief` · MCP `audit_us_statute_compliance_brief` · **55 credits (`$0.55`)** · Upstream Cost Cap `$0.1100` · Errors (`400/401/402/409/413/429/503`) = **`$0.00`**

## Overview

Use when verifying US federal or state Bluebook statute/CFR citations alongside live CPSC/FDA recalls and recent enforcement actions. Requires 1–4 Bluebook citations and product_or_topic (optional state, agency_focus). Fuses Vaquill statutory text resolution, Exa regulatory guidance and CPSC/openFDA recall APIs into a cited compliance brief. $0.55/call ($0 on errors). Not for formal legal representation, non-US statutory codes, or patent prior-art searches.

- **Domain**: US Legal, Regulatory & Product Safety Compliance
- **Built For**: Compliance counsel, regulatory ops teams, and US consumer/healthcare importers
- **Latency Target**: 4–14s live Vaquill × Exa × CPSC/openFDA compliance brief
- **Portal Page**: https://api.unitcostlab.com/recipes/us-statute-industry-compliance-brief
- **Dedicated Remote MCP**: `https://api.unitcostlab.com/mcp/recipes/us-statute-industry-compliance-brief`
- **Bundle Remote MCP**: `https://api.unitcostlab.com/mcp/recipes`
- **OpenAPI 3.1 Spec**: https://api.unitcostlab.com/openapi/recipes/us-statute-industry-compliance-brief.json

## Input Parameters

| Field | Type | Required | Description |
|---|---|---|---|
| `citations` | array | yes | 1 to 4 US federal or state Bluebook statutory/CFR citations to resolve via Vaquill (e.g. ["16 C.F.R. 1213", "15 U.S.C. 2063"]). |
| `product_or_topic` | string | yes | Regulated product category or compliance topic for Exa enforcement search and live CPSC/FDA recall lookup (e.g. "lithium battery infant monitor"). |
| `state` | string | no | Optional lowercase two-letter US state jurisdiction (e.g. "ca", "ny") when resolving state-specific statutory citations. |
| `agency_focus` | string | no | Regulatory recall feed focus: "auto" (checks CPSC + FDA), "cpsc" (consumer goods), "fda" (food/drug/device), or "ftc". |

## Monid Ingredients

Delivery requires two independent external sources. Missing required evidence without a verified fallback returns HTTP 503 at zero charge. Check source receipts, coverage and decision limits before acting.

| Ingredient ID | Provider Endpoint | Role | Unit USD | Locked Route | Purpose |
|---|---|---|---:|---|---|
| `vaquill_us_statutes` | `vaquill:/us/statutes/resolve` | Required | `$0.02` | `default` | Vaquill US federal and state Bluebook statutory/CFR citation resolver (caller-capped to <=4 citations) |
| `exa_search` | `exa:/search` | Required | `$0.007` | `default` | Exa neural/auto web search capped at type=auto and numResults<=10 for regulatory and creator discovery |

## Free Official Feeds & Local Engines

- CPSC SaferProducts Official Recalls API
- openFDA Enforcement Reports API

## Example Request

```bash
curl -sS -X POST https://api.unitcostlab.com/v1/recipes/us-statute-industry-compliance-brief \
  -H "Authorization: Bearer $UNITCOSTLAB_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  --data-raw '{"citations":["16 C.F.R. 1213","15 U.S.C. 2063"],"product_or_topic":"bunk bed guardrail consumer safety","agency_focus":"cpsc"}'
```

## Example Input

```json
{
  "citations": [
    "16 C.F.R. 1213",
    "15 U.S.C. 2063"
  ],
  "product_or_topic": "bunk bed guardrail consumer safety",
  "agency_focus": "cpsc"
}
```

## Remote MCP Invocation

```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "method": "tools/call",
  "params": {
    "name": "audit_us_statute_compliance_brief",
    "arguments": {
      "citations": [
        "16 C.F.R. 1213",
        "15 U.S.C. 2063"
      ],
      "product_or_topic": "bunk bed guardrail consumer safety",
      "agency_focus": "cpsc"
    }
  }
}
```

## Billing & Fail-Closed Contract

- Valid HTTP 200 results debit **55 credits** (`$0.55` list) or settle via x402 Base Mainnet USDC.
- Upstream Monid spend is hard-capped at **`$0.1100`** per request (<= 25% of list price) with server-locked routes and TTL caching.
- Validation failures (`400`), auth failures (`401`/`402`), duplicate `Idempotency-Key` (`409`), rate limits (`429`), and unconfigured/unavailable upstream feeds (`503`) always charge **`$0.00`**.
