# UnitCostLab 邮件套餐续费复算

采购或财务可向 `POST /v1/saas-pricing-diff` 提交两期去标识原文。当前支持单个按月结算的美元邮件套餐，一项月费、一档包含量和一条超额费率。无需手填 `overage_billing`。只使用同一月用量进行比较，年费按 12 个相同月份估算。

## 在工程根目录离线复验

```sh
LEDGER_DB_PATH=:memory: HTS_DB_PATH=:memory: MONITOR_WEBHOOKS_JSON="" NODE_ENV=test LOG_SILENT=1 X402_ENABLED=false \
  node --import tsx --test --test-name-pattern='#13 original usage' tests/double-g07.test.ts
```

六项测试用合成原件调用进程内已注册路由，账本在内存中。200 报告按原规则计 5 点，400 不扣点。无需商家凭据、订阅后台或公网。

## 比较费率说明

单套餐计费段用 `page_text`，两侧均需有月费、包含量、超额单价和计费方式。实用量可来自其中一期，或由原有的 `workload_benchmark.monthly_usage` 提供。多个用量来源须一致。

```json
{
  "baseline": {
    "page_text": "Pro 每月 $20\n每月含 10,000 封邮件\n实际用量：11,001 封\n每千封 $2 按比例"
  },
  "current": {
    "page_text": "Pro 每月 $20\n每月含 10,000 封邮件\n实际用量：11,001 封\n每开始一千封 $2"
  }
}
```

| 月发送量 | 旧月费含超额 | 新月费含超额 | 年费变化 | 采购动作 |
| --- | --- | --- | --- | --- |
| 11,000 | $22 | $22 | $264 → $264 | REVIEW_CHANGE，条款改变，金额持平 |
| 11,001 | $22 | $24 | $264 → $288 | NEGOTIATE，月用量限 11,000 封或争取至少 8.34% 的全单折扣 |

超出 1,001 封时，旧超额费为 $2.002，按月度账单行取整到 $2.00。新条款收两个整块，共 $4.00。报价相同仍会多付 $24 每年。若只写 `Extra emails @ $2 / 1,000`，无法确定零头如何计价。复核时请提供完整的 `prorated` 或 `per started block` 等原句。

第一次仅有 `current.page_text` 时，可将返回的 `compact_current_snapshot` 保存到下一次的 `baseline.plans`。重新核对时仍需本次用量。单独的费率说明不能证明某账户享有该报价或已经实际付款。

## 核对已付账单和续费邮件

两侧用 `billing_text`，可将账户与订阅编号替换为前后一致的代号。以下例子按指定时间回放。实际使用时，续费通知需在核验前七天内签发。

```json
{
  "as_of_at": "2026-12-20T12:00:00Z",
  "baseline": {
    "billing_text": "Invoice number INV-01\nDate of issue November 20, 2026\nVendor: Cloud Co\nAccount: workspace-1\nSubscription: s-1\nService period: 2026-11-20 – 2026-12-20\nPro $20.00/month\nIncludes 10,000 emails/month\nActual usage: 11,001 emails\nOverage: 1,001 emails @ $2 / 1,000 (prorated) = $2.00\nSubtotal $22.00\nTax $0.00\nAmount paid $22.00 USD"
  },
  "current": {
    "billing_text": "Renewal notice #R-02\nIssued: 2026-12-20\nSeller: Cloud Co\nAccount: workspace-1\nSubscription: s-1\nRenews on December 20, 2026\nPro $20.00/month\nIncludes 10,000 emails/month\nActual usage: 11,001 emails\nOverage: 2 started blocks × $2 per 1,000 emails = $4.00\nSubtotal $24\nTax $0.00\nAmount due $24 USD"
  }
}
```

英文账单可以分列费率和 `Overage charge`。若新通知只列费率和续费日，保留供应商、账户、订阅、文号、签发日和 USD 标识，沿用已付账单的发送量。`invoice_check.side` 只指向有票面金额的一侧。两侧都有金额时均核对，优先报告不符的一侧。

- 新单只将费率改为每千封 $3，票面仍收 $4，预期超额费应为 $6。结果为 `VERIFY_TERMS` 和 `MISMATCH`，不给议价数字。月费多 $1、超额费少 $1 而总额不变也会停判。
- 删掉计费方式，无法确认折算规则时返回 `VERIFY_TERMS`。不同币种、用量不一致、单据错配、时序错误、重复或不支持的条件会拒收。
- 计费段最多 64 个非空行，每行最多 240 字符。该路径只核零税、无额外调整的月付邮件套餐。多档计费仍用结构化套餐。席位折扣和一次性费用沿用原有账单路径。未实测外部商家，不能凭本地原件证明其真实性。
