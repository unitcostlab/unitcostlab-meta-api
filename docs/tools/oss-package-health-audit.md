# #11 OSS Health

[Catalog](../tools/) · [Home](../../README.md)

Use before installing 1–10 direct npm or PyPI packages to screen OSV CVEs, SPDX copyleft licenses, deprecation/slopsquatting, and OpenSSF Scorecard via deps.dev. Supply packages array (ecosystem npm/pypi, name, exact version or candidate upgrades). Returns next_action, CVE/license blocks, and nearest approved stable upgrade. $0.04/call ($0 on errors). Direct packages only; excludes transitive dependency trees.

Check the date and coverage of each source in the response. Some checks require caller-supplied evidence.

- REST · `POST https://api.unitcostlab.com/v1/oss-package-health-audit`
- [Single-tool MCP](https://api.unitcostlab.com/mcp/oss-package-health-audit) · `audit_oss_package_health`
- [OpenAPI](https://api.unitcostlab.com/openapi/oss-package-health-audit.json) · [MCP setup](../../mcp-servers/oss-package-health-audit/README.md) · [Agent skill](../../skills/unitcostlab-oss-package-health-audit/SKILL.md)
- [Apify publisher](https://apify.com/unitcostlab) (check individual listings)

## Input parameters

See the [request schema](https://api.unitcostlab.com/openapi/oss-package-health-audit.json) for nested fields and conditional requirements. Fields marked “conditional or optional” can depend on other inputs.

| Field | Type | Required | Constraints | Description |
| --- | --- | --- | --- | --- |
| `release_checks` | object | conditional or optional | — | Supplement the package gate with caller-provided release evidence. Package indexes are zero-based. |
| `packages` | array | conditional or optional | minItems 1, maxItems 10 | Up to ten exact releases. Omit for explicit live npm lock checks to screen registry defaults for blocked pins in remaining slots. |
| `npm_lock` | object | conditional or optional | — | Raw package-lock.json v2 or v3, up to 128 paths. Supply node_version and explicitly opt in or out of live lookup. Public npm only, omit all secrets. Test one direct replacement at a time. |
| `npm_evidence` | object | conditional or optional | — | Offline with npm_lock, omit packages. One small public npm packument (registry, registry_at), paired OSV querybatch (osv_request, osv_response, osv_at), optional deps_dev {checked_at,versionbatch,projectbatch}. Include the locked version. Times use ISO offsets. No tokens. |
| `node_version` | string | conditional or optional | maxLength 64 | Target Node.js runtime version (e.g., 22.12.0) to check engine compatibility for npm packages. |
| `python_version` | string | conditional or optional | maxLength 64 | Target Python runtime version (e.g., 3.12) to check Requires-Python compatibility for PyPI packages. |
| `allow_copyleft` | boolean | conditional or optional | default false | Set false (default) to flag GPL/AGPL/LGPL copyleft SPDX licenses as policy violations. |
| `max_stale_days` | integer | conditional or optional | minimum 30, maximum 3650, default 730 | Maximum acceptable days since last release before flagging a package as stale/unmaintained. |
| `min_openssf_score` | number | conditional or optional | minimum 0, maximum 10, default 4.5 | Minimum acceptable OpenSSF Scorecard score (0–10) from deps.dev. |
| `include_live_lookup` | boolean | conditional or optional | — | Defaults to true. Set false for caller snapshots only. Never submit private names for live checks. |
| `extended_report` | boolean | conditional or optional | default false | Allow up to 16 KiB for a large batch. The default is 6 KiB. Unrepresentable reports return 413 without a charge. |
| `live_lookup` | boolean | conditional or optional | — | Legacy alias for include_live_lookup. |
| `license_policy` | string | conditional or optional | — | Legacy alias for allow_copyleft=false. |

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
