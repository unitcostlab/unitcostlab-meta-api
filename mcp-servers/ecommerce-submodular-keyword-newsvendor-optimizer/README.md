# UnitCostLab — Amazon Submodular PPC Keyword Portfolio & Newsvendor Replenishment Optimizer (Remote MCP Server)

Use when deduplicating overlapping Amazon PPC keywords under an ad budget and solving Newsvendor critical-fractile Q* restock quantity. Requires asin and unit_landed_cost_usd (optional ppc_budget_usd, demand_cv_pct). Returns live BuyBox net margin, Newsvendor optimal order Q* (0 if unprofitable), and submodular deduplicated PPC keywords. $0.55/call ($0 on errors). PPC keyword deduplication and Newsvendor Q* math only; not live ad bidding.

Amazon ASIN × competitor keywords × volume with Submodular PPC & Newsvendor Q* — $0.55/call.

- **MCP Tool Name**: `optimize_amazon_keywords_and_inventory`
- **Remote Streamable HTTP MCP Endpoint**: `https://api.unitcostlab.com/mcp/recipes/ecommerce-submodular-keyword-newsvendor-optimizer`
- **REST Endpoint**: `POST https://api.unitcostlab.com/v1/recipes/ecommerce-submodular-keyword-newsvendor-optimizer`
- **OpenAPI 3.1 Spec**: `https://api.unitcostlab.com/openapi/recipes/ecommerce-submodular-keyword-newsvendor-optimizer.json`
- **OAuth 2.1 Discovery (RFC 9728)**: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/recipes/ecommerce-submodular-keyword-newsvendor-optimizer`
- **Category**: Market, Pricing & Business Identity (`E-Commerce Unit Economics, PPC Deduplication & Replenishment Math`)
- **Pricing**: $0.55 / call (55 credits) — prepaid API key or pay-per-call Base USDC via x402 (`eip155:8453`); strictly `$0.00` on `400/401/402/409/413/429/503` errors.

## Quick Connect (Claude Desktop / Cursor / Cline / Windsurf)

```json
{
  "mcpServers": {
    "unitcostlab-ecommerce-submodular-keyword-newsvendor-optimizer": {
      "url": "https://api.unitcostlab.com/mcp/recipes/ecommerce-submodular-keyword-newsvendor-optimizer",
      "headers": {
        "Authorization": "Bearer ama_live_REPLACE_ME"
      }
    }
  }
}
```

Or connect via OAuth 2.1 dynamic client registration (RFC 9728 + RFC 7591 + PKCE S256) directly from Claude Connectors / ChatGPT Apps.

## Input Parameters

- `asin` *(required)* — 10-character Amazon ASIN to optimize PPC keywords and Newsvendor Q* replenishment (e.g. "B08N5WRWNW").
- `unit_landed_cost_usd` *(required)* — Caller-supplied all-in landed cost per unit in USD.
- `ppc_budget_usd` — Monthly Amazon PPC keyword budget in USD for submodular non-overlapping keyword selection (default 3000).
- `forecast_monthly_demand_units` — Expected mean unit demand over one replenishment cycle (default 400).
- `demand_cv_pct` — Demand volatility coefficient of variation (sigma / mean in percent, default 35%).
- `referral_fee_pct` — Amazon category referral fee percentage (default 15%).
- `fba_fee_override_usd` — Optional exact FBA fulfillment fee per unit in USD (defaults to weight-calibrated 2026 standard-tier estimate).
- `salvage_recovery_pct` — Expected liquidation salvage recovery as % of landed cost for unsold units (negative means disposal cost; default 25%).
- `competitor_asins` — Optional 1-3 competitor ASINs to intersect keywords against (auto-discovered if omitted).

## Get an API Key

- Instant prepaid keys (Starter $10 / Growth $49 / Scale $199, zero monthly fee): https://api.unitcostlab.com/pricing
- Autonomous pay-per-call with Base USDC via x402 (`402 Payment Required` -> `PAYMENT-SIGNATURE`).

## Sample Request (REST)

```bash
curl -X POST https://api.unitcostlab.com/v1/recipes/ecommerce-submodular-keyword-newsvendor-optimizer \
  -H "Authorization: Bearer YOUR_UNITCOSTLAB_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"asin":"B00006JSUA","unit_landed_cost_usd":7.5,"ppc_budget_usd":2500,"forecast_monthly_demand_units":500,"demand_cv_pct":35}'
```

## Links

- Documentation & Playground: https://api.unitcostlab.com/docs
- Tool Overview: https://api.unitcostlab.com/recipes/ecommerce-submodular-keyword-newsvendor-optimizer
- Standalone Doc Page: https://github.com/unitcostlab/unitcostlab-meta-api/blob/main/docs/recipes/ecommerce-submodular-keyword-newsvendor-optimizer.md
- Main Repository: https://github.com/unitcostlab/unitcostlab-meta-api
- Agent Skill (`SKILL.md`): https://github.com/unitcostlab/unitcostlab-meta-api/tree/main/skills/unitcostlab-ecommerce-submodular-keyword-newsvendor-optimizer
