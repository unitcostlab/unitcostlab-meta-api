# UnitCostLab — RAG & Web Citation Link-Rot, Quote & Number Drift Verifier (Remote MCP Server)

Use before you cite a web page in documentation or a RAG answer. Check that the page still opens and mentions the cited text or figures. Supply 1–10 URL or snapshot citations with optional quotes or figures. Returns broken links, paywalls, redirects and quote changes in repair order. $0.05/call ($0 on errors). Checks text presence. Cannot determine factual accuracy.

Audit 1–10 web/RAG citations for 404 link rot, paywalls, quote changes & figure drift ($0.05/call).

- **MCP Tool Name**: `check_citation_freshness`
- **Remote Streamable HTTP MCP Endpoint**: `https://api.unitcostlab.com/mcp/citation-freshness-check`
- **REST Endpoint**: `POST https://api.unitcostlab.com/v1/citation-freshness-check`
- **OpenAPI 3.1 Spec**: `https://api.unitcostlab.com/openapi/citation-freshness-check.json`
- **OAuth 2.1 Discovery (RFC 9728)**: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/citation-freshness-check`
- **Category**: Software, Mobile & Research (`RAG Knowledge Ops & Fact Verification`)
- **Pricing**: $0.05 / call (5 credits) — prepaid API key or pay-per-call Base USDC via x402 (`eip155:8453`); strictly `$0.00` on `400/401/402/409/413/429/503` errors.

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

## Input Parameters

- `print_order` — Auto-release print order. Exact UTF-8 Markdown SHA-256, inclusive proof completion at lock, exclusive cancellation deadline. Flat setup plus units, one currency. No action is sent.
- `draft_markdown` — Excerpt with one literal [quoted claim](https://source#section) per supplied URL. Only URLs listed in citations are checked.
- `as_of` — Fixed editorial cutoff for replay. Omit for server time after live checks. Undated, future and expired snapshots are held.
- `max_age_hours` — Maximum page age at cutoff. Defaults to 24 hours.
- `include_doi_checks` — Opt in to two public registry queries per batch. Only DOIs are sent to Crossref and Europe PMC. Requires include_live_fetch=true.
- `include_live_fetch` — Fetch live public URLs (SSRF-guarded, bounded parallel) for items lacking offline current_html/current_text/current_http_status.
- `citations` *(required)* — Array of 1–10 citation objects (url or offline snapshot, optional expected_quote, expected_figures, or doi).

## Get an API Key

- Instant prepaid keys (Starter $10 / Growth $49 / Scale $199, zero monthly fee): https://api.unitcostlab.com/pricing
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
- Standalone Doc Page: https://github.com/unitcostlab/unitcostlab-meta-api/blob/main/docs/tools/citation-freshness-check.md
- Main Repository: https://github.com/unitcostlab/unitcostlab-meta-api
- Agent Skill (`SKILL.md`): https://github.com/unitcostlab/unitcostlab-meta-api/tree/main/skills/unitcostlab-citation-freshness-check
