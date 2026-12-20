# UnitCostLab 监测工作流

## 由服务端定时取数

v2 的六项监测可直接提交对象与筛选条件。用 `GET /v1/monitors` 读取 `products[].recipe.job_example`，按 `recipe.schema` 修改目标，核对 `credits_per_run` 和整期预算。确认目标服务已部署 v2 并配置所需来源后，用预付密钥发送一次 `POST /v1/monitors/jobs`。下例是每 24 小时检查一次、最多成功 3 次的授权请求。

```json
{
  "product": "funded-hiring-velocity-monitor",
  "source": "recipe",
  "input": { "domain": "stripe.com" },
  "confirm_credits": 20,
  "max_credits": 60,
  "interval_hours": 24,
  "retention_days": 14
}
```

1. 保存返回的 `job_id`。创建免费，首轮随即进入调度。创建超时先查 `GET /v1/monitors/jobs`，避免重复授权。后续无需本地定时器和手工追加样本。
2. 用 `GET /v1/monitors/jobs/{job_id}` 查询状态。每次成功按配方单价扣费，失败 0 积分。可选 `report_mode: "changes_only"` 在基线后仅为变化出报告，成功但无变化的检查仍计费。比较前核对来源、缓存时间和覆盖范围。
3. 用 `POST /v1/monitors/jobs/{job_id}/reports/{version}/claim` 发送 `{}` 免费领取配方报告。查看 `result`、`change.previous_version`、`change.comparison.changed_fields` 和 `numeric_deltas`。查看 [MCP 用法和六项定价](../monitor-mcp.md)。
4. 可向任务的 `/pause` 或 `/resume` 发送 `POST {}`，暂停不延长保留期限。执行间隔 1–168 小时，保留 1–30 天。错过的轮次合并执行，预算不足一次即停止。总授权上限 1,000 积分，每个密钥最多 10 个未过期任务。

## 由调用方上传快照

