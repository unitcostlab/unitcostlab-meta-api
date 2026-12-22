# R88: Token Bytecode Proxy-Trap, Dynamic Tax & Honeypot Arms-Race Shield

[Recipe index](./README.md) · [Supporting API reference](../tools/README.md)

> **UnitCostLab Flagship Live-Data Recipe** · `POST /v1/recipes/smart-contract-honeypot-bytecode-arms-race-shield` · MCP `audit_token_honeypot_tax_upgrade_trap` · **45 credits (`$0.45`)** · Errors (`400/401/402/409/413/429/503`) = **`$0.00`**

## Overview

Use before swapping into an EVM token to catch honeypots, fake renounced-owner tax controllers, proxy traps, and blocked sells. Requires chain and token_contract_address. Returns bytecode privilege audit, buy/sell tax simulation, non-insider DEX sell ratio, and honeypot veto. $0.45/call ($0 on errors). Smart-contract sell-trap preflight only; not a formal manual code audit.

- **Domain**: On-Chain Token Security, Honeypot Detection & Fake Renouncement Forensics
- **Built For**: On-chain traders, DeFi trading bots, and security teams screening new tokens for honeypots, external tax controllers, proxy backdoors, and zero retail sell rates
- **Latency Target**: 3–14s live DEX retail sell ratio × GoPlus bytecode security × Sourcify × Honeypot sell sim
- **Portal Page**: https://api.unitcostlab.com/recipes/smart-contract-honeypot-bytecode-arms-race-shield
- **Dedicated Remote MCP**: `https://api.unitcostlab.com/mcp/recipes/smart-contract-honeypot-bytecode-arms-race-shield`
- **Bundle Remote MCP**: `https://api.unitcostlab.com/mcp/recipes`
- **OpenAPI 3.1 Spec**: https://api.unitcostlab.com/openapi/recipes/smart-contract-honeypot-bytecode-arms-race-shield.json

## Input Parameters

| Field | Type | Required | Description |
|---|---|---|---|
| `chain` | string | yes | Target blockchain network (ethereum, base, bsc, arbitrum, or tron). |
| `token_contract_address` | string | yes | Token smart-contract address (0x EVM address or TRON T-address). |
| `deployer_or_insider_addresses` | array | no | Optional known deployer/insider wallet addresses to exclude when measuring true retail sell success rate. |

## Data Sources & Composition

Delivery requires independent external evidence across multiple live sources. Missing required evidence without a verified fallback returns HTTP 503 at zero charge. Check source provenance, coverage and limitations before acting.

### Live Market Data Sources

- On-Chain DEX Swap Trade History
- On-Chain Token Holder Concentration

### Official, Public & Analytical Sources

- GoPlus Token Security Public API
- Sourcify Smart-Contract Verification API
- Honeypot.is Live EVM Sell-Path Simulation

## Example Request

```bash
curl -sS -X POST https://api.unitcostlab.com/v1/recipes/smart-contract-honeypot-bytecode-arms-race-shield \
  -H "Authorization: Bearer $UNITCOSTLAB_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  --data-raw '{"chain":"base","token_contract_address":"0xabcdef1234567890abcdef1234567890abcdef12"}'
```

## Example Input

```json
{
  "chain": "base",
  "token_contract_address": "0xabcdef1234567890abcdef1234567890abcdef12"
}
```

## Sanitized Sample Output (Illustrative · `$0.00`)

> Illustrative sanitized response schema example (also readable free via MCP resource `unitcostlab://recipes/smart-contract-honeypot-bytecode-arms-race-shield/sample`). Run a live call for real-time market values.

```json
{
  "chain": "base",
  "token_contract_address": "0xabcdef1234567890abcdef1234567890abcdef12",
  "verdict": "HONEYPOT_SELL_TRAP_VETO",
  "hard_veto_triggered": false,
  "hard_veto_code": "HONEYPOT_SELL_TRAP_VETO",
  "bytecode_and_privilege_audit": {
    "source_verified_open_source": false,
    "sourcify_match_type": "sample_sourcify_match_type",
    "is_upgradeable_proxy": false,
    "external_call_controller_detected": false,
    "owner_address": "sample_owner_address",
    "fake_renouncement_external_trap": false,
    "hidden_owner_or_selfdestruct": false,
    "blacklist_or_pause_capable": false,
    "modifiable_tax_slot": false,
    "simulated_honeypot": false,
    "buy_tax_pct": 24.5,
    "sell_tax_pct": 24.5,
    "lp_locked_pct": 24.5
  },
  "realized_retail_dex_flow": {
    "total_dex_trades_sampled": 12,
    "non_insider_buy_trades": 12,
    "non_insider_sell_trades": 12,
    "insider_excluded_trades": 12,
    "realized_retail_sell_to_buy_ratio_pct": 24.5,
    "top10_holder_concentration_pct": 24.5
  },
  "triggered_trap_signals": [
    "sample_triggered_trap_signals_0"
  ],
  "verdict_rationale": "sample_verdict_rationale",
  "recommended_actions": [
    "sample_recommended_actions_0"
  ],
  "sources": [
    {
      "source": "On-Chain DEX Swap Trade History",
      "kind": "live_market_data",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    },
    {
      "source": "On-Chain Token Holder Concentration",
      "kind": "live_market_data",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    },
    {
      "source": "GoPlus Token Security Public API",
      "kind": "official_live",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    }
  ],
  "meta": {
    "recipe_id": "R88",
    "schema_version": "1.0",
    "generated_at": "2026-12-20T12:00:00.000Z",
    "latency_ms": 2180,
    "cache_hits": 0,
    "sources_succeeded": 4,
    "sources_total": 4,
    "distinct_providers_succeeded": 2,
    "evidence_grade": "MULTI_SOURCE_FULL",
    "report_id": "R88-sample-001"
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
    "name": "audit_token_honeypot_tax_upgrade_trap",
    "arguments": {
      "chain": "base",
      "token_contract_address": "0xabcdef1234567890abcdef1234567890abcdef12"
    }
  }
}
```

## Billing & Fail-Closed Contract

- Valid HTTP 200 results debit **45 credits** (`$0.45` list) or settle via x402 Base Mainnet USDC.
- Multi-source verification fails closed with cached/live provenance stamps on every delivered report.
- Validation failures (`400`), auth failures (`401`/`402`), duplicate `Idempotency-Key` (`409`), rate limits (`429`), and unconfigured/unavailable upstream feeds (`503`) always charge **`$0.00`**.
