# #25 Entity KYB

[Catalog](../tools/) · [Home](../../README.md)

Use before paying an EU/UK corporate invoice (or redacted UBL XML) to verify GLEIF LEI, direct parent lineage, EU VIES VAT ID, UK Companies House status, RDAP, and sanctions. Send payee_name, LEI or EU VAT ID and live=true for lookup. UK records need a snapshot. Returns payment_review holds, entity-graph conflicts, and missing KYB evidence. $0.08/call ($0 on errors). Stale sanctions stop checks; never authorizes payment.

Check the date and coverage of each source in the response. Some checks require caller-supplied evidence.

- REST · `POST https://api.unitcostlab.com/v1/eu-global-entity-kyb-graph`
- [Single-tool MCP](https://api.unitcostlab.com/mcp/eu-global-entity-kyb-graph) · `eu_global_entity_kyb_graph`
- [OpenAPI](https://api.unitcostlab.com/openapi/eu-global-entity-kyb-graph.json) · [MCP setup](../../mcp-servers/eu-global-entity-kyb-graph/README.md) · [Agent skill](../../skills/unitcostlab-eu-global-entity-kyb-graph/SKILL.md)
- [Apify publisher](https://apify.com/unitcostlab) (check individual listings)

## Input parameters

See the [request schema](https://api.unitcostlab.com/openapi/eu-global-entity-kyb-graph.json) for nested fields and conditional requirements. Fields marked “conditional or optional” can depend on other inputs.

| Field | Type | Required | Constraints | Description |
| --- | --- | --- | --- | --- |
| `invoice_xml` | string | conditional or optional | minLength 1, maxLength 65536 | Redacted UBL 2 Invoice header for identity only. Remove accounts, people, contacts and attachments. Use LEI schemeID 0199. Non-380 documents or nonpositive PayableAmount are held. |
| `registry_packet` | string | conditional or optional | minLength 2, maxLength 98304 | JSON text {observed_on: YYYY-MM-DD, gleif?, direct_parent?, vies?}. Use raw LEI, /direct-parent and VIES bodies. Bind the parent via GLEIF direct-parent data.id. |
| `payee_name` | string | conditional or optional | minLength 2, maxLength 200 | Legal name of the corporate payee or invoice issuer. |
| `lei` | string | conditional or optional | — | 20-character ISO 17442 Legal Entity Identifier (GLEIF LEI) for entity and parent lookup. |
| `vat_id` | string | conditional or optional | — | EU VAT registration number with country prefix (e.g., DE123456789) for VIES validation. |
| `uk_company_number` | string | conditional or optional | — | 8-character UK Companies House registration number. |
| `expected_parent_lei` | string | conditional or optional | — | Independent direct-parent LEI from the supplier file. Requires the claimed subsidiary LEI. |
| `website_domain` | string | conditional or optional | minLength 3, maxLength 253 | Official corporate domain name for RDAP age and identity consistency check. |
| `contact_email` | string | conditional or optional | format "email", maxLength 160 | Billing or contact email address associated with the invoice. |
| `gleif_records` | array | conditional or optional | maxItems 15, default [] | Optional offline GLEIF LEI/parent relationship records for deterministic evaluation. |
| `vies_record` | object | conditional or optional | — | Optional offline EU VIES VAT validation response snapshot. |
| `companies_house_record` | object | conditional or optional | — | Optional offline UK Companies House company profile snapshot. |
| `rdap_record` | object | conditional or optional | — | Optional offline RDAP domain registration snapshot. |
| `live` | boolean | conditional or optional | default false | Query supplied LEI and/or EU VAT number and optionally RDAP. No live UK registry lookup. |
| `companies_house_profile` | object | conditional or optional | — | Companies House company profile response with the UTC observation day. |

## Example request body

```json
{
  "payee_name": "Harbor Paper GmbH",
  "lei": "5493001KJTIIGC8Y1R12",
  "gleif_records": [
    {
      "lei": "5493001KJTIIGC8Y1R12",
      "legal_name": "Harbor Paper GmbH",
      "status": "ACTIVE",
      "registration_status": "ISSUED",
      "former_names": [
        "Harbor Stationery GmbH"
      ],
      "parent": {
        "lei": "549300PARENT00000001",
        "legal_name": "Harbor Office Group AG"
      }
    }
  ]
}
```
