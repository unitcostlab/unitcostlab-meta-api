# UnitCostLab 周期监测分发包

本目录独立维护 6 个监测产品的分发文件。各产品均支持定时运行配方或上传授权快照。另有 12 个配方与 16 个官方数据工具可在 `/mcp` 同步调用。生成文件不会提交到任何平台，目录收录、实际付费及复购应分别核实。

## 本地生成和检查

从仓库根目录运行。需要重新生成时，先保留已有文件，再执行第一条命令。只运行第二条命令可检查资料是否与当前监测目录一致。

```sh
node_modules/.bin/tsx scripts/matrix/export-monitors.ts
node_modules/.bin/tsx scripts/matrix/export-monitors.ts --check
node_modules/.bin/tsx --test tests/monitor-export.test.ts tests/monitor-mcp.test.ts
node ops/monitor-distribution/apify-demo/main.mjs '{"example":"B008","source":"bundled"}'
```

生成器只写入本目录的 6 份 MCP 清单、Glama 对照表、4 份 Actor 配置和 1 份静态样例。Actor 入口、Dockerfile 和说明手工维护。样例来源为当前源码注册的产品和本地分析器。

## 官方 MCP Registry

每个 `mcp-registry/<slug>/server.json` 定义一个 `com.unitcostlab.api/<slug>` 名称。公网入口为 `https://api.unitcostlab.com/mcp/monitors/<slug>`，使用 Streamable HTTP。发布前核对网关版本、仓库、域名所有权及 Registry 命名空间，确认所有产品入口都能匿名初始化和列出 8 个工具。认证头仅用于实际调用，清单不得带真实值。

经授权后，以每份清单所在目录为工作目录，使用官方发布工具按名称和版本独立提交。同名同版本已存在时先查记录，不要覆盖。完成后记录 Registry 远端名称、版本、状态与可查询入口。验证详情见 [MCP 文档](../../docs/monitor-mcp.md)。

## Glama

[glama-listings.json](./glama-listings.json) 列出聚合入口、各产品地址、分析工具名、样例和价格，供目录提交或核对。它是提交资料，不能证明已收录。

1. 在 [Glama MCP 目录](https://glama.ai/mcp/servers) 检索各清单名称和仓库，先核对是否有同名条目。
2. 首选对应 Registry 条目及其 Streamable HTTP 地址。若 Glama 当前仅接受仓库，则使用对照表内的 GitHub 仓库，核对仓库中已有真实监测接入说明。若一个仓库只允许一个条目，保留聚合入口并列出 6 个产品链接，避免重复提交。
3. 确认 Glama 公开页面的目标地址、可发现的工具数及产品说明。只有网页可公开查到时才记录已收录。不要将预付密钥交给目录扫描器。

## Apify

[apify-demo](./apify-demo/) 是独立 Actor 的构建根目录。上传时应携带该目录下的隐藏 `.actor/`、Dockerfile、`main.mjs` 和 `examples.json`。将其作为独立标准运行 Actor，名称 `unitcostlab-monitor-examples`，避免覆盖同步 Actor。无需配置 UnitCostLab 凭证、PPE 事件或 Standby。启用新的公开条目前，先核对 Apify 所有者、Actor ID 和名称。

平台测试先使用默认的 `bundled`。检查 Dataset 有 11 条、OUTPUT 有 6 个产品且 UnitCostLab 扣费为 0。仅当公网样例就绪时运行 `{"example":"B008","source":"published"}` 验证公开 GET。该 Actor 执行时使用 Apify 自带的令牌访问本次运行的存储，平台仍可能收取计算或存储费用。详见[面向使用者的说明](./apify-demo/.actor/README.md)。

## Monid

[Monid 交付边界](./monid.md)说明何时适合提交公开样例，何时可以接入实际付费服务。
