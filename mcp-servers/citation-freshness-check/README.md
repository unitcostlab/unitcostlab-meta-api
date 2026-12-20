# UnitCostLab — RAG & Web Citation Link-Rot, Quote & Number Drift Verifier (Remote MCP Server)

Prioritize repairs for 1–10 RAG, report or documentation citations. Check public URLs or snapshots for broken destinations, blocked access, changed titles, quotes, exact figures and deprecation notices. Use expected_figures to bind amounts or rates to a nearby label. Optional include_doi_checks compares Crossref and Europe PMC signals for the exact DOI. Returns decision.priority_order and a per-item action. Matching a page does not establish that a claim is true. Set include_live_fetch=false for offline checks.

- **MCP Tool Name**: `check_citation_freshness`
- **Remote Streamable HTTP MCP Endpoint**: `https://api.unitcostlab.com/mcp/citation-freshness-check`
- **REST Endpoint**: `POST https://api.unitcostlab.com/v1/citation-freshness-check`
- **OpenAPI 3.1 Spec**: `https://api.unitcostlab.com/openapi/citation-freshness-check.json`
- **OAuth 2.1 Discovery (RFC 9728)**: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/citation-freshness-check`
- **Category**: DevSecOps, Mobile & RAG (`RAG Knowledge Ops & Fact Verification`)
- **Pricing**: $0.05 / call (5 credits) — prepaid API key or pay-per-call Base USDC via x402 (`eip155:8453`).

## Quick Connect (Claude Desktop / Cursor / Cline / Windsurf)

```json
{
  "mcpServers": {
    "unitcostlab-citation-freshness-check": {
      "url": "https://api.unitcostlab.com/mcp/citation-freshness-check",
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
curl -X POST https://api.unitcostlab.com/v1/citation-freshness-check \
  -H "Authorization: Bearer YOUR_UNITCOSTLAB_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"include_live_fetch":false,"citations":[{"id":"cit-cpsc-rule","url":"https://docs.example.org/cpsc-efiling-2026","claimed_title":"CPSC eFiling 2026 Timeline","expected_quote":"mandatory eFiling starts July 8, 2026","expected_numbers":["2026","July 8"],"current_http_status":200,"current_html":"<html><head><title>CPSC eFiling 2026 Timeline</title><link rel=\"canonical\" href=\"https://docs.example.org/cpsc-efiling-2026\"></head><body><p>Under the final rule, mandatory eFiling starts July 8, 2026 for standard imports.</p></body></html>"},{"id":"cit-vendor-price","url":"https://vendor.example.com/pricing","claimed_title":"Starter Plan Pricing","expected_quote":"Starter plan is $29 per month","expected_numbers":["$29"],"expected_figures":[{"context":"Starter plan","value":"$29"}],"current_http_status":200,"current_html":"<html><head><title>Updated 2026 Enterprise Plans</title></head><body><p>Notice: Legacy Starter tier deprecated. Starter plan is now $49 per seat.</p></body></html>"},{"id":"cit-old-spec","url":"https://spec.example.net/v1-archive","claimed_title":"v1 Specification","current_http_status":404}]}'
```

## Links

- Documentation & Playground: https://api.unitcostlab.com/docs
- Tool Overview: https://api.unitcostlab.com/tools/citation-freshness-check
- Main Repository: https://github.com/unitcostlab/unitcostlab-meta-api
- Agent Skill (`SKILL.md`): https://github.com/unitcostlab/unitcostlab-meta-api/tree/main/skills/unitcostlab-citation-freshness-check
