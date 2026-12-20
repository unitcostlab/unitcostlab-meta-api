# UnitCostLab — DevSecOps, Mobile & RAG

iOS/Android SDK privacy manifests, npm/PyPI OSV & license gating, and web citation freshness audits.

## Included Deterministic Tools (7)

| MCP Tool | REST Endpoint | Apify PPE Cost (`unitcost-credit`) | Typical Latency |
| --- | --- | --- | --- |
| `check_app_sdk_privacy_diff` | `POST /v1/app-sdk-privacy-diff` | 12 credits (`$0.12`) | <25ms deterministic |
| `audit_oss_package_health` | `POST /v1/oss-package-health-audit` | 4 credits (`$0.04`) | <25ms offline / <3s live OSV+registry |
| `check_citation_freshness` | `POST /v1/citation-freshness-check` | 5 credits (`$0.05`) | <25ms offline / <5s bounded parallel live fetch |
| `academic_citation_integrity` | `POST /v1/academic-citation-integrity` | 5 credits (`$0.05`) | <2s snapshot |
| `app_market_review_triage` | `POST /v1/app-market-review-triage` | 5 credits (`$0.05`) | <2s snapshot |
| `oss_major_upgrade_risk` | `POST /v1/oss-major-upgrade-risk` | 4 credits (`$0.04`) | <2s snapshot |
| `ai_site_readiness_audit` | `POST /v1/ai-site-readiness-audit` | 5 credits (`$0.05`) | <2s snapshot |

## Usage Modes on Apify

1. **Standby Mode (Remote MCP & REST)**: Connect any MCP client to `/mcp` or send JSON `POST` requests to the routes above.
2. **Standard Run / Apify Public Tasks**: Pass `{ "tool": "<mcp_tool>", "payload": { ... } }` in Actor Input to receive a structured Dataset item.

## Billing Guarantee

- Billed strictly via Apify Pay-Per-Event (`unitcost-credit` at `$0.01` per credit) **only after a successful result**.
- Validation errors (`HTTP 400`) and external upstream outages (`HTTP 503`) are **never charged**.
