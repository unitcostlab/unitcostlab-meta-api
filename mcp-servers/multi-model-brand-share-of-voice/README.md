# UnitCostLab — Multi-Model AI Brand Share-of-Voice (ChatGPT × Gemini × Google AI × Bing AI) (Remote MCP Server)

Use when benchmarking brand Share-of-Voice across ChatGPT, Gemini, Google AI Mode and Bing AI Mode vs competitors. Requires prompt, brand and brand_domain (optional competitors, country). Probes 4 live AI engines in parallel for brand mention/citation rates, competitor wins and blind spots. $0.60/call ($0 on errors). Not for classic SEO backlinks, paid ads, or site crawl checks.

ChatGPT × Gemini × Google AI × Bing AI live brand SOV benchmark — $0.60/call ($0 on err).

- **MCP Tool Name**: `measure_multi_model_ai_brand_sov`
- **Remote Streamable HTTP MCP Endpoint**: `https://api.unitcostlab.com/mcp/recipes/multi-model-brand-share-of-voice`
- **REST Endpoint**: `POST https://api.unitcostlab.com/v1/recipes/multi-model-brand-share-of-voice`
- **OpenAPI 3.1 Spec**: `https://api.unitcostlab.com/openapi/recipes/multi-model-brand-share-of-voice.json`
- **OAuth 2.1 Discovery (RFC 9728)**: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/recipes/multi-model-brand-share-of-voice`
- **Category**: Market, Pricing & Business Identity (`GEO & Multi-Model AI Search Analytics`)
- **Pricing**: $0.60 / call (60 credits) — prepaid API key or pay-per-call Base USDC via x402 (`eip155:8453`); strictly `$0.00` on `400/401/402/409/413/429/503` errors.

## Quick Connect (Claude Desktop / Cursor / Cline / Windsurf)

```json
{
  "mcpServers": {
    "unitcostlab-multi-model-brand-share-of-voice": {
      "url": "https://api.unitcostlab.com/mcp/recipes/multi-model-brand-share-of-voice",
      "headers": {
        "Authorization": "Bearer ama_live_REPLACE_ME"
      }
    }
  }
}
```

Or connect via OAuth 2.1 dynamic client registration (RFC 9728 + RFC 7591 + PKCE S256) directly from Claude Connectors / ChatGPT Apps.

## Input Parameters

- `prompt` *(required)* — Commercial buyer-intent question to test across 4 AI answer engines (e.g. "best warehouse WMS for mid-market 3PL").
- `brand` *(required)* — Target brand name to measure Share-of-Voice in AI answers (e.g. "ShipBob").
- `brand_domain` *(required)* — Target brand root domain to verify citation URLs across engines (e.g. "shipbob.com").
- `competitors` — Optional list of up to 4 competitor brand names to benchmark AI answer share-of-voice against.
- `country` — Uppercase ISO-3166 alpha-2 country code for logged-out consumer AI queries (default "US").
- `include_google_aio` — When true (default), also probes live Google AI Overview via LiteScrape alongside the 4 conversational AI engines (ChatGPT, Gemini, Google AI Mode, Bing AI Mode) for cross-provider verification.

## Get an API Key

- Instant prepaid keys (Starter $10 / Growth $49 / Scale $199, zero monthly fee): https://api.unitcostlab.com/pricing
- Autonomous pay-per-call with Base USDC via x402 (`402 Payment Required` -> `PAYMENT-SIGNATURE`).

## Sample Request (REST)

```bash
curl -X POST https://api.unitcostlab.com/v1/recipes/multi-model-brand-share-of-voice \
  -H "Authorization: Bearer YOUR_UNITCOSTLAB_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"prompt":"best cloud data warehouse for enterprise analytics","brand":"Snowflake","brand_domain":"snowflake.com","competitors":["Databricks","BigQuery","Redshift"],"country":"US"}'
```

## Links

- Documentation & Playground: https://api.unitcostlab.com/docs
- Tool Overview: https://api.unitcostlab.com/recipes/multi-model-brand-share-of-voice
- Standalone Doc Page: https://github.com/unitcostlab/unitcostlab-meta-api/blob/main/docs/recipes/multi-model-brand-share-of-voice.md
- Main Repository: https://github.com/unitcostlab/unitcostlab-meta-api
- Agent Skill (`SKILL.md`): https://github.com/unitcostlab/unitcostlab-meta-api/tree/main/skills/unitcostlab-multi-model-brand-share-of-voice
