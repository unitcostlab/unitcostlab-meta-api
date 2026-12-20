# UnitCostLab 工具可发现性与首调转化标准规范

2026-12-20 · v2.0.0 · [项目章程](../CHARTER.md) · [品牌与开发约定](../AGENTS.md) · [产品清单](DATA_PRODUCTS.md) · [矩阵开发指南](MATRIX_DEVELOPMENT.md) · [分发验收](PHASE3_LAUNCH_RUNBOOK.md)

目标是让用户和 Agent 判断工具能做什么、值不值得付费、最少提供什么，以及结果可用于哪些决策。业务指标为每千次相关需求带来的有效付费调用数。离线检索成绩单独记录。

## 1. 工具集合与事实源

| MCP 入口 | 成员 | 单工具入口 | 选型用例 | 正例 / 反例 |
| --- | --- | --- | --- | --- |
| `/mcp` | 12 个实时配方和 16 个官方数据底座 | 按产品类型选择下方入口 | [全集](../evals/tool-selection-eval.json) | 96 / 28 |
| `/mcp/recipes` | R01 至 R12，含招聘与融资信号 | `/mcp/recipes/:slug` | [配方](../evals/recipes-selection-eval.json) | 48 / 12 |
| `/mcp/pack/data` | 16 个官方数据底座 | `/mcp/:slug` | [底座](../evals/data-lookups.json) | 48 / 16 |

- 配方以 [RECIPES](../src/recipes/index.ts) 和每个配方的 `discoverability`、输入与输出 Schema 为准。官方底座以 [目录](../src/core/catalog.ts)、[结构化文案](../src/core/discoverability-data.ts)及[渠道编译器](../src/core/discoverability.ts)为准。相同工具的标识、路由、价格和输入契约跨渠道一致。
- 6 个异步监测通过自己的监测入口提供。监测、账户、健康检查等辅助操作不计入 28 个同步工具。已移除工具和原型不得出现在候选集合、对照工具或用例中。
- 请求用一个对象标识和必要筛选条件描述配方任务。具体工具应写明附加必需项，例如 R04 还需 1 至 3 个检索词。历史比较若依赖基线，应明确说明。只有实际启用的在线来源可以宣称实时取数。
- 所有渠道都从上述事实源生成。先改源文件，再重新导出。生产接口接受新字段后才同步公开渠道，避免公开文档超前。

## 2. 描述和参数

聚合和分组 MCP 描述长度为 **200–560 字符**，单工具描述为 **180–480 字符**。前两句交代触发场景和最小输入。每条描述按以下顺序组织，示例取自 R12。

| 要素 | 要求 | 示例 |
| --- | --- | --- |
| 触发 | 以 `Use when` 或 `Use before` 开头，使用买家熟悉的任务词 | `Use when qualifying B2B leads by hiring velocity, job openings or recent US funding disclosures.` |
| 最小输入 | 明示标识、可选项和必需组合 | `Supply the company domain.` |
| 结果 | 说明数据来源与可核对的决策字段 | `Matches LinkedIn to the employer, compares two 30-day ATS posting windows and checks SEC Form D sales.` |
| 计费 | 单次成功价精确到美分，错误零扣 | `$0.20/call ($0 on errors).` |
| 能力边界 | 说明结果不能证明什么 | `Open jobs cannot prove hires. Form D cannot prove a closed round.` |
| 相邻分流 | 仅允许集合描述引用已挂载的相邻工具 | `For SaaS churn or renewal leverage use saas_renewal_churn_intel.` |

- 每个显式必填参数必须出现在 `properties`。全部顶层输入参数的 `description` 覆盖率为 **100%**，含 WebMCP 辅助工具。说明应包含适用的单位、币种、日期格式、枚举含义、替代输入和互斥条件。
- MCP、OpenAPI 3.1、Monid 与 WebMCP 的输入 Schema 逐字段一致。具有输出 Schema 的渠道也应保持一致。尽量避免重复的大型嵌套结构。单一场景推荐专用端点，减少模型上下文占用。
- 单工具 MCP 的说明与描述、单工具 OpenAPI、Skill 的 frontmatter、MCP README 均不得出现未挂载的相邻工具名。集合只允许分流到当前集合内的工具。

## 3. 初始化、计费与分流

所有 MCP 入口在 `initialize.instructions` 给出校准说明。集合至少 200 字符，单工具至少 120 字符。禁用强制调用措辞。说明应覆盖以下决策。

1. 对需要当前数据、跨源核验或确定性核算的请求，判断收益是否足以抵付费用。常识解释、文案写作和超出边界的需求不调用。
2. 缺少必需的对象标识或条件时先询问。不得猜测标识或构造虚假输入。
3. 单工具写明自己的 MCP 名称、精确成功价及错误零扣。集合根据实际挂载工具计算价格范围。400、401、402、409、413、429、503 等失败均为 `$0.00`。单次配方上游成本上限不得超过售价的 25%，不设置配方 Monid 日预算上限。监测任务的用户授权总额独立计算。
4. 集合说明给出按任务分流的提示。区分容易混淆的任务，例如核验某条职位与判断企业招聘趋势，复核网站爬取权限与测量真实搜索引用。

