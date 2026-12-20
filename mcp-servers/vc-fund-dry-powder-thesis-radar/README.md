# UnitCostLab — VC Fund Dry Powder, Recent Deals & Thesis Fit Radar (Remote MCP Server)

Use before pitching VCs to identify funds with freshly closed dry powder, verify lead-deal pace and check sector thesis alignment. Requires investor_name (optional stage, industry, country, closed_since). Fuses FundMomentum closes, Fundable investor profiles, Surf portfolio lead deals, YC partners and SEC Form D into a fundraising fit verdict. $0.75/call ($0 on errors). Not for evaluating an individual startup target or auditing public-market hedge fund 13F/13D filings.

FundMomentum × Fundable × Surf × YC × SEC Form D VC dry powder & thesis radar — $0.75/call.

- **MCP Tool Name**: `scan_vc_fund_dry_powder_thesis`
- **Remote Streamable HTTP MCP Endpoint**: `https://api.unitcostlab.com/mcp/recipes/vc-fund-dry-powder-thesis-radar`
- **REST Endpoint**: `POST https://api.unitcostlab.com/v1/recipes/vc-fund-dry-powder-thesis-radar`
- **OpenAPI 3.1 Spec**: `https://api.unitcostlab.com/openapi/recipes/vc-fund-dry-powder-thesis-radar.json`
- **OAuth 2.1 Discovery (RFC 9728)**: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/recipes/vc-fund-dry-powder-thesis-radar`
- **Category**: Trade, Tariffs & Sourcing (`Fundraising Intelligence & VC Investor Targeting`)
- **Pricing**: $0.75 / call (75 credits) — prepaid API key or pay-per-call Base USDC via x402 (`eip155:8453`); strictly `$0.00` on `400/401/402/409/413/429/503` errors.

## Quick Connect (Claude Desktop / Cursor / Cline / Windsurf)

```json
{
  "mcpServers": {
    "unitcostlab-vc-fund-dry-powder-thesis-radar": {
      "url": "https://api.unitcostlab.com/mcp/recipes/vc-fund-dry-powder-thesis-radar",
      "headers": {
        "Authorization": "Bearer ama_live_REPLACE_ME"
      }
    }
  }
}
```

Or connect via OAuth 2.1 dynamic client registration (RFC 9728 + RFC 7591 + PKCE S256) directly from Claude Connectors / ChatGPT Apps.

## Input Parameters

- `investor_name` *(required)* — Target VC firm or lead investor name to profile across Fundable, Surf portfolio and SEC Form D (e.g. "a16z", "Sequoia Capital", "Paradigm").
- `stage` — Startup fundraising stage filter for FundMomentum dry-powder matching (default "seed").
- `industry` — Vertical thesis filter for FundMomentum recently closed VC funds (default "ai_ml").
- `country` — Optional full country name for FundMomentum (e.g. "United States", "United Kingdom", NOT ISO codes).
- `closed_since` — Optional YYYY-MM-DD floor for recently closed VC funds with fresh dry powder.

## Get an API Key

- Instant prepaid keys (Starter $10 / Growth $49 / Scale $199, zero monthly fee): https://api.unitcostlab.com/pricing
- Autonomous pay-per-call with Base USDC via x402 (`402 Payment Required` -> `PAYMENT-SIGNATURE`).

## Sample Request (REST)

```bash
curl -X POST https://api.unitcostlab.com/v1/recipes/vc-fund-dry-powder-thesis-radar \
  -H "Authorization: Bearer YOUR_UNITCOSTLAB_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"investor_name":"a16z","stage":"seed","industry":"ai_ml","country":"United States"}'
```

## Links

- Documentation & Playground: https://api.unitcostlab.com/docs
- Tool Overview: https://api.unitcostlab.com/recipes/vc-fund-dry-powder-thesis-radar
- Standalone Doc Page: https://github.com/unitcostlab/unitcostlab-meta-api/blob/main/docs/recipes/vc-fund-dry-powder-thesis-radar.md
- Main Repository: https://github.com/unitcostlab/unitcostlab-meta-api
- Agent Skill (`SKILL.md`): https://github.com/unitcostlab/unitcostlab-meta-api/tree/main/skills/unitcostlab-vc-fund-dry-powder-thesis-radar
