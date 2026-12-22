# R85: Commercial Web-Font & Static-Asset Copyright-Troll Exposure Preflight

[Recipe index](./README.md) · [Supporting API reference](../tools/README.md)

> **UnitCostLab Flagship Live-Data Recipe** · `POST /v1/recipes/commercial-font-icon-music-copyright-troll-preflight-shield` · MCP `audit_commercial_site_font_and_media_license_troll_exposure` · **25 credits (`$0.25`)** · Errors (`400/401/402/409/413/429/503`) = **`$0.00`**

## Overview

Use before launching a commercial site to catch unlicensed self-hosted proprietary webfonts (.woff2/.ttf) and swap to SIL OFL. Requires website_url (optional licensed_font_families). Returns detected fonts, hosting channel, proprietary foundry match, SIL OFL substitutes, and troll-exposure veto. $0.25/call ($0 on errors). Webfont CSS/@font-face preflight only; does NOT audit icons, stock media, or music rights, and is not legal counsel.

- **Domain**: Commercial Frontend Typography Copyright Compliance & SIL OFL Replacement
- **Built For**: Frontend teams, SaaS startups, agencies, and game studios preventing foundry copyright demand letters over self-hosted commercial webfonts
- **Latency Target**: 3–12s live webfont & styleguide extraction × @font-face probe × tech stack check
- **Portal Page**: https://api.unitcostlab.com/recipes/commercial-font-icon-music-copyright-troll-preflight-shield
- **Dedicated Remote MCP**: `https://api.unitcostlab.com/mcp/recipes/commercial-font-icon-music-copyright-troll-preflight-shield`
- **Bundle Remote MCP**: `https://api.unitcostlab.com/mcp/recipes`
- **OpenAPI 3.1 Spec**: https://api.unitcostlab.com/openapi/recipes/commercial-font-icon-music-copyright-troll-preflight-shield.json

## Input Parameters

| Field | Type | Required | Description |
|---|---|---|---|
| `website_url` | string | yes | Commercial website or landing-page URL to inspect for embedded webfont copyright exposure (e.g. "https://fablehush.com"). |
| `licensed_font_families` | array | no | Optional font family names for which you hold an active commercial webfont embedding license. |

## Data Sources & Composition

Delivery requires independent external evidence across multiple live sources. Missing required evidence without a verified fallback returns HTTP 503 at zero charge. Check source provenance, coverage and limitations before acting.

### Live Market Data Sources

- Live Rendered Webfont Asset Telemetry
- Live Website Typography & CSS Styleguide Probe
- Web Technology Stack Detection

### Official, Public & Analytical Sources

- Direct HTML/CSS @font-face & Self-Hosted Asset Probe

## Example Request

```bash
curl -sS -X POST https://api.unitcostlab.com/v1/recipes/commercial-font-icon-music-copyright-troll-preflight-shield \
  -H "Authorization: Bearer $UNITCOSTLAB_API_KEY" \
  -H "Idempotency-Key: $(uuidgen)" \
  -H "Content-Type: application/json" \
  --data-raw '{"website_url":"https://fablehush.com"}'
```

## Example Input

```json
{
  "website_url": "https://fablehush.com"
}
```

## Sanitized Sample Output (Illustrative · `$0.00`)

> Illustrative sanitized response schema example (also readable free via MCP resource `unitcostlab://recipes/commercial-font-icon-music-copyright-troll-preflight-shield/sample`). Run a live call for real-time market values.

```json
{
  "website_url": "https://fablehush.com",
  "domain": "example.com",
  "verdict": "BLOCK_LAUNCH_UNLICENSED_WEBFONT_VETO",
  "hard_veto_triggered": false,
  "hard_veto_code": "UNLICENSED_WEBFONT_EMBED_TROLL_VETO",
  "summary": "Illustrative sanitized R85 (WebFont Copyright Preflight) sample report. Call /v1/recipes/commercial-font-icon-music-copyright-troll-preflight-shield for live data.",
  "inventory_summary": {
    "total_font_families_detected": 12,
    "safe_ofl_or_system_count": 12,
    "licensed_cloud_cdn_count": 12,
    "high_risk_proprietary_count": 12,
    "self_hosted_font_files_detected": 12,
    "commercial_font_cdn_in_tech_stack": false
  },
  "detected_fonts": [
    {
      "family": "sample_family",
      "hosting_channel": "SYSTEM_STACK",
      "asset_url": "https://example.com/public-evidence",
      "risk_tier": "SAFE_SYSTEM",
      "matched_foundry": "sample_matched_foundry",
      "recommended_ofl_substitute": "sample_recommended_ofl_substitu"
    }
  ],
  "audit_scope": {
    "covered_assets": [
      "sample_covered_assets_0"
    ],
    "not_covered_requires_manual_clearance": [
      "sample_not_covered_requires_man"
    ],
    "non_font_media_audited": false
  },
  "verdict_rationale": "sample_verdict_rationale",
  "remediation_steps": [
    "sample_remediation_steps_0"
  ],
  "sources": [
    {
      "source": "Live Rendered Webfont Asset Telemetry",
      "kind": "live_market_data",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    },
    {
      "source": "Live Website Typography & CSS Styleguide Probe",
      "kind": "live_market_data",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    },
    {
      "source": "Direct HTML/CSS @font-face & Self-Hosted Asset Probe",
      "kind": "official_live",
      "status": "OK",
      "fetched_at": "2026-12-20T12:00:00.000Z"
    }
  ],
  "meta": {
    "recipe_id": "R85",
    "schema_version": "1.0",
    "generated_at": "2026-12-20T12:00:00.000Z",
    "latency_ms": 2180,
    "cache_hits": 0,
    "sources_succeeded": 4,
    "sources_total": 4,
    "distinct_providers_succeeded": 2,
    "evidence_grade": "MULTI_SOURCE_FULL",
    "report_id": "R85-sample-001"
  }
}
```

## Remote MCP Invocation

```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "method": "tools/call",
  "params": {
    "name": "audit_commercial_site_font_and_media_license_troll_exposure",
    "arguments": {
      "website_url": "https://fablehush.com"
    }
  }
}
```

## Billing & Fail-Closed Contract

- Valid HTTP 200 results debit **25 credits** (`$0.25` list) or settle via x402 Base Mainnet USDC.
- Multi-source verification fails closed with cached/live provenance stamps on every delivered report.
- Validation failures (`400`), auth failures (`401`/`402`), duplicate `Idempotency-Key` (`409`), rate limits (`429`), and unconfigured/unavailable upstream feeds (`503`) always charge **`$0.00`**.
