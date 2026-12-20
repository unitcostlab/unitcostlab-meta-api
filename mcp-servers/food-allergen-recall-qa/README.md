# UnitCostLab — Food listing allergens and recall lot QA (Remote MCP Server)

Compare package declarations, listing claims and recall reasons. Check GTIN and lot scope from supplied openFDA records, separate affected stock from rows needing verification.

- **MCP Tool Name**: `food_allergen_recall_qa`
- **Remote Streamable HTTP MCP Endpoint**: `https://api.unitcostlab.com/mcp/food-allergen-recall-qa`
- **REST Endpoint**: `POST https://api.unitcostlab.com/v1/food-allergen-recall-qa`
- **OpenAPI 3.1 Spec**: `https://api.unitcostlab.com/openapi/food-allergen-recall-qa.json`
- **OAuth 2.1 Discovery (RFC 9728)**: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/food-allergen-recall-qa`
- **Category**: Compliance, HR & Ad QA (`Food catalog quality`)
- **Pricing**: $0.05 / call (5 credits) — prepaid API key or pay-per-call Base USDC via x402 (`eip155:8453`).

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

## Get an API Key

- Instant prepaid keys (Starter $9 / Growth $29 / Scale $99, zero monthly fee): https://api.unitcostlab.com/docs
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
- Main Repository: https://github.com/unitcostlab/unitcostlab-meta-api
- Agent Skill (`SKILL.md`): https://github.com/unitcostlab/unitcostlab-meta-api/tree/main/skills/unitcostlab-food-allergen-recall-qa
