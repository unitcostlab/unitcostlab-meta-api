# 自选 · 工作台构件

接入示例和自检使用本地数据。请在上一级工程编写业务代码，保留此目录用于完整性核对。

- crossborder · 退税门槛与海关额度评估、材积重运费估算、风控汇率清洗换算、外卡支付匹配、休业日判断与 RFC 5545 ICS 导出 · website-crossborder 0.2.0
- limiter · 固定时间窗、剩余请求次数、重试时间和容量淘汰 · website-limiter 0.2.0
- payment · 易支付签名、Stripe/LemonSqueezy/Paddle Webhook 验签、IP 前缀绑定下载令牌与兑换码核销 · website-payment 0.2.0
- seo · 单篇和专题收录判断、同源 XML 地图、分片索引与 robots.txt · website-seo 0.2.0
- geo · 多语种对称 hreflang 路由、JSON-LD 结构化图谱、llms.txt 与 WebMCP 契约生成 · website-geo 0.2.0
- markdown · 按 Accept 返回 Markdown、处理 HEAD、排除隐私响应并区分缓存 · website-markdown 0.2.0

Node 22.12.0+，在工程根执行 node workbench_kit/check.mjs。

~~~js
import {webCrossborder} from './workbench_kit/index.mjs';
import {webLimiter} from './workbench_kit/index.mjs';
import {webPayment} from './workbench_kit/index.mjs';
import {webSeo} from './workbench_kit/index.mjs';
import {webGeo} from './workbench_kit/index.mjs';
import {webMarkdown} from './workbench_kit/index.mjs';
~~~

JS 包已离线展开。版本库通常忽略 node_modules，交付时请连同它一起分发或在新目录重新拼装。
