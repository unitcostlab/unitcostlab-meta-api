For multi-source checks, see [UnitCostLab Live-Data Recipes](https://apify.com/unitcostlab/unitcostlab-live-data-recipes).

# UnitCostLab Software, Mobile & Research $0.04–$0.05

Connect to `/mcp` for all 5 tools. In Standby, authenticate with an Apify token. Call `tools/list` to check required fields or read `GET /openapi.json`. For REST, send just the payload object to the chosen endpoint.

## Dataset Run example

Choose a tool in Apify Console or submit an input object like this. Replace the example with your own request.

```json
{
  "tool": "audit_oss_package_health",
  "payload": {
    "allow_copyleft": false,
    "max_stale_days": 730,
    "include_live_lookup": false,
    "packages": [
      {
        "ecosystem": "npm",
        "name": "synthetic-schema-demo",
        "version": "3.24.2",
        "provided_metadata": {
          "latest_version": "3.24.2",
          "license": "MIT",
          "last_published_date": "2026-02-10",
          "deprecated": false,
          "maintainer_count": 4,
          "openssf_score": 7.4,
          "known_vulns": []
        }
      },
      {
        "ecosystem": "npm",
        "name": "synthetic-legacy-pdf-demo",
        "version": "1.0.2",
        "provided_metadata": {
          "latest_version": "1.0.2",
          "license": "AGPL-3.0-only",
          "last_published_date": "2022-04-15",
          "deprecated": true,
          "maintainer_count": 1,
          "openssf_score": 3.1,
          "known_vulns": [
            {
              "id": "GHSA-demo-9912",
              "severity": "HIGH",
              "fixed_version": "2.0.0"
            }
          ]
        }
      }
    ]
  }
}
```

A successful run writes one Dataset item with tool, route, verdict, price_usd, credits_charged, latency_ms and output. The OUTPUT record summarizes delivery. If settlement is unconfirmed, check the Actor run before retrying.

## Choose a tool

| ID | MCP tool | REST route | PPE units | Task and input |
| --- | --- | --- | --- | --- |
| #11 | `audit_oss_package_health` | `POST /v1/oss-package-health-audit` | 4 credits (`$0.04`) | Audit exact npm/PyPI package versions for OSV CVEs, SPDX copyleft policy & deps.dev health. Supply packages array (ecosystem npm/pypi, name, exact version or candidate upgrades). |
| #17 | `check_citation_freshness` | `POST /v1/citation-freshness-check` | 5 credits (`$0.05`) | Prioritize repairs for broken links, changed quotes and drifted figures across 1–10 web citations. Supply 1–10 URL or snapshot citations with optional quotes or figures. |
| #23 | `academic_citation_integrity` | `POST /v1/academic-citation-integrity` | 5 credits (`$0.05`) | Audit academic DOIs and JATS proofs for retractions, errata, trials and press holds. Send works with up to 10 DOIs and live=true, or a JATS proof with registry evidence. |
| #26 | `app_market_review_triage` | `POST /v1/app-market-review-triage` | 5 credits (`$0.05`) | Fetch iOS reviews by app ID or triage App Store and Google Play release complaints. Send app_id with live_ios_reviews country codes, stores or rollout data. |
| #32 | `ai_site_readiness_audit` | `POST /v1/ai-site-readiness-audit` | 5 credits (`$0.05`) | Audit robots.txt, llms.txt, redirects, canonicals, sitemaps & JSON-LD for AI crawler readiness. Supply domain (plus live=true for public probes or an offline snapshot object). |

## Billing

One `unitcost-credit` costs $0.01. Each successful tool call costs $0.04–$0.05, as listed above. Standby charges after validating the result. Dataset Runs charge after the item is written. Discovery, invalid input, required-source outages and failed Dataset writes incur no PPE charge.