在 [监测目录](https://api.unitcostlab.com/monitors?lang=zh-Hans) 选择一个场景，从详情页下载 Python、n8n 或 Make 文件。每个文件只带该场景的公开示例。11 个场景均支持上传已授权、去标识化的数据。Python 还可从 Greenhouse 和 SEC EDGAR 提取指定字段。

首次运行展示示例，无需向 UnitCostLab 发送数据。创建任务、追加样本和查询状态均需要预付密钥，操作本身免费。预设每 24 小时分析一次，保留 14 天，只在有变化时生成新版本，计划预算上限 24 积分。首次领取一版报告扣 6、8 或 12 积分，按产品定价。重领同一版本为 0 积分。第三方平台可能另计运行次数和数据费。

## Python 3.9 及以上版本

将下载的脚本保存为 `monitor.py`。下面的命令只查看示例，已有配置文件请另取文件名。

```sh
python3 monitor.py
python3 monitor.py sources
```

1. 用示例结构准备 `job.json`，替换主体、时间和初始样本，核对 `max_credits` 和 `report_mode`。快照只能含经授权且符合接口规范的字段。不要提交个人信息、密钥、签名网址或上游原始响应。参考 [输入规范和离线转换器](https://api.unitcostlab.com/monitors)。
2. 在私有环境中配置 `UNITCOSTLAB_API_KEY`。密钥只发送到 `https://api.unitcostlab.com`。创建一次，保存响应中的 `job_id` 到 `UNITCOSTLAB_JOB_ID`。如网络中断，先核对现有任务，切勿盲目重新创建。
3. 更新 `new.json`，格式为 `{"samples":[…]}`。同一任务只使用一种稳定的观测口径。每批提交所有当期记录，新观测时间须晚于已收样本的 `last_at`。迟到或同一时刻另补的记录需单独核查。
4. 在定时器中仅安排 `tick`。它先查询费用上限和最新采样时间，跳过旧数据，按需追加。计划暂停、预算用完或达到 64 份样本后停止提交。服务端在计划时点分析，上传成功不会立即返回新报告。
5. 手动查询 `reports[].version`、`change`、`coverage_complete` 和 `claim_credits`。确认要领的版本与费用后再调用 `claim`。示例的 `8` 仅适用于该版本确实报价 8 积分的情况。已领版本要显式确认 `0`。输出报告请存入私有位置。

```sh
python3 monitor.py create --authorized --config job.json
python3 monitor.py status
python3 monitor.py collect --authorized --samples new.json
python3 monitor.py tick --authorized --samples new.json
python3 monitor.py status
python3 monitor.py claim --version 1 --accept-credits 8
```

## 采集与托管

采集器运行在部署者控制的主机。公开 API 不接收采集网址。预设只读取固定 HTTPS 域名，拒绝跳转，单轮最多访问一个上游，限制响应为 4 MiB。读取失败最多退避重试一次，写入失败不会自动重发。每个任务只运行一个采样进程。确认有使用权限后才启用网络采样。

| 场景 | 采样方式与需确认的内容 |
| --- | --- |
| B009、B010 | 选择 `greenhouse`。确认企业与招聘板对应关系、事件前后基准、地区及各地点的覆盖。只保留职位和内部职位编号与核实的工作地区。分页不全、地点未匹配或岗位重复时拒绝采样。空板默认不提交，核实后才可设 `allow_empty` 为 `true`。 |
| B046、B067、B098 | 选择 `sec`。设置 `SEC_USER_AGENT` 为真实机构名及联系邮箱。使用 `subject_by_accession` 逐份绑定已核对的公告主题。`quarter_by_period_end` 仅把发行人已确认的报告期末映射到实际财季，适用于 10-Q、10-K、20-F、40-F。只取一个 CIK 的近期记录，不按披露日期推断财季。 |
| B001、B073 | 自有或经授权的 SERP、AI 引用和背景链接导出。模型、市场、查询口径须固定。 |
| B016、B091 | 经授权的竞争对手广告清单或品牌搜索结果，记录完整性及授权域名。 |
| B008 | 自有或经授权的已去标识化换用记录，不上传评价原文。 |
| B036 | 经核验的公开文档、版本日期及特征位置。检索索引只能作线索。 |

将 `python3 monitor.py sources` 输出中的示例参数改为已确认的实际值，保存为 `source.json`。`collect` 只输出转换后的数据，不写入 UnitCostLab。SEC 适配器只收取已核对且接收时间晚于最新采样时间的公告，明确标记覆盖不完整。迟到披露、历史归档、新闻与日历需结合授权导出另行核查。接口错误与缺测均不可视为“没有变化”。

```sh
python3 monitor.py collect --authorized --config job.json --source source.json
python3 monitor.py tick --authorized --config job.json --source source.json
```

**Linux 定时运行。** 使用支持 `LoadCredential` 和 `%d` 的 systemd。在 `/etc/unitcostlab/monitors/example/` 准备 `monitor.py`、`job.json`、`source.json`、`api-key`、`job-id`，后二者各只含对应的值。文件由部署管理员持有，目录权限 0700，文件权限 0600。EDGAR 另加 `source.env`，写入 `SEC_USER_AGENT="机构名 联系邮箱"`。使用文件采样时，将每批新的 `{"samples":[…]}` 原子替换到 `source.json`。

从仓库根目录以管理员权限部署[服务](../../scripts/monitor-workflows/unitcostlab-monitor@.service)和[定时器](../../scripts/monitor-workflows/unitcostlab-monitor@.timer)。每个任务使用独立的实例名替代 `example`。先查看本次采集结果，再启动定时器。默认每日 09:00 UTC 起随机错开 10 分钟，错过的轮次在恢复时补跑一次。定时器只执行 `tick`，不自动领取报告。

```sh
install -m 0644 scripts/monitor-workflows/unitcostlab-monitor@.* /etc/systemd/system/
systemctl daemon-reload
systemctl start unitcostlab-monitor@example.service
systemctl enable --now unitcostlab-monitor@example.timer
systemctl list-timers unitcostlab-monitor@example.timer
```

停止定时采样可执行 `systemctl disable --now unitcostlab-monitor@example.timer`。如本轮仍在运行，先核对状态。停止采样不会删除已有服务器任务，任务可在门户中暂停。

## n8n

导入 JSON，保持未激活。两个 HTTP 节点绑定同一份 **Header Auth** 凭证，名称为 `Authorization`，值为 `Bearer ` 后接密钥。首次手动执行停在示例分支。

- 在 **Manual settings** 设置真实 `job`，授权后将 `authorized` 改为 `true`，`action` 设为 `create`，手动执行一次。
- 把返回的 `job_id` 填入 **Manual settings** 和 **Authorized data** 的 `jobId`。改回 `status` 查看报告元数据。
- 在 **Daily after setup** 与 **Authorized data** 之间连接受信数据节点，传入单个 `{"samples":[…]}`。确认已去标识化后打开该节点的授权开关，先手动验证，再启用定时触发器和工作流。
- 需要领取时只使用手动分支，设 `action` 为 `claim`，填写 `version` 和 `acceptCredits`，运行后改回 `status`。定时分支拒绝创建和领取。

## Make

在空场景导入 Blueprint，保持排程关闭。为 HTTP v3 API Key Auth 节点选择同一 Keychain，位置为 Header，字段 `Authorization`，值为 `Bearer ` 后接密钥。不要将密钥写入变量或导出的蓝图。

- **Start here** 默认 `action=example`，只查看变量。修改 `job_json`，授权后设置 `authorized=YES`，选择 `create` 并执行一次。将返回的任务号写入 `job_id`，切回 `status`。
- 只有 `tick` 适合排程。将 `new_samples_json` 映射到受信上游生成的新样本 JSON 字符串，先手动验证，再启用排程。每批只传新观测，避免依赖服务端去重。
- 领取前关闭排程，查看对应版的 `claim_credits`。手动填写 `action=claim`、`version`、`accept_credits`，`confirm` 填入 `CLAIM 任务号/版本号`。用完立即恢复 `status` 并清除确认字段。

## 核验范围

本地测试可运行 `node_modules/.bin/tsx --test tests/monitor-workflows.test.ts`。覆盖下载内容、真实样本结构、Python 离线流程、n8n 代码节点逻辑及 Make 路由结构。安装到实际租户后仍应核对模块版本、凭证绑定、配额和触发时区，再启用排程。

## 运营统计

在服务器本地以可读账本的账户执行 `python3 -I -B scripts/monitor-workflows/report-usage.py /path/to/ledger.db`。脚本以 SQLite 只读方式打开现有文件，输出每个产品的汇总，不导出密钥、客户标识、快照或报告。只在需要核对时运行，查询时间会随账本增长。用 `python3 -I -B tests/test_monitor_usage.py` 检查统计边界。

- `ledger` 汇总全部实际扣分，含内部验证和赠送积分。一次成功分析计为 `analyses`，某个报告版本首次领取计为 `first_claims`。免费重领、打开样例、失败和目录访问均不计入。
- `stripe_linked` 仅看有在先正金额 Stripe 充值记录的密钥，排除常见测试和内部标签。这个分组仍需逐单核对付款状态、退款、来源和客户身份。一个密钥不一定对应一个人，同一账户再次扣分也不能证明再次充值。
- 每项产品分别按首次扣分的 UTC 日期建立观察组。`repeat_days_1_7 / eligible_7d` 表示首日后第 1 至 7 天至少一次再次扣分的账户占比。`active_days_24_30 / eligible_30d` 表示第 24 至 30 天仍活跃的账户占比。窗口完整结束后才计入分母。分母为零时写“暂无可观察账户”。
- `current_jobs` 和 `generated_versions` 只覆盖查询时仍未过期的计划及对应报告。`active_jobs` 排除手动暂停和预算不足。`budget_blocked` 单列预算不足的计划。账本不记录访客浏览过程，无法由此计算访客到购买的转化率。

