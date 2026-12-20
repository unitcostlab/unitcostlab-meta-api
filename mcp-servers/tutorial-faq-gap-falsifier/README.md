# UnitCostLab — Challenge tutorial, FAQ and spare part gaps (Remote MCP Server)

Use before paying to write a new tutorial, FAQ, or spare-part guide to test whether existing help-center docs under aliases already cover it (reuse, repair, translate, or commission). Supply request topic, target language, and first_pass/second_pass doc candidates or help-center HTML. Returns reuse/repair/translate/commission verdict and verified coverage gaps to save content spend. $0.05/call ($0 on errors). Web discovery finds leads only; does not auto-publish docs.

- **MCP Tool Name**: `tutorial_faq_gap_falsifier`
- **Remote Streamable HTTP MCP Endpoint**: `https://api.unitcostlab.com/mcp/tutorial-faq-gap-falsifier`
- **REST Endpoint**: `POST https://api.unitcostlab.com/v1/tutorial-faq-gap-falsifier`
- **OpenAPI 3.1 Spec**: `https://api.unitcostlab.com/openapi/tutorial-faq-gap-falsifier.json`
- **OAuth 2.1 Discovery (RFC 9728)**: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/tutorial-faq-gap-falsifier`
- **Category**: Market, Pricing & Content Intel (`Content and catalog research`)
- **Pricing**: $0.05 / call (5 credits) — prepaid API key or pay-per-call Base USDC via x402 (`eip155:8453`); strictly `$0.00` on `400/401/402/409/413/429/503` errors.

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

## Input Parameters

- `request` *(required)* — User question, support ticket topic, or suspected missing tutorial/FAQ subject.
- `aliases` — Alternate names, synonyms, SKUs, or regional spellings to check during matching.
- `language` *(required)* — Target BCP-47 language code for the requested guide (e.g., en, fr, de, ja).
- `version` — Optional software or firmware version scope for the procedure.
- `model` — Optional hardware product model or spare-part number.
- `author_ids` — Optional list of internal/verified author IDs used to filter authoritative documentation.
- `first_pass` — Initial search results or existing help-center articles found under the primary query.
- `second_pass` — Alias/synonym second-pass search results used to falsify an apparent documentation gap.
- `helpdesk` — Alternative to pre-reviewed results. Uses the supplied private corpus only, with exports up to seven days old.
- `web_check` — Only for unresolved requests. Send public request, first alias, model, version and locale to the configured TinyFish search. Never include private data.

## Get an API Key

- Instant prepaid keys (Starter $10 / Growth $49 / Scale $199, zero monthly fee): https://api.unitcostlab.com/pricing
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
- Standalone Doc Page: https://github.com/unitcostlab/unitcostlab-meta-api/blob/main/docs/tools/tutorial-faq-gap-falsifier.md
- Main Repository: https://github.com/unitcostlab/unitcostlab-meta-api
- Agent Skill (`SKILL.md`): https://github.com/unitcostlab/unitcostlab-meta-api/tree/main/skills/unitcostlab-tutorial-faq-gap-falsifier
