# UnitCostLab — Academic DOI Retraction & Study Lineage Audit (Remote MCP Server)

Prioritize retraction, update and duplicate-study checks. Keep each DOI and trial endpoint separate. Use snapshots or check up to ten distinct DOIs in one live batch. Read decision.action and citation_index first.

- **MCP Tool Name**: `academic_citation_integrity`
- **Remote Streamable HTTP MCP Endpoint**: `https://api.unitcostlab.com/mcp/academic-citation-integrity`
- **REST Endpoint**: `POST https://api.unitcostlab.com/v1/academic-citation-integrity`
- **OpenAPI 3.1 Spec**: `https://api.unitcostlab.com/openapi/academic-citation-integrity.json`
- **OAuth 2.1 Discovery (RFC 9728)**: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/academic-citation-integrity`
- **Category**: DevSecOps, Mobile & RAG (`Research integrity`)
- **Pricing**: $0.05 / call (5 credits) — prepaid API key or pay-per-call Base USDC via x402 (`eip155:8453`).

## Quick Connect (Claude Desktop / Cursor / Cline / Windsurf)

```json
{
  "mcpServers": {
    "unitcostlab-academic-citation-integrity": {
      "url": "https://api.unitcostlab.com/mcp/academic-citation-integrity",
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
curl -X POST https://api.unitcostlab.com/v1/academic-citation-integrity \
  -H "Authorization: Bearer YOUR_UNITCOSTLAB_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"works":[{"doi":"10.1234/preprint","version_of":"10.1234/article"},{"doi":"10.1234/article","trial_id":"NCT00000001","endpoint":"primary"},{"doi":"10.1234/followup","trial_id":"NCT00000001","endpoint":"follow-up"}],"registry_records":[{"doi":"10.1234/article","source":"crossref","signal":"NO_FLAG"}]}'
```

## Links

- Documentation & Playground: https://api.unitcostlab.com/docs
- Tool Overview: https://api.unitcostlab.com/tools/academic-citation-integrity
- Main Repository: https://github.com/unitcostlab/unitcostlab-meta-api
- Agent Skill (`SKILL.md`): https://github.com/unitcostlab/unitcostlab-meta-api/tree/main/skills/unitcostlab-academic-citation-integrity
