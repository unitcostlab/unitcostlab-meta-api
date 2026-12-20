# UnitCostLab 工具可发现性与首调转化标准规范（Discoverability & Conversion Spec）

> 生效日期：2026-12-20 · 适用范围：UnitCostLab 全部存量及后续新增的同步 Meta-API、单工具 MCP、Agent Skills、OpenAPI、目录页与异步监测。  
> 关联文档：[项目章程](../CHARTER.md) · [品牌与开发约定](../AGENTS.md) · [矩阵开发指南](MATRIX_DEVELOPMENT.md) · [分发验收](PHASE3_LAUNCH_RUNBOOK.md)

**核心目标（北极星指标）：每千次相关用户/Agent 需求带来的有效付费调用数。**  
产品上线不是交付终点；「让 Agent 与开发者准确发现、判断是否值得付费、一次构造出合法参数并获得可行动结论」是与业务逻辑同等重要的工程标准，必须受自动化测试与评测门禁约束。

---

## 1. 架构原则：一套事实源，分渠道编译，零版本漂移

禁止在 MCP、OpenAPI、`SKILL.md`、`mcp-servers/*/README.md`、`docs/tools/*.md`、Apify 与目录清单里各自手写一套互不同步的文案。

1. **统一事实源**：每个工具的可发现性结构化元数据集中在 [`src/core/discoverability.ts`](../src/core/discoverability.ts)（新增工具同时可在自身 Zod Schema 中直接 `.describe(...)`，构建期与 `discoverability.ts` 无损合并）。
2. **分渠道编译器**：由纯函数按渠道目标自动编译，不强求所有渠道共用同一段文字：
   - **聚合 MCP（`/mcp`）**：面向 38+ 工具共存环境，包含紧凑触发词、最小输入、可量化收益/价格、边界以及**相邻工具分流**。
   - **单工具 MCP（`/mcp/:slug`）与独立 `SKILL.md`**：客户端可能只安装了这 1 个工具，**严禁在描述中引用未挂载的其他工具名**；相邻工具分流自动降级为纯能力边界声明。
   - **OpenAPI 3.1（`/openapi.json`、`/openapi/:slug.json`、`.actor/web_server_openapi.json`）与 Monid/WebMCP 清单**：与 MCP 共享 100% 一致的 `inputSchema`（含全部参数 `description`）与 `outputSchema`，杜绝渠道间契约不一致。
   - **Official MCP Registry（`server.json`）**：遵守官方 `2025-12-11` Schema 上限（`title <= 100`、`description <= 100`），且区分“稳定检索名”与“下游目录展示词”。
   - **Portal `/llms.txt` 与 GitHub `docs/tools/*.md`**：直接从同一事实源生成场景路由表与完整参数文档。
3. **零漂移发布纪律（P0 红线）**：
   - 任何新增或改名的输入参数（如 `#30` 的 `procurement`），**必须先构建并部署到生产环境（或与线上原子同步），再同步公开渠道文档/Skill/MCP README**；严禁公开文档出现生产接口尚不接受的“幽灵参数”。
   - 每次改动工具契约或描述后，统一执行导出流水线：
     `npm run matrix:export-apify && npm run matrix:export-distribution && npm run docs:tools && npm test`

---

## 2. 工具核心描述规范（付费 Agent 友好 · 紧凑高密）

**字数纪律**：控制单条 MCP 工具描述在 **`180–480` 字符（单工具 `/mcp/:slug`）** / **`200–560` 字符（聚合 `/mcp`，含相邻工具分流）**，绝不为凑字数注水，也绝不允许出现缺少触发词与价格的 150 字“瘦描述”。前两句必须让模型立刻判断**能不能用、手头输入够不够、花钱值不值**。

必须包含以下 **6 个结构要素**（按顺序紧凑组织）：

