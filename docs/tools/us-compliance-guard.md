# #3 Compliance Guard

[Catalog](../tools/) · [Home](../../README.md)

Use before launching US consumer goods on Amazon, Shopify, or TikTok Shop to screen CPSC eFiling 2026, CPC/GCC, EPA/FDA/FTC/Prop 65 claims, and recalls. Supply product_description (plus optional brand, model, UPC, or listing copy). Returns release actions, certificate triggers, risky claims and optional CPSC recall matches. $0.12/call ($0 on errors). Screening only; not legal clearance or certificate authentication.

Check the date and coverage of each source in the response. Some checks require caller-supplied evidence.

- REST · `POST https://api.unitcostlab.com/v1/us-compliance-guard`
- [Single-tool MCP](https://api.unitcostlab.com/mcp/us-compliance-guard) · `check_us_product_compliance`
- [OpenAPI](https://api.unitcostlab.com/openapi/us-compliance-guard.json) · [MCP setup](../../mcp-servers/us-compliance-guard/README.md) · [Agent skill](../../skills/unitcostlab-us-compliance-guard/SKILL.md)
- [Apify publisher](https://apify.com/unitcostlab) (check individual listings)

## Input parameters

See the [request schema](https://api.unitcostlab.com/openapi/us-compliance-guard.json) for nested fields and conditional requirements. Fields marked “conditional or optional” can depend on other inputs.

| Field | Type | Required | Constraints | Description |
| --- | --- | --- | --- | --- |
| `change_documents` | object | conditional or optional | — | Compare a children’s product factory change from redacted fields, CSV/TSV or one table. Dates YYYY-MM-DD, clauses separated by semicolons. Include Product ID and Certifier ID on the new CPC for reference filing. Directory scope is dated, not historical approval. No personal data. |
| `recall_watch` | object | conditional or optional | — | Compare seller listings to the caller-provided recall brand, model and lot_code on this request. Does not verify the notice. |
| `product_description` | string | yes | minLength 5, maxLength 400 | Product title, description, or US listing copy to screen for safety rules and restricted claims. |
| `hts_code` | string | conditional or optional | — | Optional 6/8/10-digit USITC HTSUS code. |
| `upc` | string | conditional or optional | — | 8-14 digit GTIN/UPC string preserving leading zeros. |
| `brand` | string | conditional or optional | minLength 1, maxLength 80 | Brand name used for CPSC SaferProducts recall matching. |
| `model` | string | conditional or optional | minLength 1, maxLength 80 | Product model or SKU identifier for targeted recall matching. |
| `lot_code` | string | conditional or optional | minLength 2, maxLength 60 | Product lot or batch. Compared locally only. Never supply customer or contact data. |
| `material_change` | string | conditional or optional | enum ["component_only", "component_scope_unknown", "product_design", "production_process", "manufacturer"] | Change after certification that may affect compliance. component_only requires evidence that the effect is isolated. |
| `change_evidence` | array | conditional or optional | maxItems 5, default [] | Names of evidence held for the current revision. No files or personal details. |
| `target_audience` | string | conditional or optional | default "general", enum ["general", "children_under_12", "adult_collectible_14plus"] | Intended buyer segment: general, children_under_12 (triggers CPSC CPC), or adult_collectible_14plus. |
| `material_flags` | array | conditional or optional | maxItems 9, default [] | Material/composition flags triggering extra duties, safety testing, or compliance rules (e.g., lithium_battery, textile, wood). |
| `sales_channel` | string | conditional or optional | default "amazon_us", enum ["amazon_us", "shopify_us", "tiktok_shop_us", "general_import"] | Target US channel: amazon_us, shopify_us, tiktok_shop_us, or general_import. |
| `include_cpsc_recalls` | boolean | conditional or optional | default true | Set true to query live CPSC SaferProducts recalls alongside deterministic rule screening. |
| `entry_date` | string | conditional or optional | format "date" | US consumption entry or withdrawal date. Defaults to current UTC date. |
| `entry_route` | string | conditional or optional | enum ["standard", "ftz_withdrawal", "international_mail", "domestic"] | US customs entry pathway controlling CPSC eFiling effective dates: standard, ftz_withdrawal, international_mail, or domestic. |
| `pga_mode` | string | conditional or optional | default "full", enum ["full", "reference"] | CPSC ACE PGA message set mode: full or reference. |
| `pga_fields` | array | conditional or optional | maxItems 7, default [] | Field names already prepared. Do not submit actual contact information. |
| `listing_title` | string | conditional or optional | minLength 1, maxLength 300 | Optional Amazon/TikTok/Shopify listing title to lint for EPA FIFRA, FDA disease/approved, UL/FCC/Made-in-USA claim violations. |
| `bullet_points` | array | conditional or optional | maxItems 10 | Optional listing bullet points to scan for prohibited claims & adult-collectible toy-keyword leaks. |
| `a_plus_text` | string | conditional or optional | minLength 1, maxLength 3000 | Optional A+ / PDP description text for deterministic copy-compliance linting. |
| `bom_materials` | array | conditional or optional | maxItems 15 | Optional BOM materials (e.g. PVC, brass, polyurethane foam) for California Prop 65 2025-2028 named-chemical short-form warning checks. |
| `origin_country` | string | conditional or optional | default "CN" | 2-letter ISO manufacturing origin (triggers FTC Made in USA conflict if non-US origin claims Made in USA). |
| `target_states` | array | conditional or optional | maxItems 10, default ["CA"] | Target US destination states (defaults to ["CA"] for Prop 65 enforcement coverage). |

## Example request body

```json
{
  "product_description": "14+ collectible trading card booster box with acrylic deck holder and magnetic clasp",
  "hts_code": "9504.40.0000",
  "upc": "019621412345",
  "target_audience": "adult_collectible_14plus",
  "material_flags": [
    "magnets"
  ],
  "sales_channel": "amazon_us",
  "include_cpsc_recalls": true
}
```
