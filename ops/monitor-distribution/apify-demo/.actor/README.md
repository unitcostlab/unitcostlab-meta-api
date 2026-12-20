# UnitCostLab monitor examples

Explore eleven sample reports across six monitors. Use this Actor to compare input shapes, inspect example results, and get an API request body and an MCP connection URL.

**No UnitCostLab key or credits are required.** Apify may charge for compute and storage. Real analysis and ongoing monitoring use separate prepaid UnitCostLab services. This Actor does not collect data or run paid checks.

## Choose an example

Leave the defaults to export all eleven bundled examples. Choose a monitor for its examples, or a scenario for one report.

| Product | Scenario IDs |
| --- | --- |
| AI citations and search rankings | B001, B073 |
| Hiring after funding or a federal award | B009, B010 |
| SEC filings and earnings dates | B067, B046, B098 |
| Competitor ads and brand search | B016, B091 |
| SaaS churn and switching reasons | B008 |
| Patents and prior art | B036 |

```json
{"example":"B008","source":"bundled"}
```

Use `bundled` for a reproducible offline sample or `published` to fetch the selected public examples with unauthenticated GET requests to api.unitcostlab.com. The latter option fails if a public example cannot be confirmed. Both modes use only built-in examples. Do not send personal data, keys, credentials, or custom URLs.

## Read the output

Each default dataset item has a question, complete sample input, sample result, browser guide, free GET URL, MCP discovery request, and a separate example REST body. The OUTPUT record contains counts and credits used. `credits_charged` is always zero. `paid_analysis_credits` is the price of a separate real analysis on the UnitCostLab gateway.

## Connect your own workflow

Open the `guide` link for a product or use [the public catalog](https://api.unitcostlab.com/v1/monitors). Connect the `mcp_url` to a Streamable HTTP client and request `tools/list` for free. Paid analyses require an authorized, de-identified snapshot and a prepaid key configured privately in your own client. The Actor never takes this key or submits sample requests on your behalf.
