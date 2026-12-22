# R69: Supply Chain Multi-Supplier Common-Cause Failure, Ownership & Leontief Graph Audit

[Recipe index](./README.md) · [Supporting API reference](../tools/README.md)

> **UnitCostLab Flagship Live-Data Recipe** · `POST /v1/recipes/supply-chain-common-cause-failure-graph` · MCP `audit_supply_chain_common_cause_graph` · **95 credits (`$0.95`)** · Errors (`400/401/402/409/413/429/503`) = **`$0.00`**

## Overview

Use when auditing 2+ suppliers for hidden single points of failure, shared ultimate parents, sanctioned parents, or port concentration. Requires suppliers array (1–6 items with name; optional domain, country, lei). Returns min-cut SPOFs, nominal vs ultimate-parent Hill diversity collapse, sanctions contagion veto, and Leontief score. $0.95/call ($0 on errors). Multi-supplier common-cause graph diagnostics only; not legal compliance counsel.

- **Domain**: Global Supply Chain Resilience, Beneficial Ownership & Sanctions Contagion
- **Built For**: Procurement VPs, supply-chain risk teams, and compliance officers exposing hidden single points of failure across "diversified" vendors
- **Latency Target**: 5–24s live GLEIF ownership × customs trade × corporate graph × sanctions screening
- **Portal Page**: https://api.unitcostlab.com/recipes/supply-chain-common-cause-failure-graph
- **Dedicated Remote MCP**: `https://api.unitcostlab.com/mcp/recipes/supply-chain-common-cause-failure-graph`
- **Bundle Remote MCP**: `https://api.unitcostlab.com/mcp/recipes`
- **OpenAPI 3.1 Spec**: https://api.unitcostlab.com/openapi/recipes/supply-chain-common-cause-failure-graph.json

## Input Parameters

| Field | Type | Required | Description |
|---|---|---|---|
| `suppliers` | array | yes | List of 1 to 6 candidate or active suppliers to audit for hidden shared parents, ports, regions, and sanctions. |
| `product_keyword_cn` | string | no | Optional Chinese wholesale product keyword to audit factory industrial-belt concentration. |
| `primary_domain` | string | no | Optional primary supplier domain for corporate enrichment and infrastructure technology-stack lookup. |
| `include_peers_expansion` | boolean | no | Optional flag to query corporate peer-competitor expansion for indirect ecosystem contagion mapping. |

## Data Sources & Composition

Delivery requires independent external evidence across multiple live sources. Missing required evidence without a verified fallback returns HTTP 503 at zero charge. Check source provenance, coverage and limitations before acting.

### Live Market Data Sources

- Corporate Firmographic & Subsidiary Registry
- Tendata Global Trade Directory
- Corporate Peer & Competitor Graph
- Tendata Customs Shipment Records
- 1688 Wholesale Search
- Web Technology Stack Detection

### Official, Public & Analytical Sources

- GLEIF Global LEI Ownership Graph API (direct & ultimate parent traversal)
- Local BIS/OFAC/UFLPA Sanctions & Entity-List Screening Engine
- Deterministic Tarjan SCC, Common-Cause Min-Cut, Leontief (I-A)^(-1), and Hill Diversity kernels

## Example Request

```bash
curl -sS -X POST https://api.unitcostlab.com/v1/recipes/supply-chain-common-cause-failure-graph \
  -H "Authorization: Bearer $UNITCOSTLAB_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  --data-raw '{"suppliers":[{"name":"Foxconn Technology Group","domain":"foxconn.com","country":"CN","spend_share_pct":55,"port_or_hub":"Shenzhen"},{"name":"Luxshare Precision","domain":"luxshare-ict.com","country":"CN","spend_share_pct":45,"port_or_hub":"Shenzhen"}]}'
```

## Example Input

```json
{
  "suppliers": [
    {
      "name": "Foxconn Technology Group",
      "domain": "foxconn.com",
      "country": "CN",
      "spend_share_pct": 55,
      "port_or_hub": "Shenzhen"
    },
    {
      "name": "Luxshare Precision",
      "domain": "luxshare-ict.com",
      "country": "CN",
      "spend_share_pct": 45,
      "port_or_hub": "Shenzhen"
    }
  ]
}
```

