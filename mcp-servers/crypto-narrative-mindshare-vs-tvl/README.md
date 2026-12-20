# UnitCostLab — Crypto Narrative Mindshare vs On-Chain TVL/Fees Bubble Detector (Remote MCP Server)

Use when testing whether a crypto token surge is backed by real on-chain TVL and fees or driven by an unsustainable X narrative bubble. Requires protocol slug and x_handle (optional DeFi category). Fuses X mindshare, X sentiment, DefiLlama category & live TVL/fees, and Surf valuation into a 0-100 bubble risk score. $0.50/call ($0 on errors). Not for token unlock cliff schedules, wallet tracing, or smart-contract security audits.

X mindshare × X sentiment × DefiLlama TVL/fees × Surf crypto bubble detector — $0.50/call.

- **MCP Tool Name**: `detect_crypto_mindshare_tvl_bubble`
- **Remote Streamable HTTP MCP Endpoint**: `https://api.unitcostlab.com/mcp/recipes/crypto-narrative-mindshare-vs-tvl`
- **REST Endpoint**: `POST https://api.unitcostlab.com/v1/recipes/crypto-narrative-mindshare-vs-tvl`
- **OpenAPI 3.1 Spec**: `https://api.unitcostlab.com/openapi/recipes/crypto-narrative-mindshare-vs-tvl.json`
- **OAuth 2.1 Discovery (RFC 9728)**: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/recipes/crypto-narrative-mindshare-vs-tvl`
- **Category**: Market, Pricing & Business Identity (`Crypto Market Structure & Sentiment Divergence`)
- **Pricing**: $0.50 / call (50 credits) — prepaid API key or pay-per-call Base USDC via x402 (`eip155:8453`); strictly `$0.00` on `400/401/402/409/413/429/503` errors.

## Quick Connect (Claude Desktop / Cursor / Cline / Windsurf)

```json
{
  "mcpServers": {
    "unitcostlab-crypto-narrative-mindshare-vs-tvl": {
      "url": "https://api.unitcostlab.com/mcp/recipes/crypto-narrative-mindshare-vs-tvl",
      "headers": {
        "Authorization": "Bearer ama_live_REPLACE_ME"
      }
    }
  }
}
```

Or connect via OAuth 2.1 dynamic client registration (RFC 9728 + RFC 7591 + PKCE S256) directly from Claude Connectors / ChatGPT Apps.

## Input Parameters

- `protocol` *(required)* — Crypto/DeFi protocol slug or name (e.g. "aave", "hyperliquid", "pendle", "ethena").
- `x_handle` *(required)* — Protocol or founder X (Twitter) handle for TwitterData mindshare and sentiment telemetry (e.g. "aave", "pendle_fi").
- `category` — Optional DeFi sector name (e.g. "Lending", "Derivatives", "Yield", "Liquid Staking") for DefiLlama category share.

## Get an API Key

- Instant prepaid keys (Starter $10 / Growth $49 / Scale $199, zero monthly fee): https://api.unitcostlab.com/pricing
- Autonomous pay-per-call with Base USDC via x402 (`402 Payment Required` -> `PAYMENT-SIGNATURE`).

## Sample Request (REST)

```bash
curl -X POST https://api.unitcostlab.com/v1/recipes/crypto-narrative-mindshare-vs-tvl \
  -H "Authorization: Bearer YOUR_UNITCOSTLAB_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"protocol":"aave","x_handle":"aave","category":"Lending"}'
```

## Links

- Documentation & Playground: https://api.unitcostlab.com/docs
- Tool Overview: https://api.unitcostlab.com/recipes/crypto-narrative-mindshare-vs-tvl
- Standalone Doc Page: https://github.com/unitcostlab/unitcostlab-meta-api/blob/main/docs/recipes/crypto-narrative-mindshare-vs-tvl.md
- Main Repository: https://github.com/unitcostlab/unitcostlab-meta-api
- Agent Skill (`SKILL.md`): https://github.com/unitcostlab/unitcostlab-meta-api/tree/main/skills/unitcostlab-crypto-narrative-mindshare-vs-tvl
