# UnitCostLab — Food listing allergens and recall lot QA (Remote MCP Server)

Use before shipping or listing packaged foods to catch missing allergen declarations (milk, soy, sesame, nuts), generate GTIN/lot queries, and reconcile openFDA food recalls. Supply listing/label text, allergens, or barcode/lot plus optional up to 5 openFDA pages. Returns missing allergen flags and separates matched recalled lots from uncertain warehouse stock. $0.05/call ($0 on errors). Reconciles supplied label/openFDA records; not FDA clearance or lab testing.

- **MCP Tool Name**: `food_allergen_recall_qa`
- **Remote Streamable HTTP MCP Endpoint**: `https://api.unitcostlab.com/mcp/food-allergen-recall-qa`
- **REST Endpoint**: `POST https://api.unitcostlab.com/v1/food-allergen-recall-qa`
- **OpenAPI 3.1 Spec**: `https://api.unitcostlab.com/openapi/food-allergen-recall-qa.json`
- **OAuth 2.1 Discovery (RFC 9728)**: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/food-allergen-recall-qa`
- **Category**: Compliance, HR & Ad QA (`Food catalog quality`)
- **Pricing**: $0.05 / call (5 credits) — prepaid API key or pay-per-call Base USDC via x402 (`eip155:8453`); strictly `$0.00` on `400/401/402/409/413/429/503` errors.

## Quick Connect (Claude Desktop / Cursor / Cline / Windsurf)

```json
{
  "mcpServers": {
    "unitcostlab-food-allergen-recall-qa": {
      "url": "https://api.unitcostlab.com/mcp/food-allergen-recall-qa",
      "headers": {
        "Authorization": "Bearer ama_live_REPLACE_ME"
      }
    }
  }
}
```

Or connect via OAuth 2.1 dynamic client registration (RFC 9728 + RFC 7591 + PKCE S256) directly from Claude Connectors / ChatGPT Apps.

## Input Parameters

- `barcode` — Packaged food GTIN / UPC / EAN barcode string for recall matching.
- `lot` — Warehouse batch or lot code printed on the food package.
- `label_revision` — Packaging label revision identifier used to reconcile formula/allergen updates.
- `allergens` — Declared allergens present on the physical package label (e.g., milk, sesame, soy, peanuts).
- `listing` — Online product listing copy or ingredient text audited against physical package allergens.
- `lookup_only` — Generate a bounded official search offline from the barcode or package, without evaluating a listing or notices.
- `package_label` — Current pack text. Separate lines for UPC, Lot, Revision and Contains. Compare any listing UPC and revision with this package.
- `as_of` — Decision date. Raw openFDA coverage requires last_updated within the preceding seven days.
- `openfda` — Optional openFDA food enforcement recall JSON/pages (up to 5 pages) for deterministic lot reconciliation.
- `openfda_response` — Original food enforcement JSON for this product. Supply instead of openfda.
- `openfda_pages` — Up to 5 original food/enforcement JSON pages, optionally paired with the generated public request_url. No credentials. Keep original page metadata.
- `inventory` — Stock export. One stable stock_id per counted row. Indices refer to original rows.

## Get an API Key

- Instant prepaid keys (Starter $10 / Growth $49 / Scale $199, zero monthly fee): https://api.unitcostlab.com/pricing
- Autonomous pay-per-call with Base USDC via x402 (`402 Payment Required` -> `PAYMENT-SIGNATURE`).

## Sample Request (REST)

```bash
curl -X POST https://api.unitcostlab.com/v1/food-allergen-recall-qa \
  -H "Authorization: Bearer YOUR_UNITCOSTLAB_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"barcode":"3017620422003","lot":"L-12","label_revision":"2026-11","allergens":["en:milk","en:soybeans","en:nuts"],"listing":"Contains hazelnuts and soy","openfda":[{"recall_number":"EXAMPLE-1","barcodes":["3017620422003"],"lots":["L-12"],"status":"Ongoing"}]}'
```

## Links

- Documentation & Playground: https://api.unitcostlab.com/docs
- Tool Overview: https://api.unitcostlab.com/tools/food-allergen-recall-qa
- Standalone Doc Page: https://github.com/unitcostlab/unitcostlab-meta-api/blob/main/docs/tools/food-allergen-recall-qa.md
- Main Repository: https://github.com/unitcostlab/unitcostlab-meta-api
- Agent Skill (`SKILL.md`): https://github.com/unitcostlab/unitcostlab-meta-api/tree/main/skills/unitcostlab-food-allergen-recall-qa