## Sanitized Sample Output (Illustrative · `$0.00`)

> Illustrative sanitized response schema example (also readable free via MCP resource `unitcostlab://recipes/supply-chain-common-cause-failure-graph/sample`). Run a live call for real-time market values.

```json
{
  "verdict": "SANCTIONED_PARENT_CONTAGION_VETO",
  "summary": "Illustrative sanitized R69 (Supply Chain SPOF Graph) sample report. Call /v1/recipes/supply-chain-common-cause-failure-graph for live data.",
  "supplier_diversity_illusion": {
    "nominal_supplier_count": 12,
    "nominal_hill_d1": 15,
    "effective_parent_hill_d1": 15,
    "effective_region_hill_d1": 15,
    "diversity_collapse_pct": 24.5,
    "verified_parent_count": 12,
    "verified_parent_spend_pct": 24.5,
    "unverified_parent_spend_pct": 24.5
  },
  "common_cause_graph": {
    "total_nodes": 12,
    "total_edges": 12,
    "min_cut_cardinality_to_sever_80pct": 12,
    "single_point_failure_detected": false,
    "circular_ownership_cycles": [
      [
        "sample_circular_ownership_cycle"
      ]
    ],
    "sanctioned_reachable_nodes": [
      "sample_sanctioned_reachable_nod"
    ],
    "top_spofs": [
      {
        "node_id": "sample_node_id",
        "label": "sample_label",
        "kind": "sample_kind",
        "sanctioned": false,
        "affected_suppliers": [
          "sample_affected_suppliers_0"
        ],
        "blast_radius_weight_pct": 24.5
      }
    ]
  },
  "leontief_shock_amplification": {
    "convergent": false,
    "system_amplification_multiplier": 15,
    "highest_exposure_entity": "sample_highest_exposure_entity",
    "highest_total_exposure": 15
  },
  "supplier_evidence": [
    {
      "name": "sample_name",
      "lei": "sample_lei",
      "ultimate_parent": "sample_ultimate_parent",
      "country": "us",
      "customs_export_rows_12m": 12,
      "sanctions_hits": 12
    }
  ],
  "risk_flags": [
    "Illustrative sanitized sample output. Execute a live call for real-time market values."
  ],
  "limitations": [
    "Illustrative sanitized sample output. Execute a live call for real-time market values."
  ],
  "sources": [
    {
      "source": "Corporate Firmographic & Subsidiary Registry",
      "kind": "live_market_data",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    },
    {
      "source": "Tendata Global Trade Directory",
      "kind": "live_market_data",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    },
    {
      "source": "GLEIF Global LEI Ownership Graph API (direct & ultimate parent traversal)",
      "kind": "official_live",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    }
  ],
  "meta": {
    "recipe_id": "R69",
    "schema_version": "1.0",
    "generated_at": "2026-12-20T12:00:00.000Z",
    "latency_ms": 2180,
    "cache_hits": 0,
    "sources_succeeded": 4,
    "sources_total": 4,
    "distinct_providers_succeeded": 2,
    "evidence_grade": "MULTI_SOURCE_FULL",
    "report_id": "R69-sample-001"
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
    "name": "audit_supply_chain_common_cause_graph",
    "arguments": {
      "suppliers": [
        {
          "name": "Foxconn Technology Group",
          "domain": "foxconn.com",
          "country": "CN",
          "spend_share_pct": 55,
          "port_or_hub": "Shenzhen"
        },
        {
          "name": "Luxshare Precision",
          "domain": "luxshare-ict.com",
          "country": "CN",
          "spend_share_pct": 45,
          "port_or_hub": "Shenzhen"
        }
      ]
    }
  }
}
```

## Billing & Fail-Closed Contract

- Valid HTTP 200 results debit **95 credits** (`$0.95` list) or settle via x402 Base Mainnet USDC.
- Multi-source verification fails closed with cached/live provenance stamps on every delivered report.
- Validation failures (`400`), auth failures (`401`/`402`), duplicate `Idempotency-Key` (`409`), rate limits (`429`), and unconfigured/unavailable upstream feeds (`503`) always charge **`$0.00`**.
