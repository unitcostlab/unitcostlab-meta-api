# R01 ASIN Profit & Compliance

[Catalog](../tools/) · [Home](../../README.md)

Use when auditing an Amazon ASIN for FBA sourcing, live BuyBox competition, FBA size-tier cliffs, US tariffs, CPSC/listing risks, and max FOB. Supply a 10-char Amazon asin (optional unit_fob_usd, alibaba_1688_url, hts_code, include_reviews). Fuses live Amazon product/offers/reviews with USITC tariffs, FBA cliffs & compliance into a GO/NEGOTIATE/HOLD verdict. $0.20/call ($0 on errors). Does not guess live data; $0 HTTP 503 on feed outage.

**Verified call**. Required source failures may return HTTP 503 at no charge. Optional evidence can be missing.

- REST · `POST https://api.unitcostlab.com/v1/recipes/amazon-asin-profit-compliance`
- [Single-tool MCP](https://api.unitcostlab.com/mcp/recipes/amazon-asin-profit-compliance) · `analyze_amazon_asin_profit_compliance`
- [OpenAPI](https://api.unitcostlab.com/openapi/recipes/amazon-asin-profit-compliance.json) · [MCP setup](../../mcp-servers/amazon-asin-profit-compliance/README.md) · [Agent skill](../../skills/unitcostlab-amazon-asin-profit-compliance/SKILL.md)
- [Apify publisher](https://apify.com/unitcostlab) (check individual listings)

## Input parameters

See the [request schema](https://api.unitcostlab.com/openapi/recipes/amazon-asin-profit-compliance.json) for nested fields and conditional requirements. Fields marked “conditional or optional” can depend on other inputs.

| Field | Type | Required | Constraints | Description |
| --- | --- | --- | --- | --- |
| `asin` | string | yes | — | 10-character Amazon ASIN to evaluate (e.g. B0F3PQHWTZ). |
| `amazon_domain` | string | conditional or optional | default "amazon.com", enum ["amazon.com", "amazon.ca", "amazon.co.uk", "amazon.de", "amazon.co.jp"] | Target Amazon marketplace domain (default: amazon.com). |
| `origin_country` | string | conditional or optional | default "CN", enum ["CN", "HK"] | Manufacturing/export origin country for 2026 US tariff stacking (CN or HK). |
| `unit_fob_usd` | number | conditional or optional | maximum 100000, exclusiveMinimum 0 | Optional known factory FOB cost per unit in USD. Omit to compute max allowable FOB or pull from alibaba_1688_url. |
| `alibaba_1688_url` | string | conditional or optional | format "uri" | Optional 1688.com product URL to fetch live Chinese factory tier pricing via Monid. |
| `hts_code` | string | conditional or optional | — | Optional 6/8/10-digit USITC HTSUS tariff code. If omitted, inferred from live Amazon product title. |
| `quantity` | integer | conditional or optional | minimum 1, maximum 500000, default 500 | Planned purchase order quantity for landed duty and CBP MPF/HMF modeling (default: 500). |
| `target_margin_pct` | number | conditional or optional | minimum 1, maximum 85, default 25 | Target net contribution margin percentage used to reverse-solve max allowable FOB (default: 25). |
| `referral_fee_pct` | number | conditional or optional | minimum 1, maximum 45, default 15 | Amazon marketplace referral fee percentage (default: 15). |
| `include_reviews` | boolean | conditional or optional | default false | Set true to also fetch live Amazon customer reviews via Monid and cluster return/defect pain points. |

## Example request body

```json
{
  "asin": "B0F3PQHWTZ",
  "amazon_domain": "amazon.com",
  "origin_country": "CN",
  "quantity": 500,
  "target_margin_pct": 25,
  "include_reviews": false
}
```
