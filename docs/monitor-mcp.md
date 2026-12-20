# UnitCostLab 周期监测 MCP

监测 MCP 为独立的无会话 Streamable HTTP 服务。v2 的 50 个配方和 16 个官方数据工具可在 `/mcp` 单次调用。周期监测使用 `https://api.unitcostlab.com/mcp/monitors`，提供 6 个快照分析工具和 7 个计划工具。每个 `/mcp/monitors/{slug}` 只列出本产品的分析工具和同范围内的 7 个计划工具。Apify 的同步服务不挂载监测。

## 连接和费用

`initialize`、`notifications/initialized`、`ping` 和 `tools/list` 可匿名使用。使用 MCP 客户端连接时，将下方地址填入 Streamable HTTP URL 字段。执行工具时，在客户端凭证管理器配置 `Authorization: Bearer <预付密钥>`，勿把密钥写进链接、参数、报告、脚本或提示词。浏览器跨来源请求会被拒绝。每次 POST 仅发送一个 JSON-RPC 请求。

```sh
curl --fail-with-body https://api.unitcostlab.com/mcp/monitors \
  -H 'Accept: application/json, text/event-stream' \
  -H 'Content-Type: application/json' \
  --data '{"jsonrpc":"2.0","id":1,"method":"tools/list","params":{}}'
```

[监测目录](https://api.unitcostlab.com/v1/monitors) 的 `products[].recipe` 给出配方输入约束、价格、覆盖边界和 `job_example`。先核对目标实例的 `recipe_runner_configured`，该标志仅说明运行器已配置，无法保证每个来源成功。下方是 v2 契约，部署状态以实例的目录响应为准。示例展示免费，提交实际执行会计费。

### 定时取数

| 监测产品 | 配方 | 最少输入 | 每次成功的积分 |
| --- | --- | --- | ---: |
| competitor-ad-angle-tracker | R03 广告与落地页 | `brand_or_domain` | 20 |
| geo-vs-seo-visibility-monitor | R04 搜索排名和 AI 引用 | `brand_domain`、`queries` | 25 |
| saas-churn-trigger-digest | R07 SaaS 续约信号 | `domain` | 25 |
| sec-rumor-earnings-clock | R08 SEC 披露和内幕人交易 | `ticker` 或 `cik` | 25 |
| patent-prior-art-timeline | R11 专利和文献 | `query` | 20 |
| funded-hiring-velocity-monitor | R12 招聘与融资 | `domain` | 20 |

创建前确认监测对象、频率、每次成功费用和总预算。下例授权每次 20 积分，最多成功 3 次。首轮创建后即可调度。创建、状态查询、执行失败和配方报告领取均为 0 积分。执行成功但无变化也会扣费，`changes_only` 只控制是否生成新报告。默认 `all_updates` 每次成功均保存版本。

```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "method": "tools/call",
  "params": {
    "name": "create_monitor_job",
    "arguments": {
      "source": "recipe",
      "product": "competitor-ad-angle-tracker",
      "input": { "brand_or_domain": "ridge.com" },
      "interval_hours": 24,
      "retention_days": 14,
      "confirm_credits": 20,
      "max_credits": 60,
      "report_mode": "changes_only"
    }
  }
}
```

用 `get_monitor_job` 查看 `last_outcome`、`spent_credits`、`budget_slots_left` 和 `reports`。用 `claim_monitor_report` 传入 `job_id`、`version` 和 `confirm_credits: 0`。首版建立基线，后续版本的 `change.comparison` 展示相对于上一版的变化字段、数值差和未列字段数。时间戳、延迟和缓存命中不算变化。取数失败不会覆盖基线，后续恢复时检查 `coverage_complete`、`sources` 和配方披露的限制。部分可选来源缺测仍可能产生有效收费结果。公开信号不能证明客户流失、实际广告支出或融资因果关系。

### 授权快照

旧任务延用原配置、版本及价格。新建此类任务省略 `source` 和 `confirm_credits`。仅提交有权使用的去标识快照。快照任务不会自动取数，单次分析和首次领取独立计费。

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

## 创建快照计划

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
| `append_monitor_samples` | `job_id`、`samples` | 仅快照计划可免费追加同一口径的新样本 |
| `pause_monitor_job` | `job_id` | 暂停分析，保留原到期日 |
| `resume_monitor_job` | `job_id` | 在原预算内恢复分析 |
| `claim_monitor_report` | `job_id`、`version`、`confirm_credits` | 用户明确同意后按该版 `claim_credits` 领取。重领该版时填 0 |

`changes_only` 先生成基线，再为发现变化或覆盖变化生成新版本。`max_credits` 限制配方成功执行费用或快照报告费用，单次分析另计。剩余预算不足一次时进入 `PAUSED_BUDGET_CAP`。账户余额不足的配方任务会跳过本轮取数，显示 `INSUFFICIENT_CREDITS`。任务数据属于创建时使用的密钥，且受产品路径限制。

成功结果可从 `result.structuredContent` 或 `result.content[0].text` 读取。执行失败先检查 HTTP 状态、JSON-RPC 错误和 `result.isError`，对应 REST 错误含 `http_status`。遇到交付未确认、网络超时或身份错误时，勿自动生成新的扣费标识。报告可先核对领取状态再重领。

[详细限制与任务生命周期](https://api.unitcostlab.com/monitors)
