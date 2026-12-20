# UnitCostLab — US Product Compliance, CPSC eFiling & Listing Copy Linter (Remote MCP Server)

Screen US consumer product imports and Amazon/DTC listing copy for CPSC, EPA FIFRA, FDA, FTC, UL/FCC, and California Prop 65 compliance gaps before shipping or publishing. Use when checking CPC/GCC triggers, CPSC eFiling/ACE PGA readiness (July 8, 2026 standard; Jan 8, 2027 FTZ), material-change retesting, live CPSC recalls by GTIN/brand/model/lot, or risky listing claims ("FDA approved", "kills germs", "Made in USA"). Returns prioritized release actions and evidence gaps. To authenticate a supplier UL/FCC/FDA 510(k)/CPSC lab certificate document, use verify_product_cert_and_lab. Screening only; not legal clearance.

- **MCP Tool Name**: `check_us_product_compliance`
- **Remote Streamable HTTP MCP Endpoint**: `https://api.unitcostlab.com/mcp/us-compliance-guard`
- **REST Endpoint**: `POST https://api.unitcostlab.com/v1/us-compliance-guard`
- **OpenAPI 3.1 Spec**: `https://api.unitcostlab.com/openapi/us-compliance-guard.json`
- **OAuth 2.1 Discovery (RFC 9728)**: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/us-compliance-guard`
- **Category**: Compliance, HR & Ad QA (`Product Safety & Marketplace Compliance`)
- **Pricing**: $0.12 / call (12 credits) — prepaid API key or pay-per-call Base USDC via x402 (`eip155:8453`).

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

## Get an API Key

- Instant prepaid keys (Starter $9 / Growth $29 / Scale $99, zero monthly fee): https://api.unitcostlab.com/docs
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
- Main Repository: https://github.com/unitcostlab/unitcostlab-meta-api
- Agent Skill (`SKILL.md`): https://github.com/unitcostlab/unitcostlab-meta-api/tree/main/skills/unitcostlab-us-compliance-guard
