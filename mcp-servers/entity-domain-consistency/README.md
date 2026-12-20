# UnitCostLab — B2B Vendor Payee, Email Domain, RDAP Age & Sanctions Check (Remote MCP Server)

Use before wiring B2B funds or accepting changed payee details to spot BEC spoofing, lookalike Reply-To domains, webmail, new RDAP domains, MX/SPF/DMARC gaps, and sanctions. Supply claimed_entity_name plus website_domain, contact_email, or payee_or_beneficiary_name. Returns payment_review.action, BEC risk flags, RDAP/DNS findings, and evidence gaps. $0.08/call ($0 on errors). Never send bank numbers; screening only, no payment authorization.

Detect B2B wire BEC spoofing, lookalike domains, RDAP age, SPF/DMARC & sanctions ($0.08/call).

- **MCP Tool Name**: `check_entity_domain_consistency`
- **Remote Streamable HTTP MCP Endpoint**: `https://api.unitcostlab.com/mcp/entity-domain-consistency`
- **REST Endpoint**: `POST https://api.unitcostlab.com/v1/entity-domain-consistency`
- **OpenAPI 3.1 Spec**: `https://api.unitcostlab.com/openapi/entity-domain-consistency.json`
- **OAuth 2.1 Discovery (RFC 9728)**: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/entity-domain-consistency`
- **Category**: Market, Pricing & Business Identity (`Counterparty & Vendor Risk Verification`)
- **Pricing**: $0.08 / call (8 credits) — prepaid API key or pay-per-call Base USDC via x402 (`eip155:8453`); strictly `$0.00` on `400/401/402/409/413/429/503` errors.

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

## Input Parameters

- `spf_snapshot` — One SPF policy per domain including dependencies. Replay the maximum DNS term count for the sender without querying DNS.
- `brand_watch` — Screen supplied domain observations. An authorized host must match exactly. Omit unavailable certificate observations.
- `claimed_entity_name` *(required)* — Legal or trading name of the vendor claiming payment or issuing the invoice.
- `website_domain` — Official vendor website domain (e.g., acme-industrial.com) for RDAP age and DNS checks.
- `contact_email` — Sender or Reply-To email address from the invoice or wire-change email.
- `reply_to_domain` — Domain from the Reply-To header. Compared locally with the website or sender. Do not send the message or mailbox.
- `payee_or_beneficiary_name` — Beneficiary entity name on the wire instruction if different from claimed_entity_name.
- `payee_name` — Legacy alias for payee_or_beneficiary_name.
- `previous_verified_payee_name` — Payee in the independently verified vendor record.
- `previous_verified_domain` — Previously verified vendor domain, independent of the latest message.
- `bank_details_changed` — Change flag only. Never submit account numbers or banking credentials.
- `payment_records` — AP exports with opaque IDs only. Vendor master verified before request (365d), immutable destination key per bank instruction, invoice open balance before pending orders (capture after request, 24h), proposed order (72h) and optional independent callback (24h). Use identical monetary minor units. Never include bank or phone numbers.
- `ap_exports` — One authorized ledger, opaque IDs. Supply order_ref, as_of and CSV/TSV files. vendors: vendor_id,vendor_name,domain,destination_id,contact_id,verified_at. bills: vendor_id,invoice_id,currency,open_balance and pending_count or pending_total if no matching orders. pending: vendor_id,invoice_id,payment_id,currency,amount. instructions: pending columns plus beneficiary_name,destination_id,requested_at. Optional callbacks: instruction columns plus contact_id,confirmed_at. Bills before pending and complete pending file at as_of, unique IDs. No bank details or personal contacts.
- `require_live_evidence` — Bypass cached lookups and return 503 if RDAP age, mail DNS or the requested website check is unavailable.
- `claimed_country` — Two-letter ISO country code where the vendor claims to be incorporated.
- `claimed_founded_year` — Four-digit founding year claimed by the vendor (cross-checked against RDAP registration age).
- `claimed_certifications` — Optional vendor certifications or registrations claimed on the invoice/website.
- `include_live_checks` — Run public lookups if website_domain is provided. Defaults to true.
- `run_live_checks` — Legacy alias for include_live_checks.
- `include_website_probe` — Set true to fetch public website metadata under SSRF guard alongside RDAP/DNS checks.

## Get an API Key

- Instant prepaid keys (Starter $10 / Growth $49 / Scale $199, zero monthly fee): https://api.unitcostlab.com/pricing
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
- Standalone Doc Page: https://github.com/unitcostlab/unitcostlab-meta-api/blob/main/docs/tools/entity-domain-consistency.md
- Main Repository: https://github.com/unitcostlab/unitcostlab-meta-api
- Agent Skill (`SKILL.md`): https://github.com/unitcostlab/unitcostlab-meta-api/tree/main/skills/unitcostlab-entity-domain-consistency
