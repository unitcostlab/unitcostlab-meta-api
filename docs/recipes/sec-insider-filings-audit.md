# R08 SEC Insider Filings

[Catalog](../tools/) · [Home](../../README.md)

Use when checking US insider buying or selling against SEC EDGAR Form 4, 8-K, 10-Q and 10-K disclosures. Supply one ticker or SEC CIK. Returns sampled 90-day net USD, insider clusters, filing links and, when available, Reddit sentiment divergence. $0.25/call ($0 on errors). No investment advice, RSU coverage or 10b5-1 classification.

**Verified call**. Reddit sentiment is optional and may be unavailable. Required source failures may return HTTP 503 at no charge. Optional evidence can be missing.

- REST · `POST https://api.unitcostlab.com/v1/recipes/sec-insider-filings-audit`
- [Single-tool MCP](https://api.unitcostlab.com/mcp/recipes/sec-insider-filings-audit) · `sec_insider_filings_audit`
- [OpenAPI](https://api.unitcostlab.com/openapi/recipes/sec-insider-filings-audit.json) · [MCP setup](../../mcp-servers/sec-insider-filings-audit/README.md) · [Agent skill](../../skills/unitcostlab-sec-insider-filings-audit/SKILL.md)
- [Apify publisher](https://apify.com/unitcostlab) (check individual listings)

## Input parameters

See the [request schema](https://api.unitcostlab.com/openapi/recipes/sec-insider-filings-audit.json) for nested fields and conditional requirements. Fields marked “conditional or optional” can depend on other inputs.

| Field | Type | Required | Constraints | Description |
| --- | --- | --- | --- | --- |
| `ticker` | string | conditional or optional | — | US ticker, e.g. AAPL or BRK-B. Give exactly one of ticker or cik. |
| `cik` | string | conditional or optional | — | Issuer SEC CIK, 1–10 decimal digits, with or without leading zeros. Omit when using ticker. |

## Example request body

```json
{
  "ticker": "AAPL"
}
```
