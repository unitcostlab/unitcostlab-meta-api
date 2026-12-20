---
name: unitcostlab-oss-package-health-audit
description: "Use before installing 1–10 direct npm or PyPI packages to screen OSV CVEs, SPDX copyleft licenses, deprecation/slopsquatting, and OpenSSF Scorecard via deps.dev. Supply packages array (ecosystem npm/pypi, name, exact version or candidate upgrades). Returns next_action, CVE/license blocks, and nearest approved stable upgrade. $0.04/call ($0 on errors). Direct packages only; excludes transitive dependency trees."
homepage: https://api.unitcostlab.com/tools/oss-package-health-audit
metadata:
  author: UnitCostLab
  version: "2.0.0"
  pricing_usd: "0.04"
  mcp_url: https://api.unitcostlab.com/mcp/oss-package-health-audit
  openapi_url: https://api.unitcostlab.com/openapi/oss-package-health-audit.json
---

# OSS Health

Use before installing 1–10 direct npm or PyPI packages to screen OSV CVEs, SPDX copyleft licenses, deprecation/slopsquatting, and OpenSSF Scorecard via deps.dev. Supply packages array (ecosystem npm/pypi, name, exact version or candidate upgrades). Returns next_action, CVE/license blocks, and nearest approved stable upgrade. $0.04/call ($0 on errors). Direct packages only; excludes transitive dependency trees.

Check the date and coverage of each source in the response. Some checks require caller-supplied evidence.

Use `audit_oss_package_health` with [Streamable HTTP](https://api.unitcostlab.com/mcp/oss-package-health-audit) or send `POST https://api.unitcostlab.com/v1/oss-package-health-audit`. Store the UnitCostLab prepaid key in the client's credential store and send it as a Bearer token. Obtain approval before a billable call.

[Parameters](https://github.com/unitcostlab/unitcostlab-meta-api/blob/main/docs/tools/oss-package-health-audit.md) · [OpenAPI](https://api.unitcostlab.com/openapi/oss-package-health-audit.json) · [Pricing](https://api.unitcostlab.com/pricing)

## Example request body

```json
{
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
```
