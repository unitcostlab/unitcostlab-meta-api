# UnitCostLab — Commercial Web-Font & Static-Asset Copyright-Troll Exposure Preflight (Remote MCP Server)

Use before launching a commercial site to catch unlicensed self-hosted proprietary webfonts (.woff2/.ttf) and swap to SIL OFL. Requires website_url (optional licensed_font_families). Returns detected fonts, hosting channel, proprietary foundry match, SIL OFL substitutes, and troll-exposure veto. $0.25/call ($0 on errors). Webfont CSS/@font-face preflight only; does NOT audit icons, stock media, or music rights, and is not legal counsel.

Live webfont & styleguide audit × @font-face probe × SIL OFL replacement veto — $0.25/call.

- **MCP Tool Name**: `audit_commercial_site_font_and_media_license_troll_exposure`
- **Remote Streamable HTTP MCP Endpoint**: `https://api.unitcostlab.com/mcp/recipes/commercial-font-icon-music-copyright-troll-preflight-shield`
- **REST Endpoint**: `POST https://api.unitcostlab.com/v1/recipes/commercial-font-icon-music-copyright-troll-preflight-shield`
- **OpenAPI 3.1 Spec**: `https://api.unitcostlab.com/openapi/recipes/commercial-font-icon-music-copyright-troll-preflight-shield.json`
- **OAuth 2.1 Discovery (RFC 9728)**: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/recipes/commercial-font-icon-music-copyright-troll-preflight-shield`
- **Category**: Software, Mobile & Research (`Commercial Frontend Typography Copyright Compliance & SIL OFL Replacement`)
- **Pricing**: $0.25 / call (25 credits) — prepaid API key or pay-per-call Base USDC via x402 (`eip155:8453`); strictly `$0.00` on `400/401/402/409/413/429/503` errors.

## Quick Connect (Claude Desktop / Cursor / Cline / Windsurf)

```json
{
  "mcpServers": {
    "unitcostlab-commercial-font-icon-music-copyright-troll-preflight-shield": {
      "url": "https://api.unitcostlab.com/mcp/recipes/commercial-font-icon-music-copyright-troll-preflight-shield",
      "headers": {
        "Authorization": "Bearer ama_live_REPLACE_ME"
      }
    }
  }
}
```

Or connect via OAuth 2.1 dynamic client registration (RFC 9728 + RFC 7591 + PKCE S256) directly from Claude Connectors / ChatGPT Apps.

## Input Parameters

- `website_url` *(required)* — Commercial website or landing-page URL to inspect for embedded webfont copyright exposure (e.g. "https://fablehush.com").
- `licensed_font_families` — Optional font family names for which you hold an active commercial webfont embedding license.

## Get an API Key

- Instant prepaid keys (Starter $10 / Growth $49 / Scale $199, zero monthly fee): https://api.unitcostlab.com/pricing
- Autonomous pay-per-call with Base USDC via x402 (`402 Payment Required` -> `PAYMENT-SIGNATURE`).

## Sample Request (REST)

```bash
curl -X POST https://api.unitcostlab.com/v1/recipes/commercial-font-icon-music-copyright-troll-preflight-shield \
  -H "Authorization: Bearer YOUR_UNITCOSTLAB_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"website_url":"https://fablehush.com"}'
```

## Links

- Documentation & Playground: https://api.unitcostlab.com/docs
- Tool Overview: https://api.unitcostlab.com/recipes/commercial-font-icon-music-copyright-troll-preflight-shield
- Standalone Doc Page: https://github.com/unitcostlab/unitcostlab-meta-api/blob/main/docs/recipes/commercial-font-icon-music-copyright-troll-preflight-shield.md
- Main Repository: https://github.com/unitcostlab/unitcostlab-meta-api
- Agent Skill (`SKILL.md`): https://github.com/unitcostlab/unitcostlab-meta-api/tree/main/skills/unitcostlab-commercial-font-icon-music-copyright-troll-preflight-shield