| 要素 | 写法标准 | 正确示例（以 `#30` 为标杆） |
| :--- | :--- | :--- |
| **1. 触发时机与行业词** | 以 `Use when` / `Use before` 开头，写入真实口语痛点、主流平台名、法规名或文件格式词 | `Use before paying for Google Places, Foursquare or other POI enrichment when comparing existing and incoming place records.` |
| **2. 最小输入门槛** | 一句话交代最少给什么就能跑，消除参数焦虑 | `Supply baseline and incoming place lists plus per-lookup USD cost.` |
| **3. 可量化收益与输出** | 点明能避开的损失、省下的钱或返回的关键决策字段（为什么比模型猜更划算） | `Returns duplicate IDs, conflicting branches, avoided API spend, net savings and break-even skips.` |
| **4. 明确价格与零错扣** | 必须直接写出单次成功价（`$0.XX/call`）与错误零扣费语义 | `$0.04/call ($0 on errors).` |
| **5. 明确能力边界** | 坦诚说明不做什么，避免误调用与差评 | `No live place lookup.` / `Screening only; not legal clearance.` |
| **6. 渠道条件分流** | **仅在聚合 `/mcp` 附加** `For X use <neighbor_tool>.`；单工具 `/mcp/:slug` 与 `SKILL.md` 禁止提未挂载工具名 | 聚合：`For reverse FOB negotiation use calculate_max_fob_reverse.`<br>单工具：省略或改为纯范围说明 |

---

## 3. 输入参数（`inputSchema`）与上下文体积规范

1. **100% 参数说明覆盖（CI 强制门禁）**：
   - **100% 显式必填参数（`required`）** 与 **100% 顶层输入参数**在 MCP `tools/list`、OpenAPI 3.1、Monid 清单与 WebMCP 中必须具备非空、可读的 `description`。
   - 参数说明必须交代：**单位/币种**（`USD`、`mm`、`cm`、`kg`、`ISO-8601 YYYY-MM-DD`）、**枚举含义**、**最小必填替代关系**（如“无 `hts_code` 时可仅传 `product_description`”）或**条件必填/互斥规则**。
2. **上下文体积治理**：
   - 聚合端点 `/mcp` 承载全部工具时，`tools/list` 总字节主要由 `inputSchema` + `outputSchema` 贡献，因此新增工具的 Zod Schema 应保持扁平、避免无意义深层重复定义。
   - 面向单一任务场景的外部集成（Official MCP Registry、Skills、ChatGPT Apps、Cursor 规则）**默认推荐挂载单工具端点 `/mcp/:slug`**（单个工具仅数 KiB，避免把全量 Schema 灌入模型上下文）。

---

## 4. MCP `initialize.instructions` 校准规范

所有 MCP 服务端（`/mcp` 聚合端与 `/mcp/:slug` 单工具端）必须在 `initialize` 响应中提供非空 `instructions`（尽管各客户端是否注入系统提示词由客户端决定，但服务端必须提供高质量内容）。

**严禁写成“遇到 XX 必须调用”的强迫语气**（收费工具强催会抬高误调用率）。必须遵循以下校准结构：
1. **何时值得调用**：涉及实时官方数据、法规/税率表、费用悬崖或确定性财务/校验计算，且调用成本显著低于人工查验或算错风险时再调用。
2. **输入充分性检查**：先核对用户是否已提供最小必需输入；**信息不足时先向用户追问缺失关键项**，不要瞎编参数试调。
3. **计费透明**：明确标注单次成功扣费区间（`$0.03–$0.24`）及 `400/401/402/409/413/429/503 = $0.00` 失败不扣费规则。
4. **分流提示**：在聚合 `/mcp` 上提供精炼的按垂直域路由提示；在单工具 `/mcp/:slug` 上仅说明本工具的适用条件、最小输入、价格与非适用边界。

---

## 5. 各外部平台命名与索引规则

不同平台的检索机制差异巨大，必须按实测机制分别优化：

| 平台 | 真实检索机制 | 规范要求 |
| :--- | :--- | :--- |
| **Official MCP Registry** | `/v0.1/servers?search=` **仅按 `name` 做子串匹配**（不搜 `title`/`description`） | 1. 已发布稳定 ID（`com.unitcostlab.api/<slug>`）**不得随意改名**；<br>2. **新工具立项起 slug 时**，优先把核心高频搜索词放进 `<slug>`（如 `amazon-fba-...`、`spotify-isrc-...`）；<br>3. `title`（≤100 字）与 `description`（≤100 字）服务于 Glama/Smithery 等下游目录检索与人类点击，核心词置前，品牌置后（`... \| UnitCostLab`）。 |
| **Agent Skills (`SKILL.md`)** | Skills 市场与 IDE 路由器首轮**只读 YAML frontmatter `name` + `description`** | frontmatter `description` 必须独立自洽：包含触发时机、核心输入、收益、单价与边界，且不含未安装工具名。 |
| **Apify Store** | 站内搜索与 Google 索引重度依赖 Actor/Task `Title`、`seoTitle`、`seoDescription` | `Title <= 63` 字、`seoTitle <= 60` 字、`seoDescription <= 160` 字；必须写买家任务词 + 单价，并保持 Store Public Tasks 对同步工具 **100% 覆盖**。 |
| **Portal `/llms.txt` & WebMCP** | 供 AI 搜索与自主付费 Agent 路由 | 全部同步 API 与异步监测必须拥有清晰的一行「用户意图 → 端点 + 价格 + 边界」映射。 |
| **GitHub 双仓库** | 开发者搜索与长尾 SEO | 仓库首页链接 `docs/tools/`、`mcp-servers/`、`skills/` 三层入口；每个工具页必须带精确参数表、示例 JSON、单工具 MCP/OpenAPI 与 Apify 实链。 |

