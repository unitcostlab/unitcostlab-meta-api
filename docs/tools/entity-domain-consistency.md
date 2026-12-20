# #10 Entity Domain

[Catalog](../tools/) · [Home](../../README.md)

Use before wiring B2B funds or accepting changed payee details to spot BEC spoofing, lookalike Reply-To domains, webmail, new RDAP domains, MX/SPF/DMARC gaps, and sanctions. Supply claimed_entity_name plus website_domain, contact_email, or payee_or_beneficiary_name. Returns payment_review.action, BEC risk flags, RDAP/DNS findings, and evidence gaps. $0.08/call ($0 on errors). Never send bank numbers; screening only, no payment authorization.

Check the date and coverage of each source in the response. Some checks require caller-supplied evidence.

- REST · `POST https://api.unitcostlab.com/v1/entity-domain-consistency`
- [Single-tool MCP](https://api.unitcostlab.com/mcp/entity-domain-consistency) · `check_entity_domain_consistency`
- [OpenAPI](https://api.unitcostlab.com/openapi/entity-domain-consistency.json) · [MCP setup](../../mcp-servers/entity-domain-consistency/README.md) · [Agent skill](../../skills/unitcostlab-entity-domain-consistency/SKILL.md)
- [Apify publisher](https://apify.com/unitcostlab) (check individual listings)

## Input parameters

See the [request schema](https://api.unitcostlab.com/openapi/entity-domain-consistency.json) for nested fields and conditional requirements. Fields marked “conditional or optional” can depend on other inputs.

| Field | Type | Required | Constraints | Description |
| --- | --- | --- | --- | --- |
| `spf_snapshot` | array | conditional or optional | minItems 1, maxItems 16 | One SPF policy per domain including dependencies. Replay the maximum DNS term count for the sender without querying DNS. |
| `brand_watch` | object | conditional or optional | — | Screen supplied domain observations. An authorized host must match exactly. Omit unavailable certificate observations. |
| `claimed_entity_name` | string | yes | minLength 2, maxLength 200 | Legal or trading name of the vendor claiming payment or issuing the invoice. |
| `website_domain` | string | conditional or optional | minLength 3, maxLength 253 | Official vendor website domain (e.g., acme-industrial.com) for RDAP age and DNS checks. |
| `contact_email` | string | conditional or optional | format "email", maxLength 160 | Sender or Reply-To email address from the invoice or wire-change email. |
| `reply_to_domain` | string | conditional or optional | minLength 3, maxLength 253 | Domain from the Reply-To header. Compared locally with the website or sender. Do not send the message or mailbox. |
| `payee_or_beneficiary_name` | string | conditional or optional | minLength 2, maxLength 200 | Beneficiary entity name on the wire instruction if different from claimed_entity_name. |
| `payee_name` | string | conditional or optional | minLength 2, maxLength 200 | Legacy alias for payee_or_beneficiary_name. |
| `previous_verified_payee_name` | string | conditional or optional | minLength 2, maxLength 200 | Payee in the independently verified vendor record. |
| `previous_verified_domain` | string | conditional or optional | minLength 3, maxLength 253 | Previously verified vendor domain, independent of the latest message. |
| `bank_details_changed` | boolean | conditional or optional | — | Change flag only. Never submit account numbers or banking credentials. |
| `payment_records` | object | conditional or optional | — | AP exports with opaque IDs only. Vendor master verified before request (365d), immutable destination key per bank instruction, invoice open balance before pending orders (capture after request, 24h), proposed order (72h) and optional independent callback (24h). Use identical monetary minor units. Never include bank or phone numbers. |
| `ap_exports` | object | conditional or optional | — | One authorized ledger, opaque IDs. Supply order_ref, as_of and CSV/TSV files. vendors: vendor_id,vendor_name,domain,destination_id,contact_id,verified_at. bills: vendor_id,invoice_id,currency,open_balance and pending_count or pending_total if no matching orders. pending: vendor_id,invoice_id,payment_id,currency,amount. instructions: pending columns plus beneficiary_name,destination_id,requested_at. Optional callbacks: instruction columns plus contact_id,confirmed_at. Bills before pending and complete pending file at as_of, unique IDs. No bank details or personal contacts. |
| `require_live_evidence` | boolean | conditional or optional | default false | Bypass cached lookups and return 503 if RDAP age, mail DNS or the requested website check is unavailable. |
| `claimed_country` | string | conditional or optional | — | Two-letter ISO country code where the vendor claims to be incorporated. |
| `claimed_founded_year` | integer | conditional or optional | minimum 1850, maximum 2030 | Four-digit founding year claimed by the vendor (cross-checked against RDAP registration age). |
| `claimed_certifications` | array | conditional or optional | maxItems 10, default [] | Optional vendor certifications or registrations claimed on the invoice/website. |
| `include_live_checks` | boolean | conditional or optional | — | Run public lookups if website_domain is provided. Defaults to true. |
| `run_live_checks` | boolean | conditional or optional | — | Legacy alias for include_live_checks. |
| `include_website_probe` | boolean | conditional or optional | default true | Set true to fetch public website metadata under SSRF guard alongside RDAP/DNS checks. |

## Example request body

```json
{
  "claimed_entity_name": "Shenzhen BrightCore Precision Co., Ltd.",
  "website_domain": "brightcore-precision.com",
  "contact_email": "sales.brightcore@gmail.com",
  "payee_or_beneficiary_name": "Hong Kong Apex Universal Trading Limited",
  "claimed_country": "CN",
  "claimed_founded_year": 2009,
  "include_live_checks": false,
  "include_website_probe": false
}
```