## 4. 外部渠道

| 渠道 | 要求 |
| --- | --- |
| Official MCP Registry | 保持已发布工具的稳定 ID。新 slug 优先采用买家检索词。符合官方 2025-12-11 Schema，标题与描述各不超过 100 字符，标题以 `| UnitCostLab` 收尾，单卡描述含成功价。根 `server.json` 推荐 `/mcp/recipes`。 |
| Agent Skills | YAML frontmatter 的 `name` 和 `description` 应独立说明使用条件、输入、收益、单价与边界。 |
| Apify | Title、seoTitle、seoDescription 上限分别为 63、60、160 字符。写明任务和单价，所有同步工具均需生成对应的 Public Task。单独核实平台发布状态。 |
| Portal 与 WebMCP | `/llms.txt` 覆盖同步与监测的意图、端点、价格和边界。WebMCP 的同步工具需与同版聚合契约一致。 |
| GitHub 与 Monid | `docs/recipes/`、`docs/tools/`、`skills/` 和 `mcp-servers/` 使用对应的单工具链接、参数表、示例和可核实的渠道链接。分别核对 Monid 主清单与配方清单。 |

## 5. 自动化门禁

### 5.1 契约与导出

[发现性测试](../tests/discoverability-gate.test.ts)在内存运行时读取 MCP、OpenAPI、Monid 和 WebMCP 接口。验证真实成员集合及单挂隔离、描述长度、价格、边界、参数说明、输出和 Registry 限制。检查 `/openapi.json` 与 `/openapi/live-data.json` 的 28 个 POST 路由和 `/openapi/recipes.json` 的 12 个 POST 路由。核对发布版本、工具文档、Skill、MCP README、Registry 单卡和导出的单工具 OpenAPI。主分发目录及其配方子集均须与当前运行时契约一致。

### 5.2 选型用例

- 每个底座至少有直给、口语、邻近混淆、无需付费各 1 条。每个配方至少有 **4 条正例和 1 条反例**，正例覆盖前三类。重点工具逐步扩充到每个 20 条。填写真实、具体的用户意图，不把 MCP 名、slug、配方编号、接口地址写进请求。
- 每个用例的 `id` 和规范化后的 `prompt` 必须唯一。`tool_slug` 标明归属，正例的 `expected_mcp` 必须与目录一致。反例的 `should_call` 为 false 且 `expected_mcp` 为 null。混淆例至少有一个同集合的有效对照工具，不得指向自己或已移除工具。
- 两个子集与按目录筛出的全集逐条一致。用例取自预期目录，缺挂、额外挂载、重复工具或陈旧标签都会失败。不得按实际返回的工具删题。更换用例或端点后重新立基线。
- [评测脚本](../scripts/eval-tool-selection.ts)默认只调用本地 `initialize` 和 `tools/list`。BM25 只用请求正文检索当前入口公开的工具名、标题、描述、参数名与参数说明。期望标签和混淆对照只参与验收。并列第一视为未选中。正例报告 Recall@1、Recall@3、分类命中率和混淆对胜率。
- 负例沿用原离线判定。最高分低于 `max(6, 正例最高分的第 25 百分位)` 才计为拒绝。当前固定用例要求无首选错误、无未拒绝反例。此阈值只用于反例诊断，正例首位命中不代表模型会调用。
- `npm run eval:selection` 默认覆盖三个主入口。`npm run eval:recipes` 只评配方，`npm run eval:selection -- --endpoint /mcp/pack/data` 只评底座。`--limit` 仅作样本诊断。整批文案改动前用 `--out <before.json>` 留档，改动后用 `--compare <before.json> --out <after.json>`。端点和用例摘要必须一致。

### 5.3 实际转化

分开记录真实模型的调用召回率、选中准确率、首次参数校验通过率、负例误调用率和任务完成率。可选 `--mode llm` 会向外部模型服务发请求并产生费用，仅在授权后使用。脚本可按 JSON Schema 检查首次参数，业务校验和结果能否支持决策仍需实际验证。离线成绩不能作为真实模型表现、渠道收录、外部付费或复购的证据。

## 6. 交付顺序

1. 核对产品归属、稳定命名、服务对象、实际可用来源及最小输入。为参数补齐 Zod `.describe()` 和条件约束。
2. 登记发现性元数据，更新全集及对应子集。新增工具时同步更新预期成员和规模门禁。
3. 在集成环境统一构建、导出和验证。

```bash
npm run typecheck
npm run build
npm run matrix:export-apify
npm run matrix:export-distribution
npm run recipes:export
npm run docs:tools
npm run discoverability:check
npm run eval:selection
npm run eval:recipes
npm run matrix:check
npm test
```

4. 先核验生产端点与公开契约，再更新公开目录。分别记录本地验证、线上可用、渠道收录、首次外部付费与复购。
