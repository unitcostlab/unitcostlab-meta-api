---
name: unitcostlab-eu-global-entity-kyb-graph
description: "Use before paying an EU/UK corporate invoice (or redacted UBL XML) to verify GLEIF LEI, direct parent lineage, EU VIES VAT ID, UK Companies House status, RDAP, and sanctions. Send payee_name, LEI or EU VAT ID and live=true for lookup. UK records need a snapshot. Returns payment_review holds, entity-graph conflicts, and missing KYB evidence. $0.08/call ($0 on errors). Stale sanctions stop checks; never authorizes payment."
homepage: https://api.unitcostlab.com/tools/eu-global-entity-kyb-graph
metadata:
  author: UnitCostLab
  version: "2.0.0"
  pricing_usd: "0.08"
  mcp_url: https://api.unitcostlab.com/mcp/eu-global-entity-kyb-graph
  openapi_url: https://api.unitcostlab.com/openapi/eu-global-entity-kyb-graph.json
---

# Entity KYB

Use before paying an EU/UK corporate invoice (or redacted UBL XML) to verify GLEIF LEI, direct parent lineage, EU VIES VAT ID, UK Companies House status, RDAP, and sanctions. Send payee_name, LEI or EU VAT ID and live=true for lookup. UK records need a snapshot. Returns payment_review holds, entity-graph conflicts, and missing KYB evidence. $0.08/call ($0 on errors). Stale sanctions stop checks; never authorizes payment.

Check the date and coverage of each source in the response. Some checks require caller-supplied evidence.

Use `eu_global_entity_kyb_graph` with [Streamable HTTP](https://api.unitcostlab.com/mcp/eu-global-entity-kyb-graph) or send `POST https://api.unitcostlab.com/v1/eu-global-entity-kyb-graph`. Store the UnitCostLab prepaid key in the client's credential store and send it as a Bearer token. Obtain approval before a billable call.

[Parameters](https://github.com/unitcostlab/unitcostlab-meta-api/blob/main/docs/tools/eu-global-entity-kyb-graph.md) · [OpenAPI](https://api.unitcostlab.com/openapi/eu-global-entity-kyb-graph.json) · [Pricing](https://api.unitcostlab.com/pricing)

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
