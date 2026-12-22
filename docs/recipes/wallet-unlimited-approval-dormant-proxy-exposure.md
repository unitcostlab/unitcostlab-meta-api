# R89: Treasury Wallet Dormant Unlimited-Approval & Abandoned-Proxy Blast-Radius Audit

[Recipe index](./README.md) · [Supporting API reference](../tools/README.md)

> **UnitCostLab Flagship Live-Data Recipe** · `POST /v1/recipes/wallet-unlimited-approval-dormant-proxy-exposure` · MCP `audit_wallet_dormant_unlimited_approval_blast_radius` · **45 credits (`$0.45`)** · Errors (`400/401/402/409/413/429/503`) = **`$0.00`**

## Overview

Use when sweeping a DeFi wallet for dormant unlimited ERC-20 approvals to upgradeable proxies, unverified routers, or hacked spenders. Requires wallet_address (optional chain and dormancy_days_threshold). Returns USD blast radius, proxy/unverified/hacked spender flags, prioritized Revoke queue, and drain veto. $0.45/call ($0 on errors). Read-only approval blast-radius audit; never signs or broadcasts transactions.

- **Domain**: DeFi Treasury Wallet Security, ERC-20 Unlimited Approval Hygiene & Revoke Prioritization
- **Built For**: Crypto treasuries, DAO multisig signers, and DeFi funds auditing dormant unlimited approvals to upgradeable proxies, unverified contracts, and hacked protocols
- **Latency Target**: 3–15s live wallet balances × protocol positions × GoPlus ERC-20 approvals × DeFi hacks
- **Portal Page**: https://api.unitcostlab.com/recipes/wallet-unlimited-approval-dormant-proxy-exposure
- **Dedicated Remote MCP**: `https://api.unitcostlab.com/mcp/recipes/wallet-unlimited-approval-dormant-proxy-exposure`
- **Bundle Remote MCP**: `https://api.unitcostlab.com/mcp/recipes`
- **OpenAPI 3.1 Spec**: https://api.unitcostlab.com/openapi/recipes/wallet-unlimited-approval-dormant-proxy-exposure.json

## Input Parameters

| Field | Type | Required | Description |
|---|---|---|---|
| `wallet_address` | string | yes | EVM institutional or treasury wallet address to sweep for dormant unlimited token approvals. |
| `chain` | string | no | Target EVM chain for ERC-20 approval security sweep (default ethereum). |
| `dormancy_days_threshold` | integer | no | Days since approval grant after which an unused unlimited spender is classified as dormant (default 180). |

## Data Sources & Composition

Delivery requires independent external evidence across multiple live sources. Missing required evidence without a verified fallback returns HTTP 503 at zero charge. Check source provenance, coverage and limitations before acting.

### Live Market Data Sources

- Multi-Chain Wallet Balance Snapshot
- Wallet DeFi Protocol Position Registry
- DefiLlama Protocol Exploit Registry

### Official, Public & Analytical Sources

- GoPlus ERC-20 Approval Security API
- Sourcify Smart-Contract Verification API

## Example Request

```bash
curl -sS -X POST https://api.unitcostlab.com/v1/recipes/wallet-unlimited-approval-dormant-proxy-exposure \
  -H "Authorization: Bearer $UNITCOSTLAB_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  --data-raw '{"wallet_address":"0x47ac0fb4f2d84898e4d9e7b4dab3c24507a6d503","chain":"ethereum","dormancy_days_threshold":180}'
```

## Example Input

```json
{
  "wallet_address": "0x47ac0fb4f2d84898e4d9e7b4dab3c24507a6d503",
  "chain": "ethereum",
  "dormancy_days_threshold": 180
}
```

## Sanitized Sample Output (Illustrative · `$0.00`)

> Illustrative sanitized response schema example (also readable free via MCP resource `unitcostlab://recipes/wallet-unlimited-approval-dormant-proxy-exposure/sample`). Run a live call for real-time market values.

```json
{
  "wallet_address": "0x47ac0fb4f2d84898e4d9e7b4dab3c24507a6d503",
  "chain": "ethereum",
  "verdict": "DORMANT_APPROVAL_DRAIN_VETO",
  "hard_veto_triggered": false,
  "hard_veto_code": "DORMANT_APPROVAL_DRAIN_VETO",
  "blast_radius_summary": {
    "wallet_net_worth_usd": 49.99,
    "active_defi_protocols_count": 12,
    "total_approvals_scanned": 12,
    "unlimited_approvals_count": 12,
    "critical_risk_approvals_count": 12,
    "total_unlimited_blast_radius_usd": 49.99,
    "critical_drainable_blast_radius_usd": 49.99
  },
  "prioritized_revoke_queue": [
    {
      "priority_rank": 12,
      "token_symbol": "sample_token_symbol",
      "token_address": "sample_token_address",
      "spender_address": "sample_spender_address",
      "spender_label": "sample_spender_label",
      "blast_radius_usd": 49.99,
      "is_unlimited_approval": false,
      "is_proxy_spender": false,
      "is_verified_open_source": false,
      "is_malicious_or_hacked_protocol": false,
      "days_since_approval": 12,
      "risk_reasons": [
        "sample_risk_reasons_0"
      ],
      "action": "IMMEDIATE_REVOKE_CRITICAL"
    }
  ],
  "verdict_rationale": "sample_verdict_rationale",
  "recommended_actions": [
    "sample_recommended_actions_0"
  ],
  "sources": [
    {
      "source": "Multi-Chain Wallet Balance Snapshot",
      "kind": "live_market_data",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    },
    {
      "source": "Wallet DeFi Protocol Position Registry",
      "kind": "live_market_data",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    },
    {
      "source": "GoPlus ERC-20 Approval Security API",
      "kind": "official_live",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    }
  ],
  "meta": {
    "recipe_id": "R89",
    "schema_version": "1.0",
    "generated_at": "2026-12-20T12:00:00.000Z",
    "latency_ms": 2180,
    "cache_hits": 0,
    "sources_succeeded": 4,
    "sources_total": 4,
    "distinct_providers_succeeded": 2,
    "evidence_grade": "MULTI_SOURCE_FULL",
    "report_id": "R89-sample-001"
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
    "name": "audit_wallet_dormant_unlimited_approval_blast_radius",
    "arguments": {
      "wallet_address": "0x47ac0fb4f2d84898e4d9e7b4dab3c24507a6d503",
      "chain": "ethereum",
      "dormancy_days_threshold": 180
    }
  }
}
```

## Billing & Fail-Closed Contract

- Valid HTTP 200 results debit **45 credits** (`$0.45` list) or settle via x402 Base Mainnet USDC.
- Multi-source verification fails closed with cached/live provenance stamps on every delivered report.
- Validation failures (`400`), auth failures (`401`/`402`), duplicate `Idempotency-Key` (`409`), rate limits (`429`), and unconfigured/unavailable upstream feeds (`503`) always charge **`$0.00`**.
