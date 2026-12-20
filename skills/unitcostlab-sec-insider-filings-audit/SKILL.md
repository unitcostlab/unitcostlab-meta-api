---
name: unitcostlab-sec-insider-filings-audit
description: "Use when checking US insider buying or selling against SEC EDGAR Form 4, 8-K, 10-Q and 10-K disclosures. Supply one ticker or SEC CIK. Returns sampled 90-day net USD, insider clusters, filing links and, when available, Reddit sentiment divergence. $0.25/call ($0 on errors). No investment advice, RSU coverage or 10b5-1 classification. Reddit sentiment is optional and may be unavailable."
homepage: https://api.unitcostlab.com/recipes/sec-insider-filings-audit
metadata:
  author: UnitCostLab
  version: "2.0.0"
  pricing_usd: "0.25"
  mcp_url: https://api.unitcostlab.com/mcp/recipes/sec-insider-filings-audit
  openapi_url: https://api.unitcostlab.com/openapi/recipes/sec-insider-filings-audit.json
---

# SEC Insider Filings

Use when checking US insider buying or selling against SEC EDGAR Form 4, 8-K, 10-Q and 10-K disclosures. Supply one ticker or SEC CIK. Returns sampled 90-day net USD, insider clusters, filing links and, when available, Reddit sentiment divergence. $0.25/call ($0 on errors). No investment advice, RSU coverage or 10b5-1 classification.

**Verified call**. Reddit sentiment is optional and may be unavailable. Required source failures may return HTTP 503 at no charge. Optional evidence can be missing.

Use `sec_insider_filings_audit` with [Streamable HTTP](https://api.unitcostlab.com/mcp/recipes/sec-insider-filings-audit) or send `POST https://api.unitcostlab.com/v1/recipes/sec-insider-filings-audit`. Store the UnitCostLab prepaid key in the client's credential store and send it as a Bearer token. Obtain approval before a billable call.

[Parameters](https://github.com/unitcostlab/unitcostlab-meta-api/blob/main/docs/recipes/sec-insider-filings-audit.md) · [OpenAPI](https://api.unitcostlab.com/openapi/recipes/sec-insider-filings-audit.json) · [Pricing](https://api.unitcostlab.com/pricing)

## Example request body

```json
{
  "ticker": "AAPL"
}
```
