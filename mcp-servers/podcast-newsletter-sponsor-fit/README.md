# UnitCostLab — Podcast, Long-Form Video & Newsletter Sponsor Fit Audit (Remote MCP Server)

Use before booking podcast, newsletter or long-form video sponsorships to audit reach, ad density and brand safety. Requires creator_name and handle. Add sample_youtube_url and sponsor_category for fit. Returns cross-channel reach, transcript ad density, press safety checks, fair-CPM band and sponsor-fit verdict. $0.40/call ($0 on errors). Not for TikTok Shop live sellers or broad category-wide YouTube search saturation.

Social profiles × transcripts × Exa × SimilarWeb podcast/newsletter sponsor fit — $0.40/call.

- **MCP Tool Name**: `audit_creator_newsletter_sponsor_fit`
- **Remote Streamable HTTP MCP Endpoint**: `https://api.unitcostlab.com/mcp/recipes/podcast-newsletter-sponsor-fit`
- **REST Endpoint**: `POST https://api.unitcostlab.com/v1/recipes/podcast-newsletter-sponsor-fit`
- **OpenAPI 3.1 Spec**: `https://api.unitcostlab.com/openapi/recipes/podcast-newsletter-sponsor-fit.json`
- **OAuth 2.1 Discovery (RFC 9728)**: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/recipes/podcast-newsletter-sponsor-fit`
- **Category**: Market, Pricing & Business Identity (`Creator Media Buying & Sponsorship Diligence`)
- **Pricing**: $0.40 / call (40 credits) — prepaid API key or pay-per-call Base USDC via x402 (`eip155:8453`); strictly `$0.00` on `400/401/402/409/413/429/503` errors.

## Quick Connect (Claude Desktop / Cursor / Cline / Windsurf)

```json
{
  "mcpServers": {
    "unitcostlab-podcast-newsletter-sponsor-fit": {
      "url": "https://api.unitcostlab.com/mcp/recipes/podcast-newsletter-sponsor-fit",
      "headers": {
        "Authorization": "Bearer ama_live_REPLACE_ME"
      }
    }
  }
}
```

Or connect via OAuth 2.1 dynamic client registration (RFC 9728 + RFC 7591 + PKCE S256) directly from Claude Connectors / ChatGPT Apps.

## Input Parameters

- `creator_name` *(required)* — Podcast host, newsletter author or long-form YouTube creator name (e.g. "Lenny Rachitsky", "Lex Fridman").
- `handle` *(required)* — Primary social handle (without @) for creator audience profile lookup (e.g. "lennysan", "lexfridman").
- `platform` — Social platform for creator audience profile check (default "youtube").
- `newsletter_or_site_domain` — Optional newsletter or podcast website root domain (e.g. "lennysnewsletter.com") for SimilarWeb readership volume.
- `sample_youtube_url` — Optional long-form YouTube episode URL to measure real ad-read density inside the transcript.
- `sponsor_category` — Optional advertiser category (e.g. "B2B SaaS", "fintech") to check historical sponsor overlap.

## Get an API Key

- Instant prepaid keys (Starter $10 / Growth $49 / Scale $199, zero monthly fee): https://api.unitcostlab.com/pricing
- Autonomous pay-per-call with Base USDC via x402 (`402 Payment Required` -> `PAYMENT-SIGNATURE`).

## Sample Request (REST)

```bash
curl -X POST https://api.unitcostlab.com/v1/recipes/podcast-newsletter-sponsor-fit \
  -H "Authorization: Bearer YOUR_UNITCOSTLAB_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"creator_name":"Lenny Rachitsky","handle":"lennyspodcast","platform":"youtube","newsletter_or_site_domain":"lennysnewsletter.com","sponsor_category":"B2B SaaS"}'
```

## Links

- Documentation & Playground: https://api.unitcostlab.com/docs
- Tool Overview: https://api.unitcostlab.com/recipes/podcast-newsletter-sponsor-fit
- Standalone Doc Page: https://github.com/unitcostlab/unitcostlab-meta-api/blob/main/docs/recipes/podcast-newsletter-sponsor-fit.md
- Main Repository: https://github.com/unitcostlab/unitcostlab-meta-api
- Agent Skill (`SKILL.md`): https://github.com/unitcostlab/unitcostlab-meta-api/tree/main/skills/unitcostlab-podcast-newsletter-sponsor-fit
