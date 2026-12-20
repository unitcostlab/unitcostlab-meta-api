# UnitCostLab — B2B Vendor Payee, Email Domain, RDAP Age & Sanctions Check (Remote MCP Server)

Screen B2B vendor claims and changed payment instructions before a wire. Compare the company, payee, sender, Reply-To domain and website to verified records. Check for business email compromise (BEC), lookalikes, RDAP age, MX/SPF/DMARC issues and possible DHS UFLPA or OFAC SDN matches. Read payment_review.action and evidence gaps. Set require_live_evidence=true to reject incomplete public checks. Use audit_china_supplier for USCC and BIS screening. Never send account numbers. No payment authorization.

- **MCP Tool Name**: `check_entity_domain_consistency`
- **Remote Streamable HTTP MCP Endpoint**: `https://api.unitcostlab.com/mcp/entity-domain-consistency`
- **REST Endpoint**: `POST https://api.unitcostlab.com/v1/entity-domain-consistency`
- **OpenAPI 3.1 Spec**: `https://api.unitcostlab.com/openapi/entity-domain-consistency.json`
- **OAuth 2.1 Discovery (RFC 9728)**: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/entity-domain-consistency`
- **Category**: Market, Pricing & Content Intel (`Counterparty & Vendor Risk Verification`)
- **Pricing**: $0.08 / call (8 credits) — prepaid API key or pay-per-call Base USDC via x402 (`eip155:8453`).

## Quick Connect (Claude Desktop / Cursor / Cline / Windsurf)

```json
{
  "mcpServers": {
    "unitcostlab-entity-domain-consistency": {
      "url": "https://api.unitcostlab.com/mcp/entity-domain-consistency",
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
curl -X POST https://api.unitcostlab.com/v1/entity-domain-consistency \
  -H "Authorization: Bearer YOUR_UNITCOSTLAB_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"claimed_entity_name":"Shenzhen BrightCore Precision Co., Ltd.","website_domain":"brightcore-precision.com","contact_email":"sales.brightcore@gmail.com","payee_or_beneficiary_name":"Hong Kong Apex Universal Trading Limited","claimed_country":"CN","claimed_founded_year":2009,"include_live_checks":false,"include_website_probe":false}'
```

## Links

- Documentation & Playground: https://api.unitcostlab.com/docs
- Tool Overview: https://api.unitcostlab.com/tools/entity-domain-consistency
- Main Repository: https://github.com/unitcostlab/unitcostlab-meta-api
- Agent Skill (`SKILL.md`): https://github.com/unitcostlab/unitcostlab-meta-api/tree/main/skills/unitcostlab-entity-domain-consistency
