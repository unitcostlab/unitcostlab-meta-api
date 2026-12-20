# R49: Podcast, Long-Form Video & Newsletter Sponsor Fit Audit

[Recipe index](./README.md) · [Supporting API reference](../tools/README.md)

> **UnitCostLab Flagship Live-Data Recipe** · `POST /v1/recipes/podcast-newsletter-sponsor-fit` · MCP `audit_creator_newsletter_sponsor_fit` · **40 credits (`$0.40`)** · Upstream Cost Cap `$0.0800` · Errors (`400/401/402/409/413/429/503`) = **`$0.00`**

## Overview

Use before booking podcast, newsletter or long-form video sponsorships to audit reach, ad density and brand safety. Requires creator_name and handle. Add sample_youtube_url and sponsor_category for fit. Returns reach. Fit and pricing require audience evidence and a linked episode with views. $0.40/call ($0 on errors). Not for TikTok Shop live sellers or broad category-wide YouTube search saturation.

- **Domain**: Creator Media Buying & Sponsorship Diligence
- **Built For**: Growth marketers, podcast media buyers, and B2B newsletter sponsors
- **Latency Target**: 4–16s live ScrapeCreators × YouTube Transcript × Exa × SimilarWeb
- **Portal Page**: https://api.unitcostlab.com/recipes/podcast-newsletter-sponsor-fit
- **Dedicated Remote MCP**: `https://api.unitcostlab.com/mcp/recipes/podcast-newsletter-sponsor-fit`
- **Bundle Remote MCP**: `https://api.unitcostlab.com/mcp/recipes`
- **OpenAPI 3.1 Spec**: https://api.unitcostlab.com/openapi/recipes/podcast-newsletter-sponsor-fit.json

## Input Parameters

| Field | Type | Required | Description |
|---|---|---|---|
| `creator_name` | string | yes | Podcast host, newsletter author or long-form YouTube creator name (e.g. "Lenny Rachitsky", "Lex Fridman"). |
| `handle` | string | yes | Primary social handle (without @) for ScrapeCreators profile lookup (e.g. "lennysan", "lexfridman"). |
| `platform` | string | no | Social platform for ScrapeCreators profile check (default "youtube"). |
| `newsletter_or_site_domain` | string | no | Optional newsletter or podcast website root domain (e.g. "lennysnewsletter.com") for SimilarWeb readership volume. |
| `sample_youtube_url` | string | no | Optional long-form YouTube episode URL to measure real ad-read density inside the transcript. |
| `sponsor_category` | string | no | Optional advertiser category (e.g. "B2B SaaS", "fintech") to check historical sponsor overlap. |

## Monid Ingredients

Delivery requires two independent external sources. Missing required evidence without a verified fallback returns HTTP 503 at zero charge. Check source receipts, coverage and decision limits before acting.

| Ingredient ID | Provider Endpoint | Role | Unit USD | Locked Route | Purpose |
|---|---|---|---:|---|---|
| `scrapecreators_social_profiles` | `scrapecreators:/creators/social-profiles` | Required | `$0.0188` | `default` | Cross-platform creator identity resolution across TikTok, Instagram, YouTube, X and Facebook |
| `exa_search` | `exa:/search` | Required | `$0.007` | `default` | Exa neural/auto web search capped at type=auto and numResults<=10 for regulatory and creator discovery |
| `youtube_transcript` | `scrapecreators:/youtube/video-transcript` | Optional | `$0.00188` | `default` | YouTube timed captions and plain-text transcript by video URL for sponsor-read extraction |
| `similarweb_overview` | `anyapi:/similarweb.overview` | Optional | `$0.00081` | `albatross` | Similarweb monthly visits, global rank & traffic footprint (locked route: albatross) |

## Free Official Feeds & Local Engines

- Deterministic transcript sponsor-density & brand-safety classifier

## Example Request

```bash
curl -sS -X POST https://api.unitcostlab.com/v1/recipes/podcast-newsletter-sponsor-fit \
  -H "Authorization: Bearer $UNITCOSTLAB_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  --data-raw '{"creator_name":"Lenny Rachitsky","handle":"lennyspodcast","platform":"youtube","newsletter_or_site_domain":"lennysnewsletter.com","sponsor_category":"B2B SaaS"}'
```

## Example Input

```json
{
  "creator_name": "Lenny Rachitsky",
  "handle": "lennyspodcast",
  "platform": "youtube",
  "newsletter_or_site_domain": "lennysnewsletter.com",
  "sponsor_category": "B2B SaaS"
}
```

## Remote MCP Invocation

```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "method": "tools/call",
  "params": {
    "name": "audit_creator_newsletter_sponsor_fit",
    "arguments": {
      "creator_name": "Lenny Rachitsky",
      "handle": "lennyspodcast",
      "platform": "youtube",
      "newsletter_or_site_domain": "lennysnewsletter.com",
      "sponsor_category": "B2B SaaS"
    }
  }
}
```

## Billing & Fail-Closed Contract

- Valid HTTP 200 results debit **40 credits** (`$0.40` list) or settle via x402 Base Mainnet USDC.
- Upstream Monid spend is hard-capped at **`$0.0800`** per request (<= 25% of list price) with server-locked routes and TTL caching.
- Validation failures (`400`), auth failures (`401`/`402`), duplicate `Idempotency-Key` (`409`), rate limits (`429`), and unconfigured/unavailable upstream feeds (`503`) always charge **`$0.00`**.
