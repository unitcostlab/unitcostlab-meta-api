---
name: unitcostlab-patent-prior-art-landscape
description: "Patent Prior Art, Claims & Academic Overlap — Use when scouting patent prior art, invention claims or competing assignees before filing. Supply invention keywords or a publication number, optionally a patent office. Returns Google Patents leads, priority dates, CPC clusters, claim term hits and related papers by DOI. $0.20/call ($0 on errors). Screening only. No patentability, novelty or freedom-to-operate opinion."
homepage: https://api.unitcostlab.com/recipes/patent-prior-art-landscape
metadata:
  author: UnitCostLab
  version: "2.0.0"
  category: tech-talent-ip
  pricing_usd: "0.20"
  mcp_url: https://api.unitcostlab.com/mcp/recipes/patent-prior-art-landscape
  openapi_url: https://api.unitcostlab.com/openapi/recipes/patent-prior-art-landscape.json
---

# Patent Prior Art, Claims & Academic Overlap

Use when scouting patent prior art, invention claims or competing assignees before filing. Supply invention keywords or a publication number, optionally a patent office. Returns Google Patents leads, priority dates, CPC clusters, claim term hits and related papers by DOI. $0.20/call ($0 on errors). Screening only. No patentability, novelty or freedom-to-operate opinion.

- **Audience**: Inventors, IP researchers and R&D teams
- **Domain**: Patent and literature search
- **Pricing**: 20 credits (`$0.20` per successful HTTP 200 delivery; strictly `$0` on 400/401/402/409/429/503)
- **Latency Target**: 3–22s live patent search
- **Live Tool Page**: https://api.unitcostlab.com/recipes/patent-prior-art-landscape
- **OpenAPI 3.1**: https://api.unitcostlab.com/openapi/recipes/patent-prior-art-landscape.json

## Option 1 — Remote MCP (Streamable HTTP)

Connect any MCP client (Claude, ChatGPT, Cursor, VS Code, Cline, Windsurf) directly to the dedicated single-tool server:

```json
{
  "mcpServers": {
    "unitcostlab-patent-prior-art-landscape": {
      "url": "https://api.unitcostlab.com/mcp/recipes/patent-prior-art-landscape",
      "headers": {
        "X-UnitCostLab-Source": "skills",
        "Authorization": "Bearer ${UNITCOSTLAB_API_KEY}"
      }
    }
  }
}
```

- MCP Tool Name: `patent_prior_art_landscape`
- Annotations: `readOnlyHint: true`, `destructiveHint: false`, `idempotentHint: true`
- OAuth 2.1 Discovery: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/recipes/patent-prior-art-landscape`

## Option 2 — REST API (Prepaid Key or x402 Base Mainnet USDC)

- **Prepaid API key**: obtain `ama_live_...` at https://api.unitcostlab.com/pricing
- **Autonomous x402 payment**: send unpaid `POST` to receive HTTP `402 Payment Required` with Base Mainnet USDC (`eip155:8453`) exact price and Bazaar discovery metadata, then retry with signed `PAYMENT-SIGNATURE`.

```bash
curl -sS -X POST "https://api.unitcostlab.com/v1/recipes/patent-prior-art-landscape" \
  -H "Content-Type: application/json" \
  -H "X-UnitCostLab-Source: skills" \
  -H "Authorization: Bearer ${UNITCOSTLAB_API_KEY}" \
  -H "Idempotency-Key: $(uuidgen)" \
  -d '{"query":"wireless charging"}'
```

### Example Input JSON

```json
{
  "query": "wireless charging"
}
```

## Error & Retry Semantics

- `400 VALIDATION_ERROR`: malformed payload — fix input before retrying (`$0` charged).
- `402 PAYMENT_REQUIRED`: either top up credits or settle via x402 Base USDC.
- `409 DUPLICATE_IDEMPOTENCY_KEY`: key already billed — use a fresh `Idempotency-Key` for a new calculation.
- `503 UPSTREAM_UNAVAILABLE`: upstream source unavailable — safe to retry with backoff (`$0` charged).
