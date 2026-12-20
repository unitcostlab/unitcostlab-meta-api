# UnitCostLab 周期监测 MCP

监测 MCP 为独立的无会话 Streamable HTTP 服务。现有 38 个同步工具继续使用 `/mcp`。聚合监测地址为 `https://api.unitcostlab.com/mcp/monitors`，提供 6 个单次分析工具和 7 个计划工具。每个 `/mcp/monitors/{slug}` 只列出本产品的分析工具和同范围内的 7 个计划工具。Apify 的同步服务不挂载监测。

## 连接和费用

`initialize`、`notifications/initialized`、`ping` 和 `tools/list` 可匿名使用。使用 MCP 客户端连接时，将下方地址填入 Streamable HTTP URL 字段。执行工具时，在客户端凭证管理器配置 `Authorization: Bearer <预付密钥>`，勿把密钥写进链接、参数、报告、脚本或提示词。浏览器跨来源请求会被拒绝。每次 POST 仅发送一个 JSON-RPC 请求。

```sh
curl --fail-with-body https://api.unitcostlab.com/mcp/monitors \
  -H 'Accept: application/json, text/event-stream' \
  -H 'Content-Type: application/json' \
  --data '{"jsonrpc":"2.0","id":1,"method":"tools/list","params":{}}'
```

[公开监测目录](https://api.unitcostlab.com/v1/monitors) 提供免费、可复制的输入样例。实际工具仅分析用户有权提交的去标识快照，不自动联网采样。使用样例调用分析工具也会付费。

| 产品路径末段 | 单次分析工具名 | 成功预览或首次领取每版报告的积分 |
| --- | --- | ---: |
| geo-vs-seo-visibility-monitor | `analyze_geo_vs_seo_visibility_monitor` | 12 |
| funded-hiring-velocity-monitor | `analyze_funded_hiring_velocity_monitor` | 8 |
| sec-rumor-earnings-clock | `analyze_sec_rumor_earnings_clock` | 6 |
| competitor-ad-angle-tracker | `analyze_competitor_ad_angle_tracker` | 8 |
| saas-churn-trigger-digest | `analyze_saas_churn_trigger_digest` | 8 |
| patent-prior-art-timeline | `analyze_patent_prior_art_timeline` | 12 |

## 单次分析

下方为付费请求示例。仅在用户确认本次费用后提交。`confirm_credits` 要等于当前单次价格。为每个独立操作生成唯一的 `idempotency_key`，相同请求重试时沿用原值。如果客户端还传递 `Idempotency-Key` 请求头，其内容必须与参数一致。服务端对已成功付费的重复标识返回 409，不再次扣费，也不缓存单次分析正文。

```json
{
  "jsonrpc": "2.0",
  "id": 2,
  "method": "tools/call",
  "params": {
    "name": "analyze_saas_churn_trigger_digest",
    "arguments": {
      "input": {
        "products": ["a", "b"],
        "samples": [{ "observed_at": "2026-05-01T00:00:00Z", "reports": [] }]
      },
      "confirm_credits": 8,
      "idempotency_key": "example-analysis-001"
    }
  }
}
```

## 创建并维护计划

下方示例免费创建任务。使用其他产品时将 `product` 和 `input` 一起换成该产品目录中的内容。

```json
{
  "jsonrpc": "2.0",
  "id": 3,
  "method": "tools/call",
  "params": {
    "name": "create_monitor_job",
    "arguments": {
      "product": "saas-churn-trigger-digest",
      "input": {
        "products": ["a", "b"],
        "samples": [{ "observed_at": "2026-05-01T00:00:00Z", "reports": [] }]
      },
      "max_credits": 24,
      "interval_hours": 24,
      "retention_days": 14,
      "report_mode": "changes_only"
    }
  }
}
```

| 计划工具 | 参数 | 用途 |
| --- | --- | --- |
| `create_monitor_job` | 见上方示例 | 免费创建，返回 `job_id`。如遇超时先查任务列表，避免重复创建 |
| `list_monitor_jobs` | `{}` | 查询本密钥在当前产品范围内的未过期任务 |
| `get_monitor_job` | `job_id` | 查询状态、可领版本、`reports[].claim_credits` 和剩余预算 |
| `append_monitor_samples` | `job_id`、`samples` | 免费上传同一口径的新样本 |
| `pause_monitor_job` | `job_id` | 暂停分析，保留原到期日 |
| `resume_monitor_job` | `job_id` | 在原预算内恢复分析 |
| `claim_monitor_report` | `job_id`、`version`、`confirm_credits` | 用户明确同意后按该版 `claim_credits` 领取。重领该版时填 0 |

`changes_only` 先生成基线，再为发现变化或覆盖变化生成新版本。`max_credits` 限制该任务累计报告费用，单次分析另计。超过预算无法继续生成版本。任务数据属于创建时使用的密钥，且受产品路径限制。

成功结果可从 `result.structuredContent` 或 `result.content[0].text` 读取。执行失败先检查 HTTP 状态、JSON-RPC 错误和 `result.isError`，对应 REST 错误含 `http_status`。遇到交付未确认、网络超时或身份错误时，勿自动生成新的扣费标识。报告可先核对领取状态再重领。

[任务接口与限制](https://api.unitcostlab.com/openapi/monitors.json) · [定时工作流与领取说明](./monitor-workflows/README.md) · [11 个免费样例与 33 份模板](../ops/monitor-distribution/README.md)
