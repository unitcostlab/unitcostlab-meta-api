# UnitCostLab — Market, Pricing & Content Intel

Shopify catalog diffs, SaaS pricing hikes, B2B vendor RDAP checks, store hours, SERP clustering & topic echo.

## Included Deterministic Tools (12)

| MCP Tool | REST Endpoint | Apify PPE Cost (`unitcost-credit`) | Typical Latency |
| --- | --- | --- | --- |
| `check_entity_domain_consistency` | `POST /v1/entity-domain-consistency` | 8 credits (`$0.08`) | <50ms local / <4s live RDAP+DNS |
| `diff_shopify_catalog` | `POST /v1/shopify-catalog-diff` | 5 credits (`$0.05`) | <25ms snapshot / <3s live /products.json |
| `diff_saas_pricing` | `POST /v1/saas-pricing-diff` | 5 credits (`$0.05`) | <25ms snapshot / <4s live pricing URL |
| `check_local_hours_holiday` | `POST /v1/local-hours-holiday-check` | 3 credits (`$0.03`) | <15ms offline / <3s live venue or official holiday calendar |
| `analyze_serp_intent_overlap` | `POST /v1/serp-intent-overlap` | 4 credits (`$0.04`) | <15ms offline / optional web comparison subject to provider latency |
| `analyze_cross_platform_topics` | `POST /v1/cross-platform-topic-echo` | 4 credits (`$0.04`) | <20ms offline / optional social samples subject to provider latency |
| `return_vs_rewrite_triage` | `POST /v1/return-vs-rewrite-triage` | 6 credits (`$0.06`) | <2s snapshot |
| `local_review_inflection` | `POST /v1/local-review-inflection` | 4 credits (`$0.04`) | <2s snapshot |
| `tutorial_faq_gap_falsifier` | `POST /v1/tutorial-faq-gap-falsifier` | 5 credits (`$0.05`) | <2s snapshot |
| `brand_channel_price_gap` | `POST /v1/brand-channel-price-gap` | 5 credits (`$0.05`) | <2s snapshot |
| `place_dedupe_increment` | `POST /v1/place-dedupe-increment` | 4 credits (`$0.04`) | <2s snapshot |
| `music_catalog_split_audit` | `POST /v1/music-catalog-split-audit` | 5 credits (`$0.05`) | <2s snapshot |

## Usage Modes on Apify

1. **Standby Mode (Remote MCP & REST)**: Connect any MCP client to `/mcp` or send JSON `POST` requests to the routes above.
2. **Standard Run / Apify Public Tasks**: Pass `{ "tool": "<mcp_tool>", "payload": { ... } }` in Actor Input to receive a structured Dataset item.

## Billing Guarantee

- Billed strictly via Apify Pay-Per-Event (`unitcost-credit` at `$0.01` per credit) **only after a successful result**.
- Validation errors (`HTTP 400`) and external upstream outages (`HTTP 503`) are **never charged**.
