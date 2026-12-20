# UnitCostLab 招聘投放核验

## 本地复验

在工程根目录运行下面两项测试。测试使用内存账本、固定时间和模拟的上游响应，调用本地进程中的已注册路由。无需访问外网、提供密钥或启动服务器。

```sh
LEDGER_DB_PATH=:memory: HTS_DB_PATH=:memory: MONITOR_WEBHOOKS_JSON="" LOG_SILENT=1 NODE_ENV=test X402_ENABLED=false \
  node --import tsx --test --test-name-pattern='live placement joins|one authorized Storefront' tests/double-g07.test.ts
```

两项均应通过。第一项包括正常投放、预算重算、关闭或不可操作的表单、异站链接、残缺看板、异版详情、错误响应类型、重定向和超时。第二项复验广告承诺与同店结账数据。

## 依据公开职位核定可投范围

`POST /v1/job-board-verify` 选择 `ats_provider=greenhouse`，指定官方板号、数字职位号和 `placement` 即可。下例对应本地桩的固定时钟，实际使用时应选择将来的投放时间，确认雇主控制该看板。若还要核对第三方刊登的雇主或标题，可传 `company_name` 和 `claimed_title`。省略时只核该官方职位，不声称已对照第三方描述。

```json
{
  "ats_provider": "greenhouse",
  "ats_board_token": "acme",
  "claimed_job_id": "45",
  "placement": {
    "starts_at": "2026-12-20T12:00:00Z",
    "ends_at": "2026-12-20T20:00:00Z",
    "regions": ["US-NY", "US-CO"],
    "budget_cents": 8001
  }
}
```

服务端仅以板号和职位号构造 HTTPS GET。先读 `boards-api.greenhouse.io` 看板，再读同一职位在 `boards.greenhouse.io` 或 `job-boards.greenhouse.io` 的申请页，最后回查官方详情。看板与详情的修订时间、职位号、链接及正文需自洽。申请页须能绑定同一职位与版本。不会把广告预算、投放地区、人员信息或用户 URL 发送给上游。无重定向、无共享缓存、无表单提交，每次最多 3 次请求，每次超时 3500 毫秒、上限 384 KiB，整组观测超过 15 秒作废。

`decision.placement` 返回投放边界。示例中 CO 被排除，截止为 18:00 UTC。按各地区、各时段均匀分配原预算，单次向下取整。上限为 8001 × 1/2 × 6/8 取整后 3000 分，保留 5001 分。省略预算仍返回地区与时段。不会发起扣款或下单。

- `RESTRICT` 表示原排期不可直接执行。把地区改为 `allowed`，结束时间取 `stop_at` 与非空 `recheck_at` 中较早者，预算最多采用 `max_spend_cents`，再提交复核。本例改为仅 NY、18:00 截止、3000 分后返回 `RELEASE`。
- `RELEASE` 只涵盖本次核验的时段与地区。表单可见并不保证成功投递或雇主实际录用。核验窗口最长为观测后 24 小时，截止时刻本身不包含在可投时段内。
- `BLOCK` 或 `HOLD` 时有预算则全额保留。已关闭或无可投地区拦截。缺少精确截止时间、看板不全、无法确认可用按钮等情况须补证。折叠区可展开后重新取证。
- 参数错配返回 400。上游失败、返回异站、抓取不完整或版本冲突返回 503。成功报告包括停判报告按原契约收 6 点，400 和 503 不扣点。

若已有去标识原件，可继续提供 `greenhouse.board_json`、`greenhouse.captured_at`、可选 `detail_json`、`as_of_at`、同版 `official_page_html` 及雇主、标题、板号、职位号。此路不发出请求。关闭 `include_live_lookup` 且没有完整来源时不会转向其他网站。
