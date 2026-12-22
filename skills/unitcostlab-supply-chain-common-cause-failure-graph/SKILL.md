---
name: unitcostlab-supply-chain-common-cause-failure-graph
description: "Supply Chain Multi-Supplier Common-Cause Failure, Ownership & Leontief Graph Audit — Use when auditing 2+ suppliers for hidden single points of failure, shared ultimate parents, sanctioned parents, or port concentration. Requires suppliers array (1–6 items with name; optional domain, country, lei). Returns min-cut SPOFs, nominal vs ultimate-parent Hill diversity collapse, sanctions contagion veto, and Leontief score. $0.95/call ($0 on errors). Multi-supplier common-cause graph diagnostics only; not legal compliance counsel."
homepage: https://api.unitcostlab.com/recipes/supply-chain-common-cause-failure-graph
metadata:
  author: UnitCostLab
  version: "2.0.0"
  category: b2b-revops
  pricing_usd: "0.95"
  mcp_url: https://api.unitcostlab.com/mcp/recipes/supply-chain-common-cause-failure-graph
  openapi_url: https://api.unitcostlab.com/openapi/recipes/supply-chain-common-cause-failure-graph.json
---

# Supply Chain Multi-Supplier Common-Cause Failure, Ownership & Leontief Graph Audit

Use when auditing 2+ suppliers for hidden single points of failure, shared ultimate parents, sanctioned parents, or port concentration. Requires suppliers array (1–6 items with name; optional domain, country, lei). Returns min-cut SPOFs, nominal vs ultimate-parent Hill diversity collapse, sanctions contagion veto, and Leontief score. $0.95/call ($0 on errors). Multi-supplier common-cause graph diagnostics only; not legal compliance counsel.

- **Audience**: Procurement VPs, supply-chain risk teams, and compliance officers exposing hidden single points of failure across "diversified" vendors
- **Domain**: Global Supply Chain Resilience, Beneficial Ownership & Sanctions Contagion
- **Pricing**: 95 credits (`$0.95` per successful HTTP 200 delivery; strictly `$0` on 400/401/402/409/429/503)
- **Latency Target**: 5–24s live GLEIF ownership × customs trade × corporate graph × sanctions screening
- **Live Tool Page**: https://api.unitcostlab.com/recipes/supply-chain-common-cause-failure-graph
- **OpenAPI 3.1**: https://api.unitcostlab.com/openapi/recipes/supply-chain-common-cause-failure-graph.json

## Option 1 — Remote MCP (Streamable HTTP)

Connect any MCP client (Claude, ChatGPT, Cursor, VS Code, Cline, Windsurf) directly to the dedicated single-tool server:

```json
{
  "mcpServers": {
    "unitcostlab-supply-chain-common-cause-failure-graph": {
      "url": "https://api.unitcostlab.com/mcp/recipes/supply-chain-common-cause-failure-graph",
      "headers": {
        "X-UnitCostLab-Source": "skills",
        "Authorization": "Bearer ${UNITCOSTLAB_API_KEY}"
      }
    }
  }
}
```

- MCP Tool Name: `audit_supply_chain_common_cause_graph`
- Annotations: `readOnlyHint: true`, `destructiveHint: false`, `idempotentHint: true`
- OAuth 2.1 Discovery: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/recipes/supply-chain-common-cause-failure-graph`

## Option 2 — REST API (Prepaid Key or x402 Base Mainnet USDC)

- **Prepaid API key**: obtain `ama_live_...` at https://api.unitcostlab.com/pricing
- **Autonomous x402 payment**: send unpaid `POST` to receive HTTP `402 Payment Required` with Base Mainnet USDC (`eip155:8453`) exact price and Bazaar discovery metadata, then retry with signed `PAYMENT-SIGNATURE`.

```bash
curl -sS -X POST "https://api.unitcostlab.com/v1/recipes/supply-chain-common-cause-failure-graph" \
  -H "Content-Type: application/json" \
  -H "X-UnitCostLab-Source: skills" \
  -H "Authorization: Bearer ${UNITCOSTLAB_API_KEY}" \
  -H "Idempotency-Key: $(uuidgen)" \
  -d '{"suppliers":[{"name":"Foxconn Technology Group","domain":"foxconn.com","country":"CN","spend_share_pct":55,"port_or_hub":"Shenzhen"},{"name":"Luxshare Precision","domain":"luxshare-ict.com","country":"CN","spend_share_pct":45,"port_or_hub":"Shenzhen"}]}'
```

### Example Input JSON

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

## Error & Retry Semantics

- `400 VALIDATION_ERROR`: malformed payload — fix input before retrying (`$0` charged).
- `402 PAYMENT_REQUIRED`: either top up credits or settle via x402 Base USDC.
- `409 DUPLICATE_IDEMPOTENCY_KEY`: key already billed — use a fresh `Idempotency-Key` for a new calculation.
- `503 UPSTREAM_UNAVAILABLE`: upstream source unavailable — safe to retry with backoff (`$0` charged).
