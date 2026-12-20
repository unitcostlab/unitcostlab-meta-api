# #25 LEI, EU VAT & Corporate Lineage Screening

[← All UnitCostLab Tools](./README.md) · [Main README](../../README.md) · [Live Interactive Page](https://api.unitcostlab.com/tools/eu-global-entity-kyb-graph) · [Single-Tool OpenAPI 3.1](https://api.unitcostlab.com/openapi/eu-global-entity-kyb-graph.json) · [Official MCP Registry](https://registry.modelcontextprotocol.io/v0.1/servers/com.unitcostlab.api%2Feu-global-entity-kyb-graph/versions/latest)

> **REST:** `POST https://api.unitcostlab.com/v1/eu-global-entity-kyb-graph`  
> **Dedicated Single-Tool MCP:** `https://api.unitcostlab.com/mcp/eu-global-entity-kyb-graph` (`eu_global_entity_kyb_graph`) · **Studio MCP:** `https://api.unitcostlab.com/mcp`  
> **Official MCP Registry:** `com.unitcostlab.api/eu-global-entity-kyb-graph` (check current listing)  
> **Price:** `8 credits` (`$0.08` per valid result; `$0.00` on `400/401/402/413/429/503` errors)  
> **Vertical:** Compliance, Identity & Public Alerts · **Domain:** Business identity and compliance  
> **Target Audience:** Supplier onboarding and accounts payable teams  
> **Latency Target:** <2s snapshot · **Execution Mode:** Deterministic checks and optional external observations

## Overview

Use before paying an EU/UK corporate invoice (or redacted UBL XML) to verify GLEIF LEI, direct parent lineage, EU VIES VAT ID, UK Companies House status, RDAP, and sanctions. Send payee_name, LEI or EU VAT ID and live=true for lookup. UK records need a snapshot. Returns payment_review holds, entity-graph conflicts, and missing KYB evidence. $0.08/call ($0 on errors). Stale sanctions stop checks; never authorizes payment.

**Tags:** `kyb` `gleif` `vies` `vat` `sanctions` `invoice`

## Supported Scenarios (6 Built-In Presets)

- **Screen former names and a direct parent** — Trace names linked to an exact LEI through the local DHS and OFAC lists.
- **Screen a European vendor** — Compare LEI, VAT, sender domain and supplied RDAP evidence in one packet.
- **Check an EU invoice with a hidden trader name** — Separate tax number validity from a missing public company name.
- **Verify a UK company rename** — Trace an old invoice name through dated filings under the same registration number.
- **Pause a vendor merge when two LEIs share a name** — Check whether an exact company name identifies a single entity. Request the supplier LEI before linking either registry record.
- **Reconcile an invoice when VAT and LEI names disagree** — Check a supplier whose name matches its LEI but whose valid VAT record names a different trader. Flag the invoice for reconciliation.

## Input Parameters

| Parameter | Type | Required | Constraints / Default | Description |
| :--- | :--- | :---: | :--- | :--- |
| `invoice_xml` | string | No | minLen: `1`, maxLen: `65536` | Redacted UBL 2 Invoice header for identity only. Remove accounts, people, contacts and attachments. Use LEI schemeID 0199. Non-380 documents or nonpositive PayableAmount are held. |
| `registry_packet` | string | No | minLen: `2`, maxLen: `98304` | JSON text {observed_on: YYYY-MM-DD, gleif?, direct_parent?, vies?}. Use raw LEI, /direct-parent and VIES bodies. Bind the parent via GLEIF direct-parent data.id. |
| `payee_name` | string | No | minLen: `2`, maxLen: `200` | Legal name of the corporate payee or invoice issuer. |
| `lei` | string | No | — | 20-character ISO 17442 Legal Entity Identifier (GLEIF LEI) for entity and parent lookup. |
| `vat_id` | string | No | — | EU VAT registration number with country prefix (e.g., DE123456789) for VIES validation. |
| `uk_company_number` | string | No | — | 8-character UK Companies House registration number. |
| `expected_parent_lei` | string | No | — | Independent direct-parent LEI from the supplier file. Requires the claimed subsidiary LEI. |
| `website_domain` | string | No | minLen: `3`, maxLen: `253` | Official corporate domain name for RDAP age and identity consistency check. |
| `contact_email` | string | No | maxLen: `160`, format: `email` | Billing or contact email address associated with the invoice. |
| `gleif_records` | array<object ({ lei, legal_name, status, registration_status, former_names, ... })> | No | default: `[]`, maxItems: `15` | Optional offline GLEIF LEI/parent relationship records for deterministic evaluation. |
| `vies_record` | object ({ as_of, vat_id, valid, name }) | No | — | Optional offline EU VIES VAT validation response snapshot. |
| `companies_house_record` | object ({ company_number, current_name, as_of, previous_names }) | No | — | Optional offline UK Companies House company profile snapshot. |
| `rdap_record` | object ({ domain, registration_date, as_of }) | No | — | Optional offline RDAP domain registration snapshot. |
| `live` | boolean | No | default: `false` | Query supplied LEI and/or EU VAT number and optionally RDAP. No live UK registry lookup. |
| `companies_house_profile` | object ({ observed_on, profile }) | No | — | Companies House company profile response with the UTC observation day. |

## Usage Examples

### 1. REST API (`curl` + Prepaid Bearer Key)

```bash
curl -sS -X POST "https://api.unitcostlab.com/v1/eu-global-entity-kyb-graph" \
  -H "Authorization: Bearer ama_live_YOUR_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{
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
}'
```

### 2. Streamable HTTP MCP (Dedicated Single-Tool `/mcp/eu-global-entity-kyb-graph` or Full `/mcp`)

Connect any MCP client (Claude, Cursor, Windsurf, custom agents) to the isolated single-tool server `https://api.unitcostlab.com/mcp/eu-global-entity-kyb-graph` (or the Studio gateway `https://api.unitcostlab.com/mcp`) and invoke `eu_global_entity_kyb_graph`:

```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "method": "tools/call",
  "params": {
    "name": "eu_global_entity_kyb_graph",
    "arguments": {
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
  }
}
```

### 3. Pay-Per-Request via x402 (Base Mainnet USDC, No Account Needed)

Send the same `POST https://api.unitcostlab.com/v1/eu-global-entity-kyb-graph` request without an API key to receive an `HTTP 402` quote for **$0.08 USDC** on Base Mainnet (`eip155:8453`), then retry with your signed `PAYMENT-SIGNATURE` header.

### 4. Run on Apify Store (Pay-Per-Event)

- **Vertical Actor:** [unitcostlab-compliance-legal-mcp](https://apify.com/unitcostlab/unitcostlab-compliance-legal-mcp)
- **Studio Actor:** [unitcostlab-meta-api](https://apify.com/unitcostlab/unitcostlab-meta-api)

**Recorded Apify Public Tasks** (verify the deployed version before use)

- [Screen former names and a direct parent](https://apify.com/unitcostlab/unitcostlab-compliance-legal-mcp/examples/screen-former-names-and-a-direct-parent) (`unitcostlab-compliance-legal-mcp`)

## Pricing & Zero-Charge Contract

- **Unit Cost:** `8 credits` (`$0.08`) under the unified `cent_v2` ledger (`1 credit = $0.01`).
- **Zero Charge on Failures:** Invalid requests (`HTTP 400`), auth/quota rejections (`401`/`402`), payload limits (`413`), rate limits (`429`), and upstream outages (`503`) always cost **`$0.00`**.
- **Idempotency:** Pass an `Idempotency-Key` header on REST requests to prevent duplicate charges on network retries.

## Related Tools in Compliance, Identity & Public Alerts

- [#3 US Product Compliance, CPSC eFiling & Listing Copy Linter](./us-compliance-guard.md) (`12 cr` / `$0.12`)
- [#14 Job Listing Official ATS & Remote Geo-Limit Verifier](./job-board-verify.md) (`6 cr` / `$0.06`)
- [#38 Venue weather alert overlap](./outdoor-event-weather-guard.md) (`4 cr` / `$0.04`)
