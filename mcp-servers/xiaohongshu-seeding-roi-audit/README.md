# UnitCostLab — Xiaohongshu Seeding Authenticity & Taobao Price-Band Audit (Remote MCP Server)

Use when auditing China Xiaohongshu seeding authenticity, store buyer reviews and Taobao/Tmall price-band leakage for a consumer product. Requires Chinese keyword (optional 24-char Xiaohongshu product_id, tmall_only). Fuses Xiaohongshu notes, store SKU details, buyer reviews and Taobao prices into seeding ratio, review risk and ROI verdict. $0.45/call ($0 on errors). Not for US TikTok Shop arbitrage or Amazon FBA landed-cost modeling.

Xiaohongshu notes × store SKU & reviews × Taobao price-band ROI audit — $0.45/call.

- **MCP Tool Name**: `audit_xiaohongshu_seeding_roi`
- **Remote Streamable HTTP MCP Endpoint**: `https://api.unitcostlab.com/mcp/recipes/xiaohongshu-seeding-roi-audit`
- **REST Endpoint**: `POST https://api.unitcostlab.com/v1/recipes/xiaohongshu-seeding-roi-audit`
- **OpenAPI 3.1 Spec**: `https://api.unitcostlab.com/openapi/recipes/xiaohongshu-seeding-roi-audit.json`
- **OAuth 2.1 Discovery (RFC 9728)**: `https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/recipes/xiaohongshu-seeding-roi-audit`
- **Category**: Market, Pricing & Business Identity (`China Consumer & Social Commerce Intel`)
- **Pricing**: $0.45 / call (45 credits) — prepaid API key or pay-per-call Base USDC via x402 (`eip155:8453`); strictly `$0.00` on `400/401/402/409/413/429/503` errors.

## Quick Connect (Claude Desktop / Cursor / Cline / Windsurf)

```json
{
  "mcpServers": {
    "unitcostlab-xiaohongshu-seeding-roi-audit": {
      "url": "https://api.unitcostlab.com/mcp/recipes/xiaohongshu-seeding-roi-audit",
      "headers": {
        "Authorization": "Bearer ama_live_REPLACE_ME"
      }
    }
  }
}
```

Or connect via OAuth 2.1 dynamic client registration (RFC 9728 + RFC 7591 + PKCE S256) directly from Claude Connectors / ChatGPT Apps.

## Input Parameters

- `keyword` *(required)* — Chinese brand or product search term across Xiaohongshu notes, store SKUs and Taobao (e.g. "防晒霜" or "珀莱雅早C晚A").
- `product_id` — Optional 24-character Xiaohongshu store product ID to audit detail and buyer reviews directly.
- `tmall_only` — Set true to restrict Taobao price-band comparison to official Tmall flagship listings (up to 10 results).

## Get an API Key

- Instant prepaid keys (Starter $10 / Growth $49 / Scale $199, zero monthly fee): https://api.unitcostlab.com/pricing
- Autonomous pay-per-call with Base USDC via x402 (`402 Payment Required` -> `PAYMENT-SIGNATURE`).

## Sample Request (REST)

```bash
curl -X POST https://api.unitcostlab.com/v1/recipes/xiaohongshu-seeding-roi-audit \
  -H "Authorization: Bearer YOUR_UNITCOSTLAB_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"keyword":"物理防晒霜","tmall_only":false}'
```

## Links

- Documentation & Playground: https://api.unitcostlab.com/docs
- Tool Overview: https://api.unitcostlab.com/recipes/xiaohongshu-seeding-roi-audit
- Standalone Doc Page: https://github.com/unitcostlab/unitcostlab-meta-api/blob/main/docs/recipes/xiaohongshu-seeding-roi-audit.md
- Main Repository: https://github.com/unitcostlab/unitcostlab-meta-api
- Agent Skill (`SKILL.md`): https://github.com/unitcostlab/unitcostlab-meta-api/tree/main/skills/unitcostlab-xiaohongshu-seeding-roi-audit
