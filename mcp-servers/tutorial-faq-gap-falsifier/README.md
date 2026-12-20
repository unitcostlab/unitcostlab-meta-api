# UnitCostLab — Challenge tutorial, FAQ and spare part gaps (Remote MCP Server)

Choose whether to reuse, repair, translate or commission a guide. Compare tickets and help center HTML to an independent procedure, or review FAQ and part candidates. Web discovery only finds leads.

- **MCP Tool Name**: `tutorial_faq_gap_falsifier`
- **Remote Streamable HTTP MCP Endpoint**: `https://api.unitcostlab.com/mcp/tutorial-faq-gap-falsifier`
- **REST Endpoint**: `POST https://api.unitcostlab.com/v1/tutorial-faq-gap-falsifier`
- **OpenAPI 3.1 Spec**: `https://api.unitcostlab.com/openapi/tutorial-faq-gap-falsifier.json`
- **OAuth 2.1 Discovery (RFC 9728)**: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/tutorial-faq-gap-falsifier`
- **Category**: Market, Pricing & Content Intel (`Content and catalog research`)
- **Pricing**: $0.05 / call (5 credits) — prepaid API key or pay-per-call Base USDC via x402 (`eip155:8453`).

## Quick Connect (Claude Desktop / Cursor / Cline / Windsurf)

```json
{
  "mcpServers": {
    "unitcostlab-tutorial-faq-gap-falsifier": {
      "url": "https://api.unitcostlab.com/mcp/tutorial-faq-gap-falsifier",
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
curl -X POST https://api.unitcostlab.com/v1/tutorial-faq-gap-falsifier \
  -H "Authorization: Bearer YOUR_UNITCOSTLAB_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"request":"install offline","aliases":["air gap setup"],"language":"en","version":"v3","author_ids":["a","b","a"],"first_pass":[],"second_pass":[{"id":"t1","title":"Air gap setup","language":"en","version":"v3","covers_request":true}]}'
```

## Links

- Documentation & Playground: https://api.unitcostlab.com/docs
- Tool Overview: https://api.unitcostlab.com/tools/tutorial-faq-gap-falsifier
- Main Repository: https://github.com/unitcostlab/unitcostlab-meta-api
- Agent Skill (`SKILL.md`): https://github.com/unitcostlab/unitcostlab-meta-api/tree/main/skills/unitcostlab-tutorial-faq-gap-falsifier
