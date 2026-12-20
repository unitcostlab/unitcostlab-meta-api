# UnitCostLab — UL, FCC, FDA 510(k)/UDI & CPSC Lab Certificate Verifier (Remote MCP Server)

Verify supplier safety certificates and test lab credentials before purchasing electronics, medical devices, batteries, or children’s products. Use when auditing UL component-vs-end-product scope (e.g., UL 1642 cell vs. UL 2056 power bank), FCC grants/SDoC and FCC Covered List labs, live openFDA registration/510(k)/De Novo/PMA/UDI/recalls, CPSC accredited lab clauses, or holder-vs-manufacturer mismatches. Returns risk level, scope conflicts, and official verification checklists. For pre-publish product/listing rules and CPSC eFiling dates, use check_us_product_compliance. UL/FCC/BK require manual portal confirmation; records alone do not authenticate PDFs.

- **MCP Tool Name**: `verify_product_cert_and_lab`
- **Remote Streamable HTTP MCP Endpoint**: `https://api.unitcostlab.com/mcp/cert-lab-verify`
- **REST Endpoint**: `POST https://api.unitcostlab.com/v1/cert-lab-verify`
- **OpenAPI 3.1 Spec**: `https://api.unitcostlab.com/openapi/cert-lab-verify.json`
- **OAuth 2.1 Discovery (RFC 9728)**: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/cert-lab-verify`
- **Category**: Trade, Tariffs & Sourcing (`Quality Assurance & Lab Forensics`)
- **Pricing**: $0.24 / call (24 credits) — prepaid API key or pay-per-call Base USDC via x402 (`eip155:8453`).

## Quick Connect (Claude Desktop / Cursor / Cline / Windsurf)

```json
{
  "mcpServers": {
    "unitcostlab-cert-lab-verify": {
      "url": "https://api.unitcostlab.com/mcp/cert-lab-verify",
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
curl -X POST https://api.unitcostlab.com/v1/cert-lab-verify \
  -H "Authorization: Bearer YOUR_UNITCOSTLAB_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"product_type":"10000mAh portable lithium power bank with Bluetooth tracker","product_scope":"end_product","has_wireless_rf":true,"claim_type":"certification_mark_listing","fcc_authorization_type":"fcc_sdoc","ul_standard":"UL 1642","lab_name":"Shenzhen Huatongwei Testing Lab","lab_country":"CN","lab_accreditations":["CNAS"],"certificate_holder_name":"Dongguan Xinyuan Energy Co., Ltd.","listing_manufacturer_name":"ApexVolt USA Brand LLC","target_marketplace":"amazon_us","include_live_fda_lookup":false}'
```

## Links

- Documentation & Playground: https://api.unitcostlab.com/docs
- Tool Overview: https://api.unitcostlab.com/tools/cert-lab-verify
- Main Repository: https://github.com/unitcostlab/unitcostlab-meta-api
- Agent Skill (`SKILL.md`): https://github.com/unitcostlab/unitcostlab-meta-api/tree/main/skills/unitcostlab-cert-lab-verify
