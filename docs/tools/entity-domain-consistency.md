# #10 B2B Vendor Payee, Email Domain, RDAP Age & Sanctions Check

[← All 44 UnitCostLab Tools](./README.md) · [Main README](../../README.md) · [Live Interactive Page](https://api.unitcostlab.com/tools/entity-domain-consistency) · [Single-Tool OpenAPI 3.1](https://api.unitcostlab.com/openapi/entity-domain-consistency.json) · [Official MCP Registry](https://registry.modelcontextprotocol.io/v0.1/servers/com.unitcostlab.api%2Fentity-domain-consistency/versions/latest)

> **REST:** `POST https://api.unitcostlab.com/v1/entity-domain-consistency`  
> **Dedicated Single-Tool MCP:** `https://api.unitcostlab.com/mcp/entity-domain-consistency` (`check_entity_domain_consistency`) · **Full 38-Tool Studio MCP:** `https://api.unitcostlab.com/mcp`  
> **Official MCP Registry:** `com.unitcostlab.api/entity-domain-consistency` (`v1.6.1`, `status: active`)  
> **Price:** `8 credits` (`$0.08` per valid result; `$0.00` on `400/401/402/413/429/503` errors)  
> **Vertical:** Market, Pricing & Content Intel · **Domain:** Counterparty & Vendor Risk Verification  
> **Target Audience:** B2B buyers, marketplace trust & safety teams, procurement & compliance agents  
> **Latency Target:** <50ms local / <4s live RDAP+DNS · **Execution Mode:** Deterministic rules + optional live zero-cost official APIs

## Overview

Use before wiring B2B funds or accepting changed payee details to spot BEC spoofing, lookalike Reply-To domains, webmail, new RDAP domains, MX/SPF/DMARC gaps, and sanctions. Supply claimed_entity_name plus website_domain, contact_email, or payee_or_beneficiary_name. Returns payment_review.action, BEC risk flags, RDAP/DNS findings, and evidence gaps. $0.08/call ($0 on errors). Never send bank numbers; screening only, no payment authorization.

**Tags:** `vendor-verification` `counterparty-due-diligence` `bec-fraud` `wire-verification` `rdap-domain-age` `email-domain-check` `dns-dmarc` `payee-mismatch` `ofac-sanctions` `kyb` `b2b-risk`

## Supported Scenarios (4 Built-In Presets)

- **Changed Payment Instructions and Beneficiary Check** — Compare the beneficiary and Reply-To domain with vendor records. A bank change warrants a call to a known number.
- **Pre-Contract Vendor DNS Mail Posture & DHS/OFAC Sanctions Check** — Request fresh RDAP, MX, SPF and DMARC results. Stop if required evidence is missing. No payment authorization.
- **Replay a mail domain SPF lookup budget** — Count SPF terms including nested includes. Distinguish incomplete DNS snapshots, cycles and paths above ten lookups.
- **Review brand lookalikes after excluding authorized sites** — Compare observed domains with the verified store. A similar spelling warrants review, not a fraud finding.

## Input Parameters

| Parameter | Type | Required | Constraints / Default | Description |
| :--- | :--- | :---: | :--- | :--- |
| `spf_snapshot` | array<object ({ domain, record })> | No | minItems: `1`, maxItems: `16` | One SPF policy per domain including dependencies. Replay the maximum DNS term count for the sender without querying DNS. |
| `brand_watch` | object ({ authorized, observed }) | No | — | Screen supplied domain observations. An authorized host must match exactly. Omit unavailable certificate observations. |
| `claimed_entity_name` | string | **Yes** | minLen: `2`, maxLen: `200` | Legal or trading name of the vendor claiming payment or issuing the invoice. |
| `website_domain` | string | No | minLen: `3`, maxLen: `253` | Official vendor website domain (e.g., acme-industrial.com) for RDAP age and DNS checks. |
| `contact_email` | string | No | maxLen: `160`, format: `email` | Sender or Reply-To email address from the invoice or wire-change email. |
| `reply_to_domain` | string | No | minLen: `3`, maxLen: `253` | Domain from the Reply-To header. Compared locally with the website or sender. Do not send the message or mailbox. |
| `payee_or_beneficiary_name` | string | No | minLen: `2`, maxLen: `200` | Beneficiary entity name on the wire instruction if different from claimed_entity_name. |
| `payee_name` | string | No | minLen: `2`, maxLen: `200` | Legacy alias for payee_or_beneficiary_name. |
| `previous_verified_payee_name` | string | No | minLen: `2`, maxLen: `200` | Payee in the independently verified vendor record. |
| `previous_verified_domain` | string | No | minLen: `3`, maxLen: `253` | Previously verified vendor domain, independent of the latest message. |
| `bank_details_changed` | boolean | No | — | Change flag only. Never submit account numbers or banking credentials. |
| `payment_records` | object ({ vendor, bill, instruction, callback }) | No | — | AP exports with opaque IDs only. Vendor master verified before request (365d), immutable destination key per bank instruction, invoice open balance before pending orders (capture after request, 24h), proposed order (72h) and optional independent callback (24h). Use identical monetary minor units. Never include bank or phone numbers. |
| `ap_exports` | object | No | — | One authorized ledger, opaque IDs. Supply order_ref, as_of and CSV/TSV files. vendors: vendor_id,vendor_name,domain,destination_id,contact_id,verified_at. bills: vendor_id,invoice_id,currency,open_balance and pending_count or pending_total if no matching orders. pending: vendor_id,invoice_id,payment_id,currency,amount. instructions: pending columns plus beneficiary_name,destination_id,requested_at. Optional callbacks: instruction columns plus contact_id,confirmed_at. Bills before pending and complete pending file at as_of, unique IDs. No bank details or personal contacts. |
| `require_live_evidence` | boolean | No | default: `false` | Bypass cached lookups and return 503 if RDAP age, mail DNS or the requested website check is unavailable. |
| `claimed_country` | string | No | — | Two-letter ISO country code where the vendor claims to be incorporated. |
| `claimed_founded_year` | integer | No | min: `1850`, max: `2030` | Four-digit founding year claimed by the vendor (cross-checked against RDAP registration age). |
| `claimed_certifications` | array<string> | No | default: `[]`, maxItems: `10` | Optional vendor certifications or registrations claimed on the invoice/website. |
| `include_live_checks` | boolean | No | — | Run public lookups if website_domain is provided. Defaults to true. |
| `run_live_checks` | boolean | No | — | Legacy alias for include_live_checks. |
| `include_website_probe` | boolean | No | default: `true` | Set true to fetch public website metadata under SSRF guard alongside RDAP/DNS checks. |

## Usage Examples

### 1. REST API (`curl` + Prepaid Bearer Key)

```bash
curl -sS -X POST "https://api.unitcostlab.com/v1/entity-domain-consistency" \
  -H "Authorization: Bearer ama_live_YOUR_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{
  "claimed_entity_name": "Shenzhen BrightCore Precision Co., Ltd.",
  "website_domain": "brightcore-precision.com",
  "contact_email": "sales.brightcore@gmail.com",
  "payee_or_beneficiary_name": "Hong Kong Apex Universal Trading Limited",
  "claimed_country": "CN",
  "claimed_founded_year": 2009,
  "include_live_checks": false,
  "include_website_probe": false
}'
```

### 2. Streamable HTTP MCP (Dedicated Single-Tool `/mcp/entity-domain-consistency` or Full `/mcp`)

Connect any MCP client (Claude, Cursor, Windsurf, custom agents) to the isolated single-tool server `https://api.unitcostlab.com/mcp/entity-domain-consistency` (or the full 38-tool gateway `https://api.unitcostlab.com/mcp`) and invoke `check_entity_domain_consistency`:

```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "method": "tools/call",
  "params": {
    "name": "check_entity_domain_consistency",
    "arguments": {
      "claimed_entity_name": "Shenzhen BrightCore Precision Co., Ltd.",
      "website_domain": "brightcore-precision.com",
      "contact_email": "sales.brightcore@gmail.com",
      "payee_or_beneficiary_name": "Hong Kong Apex Universal Trading Limited",
      "claimed_country": "CN",
      "claimed_founded_year": 2009,
      "include_live_checks": false,
      "include_website_probe": false
    }
  }
}
```

### 3. Pay-Per-Request via x402 (Base Mainnet USDC, No Account Needed)

Send the same `POST https://api.unitcostlab.com/v1/entity-domain-consistency` request without an API key to receive an `HTTP 402` quote for **$0.08 USDC** on Base Mainnet (`eip155:8453`), then retry with your signed `PAYMENT-SIGNATURE` header.

### 4. Run on Apify Store (Pay-Per-Event)

- **Dedicated Vertical Actor:** [UnitCostLab Market, Pricing & Intel — 12 MCP APIs](https://apify.com/unitcostlab/unitcostlab-ecommerce-intel-mcp)
- **Full 38-API Studio Actor:** [UnitCostLab — 38 Trade, Compliance, Research & Market MCP APIs](https://apify.com/unitcostlab/unitcostlab-meta-api)

**Ready-to-Run Apify Public Tasks:**

- [Pre-Contract Vendor DNS Mail Posture & DHS/OFAC Sanctions Check](https://apify.com/unitcostlab/unitcostlab-meta-api/examples/pre-contract-vendor-dns-mail-posture-dhs-ofac-sanctions-check) (`unitcostlab-meta-api`)
- [Changed Payment Instructions and Beneficiary Check](https://apify.com/unitcostlab/unitcostlab-ecommerce-intel-mcp/examples/changed-payment-instructions-and-beneficiary-check) (`unitcostlab-ecommerce-intel-mcp`)

## Pricing & Zero-Charge Contract

- **Unit Cost:** `8 credits` (`$0.08`) under the unified `cent_v2` ledger (`1 credit = $0.01`).
- **Zero Charge on Failures:** Invalid requests (`HTTP 400`), auth/quota rejections (`401`/`402`), payload limits (`413`), rate limits (`429`), and upstream outages (`503`) always cost **`$0.00`**.
- **Idempotency:** Pass an `Idempotency-Key` header on REST requests to prevent duplicate charges on network retries.

## Related Tools in Market, Pricing & Content Intel

- [#12 Shopify Store Catalog Price, Promo & Stockout Diff API](./shopify-catalog-diff.md) (`5 cr` / `$0.05`)
- [#13 SaaS Pricing Hike, Per-Seat Shift & Shrinkflation Detector](./saas-pricing-diff.md) (`5 cr` / `$0.05`)
- [#18 Local Business Hours vs. Map Conflict & Holiday Risk Checker](./local-hours-holiday-check.md) (`3 cr` / `$0.03`)
- [#19 SERP Intent Overlap & Keyword Merge vs. Split Clustering API](./serp-intent-overlap.md) (`4 cr` / `$0.04`)
- [#20 Cross-Platform Topic Echo & Independent Signal Check](./cross-platform-topic-echo.md) (`4 cr` / `$0.04`)
- [#22 Return Ticket, Listing Copy & Batch Inspection Triage](./return-vs-rewrite-triage.md) (`6 cr` / `$0.06`)
- [#24 Branch Review Drop & Menu Price Check](./local-review-inflection.md) (`4 cr` / `$0.04`)
- [#27 Challenge tutorial, FAQ and spare part gaps](./tutorial-faq-gap-falsifier.md) (`5 cr` / `$0.05`)
- [#28 Brand vs channel checkout price and availability](./brand-channel-price-gap.md) (`5 cr` / `$0.05`)
- [#30 Incremental place enrichment and duplicate review](./place-dedupe-increment.md) (`4 cr` / `$0.04`)
- [#37 Music recording identity and artist page audit](./music-catalog-split-audit.md) (`5 cr` / `$0.05`)
