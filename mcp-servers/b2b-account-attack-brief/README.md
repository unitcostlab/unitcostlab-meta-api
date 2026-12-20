# UnitCostLab — B2B Enterprise Account Attack Brief (Tech Stack × Funding × Hiring × G2) (Remote MCP Server)

Use before outbound enterprise sales or ABM pitches to map a target company tech stack, funding runway, hiring focus and buyer pain. Requires company domain (optional company_name and product_pitch_category). Fuses domain tech-stack detection, Fundable funding, LinkedIn headcount/jobs, G2 reviews and Ahrefs DR into a targeted attack brief. $0.60/call ($0 on errors). Not for KYB supplier sanctions screening or personal lead emails.

Tech stack × Fundable funding × LinkedIn jobs × G2 ABM attack brief — $0.60/call ($0 on errors).

- **MCP Tool Name**: `build_b2b_account_attack_brief`
- **Remote Streamable HTTP MCP Endpoint**: `https://api.unitcostlab.com/mcp/recipes/b2b-account-attack-brief`
- **REST Endpoint**: `POST https://api.unitcostlab.com/v1/recipes/b2b-account-attack-brief`
- **OpenAPI 3.1 Spec**: `https://api.unitcostlab.com/openapi/recipes/b2b-account-attack-brief.json`
- **OAuth 2.1 Discovery (RFC 9728)**: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/recipes/b2b-account-attack-brief`
- **Category**: Trade, Tariffs & Sourcing (`B2B Revenue Intelligence & ABM Research`)
- **Pricing**: $0.60 / call (60 credits) — prepaid API key or pay-per-call Base USDC via x402 (`eip155:8453`); strictly `$0.00` on `400/401/402/409/413/429/503` errors.

## Quick Connect (Claude Desktop / Cursor / Cline / Windsurf)

```json
{
  "mcpServers": {
    "unitcostlab-b2b-account-attack-brief": {
      "url": "https://api.unitcostlab.com/mcp/recipes/b2b-account-attack-brief",
      "headers": {
        "Authorization": "Bearer ama_live_REPLACE_ME"
      }
    }
  }
}
```

Or connect via OAuth 2.1 dynamic client registration (RFC 9728 + RFC 7591 + PKCE S256) directly from Claude Connectors / ChatGPT Apps.

## Input Parameters

- `domain` *(required)* — Target B2B enterprise account website domain (e.g. "datadoghq.com" or "cloudflare.com").
- `company_name` — Optional display or legal name of the target account (defaults to domain label).
- `product_pitch_category` — Optional solution category you are pitching (e.g. "observability", "CRM", "payments") to tailor displacement hooks.
- `active_rfp_notice` — Optional verified active RFP or public procurement notice for this account, which overrides low-priority momentum baselines.

## Get an API Key

- Instant prepaid keys (Starter $10 / Growth $49 / Scale $199, zero monthly fee): https://api.unitcostlab.com/pricing
- Autonomous pay-per-call with Base USDC via x402 (`402 Payment Required` -> `PAYMENT-SIGNATURE`).

## Sample Request (REST)

```bash
curl -X POST https://api.unitcostlab.com/v1/recipes/b2b-account-attack-brief \
  -H "Authorization: Bearer YOUR_UNITCOSTLAB_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"domain":"cloudflare.com","company_name":"Cloudflare","product_pitch_category":"observability"}'
```

## Links

- Documentation & Playground: https://api.unitcostlab.com/docs
- Tool Overview: https://api.unitcostlab.com/recipes/b2b-account-attack-brief
- Standalone Doc Page: https://github.com/unitcostlab/unitcostlab-meta-api/blob/main/docs/recipes/b2b-account-attack-brief.md
- Main Repository: https://github.com/unitcostlab/unitcostlab-meta-api
- Agent Skill (`SKILL.md`): https://github.com/unitcostlab/unitcostlab-meta-api/tree/main/skills/unitcostlab-b2b-account-attack-brief
