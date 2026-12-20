# UnitCostLab — YouTube Category Sponsor Ad Saturation & Audience Conversion Audit (Remote MCP Server)

Use when evaluating YouTube category sponsor saturation, transcript ad reads and viewer purchase intent before buying sponsorships. Requires category_query (optional brand_name, video_url, country). Fuses live YouTube search, captions and top comments into sponsor-read counts, buyer-intent rate and fatigue verdict. $0.45/call ($0 on errors). Not for TikTok creator CPM audits or Meta/Google display ad libraries.

YouTube search × live transcripts × comments sponsor fatigue & buyer-intent audit — $0.45/call.

- **MCP Tool Name**: `audit_youtube_sponsor_saturation`
- **Remote Streamable HTTP MCP Endpoint**: `https://api.unitcostlab.com/mcp/recipes/youtube-sponsored-ad-saturation`
- **REST Endpoint**: `POST https://api.unitcostlab.com/v1/recipes/youtube-sponsored-ad-saturation`
- **OpenAPI 3.1 Spec**: `https://api.unitcostlab.com/openapi/recipes/youtube-sponsored-ad-saturation.json`
- **OAuth 2.1 Discovery (RFC 9728)**: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/recipes/youtube-sponsored-ad-saturation`
- **Category**: Market, Pricing & Business Identity (`Creator Marketing & Media Buying`)
- **Pricing**: $0.45 / call (45 credits) — prepaid API key or pay-per-call Base USDC via x402 (`eip155:8453`); strictly `$0.00` on `400/401/402/409/413/429/503` errors.

## Quick Connect (Claude Desktop / Cursor / Cline / Windsurf)

```json
{
  "mcpServers": {
    "unitcostlab-youtube-sponsored-ad-saturation": {
      "url": "https://api.unitcostlab.com/mcp/recipes/youtube-sponsored-ad-saturation",
      "headers": {
        "Authorization": "Bearer ama_live_REPLACE_ME"
      }
    }
  }
}
```

Or connect via OAuth 2.1 dynamic client registration (RFC 9728 + RFC 7591 + PKCE S256) directly from Claude Connectors / ChatGPT Apps.

## Input Parameters

- `category_query` *(required)* — YouTube category or review search phrase to audit sponsor density (e.g. "best VPN review 2026").
- `brand_name` — Optional brand name to detect direct mentions inside video transcripts and audience comments.
- `video_url` — Optional specific YouTube video URL (https://www.youtube.com/watch?v=...) to inspect directly.
- `country` — Two-letter ISO country code for YouTube search ranking (default "US").

## Get an API Key

- Instant prepaid keys (Starter $10 / Growth $49 / Scale $199, zero monthly fee): https://api.unitcostlab.com/pricing
- Autonomous pay-per-call with Base USDC via x402 (`402 Payment Required` -> `PAYMENT-SIGNATURE`).

## Sample Request (REST)

```bash
curl -X POST https://api.unitcostlab.com/v1/recipes/youtube-sponsored-ad-saturation \
  -H "Authorization: Bearer YOUR_UNITCOSTLAB_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"category_query":"best standing desk review 2026","brand_name":"FlexiSpot","country":"US"}'
```

## Links

- Documentation & Playground: https://api.unitcostlab.com/docs
- Tool Overview: https://api.unitcostlab.com/recipes/youtube-sponsored-ad-saturation
- Standalone Doc Page: https://github.com/unitcostlab/unitcostlab-meta-api/blob/main/docs/recipes/youtube-sponsored-ad-saturation.md
- Main Repository: https://github.com/unitcostlab/unitcostlab-meta-api
- Agent Skill (`SKILL.md`): https://github.com/unitcostlab/unitcostlab-meta-api/tree/main/skills/unitcostlab-youtube-sponsored-ad-saturation
