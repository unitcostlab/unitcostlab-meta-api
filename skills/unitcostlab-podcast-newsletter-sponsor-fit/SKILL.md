---
name: unitcostlab-podcast-newsletter-sponsor-fit
description: "Podcast, Long-Form Video & Newsletter Sponsor Fit Audit — Use before booking podcast, newsletter or long-form video sponsorships to audit reach, ad density and brand safety. Requires creator_name and handle (optional platform, domain, sample_youtube_url). Fuses ScrapeCreators reach, transcript sponsor cues, Exa press and SimilarWeb traffic into a 0-100 fit score. $0.40/call ($0 on errors). Not for TikTok Shop live sellers or broad category-wide YouTube search saturation."
homepage: https://api.unitcostlab.com/recipes/podcast-newsletter-sponsor-fit
metadata:
  author: UnitCostLab
  version: "2.0.0"
  category: ecommerce-intel
  pricing_usd: "0.40"
  mcp_url: https://api.unitcostlab.com/mcp/recipes/podcast-newsletter-sponsor-fit
  openapi_url: https://api.unitcostlab.com/openapi/recipes/podcast-newsletter-sponsor-fit.json
---

# Podcast, Long-Form Video & Newsletter Sponsor Fit Audit

Use before booking podcast, newsletter or long-form video sponsorships to audit reach, ad density and brand safety. Requires creator_name and handle (optional platform, domain, sample_youtube_url). Fuses ScrapeCreators reach, transcript sponsor cues, Exa press and SimilarWeb traffic into a 0-100 fit score. $0.40/call ($0 on errors). Not for TikTok Shop live sellers or broad category-wide YouTube search saturation.

- **Audience**: Growth marketers, podcast media buyers, and B2B newsletter sponsors
- **Domain**: Creator Media Buying & Sponsorship Diligence
- **Pricing**: 40 credits (`$0.40` per successful HTTP 200 delivery; strictly `$0` on 400/401/402/409/429/503)
- **Latency Target**: 4–16s live ScrapeCreators × YouTube Transcript × Exa × SimilarWeb
- **Live Tool Page**: https://api.unitcostlab.com/recipes/podcast-newsletter-sponsor-fit
- **OpenAPI 3.1**: https://api.unitcostlab.com/openapi/recipes/podcast-newsletter-sponsor-fit.json

## Option 1 — Remote MCP (Streamable HTTP)

Connect any MCP client (Claude, ChatGPT, Cursor, VS Code, Cline, Windsurf) directly to the dedicated single-tool server:

```json
{
  "mcpServers": {
    "unitcostlab-podcast-newsletter-sponsor-fit": {
      "url": "https://api.unitcostlab.com/mcp/recipes/podcast-newsletter-sponsor-fit",
      "headers": {
        "Authorization": "Bearer ${UNITCOSTLAB_API_KEY}"
      }
    }
  }
}
```

- MCP Tool Name: `audit_creator_newsletter_sponsor_fit`
- Annotations: `readOnlyHint: true`, `destructiveHint: false`, `idempotentHint: true`
- OAuth 2.1 Discovery: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/recipes/podcast-newsletter-sponsor-fit`

## Option 2 — REST API (Prepaid Key or x402 Base Mainnet USDC)

- **Prepaid API key**: obtain `ama_live_...` at https://api.unitcostlab.com/pricing
- **Autonomous x402 payment**: send unpaid `POST` to receive HTTP `402 Payment Required` with Base Mainnet USDC (`eip155:8453`) exact price and Bazaar discovery metadata, then retry with signed `PAYMENT-SIGNATURE`.

```bash
curl -sS -X POST "https://api.unitcostlab.com/v1/recipes/podcast-newsletter-sponsor-fit" \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer ${UNITCOSTLAB_API_KEY}" \
  -H "Idempotency-Key: $(uuidgen)" \
  -d '{"creator_name":"Lenny Rachitsky","handle":"lennyspodcast","platform":"youtube","newsletter_or_site_domain":"lennysnewsletter.com","sponsor_category":"B2B SaaS"}'
```

### Example Input JSON

```json
{
  "creator_name": "Lenny Rachitsky",
  "handle": "lennyspodcast",
  "platform": "youtube",
  "newsletter_or_site_domain": "lennysnewsletter.com",
  "sponsor_category": "B2B SaaS"
}
```

## Error & Retry Semantics

- `400 VALIDATION_ERROR`: malformed payload — fix input before retrying (`$0` charged).
- `402 PAYMENT_REQUIRED`: either top up credits or settle via x402 Base USDC.
- `409 DUPLICATE_IDEMPOTENCY_KEY`: key already billed — use a fresh `Idempotency-Key` for a new calculation.
- `503 UPSTREAM_UNAVAILABLE`: upstream source unavailable — safe to retry with backoff (`$0` charged).