---

## 6. 自动化门禁与 Agent 选中率评测标准

每个新工具上线前，必须通过**两道自动化检查**：

### 6.1 确定性 CI 门禁（`tests/discoverability-gate.test.ts` · 每次 `npm test` 必跑）
- 每个同步工具在 `src/core/discoverability.ts` 均有完整条目；
- 聚合 `/mcp` 与全部 38 个单工具 `/mcp/:slug` 的 `initialize.instructions` 非空且含计费与边界说明；
- 全部工具描述长度落在 `180–460` 字符、包含 `Use when`/`Use before` 触发语、显式价格（`$0.XX`）与能力边界；
- 单工具 `/mcp/:slug` 描述与 `SKILL.md` frontmatter **零未挂载工具名引用**；
- MCP `tools/list`、OpenAPI 3.1 与 Monid 清单中 **100% 显式必填参数与 100% 顶层参数**具备非空 `description`；
- Official MCP Registry 编译结果满足 `title <= 100`、`description <= 100`；
- 导出产物（`docs/tools/`、`skills/`、`mcp-servers/`、`ops/distribution/openapi/`）与运行时 Schema **零字段漂移**。

### 6.2 Agent 选中率评测集（`evals/tool-selection-eval.json` + `npm run eval:selection`）
- **新工具准入基线**：每新增 1 个工具，至少补充 **4 条黄金用例**（1 条直给需求 + 1 条口语隐含需求 + 1 条邻近混淆需求 + 1 条不应付费调用的反例）；重点流量工具逐步扩充至 **20 条/工具**。
- **持续追踪 5 项指标**：
  1. **召回率（Recall）**：相关需求下是否想到调用我们的工具；
  2. **选中准确率（Selection Accuracy）**：是否选对了唯一正确的工具；
  3. **首调参数通过率（First-Call Schema Pass Rate）**：首次构造的 JSON 参数能否一次通过 Zod 校验；
  4. **误调用率（False-Positive Overcall Rate）**：负例（不应花钱调用的场景）下是否克制未乱调；
  5. **任务完成率（Task Completion Rate）**：返回结果能否直接回答用户决策问题。
- **对比纪律**：任何大规模文案调整必须先存 `before` 基线，改后用同一评测集跑 `after` 复测；未跑真实大模型调用时，报告必须明确区分「离线检索/契约指标」与「未测真实 LLM 调用 / 未测外部付费转化」。

---

## 7. 新工具上线标准检查清单（New Tool Launch Checklist）

每开发一个新同步工具（或通过 `npm run matrix:scaffold` 生成骨架），按顺序打勾：

1. **命名先行**：确认 `<slug>` 同时满足稳定产品 ID 与 Official MCP Registry 子串检索价值（包含核心业务词）。
2. **Schema 先写 `.describe()`**：所有必填与顶层 Zod 字段在源码中写清单位、格式、示例与条件必填规则。
3. **登记统一事实源**：在 `src/core/discoverability.ts` 补齐触发时机、最小输入、ROI 收益、价格、边界、相邻分流与参数说明。
4. **补充评测用例**：在 `evals/tool-selection-eval.json` 新增至少 4 条用例（直给 / 口语 / 混淆 / 反例）。
5. **全量编译与门禁验收**：依次运行：
   ```bash
   npm run matrix:export-apify
   npm run matrix:export-distribution
   npm run docs:tools
   npm run typecheck
   npm test
   npm run eval:selection
   ```
6. **先部署生产，再推公开渠道**：先部署 `api.unitcostlab.com` 并实测 `/mcp/<slug>` 与 `/openapi/<slug>.json` 返回一致契约，再发 Official MCP Registry、更新 Apify Public Task 并推送 GitHub，彻底杜绝文档超前于生产的漂移。
