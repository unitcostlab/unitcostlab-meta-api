# UnitCostLab — Supply Chain Multi-Supplier Common-Cause Failure, Ownership & Leontief Graph Audit (Remote MCP Server)

Use when auditing 2+ suppliers for hidden single points of failure, shared ultimate parents, sanctioned parents, or port concentration. Requires suppliers array (1–6 items with name; optional domain, country, lei). Returns min-cut SPOFs, nominal vs ultimate-parent Hill diversity collapse, sanctions contagion veto, and Leontief score. $0.95/call ($0 on errors). Multi-supplier common-cause graph diagnostics only; not legal compliance counsel.

GLEIF parent graph × customs × sanctions × Tarjan min-cut & Leontief — $0.95/call.

- **MCP Tool Name**: `audit_supply_chain_common_cause_graph`
- **Remote Streamable HTTP MCP Endpoint**: `https://api.unitcostlab.com/mcp/recipes/supply-chain-common-cause-failure-graph`
- **REST Endpoint**: `POST https://api.unitcostlab.com/v1/recipes/supply-chain-common-cause-failure-graph`
- **OpenAPI 3.1 Spec**: `https://api.unitcostlab.com/openapi/recipes/supply-chain-common-cause-failure-graph.json`
- **OAuth 2.1 Discovery (RFC 9728)**: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/recipes/supply-chain-common-cause-failure-graph`
- **Category**: Trade, Tariffs & Sourcing (`Global Supply Chain Resilience, Beneficial Ownership & Sanctions Contagion`)
- **Pricing**: $0.95 / call (95 credits) — prepaid API key or pay-per-call Base USDC via x402 (`eip155:8453`); strictly `$0.00` on `400/401/402/409/413/429/503` errors.

## Quick Connect (Claude Desktop / Cursor / Cline / Windsurf)

```json
{
  "mcpServers": {
    "unitcostlab-supply-chain-common-cause-failure-graph": {
      "url": "https://api.unitcostlab.com/mcp/recipes/supply-chain-common-cause-failure-graph",
      "headers": {
        "Authorization": "Bearer ama_live_REPLACE_ME"
      }
    }
  }
}
```

Or connect via OAuth 2.1 dynamic client registration (RFC 9728 + RFC 7591 + PKCE S256) directly from Claude Connectors / ChatGPT Apps.

## Input Parameters

- `suppliers` *(required)* — List of 1 to 6 candidate or active suppliers to audit for hidden shared parents, ports, regions, and sanctions.
- `product_keyword_cn` — Optional Chinese wholesale product keyword to audit factory industrial-belt concentration.
- `primary_domain` — Optional primary supplier domain for corporate enrichment and infrastructure technology-stack lookup.
- `include_peers_expansion` — Optional flag to query corporate peer-competitor expansion for indirect ecosystem contagion mapping.

## Get an API Key

- Instant prepaid keys (Starter $10 / Growth $49 / Scale $199, zero monthly fee): https://api.unitcostlab.com/pricing
- Autonomous pay-per-call with Base USDC via x402 (`402 Payment Required` -> `PAYMENT-SIGNATURE`).

## Sample Request (REST)

```bash
curl -X POST https://api.unitcostlab.com/v1/recipes/supply-chain-common-cause-failure-graph \
  -H "Authorization: Bearer YOUR_UNITCOSTLAB_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"suppliers":[{"name":"Foxconn Technology Group","domain":"foxconn.com","country":"CN","spend_share_pct":55,"port_or_hub":"Shenzhen"},{"name":"Luxshare Precision","domain":"luxshare-ict.com","country":"CN","spend_share_pct":45,"port_or_hub":"Shenzhen"}]}'
```

## Links

- Documentation & Playground: https://api.unitcostlab.com/docs
- Tool Overview: https://api.unitcostlab.com/recipes/supply-chain-common-cause-failure-graph
- Standalone Doc Page: https://github.com/unitcostlab/unitcostlab-meta-api/blob/main/docs/recipes/supply-chain-common-cause-failure-graph.md
- Main Repository: https://github.com/unitcostlab/unitcostlab-meta-api
- Agent Skill (`SKILL.md`): https://github.com/unitcostlab/unitcostlab-meta-api/tree/main/skills/unitcostlab-supply-chain-common-cause-failure-graph
