---
name: unitcostlab-commercial-font-icon-music-copyright-troll-preflight-shield
description: "Commercial Web-Font & Static-Asset Copyright-Troll Exposure Preflight — Use before launching a commercial site to catch unlicensed self-hosted proprietary webfonts (.woff2/.ttf) and swap to SIL OFL. Requires website_url (optional licensed_font_families). Returns detected fonts, hosting channel, proprietary foundry match, SIL OFL substitutes, and troll-exposure veto. $0.25/call ($0 on errors). Webfont CSS/@font-face preflight only; does NOT audit icons, stock media, or music rights, and is not legal counsel."
homepage: https://api.unitcostlab.com/recipes/commercial-font-icon-music-copyright-troll-preflight-shield
metadata:
  author: UnitCostLab
  version: "2.0.0"
  category: tech-talent-ip
  pricing_usd: "0.25"
  mcp_url: https://api.unitcostlab.com/mcp/recipes/commercial-font-icon-music-copyright-troll-preflight-shield
  openapi_url: https://api.unitcostlab.com/openapi/recipes/commercial-font-icon-music-copyright-troll-preflight-shield.json
---

# Commercial Web-Font & Static-Asset Copyright-Troll Exposure Preflight

Use before launching a commercial site to catch unlicensed self-hosted proprietary webfonts (.woff2/.ttf) and swap to SIL OFL. Requires website_url (optional licensed_font_families). Returns detected fonts, hosting channel, proprietary foundry match, SIL OFL substitutes, and troll-exposure veto. $0.25/call ($0 on errors). Webfont CSS/@font-face preflight only; does NOT audit icons, stock media, or music rights, and is not legal counsel.

- **Audience**: Frontend teams, SaaS startups, agencies, and game studios preventing foundry copyright demand letters over self-hosted commercial webfonts
- **Domain**: Commercial Frontend Typography Copyright Compliance & SIL OFL Replacement
- **Pricing**: 25 credits (`$0.25` per successful HTTP 200 delivery; strictly `$0` on 400/401/402/409/429/503)
- **Latency Target**: 3–12s live webfont & styleguide extraction × @font-face probe × tech stack check
- **Live Tool Page**: https://api.unitcostlab.com/recipes/commercial-font-icon-music-copyright-troll-preflight-shield
- **OpenAPI 3.1**: https://api.unitcostlab.com/openapi/recipes/commercial-font-icon-music-copyright-troll-preflight-shield.json

## Option 1 — Remote MCP (Streamable HTTP)

Connect any MCP client (Claude, ChatGPT, Cursor, VS Code, Cline, Windsurf) directly to the dedicated single-tool server:

```json
{
  "mcpServers": {
    "unitcostlab-commercial-font-icon-music-copyright-troll-preflight-shield": {
      "url": "https://api.unitcostlab.com/mcp/recipes/commercial-font-icon-music-copyright-troll-preflight-shield",
      "headers": {
        "X-UnitCostLab-Source": "skills",
        "Authorization": "Bearer ${UNITCOSTLAB_API_KEY}"
      }
    }
  }
}
```

- MCP Tool Name: `audit_commercial_site_font_and_media_license_troll_exposure`
- Annotations: `readOnlyHint: true`, `destructiveHint: false`, `idempotentHint: true`
- OAuth 2.1 Discovery: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/recipes/commercial-font-icon-music-copyright-troll-preflight-shield`

## Option 2 — REST API (Prepaid Key or x402 Base Mainnet USDC)

- **Prepaid API key**: obtain `ama_live_...` at https://api.unitcostlab.com/pricing
- **Autonomous x402 payment**: send unpaid `POST` to receive HTTP `402 Payment Required` with Base Mainnet USDC (`eip155:8453`) exact price and Bazaar discovery metadata, then retry with signed `PAYMENT-SIGNATURE`.

```bash
curl -sS -X POST "https://api.unitcostlab.com/v1/recipes/commercial-font-icon-music-copyright-troll-preflight-shield" \
  -H "Content-Type: application/json" \
  -H "X-UnitCostLab-Source: skills" \
  -H "Authorization: Bearer ${UNITCOSTLAB_API_KEY}" \
  -H "Idempotency-Key: $(uuidgen)" \
  -d '{"website_url":"https://fablehush.com"}'
```

### Example Input JSON

```json
{
  "website_url": "https://fablehush.com"
}
```

## Error & Retry Semantics

- `400 VALIDATION_ERROR`: malformed payload — fix input before retrying (`$0` charged).
- `402 PAYMENT_REQUIRED`: either top up credits or settle via x402 Base USDC.
- `409 DUPLICATE_IDEMPOTENCY_KEY`: key already billed — use a fresh `Idempotency-Key` for a new calculation.
- `503 UPSTREAM_UNAVAILABLE`: upstream source unavailable — safe to retry with backoff (`$0` charged).
