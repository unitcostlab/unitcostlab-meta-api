# UnitCostLab — US Product Compliance, CPSC eFiling & Listing Copy Linter (Remote MCP Server)

Use before launching US consumer goods on Amazon, Shopify, or TikTok Shop to screen CPSC eFiling 2026, CPC/GCC, EPA/FDA/FTC/Prop 65 claims, and recalls. Supply product_description (plus optional brand, model, UPC, or listing copy). Returns release actions, certificate triggers, risky claims and optional CPSC recall matches. $0.12/call ($0 on errors). Screening only; not legal clearance or certificate authentication.

Screen 2026 CPSC eFiling, CPC/GCC, SaferProducts recalls & EPA/FDA/FTC/Prop 65 copy ($0.12/call).

- **MCP Tool Name**: `check_us_product_compliance`
- **Remote Streamable HTTP MCP Endpoint**: `https://api.unitcostlab.com/mcp/us-compliance-guard`
- **REST Endpoint**: `POST https://api.unitcostlab.com/v1/us-compliance-guard`
- **OpenAPI 3.1 Spec**: `https://api.unitcostlab.com/openapi/us-compliance-guard.json`
- **OAuth 2.1 Discovery (RFC 9728)**: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/us-compliance-guard`
- **Category**: Compliance, Identity & Public Alerts (`Product Safety & Marketplace Compliance`)
- **Pricing**: $0.12 / call (12 credits) — prepaid API key or pay-per-call Base USDC via x402 (`eip155:8453`); strictly `$0.00` on `400/401/402/409/413/429/503` errors.

## Quick Connect (Claude Desktop / Cursor / Cline / Windsurf)

```json
{
  "mcpServers": {
    "unitcostlab-us-compliance-guard": {
      "url": "https://api.unitcostlab.com/mcp/us-compliance-guard",
      "headers": {
        "Authorization": "Bearer ama_live_REPLACE_ME"
      }
    }
  }
}
```

Or connect via OAuth 2.1 dynamic client registration (RFC 9728 + RFC 7591 + PKCE S256) directly from Claude Connectors / ChatGPT Apps.

## Input Parameters

- `change_documents` — Compare a children’s product factory change from redacted fields, CSV/TSV or one table. Dates YYYY-MM-DD, clauses separated by semicolons. Include Product ID and Certifier ID on the new CPC for reference filing. Directory scope is dated, not historical approval. No personal data.
- `recall_watch` — Compare seller listings to the caller-provided recall brand, model and lot_code on this request. Does not verify the notice.
- `product_description` *(required)* — Product title, description, or US listing copy to screen for safety rules and restricted claims.
- `hts_code` — Optional 6/8/10-digit USITC HTSUS code.
- `upc` — 8-14 digit GTIN/UPC string preserving leading zeros.
- `brand` — Brand name used for CPSC SaferProducts recall matching.
- `model` — Product model or SKU identifier for targeted recall matching.
- `lot_code` — Product lot or batch. Compared locally only. Never supply customer or contact data.
- `material_change` — Change after certification that may affect compliance. component_only requires evidence that the effect is isolated.
- `change_evidence` — Names of evidence held for the current revision. No files or personal details.
- `target_audience` — Intended buyer segment: general, children_under_12 (triggers CPSC CPC), or adult_collectible_14plus.
- `material_flags` — Material/composition flags triggering extra duties, safety testing, or compliance rules (e.g., lithium_battery, textile, wood).
- `sales_channel` — Target US channel: amazon_us, shopify_us, tiktok_shop_us, or general_import.
- `include_cpsc_recalls` — Set true to query live CPSC SaferProducts recalls alongside deterministic rule screening.
- `entry_date` — US consumption entry or withdrawal date. Defaults to current UTC date.
- `entry_route` — US customs entry pathway controlling CPSC eFiling effective dates: standard, ftz_withdrawal, international_mail, or domestic.
- `pga_mode` — CPSC ACE PGA message set mode: full or reference.
- `pga_fields` — Field names already prepared. Do not submit actual contact information.
- `listing_title` — Optional Amazon/TikTok/Shopify listing title to lint for EPA FIFRA, FDA disease/approved, UL/FCC/Made-in-USA claim violations.
- `bullet_points` — Optional listing bullet points to scan for prohibited claims & adult-collectible toy-keyword leaks.
- `a_plus_text` — Optional A+ / PDP description text for deterministic copy-compliance linting.
- `bom_materials` — Optional BOM materials (e.g. PVC, brass, polyurethane foam) for California Prop 65 2025-2028 named-chemical short-form warning checks.
- `origin_country` — 2-letter ISO manufacturing origin (triggers FTC Made in USA conflict if non-US origin claims Made in USA).
- `target_states` — Target US destination states (defaults to ["CA"] for Prop 65 enforcement coverage).

## Get an API Key

- Instant prepaid keys (Starter $10 / Growth $49 / Scale $199, zero monthly fee): https://api.unitcostlab.com/pricing
- Autonomous pay-per-call with Base USDC via x402 (`402 Payment Required` -> `PAYMENT-SIGNATURE`).

## Sample Request (REST)

```bash
curl -X POST https://api.unitcostlab.com/v1/us-compliance-guard \
  -H "Authorization: Bearer YOUR_UNITCOSTLAB_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"product_description":"14+ collectible trading card booster box with acrylic deck holder and magnetic clasp","hts_code":"9504.40.0000","upc":"019621412345","target_audience":"adult_collectible_14plus","material_flags":["magnets"],"sales_channel":"amazon_us","include_cpsc_recalls":true}'
```

## Links

- Documentation & Playground: https://api.unitcostlab.com/docs
- Tool Overview: https://api.unitcostlab.com/tools/us-compliance-guard
- Standalone Doc Page: https://github.com/unitcostlab/unitcostlab-meta-api/blob/main/docs/tools/us-compliance-guard.md
- Main Repository: https://github.com/unitcostlab/unitcostlab-meta-api
- Agent Skill (`SKILL.md`): https://github.com/unitcostlab/unitcostlab-meta-api/tree/main/skills/unitcostlab-us-compliance-guard
