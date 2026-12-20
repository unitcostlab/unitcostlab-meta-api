# UnitCostLab — LEI, EU VAT & Corporate Lineage Screening (Remote MCP Server)

Use before paying an EU/UK corporate invoice (or redacted UBL XML) to verify GLEIF LEI, direct parent lineage, EU VIES VAT ID, UK Companies House status, RDAP, and sanctions. Send payee_name, LEI or EU VAT ID and live=true for lookup. UK records need a snapshot. Returns payment_review holds, entity-graph conflicts, and missing KYB evidence. $0.08/call ($0 on errors). Stale sanctions stop checks; never authorizes payment.

Screen EU/UK payees & UBL invoices via GLEIF LEI, VIES VAT, UK filings & sanctions ($0.08/call).

- **MCP Tool Name**: `eu_global_entity_kyb_graph`
- **Remote Streamable HTTP MCP Endpoint**: `https://api.unitcostlab.com/mcp/eu-global-entity-kyb-graph`
- **REST Endpoint**: `POST https://api.unitcostlab.com/v1/eu-global-entity-kyb-graph`
- **OpenAPI 3.1 Spec**: `https://api.unitcostlab.com/openapi/eu-global-entity-kyb-graph.json`
- **OAuth 2.1 Discovery (RFC 9728)**: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/eu-global-entity-kyb-graph`
- **Category**: Compliance, Identity & Public Alerts (`Business identity and compliance`)
- **Pricing**: $0.08 / call (8 credits) — prepaid API key or pay-per-call Base USDC via x402 (`eip155:8453`); strictly `$0.00` on `400/401/402/409/413/429/503` errors.

## Quick Connect (Claude Desktop / Cursor / Cline / Windsurf)

```json
{
  "mcpServers": {
    "unitcostlab-eu-global-entity-kyb-graph": {
      "url": "https://api.unitcostlab.com/mcp/eu-global-entity-kyb-graph",
      "headers": {
        "Authorization": "Bearer ama_live_REPLACE_ME"
      }
    }
  }
}
```

Or connect via OAuth 2.1 dynamic client registration (RFC 9728 + RFC 7591 + PKCE S256) directly from Claude Connectors / ChatGPT Apps.

## Input Parameters

- `invoice_xml` — Redacted UBL 2 Invoice header for identity only. Remove accounts, people, contacts and attachments. Use LEI schemeID 0199. Non-380 documents or nonpositive PayableAmount are held.
- `registry_packet` — JSON text {observed_on: YYYY-MM-DD, gleif?, direct_parent?, vies?}. Use raw LEI, /direct-parent and VIES bodies. Bind the parent via GLEIF direct-parent data.id.
- `payee_name` — Legal name of the corporate payee or invoice issuer.
- `lei` — 20-character ISO 17442 Legal Entity Identifier (GLEIF LEI) for entity and parent lookup.
- `vat_id` — EU VAT registration number with country prefix (e.g., DE123456789) for VIES validation.
- `uk_company_number` — 8-character UK Companies House registration number.
- `expected_parent_lei` — Independent direct-parent LEI from the supplier file. Requires the claimed subsidiary LEI.
- `website_domain` — Official corporate domain name for RDAP age and identity consistency check.
- `contact_email` — Billing or contact email address associated with the invoice.
- `gleif_records` — Optional offline GLEIF LEI/parent relationship records for deterministic evaluation.
- `vies_record` — Optional offline EU VIES VAT validation response snapshot.
- `companies_house_record` — Optional offline UK Companies House company profile snapshot.
- `rdap_record` — Optional offline RDAP domain registration snapshot.
- `live` — Query supplied LEI and/or EU VAT number and optionally RDAP. No live UK registry lookup.
- `companies_house_profile` — Companies House company profile response with the UTC observation day.

## Get an API Key

- Instant prepaid keys (Starter $10 / Growth $49 / Scale $199, zero monthly fee): https://api.unitcostlab.com/pricing
- Autonomous pay-per-call with Base USDC via x402 (`402 Payment Required` -> `PAYMENT-SIGNATURE`).

## Sample Request (REST)

```bash
curl -X POST https://api.unitcostlab.com/v1/eu-global-entity-kyb-graph \
  -H "Authorization: Bearer YOUR_UNITCOSTLAB_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"payee_name":"Harbor Paper GmbH","lei":"5493001KJTIIGC8Y1R12","gleif_records":[{"lei":"5493001KJTIIGC8Y1R12","legal_name":"Harbor Paper GmbH","status":"ACTIVE","registration_status":"ISSUED","former_names":["Harbor Stationery GmbH"],"parent":{"lei":"549300PARENT00000001","legal_name":"Harbor Office Group AG"}}]}'
```

## Links

- Documentation & Playground: https://api.unitcostlab.com/docs
- Tool Overview: https://api.unitcostlab.com/tools/eu-global-entity-kyb-graph
- Standalone Doc Page: https://github.com/unitcostlab/unitcostlab-meta-api/blob/main/docs/tools/eu-global-entity-kyb-graph.md
- Main Repository: https://github.com/unitcostlab/unitcostlab-meta-api
- Agent Skill (`SKILL.md`): https://github.com/unitcostlab/unitcostlab-meta-api/tree/main/skills/unitcostlab-eu-global-entity-kyb-graph
