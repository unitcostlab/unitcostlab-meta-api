import type { RecipeDefinition } from '../../recipes/index.js';
import type { RecipeSourcePolicy } from '../../core/monid-recipes.js';
import { locales, messages, type Locale } from './index.js';
import type { Translation } from './labels.js';

// Only presentation copy varies by language. Keep identifiers, schemas and prices in the registry.
const recipes: Record<string, readonly [Translation, Translation]> = {
  R01: [
    ['Amazon ASIN profit', '亚马逊 ASIN 利润与合规', '亞馬遜 ASIN 利潤與合規', 'Amazon ASIN und Marge'],
    ['Check offer prices, fees and compliance risks before sourcing a product.', '输入 ASIN，对照在售报价、费用和合规风险，判断是否值得采购。', '輸入 ASIN，比對在售報價、費用和合規風險，判斷是否值得採購。', 'Angebote, Gebühren und Produktrisiken vor dem Einkauf anhand der ASIN prüfen.'],
  ],
  R02: [
    ['Company due diligence', '企业与供应商尽调', '企業與供應商盡職調查', 'Firmenprüfung'],
    ['Cross-check company profiles and traffic before choosing a supplier.', '核对企业资料和网站流量，识别选定供应商前需复核的信息。', '比對企業資料和網站流量，找出選定供應商前需複核的資訊。', 'Firmenprofile und Websitebesuche vor der Lieferantenwahl abgleichen.'],
  ],
  R03: [
    ['Competitor ads', '竞品广告与落地页', '競品廣告與到達頁', 'Anzeigen und Zielseiten'],
    ['Compare competitors’ ad claims with the offers on their landing pages.', '查看竞品广告，对照落地页核查优惠承诺。', '查看競品廣告，比對到達頁核查優惠承諾。', 'Werbeaussagen der Konkurrenz mit Angeboten auf den Zielseiten vergleichen.'],
  ],
  R04: [
    ['AI search visibility', 'AI 搜索可见度', 'AI 搜尋能見度', 'Sichtbarkeit in KI-Suchen'],
    ['See where a buyer query surfaces a brand in search and AI answers.', '从买家搜索词出发，比较品牌在搜索结果和 AI 回答里的曝光。', '從買家搜尋詞出發，比較品牌在搜尋結果和 AI 回答中的曝光。', 'Markenpräsenz in Suchergebnissen und KI-Antworten zu einer Kaufanfrage vergleichen.'],
  ],
  R05: [
    ['Collectible bids', '藏品成交与出价', '藏品成交與出價', 'Gebote für Sammlerstücke'],
    ['Use comparable sales to estimate a bid for a card or collectible.', '查询可比成交记录，估算卡牌或藏品的出价上限。', '查詢可比成交紀錄，估算卡牌或藏品的出價上限。', 'Gebotsgrenze für Karten und Sammlerstücke aus vergleichbaren Verkäufen schätzen.'],
  ],
  R06: [
    ['App release reviews', '应用版本与差评', '應用程式版本與負評', 'App-Bewertungen'],
    ['Check recent store reviews for crashes and billing complaints after a release.', '按版本核查应用商店评论，定位闪退和扣费投诉。', '按版本查核商店評論，找出閃退和扣款投訴。', 'Store-Bewertungen nach einem Update auf Abstürze und Abrechnungsprobleme prüfen.'],
  ],
  R07: [
    ['SaaS renewal', 'SaaS 续约风险', 'SaaS 續約風險', 'SaaS-Verlängerung'],
    ['Review pricing and customer signals before renewing a subscription.', '对照定价和客户反馈，为订阅续约谈判找依据。', '比對定價和客戶回饋，為訂閱續約談判找依據。', 'Preise und Kundenfeedback vor einer Vertragsverlängerung auswerten.'],
  ],
  R08: [
    ['SEC filings', '美股申报与内部人交易', '美股申報與內部人交易', 'SEC-Meldungen'],
    ['Compare SEC company filings with reported insider purchases and sales.', '对照美国 SEC 公司申报和已披露的内部人买卖记录。', '比對美國 SEC 公司申報和已揭露的內部人買賣紀錄。', 'SEC-Unterlagen mit gemeldeten Insiderkäufen und -verkäufen abgleichen.'],
  ],
  R09: [
    ['Retail price gaps', '零售渠道比价', '零售通路比價', 'Preisvergleich im Handel'],
    ['Compare US retail offers and identify price gaps worth checking.', '对照美国零售渠道报价，找出值得复核的价差。', '比對美國零售通路報價，找出值得複核的價差。', 'US-Handelsangebote vergleichen und relevante Preisunterschiede ermitteln.'],
  ],
  R10: [
    ['Store reputation', '门店口碑变化', '門市口碑變化', 'Lokale Bewertungen'],
    ['Check whether recent reviews point to a change in store reputation.', '对照近期门店评价，识别口碑转折和重复投诉。', '比對近期門市評價，找出口碑轉折和重複投訴。', 'Aktuelle Rezensionen auf wiederkehrende Beschwerden und Trendwechsel prüfen.'],
  ],
  R11: [
    ['Patent prior art', '专利与现有技术', '專利與先前技術', 'Stand der Technik'],
    ['Find prior patents and related publications for a technical search term.', '按技术关键词查找在先专利和相关论文。', '依技術關鍵字查找在先專利和相關論文。', 'Frühere Patente und passende Fachliteratur zu einem technischen Suchbegriff finden.'],
  ],
  R12: [
    ['Hiring and funding', '招聘与融资动向', '招聘與融資動向', 'Stellen und Finanzierung'],
    ['Compare hiring activity with public funding signals for a company.', '对照企业招聘活动与公开融资信息，核查增长迹象。', '比對企業招聘活動與公開融資資訊，查核成長跡象。', 'Stellenangebote mit öffentlichen Finanzierungshinweisen eines Unternehmens abgleichen.'],
  ],
  R13: [
    ['US STR vs LTR underwrite', '美国短租与长租精算', '美國短租與長租精算', 'US-Ferien- vs. Langzeitmiete'],
    ['Compare Airbnb nightly cash flow, long-term rent and live mortgage debt service.', '对照 Zillow 房价长租、实时房贷利率与 Airbnb 短租现金流。', '比對 Zillow 房價長租、即時房貸利率與 Airbnb 短租現金流。', 'Airbnb-Erträge, Langzeitmiete und aktuelle Hypothekenzinsen je Objekt vergleichen.'],
  ],
  R14: [
    ['Equity alt-data divergence', '美股华尔街与另类数据背离', '美股華爾街與另類數據背離', 'Aktien- vs. Alternativdaten'],
    ['Cross-check Wall Street consensus against live web traffic, jobs, insiders and buzz.', '对照华尔街评级财报与流量、招聘、内部人交易和社媒情绪背离。', '比對華爾街評級財報與流量、招聘、內部人交易和社群情緒背離。', 'Analystenkonsens mit Web-Traffic, Stellen, Insiderkäufen und Marktstimmung abgleichen.'],
  ],
  R15: [
    ['Prediction market alpha', '预测市场跨所套利与风险', '預測市場跨所套利與風險', 'Prognosemarkt-Arbitrage'],
    ['Compare Polymarket and Kalshi spreads, smart-money wallets and UMA rule traps.', '核查 Polymarket 与 Kalshi 价差、聪明钱持仓与 UMA 结算争议风险。', '查核 Polymarket 與 Kalshi 價差、聰明錢持倉與 UMA 結算爭議風險。', 'Polymarket- und Kalshi-Spreads, Smart-Money-Positionen und UMA-Regelrisiken prüfen.'],
  ],
  R16: [
    ['CN-to-global arbitrage', '中国爆款出海价差雷达', '中國爆款出海價差雷達', 'China-zu-Welt-Arbitrage'],
    ['Cross Xiaohongshu, Douyin and 1688 factory costs against overseas retail supply.', '对照小红书抖音热度、1688 工厂价与海外亚马逊沃尔玛零售价差。', '比對小紅書抖音熱度、1688 工廠價與海外亞馬遜沃爾瑪零售價差。', 'Xiaohongshu-, Douyin- und 1688-Werkspreise mit US-Handelspreisen vergleichen.'],
  ],
  R17: [
    ['Creator sponsorship ROI', '达人投放防刷量与 CPM 核价', '達人投放防刷量與 CPM 核價', 'Creator-Sponsoring-Prüfung'],
    ['Audit TikTok median views, fake engagement flags, Shop sales and fair CPM.', '核查 TikTok 达人中位播放、刷量异常、Shop 带货与公允 CPM 报价。', '查核 TikTok 達人中位播放、刷量異常、Shop 帶貨與公允 CPM 報價。', 'TikTok-Aufrufe, Betrugssignale, Shop-Umsätze und faire Sponsoring-CPM prüfen.'],
  ],
  R18: [
    ['B2B account attack brief', 'B2B 大客户情报与切入简报', 'B2B 大客戶情報與切入簡報', 'B2B-Kundenanalyse'],
    ['Map a target company tech stack, funding runway, hiring teams and G2 sentiment.', '融合目标企业技术栈、融资轮次、招聘部门与 G2 评价生成出击简报。', '融合目標企業技術棧、融資輪次、招聘部門與 G2 評價產生出擊簡報。', 'Tech-Stack, Finanzierung, offene Stellen und G2-Stimmung für den Vertrieb bündeln.'],
  ],
  R19: [
    ['Domain acquisition risk', '域名收购 SEO 惩罚与 PBN 体检', '網域收購 SEO 懲罰與 PBN 體檢', 'Domain-Kaufprüfung'],
    ['Check Ahrefs DR, link decay, spam anchors, Google indexation and Wayback history.', '收购前核查 Ahrefs 权重、外链衰减、垃圾锚文本、收录与历史快照。', '收購前查核 Ahrefs 權重、外鏈衰減、垃圾錨文本、收錄與歷史快照。', 'Ahrefs-DR, Linkverlust, Spam-Anker, Google-Index und Wayback-Verlauf prüfen.'],
  ],
  R20: [
    ['Used car value & recalls', '二手车真实估价与召回体检', '二手車真實估價與召回體檢', 'Gebrauchtwagen- und Rückrufcheck'],
    ['Verify CARFAX value, accident history, Edmunds comps and NHTSA recalls by VIN.', '按车架号核查 CARFAX 估价事故、Edmunds 可比价与 NHTSA 召回。', '依車架號查核 CARFAX 估價事故、Edmunds 可比價與 NHTSA 召回。', 'CARFAX-Wert, Unfallhistorie, Edmunds-Preise und NHTSA-Rückrufe per VIN prüfen.'],
  ],
  R21: [
    ['CRE retail site score', '美国商业零售选址承保评分', '美國商業零售選址承保評分', 'Standortanalyse Einzelhandel'],
    ['Score Crexi retail comps, Census income, Zillow wealth and lease breakeven.', '融合 Crexi 商铺可比、人口普查收入、Zillow 房价与盈亏平衡测算。', '融合 Crexi 商舖可比、人口普查收入、Zillow 房價與損益平衡測算。', 'Crexi-Mieten, US-Zensus-Einkommen, Zillow-Werte und Break-even kombinieren.'],
  ],
  R22: [
    ['Employer offer truth', '科技大厂 Offer 与 H1B/口碑核验', '科技大廠 Offer 與 H1B/口碑核驗', 'Gehalts- und Arbeitgebercheck'],
    ['Benchmark an offer against Levels.fyi bands, H-1B wages and employee morale.', '对照 Levels.fyi 薪酬、H-1B 申报底薪与 Indeed 员工留任口碑。', '比對 Levels.fyi 薪酬、H-1B 申報底薪與 Indeed 員工留任口碑。', 'Angebot mit Levels.fyi-Bändern, H-1B-Löhnen und Mitarbeiterbewertungen abgleichen.'],
  ],
  R23: [
    ['LLM Pareto router', 'LLM 成本-质量-延迟帕累托路由', 'LLM 成本-品質-延遲帕累托路由', 'LLM-Pareto-Router'],
    ['Solve live cost-quality-latency Pareto models across Artificial Analysis and LMArena.', '融合 Artificial Analysis 实测速度报价与 LMArena 盲测 Elo 求最优路由。', '融合 Artificial Analysis 實測速度報價與 LMArena 盲測 Elo 求最優路由。', 'Aktuelle Preis-, Tempo- und Elo-Daten für die Pareto-optimale Modellwahl auswerten.'],
  ],
  R24: [
    ['13D & Congress flow', '激进基金 13D 与国会交易共振', '激進基金 13D 與國會交易共振', '13D- und Kongress-Handel'],
    ['Cross-check SEC 13D activist stakes, Congress trades and Form 4 insider flow.', '交叉核查 SEC 13D 激进持股、美国国会 STOCK 交易与内部人流向。', '交叉查核 SEC 13D 激進持股、美國國會 STOCK 交易與內部人流向。', 'SEC-13D-Aktivisten, Kongress-Trades und Insiderkäufe nach Ticker abgleichen.'],
  ],
  R25: [
    ['DeFi real yield audit', 'DeFi 真实收益与代币通胀体检', 'DeFi 真實收益與代幣通膨體檢', 'DeFi-Realrendite-Prüfung'],
    ['Compare Surf TVL and protocol revenue against token unlocks and mindshare.', '对照 Surf 协议收入 TVL、代币解锁抛压与链上社媒心智份额。', '比對 Surf 協議收入 TVL、代幣解鎖拋壓與鏈上社群心智份額。', 'Protokolleinnahmen und TVL mit Token-Unlocks und Social-Mindshare abgleichen.'],
  ],
  R26: [
    ['Agency credibility audit', 'B2B 外包代理商可信度审计', 'B2B 外包代理商可信度審計', 'Agentur-Vertrauensprüfung'],
    ['Compare Clutch project reviews against Trustpilot, Ahrefs DR and domain age.', '对照 Clutch 项目好评与 Trustpilot 差评、Ahrefs 权重和域名年限。', '比對 Clutch 專案好評與 Trustpilot 負評、Ahrefs 權重和網域年限。', 'Clutch-Bewertungen mit Trustpilot, Ahrefs-DR und Domainalter vergleichen.'],
  ],
  R27: [
    ['Multi-model AI SOV', '四引擎 AI 品牌声量份额基准', '四引擎 AI 品牌聲量份額基準', 'KI-Markenanteil (4 Modelle)'],
    ['Benchmark brand citations across ChatGPT, Gemini, Google AI Mode and Bing AI.', '同时在 ChatGPT、Gemini、Google AI 与 Bing AI 中对比品牌引用占比。', '同時在 ChatGPT、Gemini、Google AI 與 Bing AI 中比對品牌引用佔比。', 'Markennennungen und Quellen in ChatGPT, Gemini, Google AI und Bing AI vergleichen.'],
  ],
  R28: [
    ['Startup breakout VC pack', '初创爆发力与 VC 尽调包', '新創爆發力與 VC 盡調包', 'Startup-Breakout-Check'],
    ['Fuse Vela Breakout growth signals, YC/Wellfound, Fundable and SimilarWeb.', '融合 Vela 增长分位、YC/Wellfound 档案、融资与流量评估爆发力。', '融合 Vela 成長分位、YC/Wellfound 檔案、融資與流量評估爆發力。', 'Vela-Wachstumssignale, YC/Wellfound, Finanzierung und Traffic bündeln.'],
  ],
  R29: [
    ['IPO S-1 reality audit', 'Pre-IPO S-1 市场真相审计', 'Pre-IPO S-1 市場真相審計', 'IPO-S1-Realitätscheck'],
    ['Check IPO calendar and S-1 filings against traffic, G2, App Store and morale.', '对照 IPO 日历 S-1 与真实流量、G2、App Store 差评和员工士气。', '比對 IPO 日曆 S-1 與真實流量、G2、App Store 負評和員工士氣。', 'IPO-Kalender und S-1-Meldungen mit Traffic, G2-, App- und Mitarbeiterdaten prüfen.'],
  ],
  R30: [
    ['US relocation cost index', '美国跨城搬迁成本与宜居指数', '美國跨城搬遷成本與宜居指數', 'US-Umzugskosten-Index'],
    ['Score Zillow values, Homes.com rents, Census income, AAA gas and air quality.', '融合 Zillow 房价、Homes 实时租金、普查收入、AAA 油价与空气质量。', '融合 Zillow 房價、Homes 即時租金、普查收入、AAA 油價與空氣品質。', 'Zillow-Preise, Homes.com-Mieten, Zensus-Einkommen, Benzin und Luftqualität bewerten.'],
  ],
  R31: [
    ['Douyin to TikTok Shop', '抖音直播爆品出海价差扫描', '抖音直播爆品出海價差掃描', 'Douyin-zu-TikTok-Arbitrage'],
    ['Cross Douyin live breakout SKUs with 1688 factory costs and Google Trends.', '对照抖音直播爆款、1688 工厂底价与海外 Google Trends 增速。', '比對抖音直播爆款、1688 工廠底價與海外 Google Trends 增速。', 'Douyin-Live-Bestseller mit 1688-Werkspreisen und Google Trends abgleichen.'],
  ],
  R32: [
    ['YouTube sponsor saturation', 'YouTube 品类赞助饱和与转化审计', 'YouTube 品類贊助飽和與轉化審計', 'YouTube-Sponsoring-Sättigung'],
    ['Parse YouTube video transcripts for ad reads and audit viewer comment intent.', '提取 YouTube 视频口播赞助并分析评论区购买意图与广告疲劳度。', '提取 YouTube 影片口播贊助並分析評論區購買意圖與廣告疲勞度。', 'YouTube-Transkripte auf Sponsorings prüfen und Kaufabsicht in Kommentaren messen.'],
  ],
  R33: [
    ['Brand MAP & leak audit', '品牌乱价串货与 1688 假货排查', '品牌亂價串貨與 1688 假貨排查', 'Marken-MAP- und Kanalprüfung'],
    ['Scan Amazon, Walmart, eBay, Google Shopping and 1688 for MAP undercuts.', '横扫亚马逊、沃尔玛、eBay、Google Shopping 与 1688 排查破价串货。', '橫掃亞馬遜、沃爾瑪、eBay、Google Shopping 與 1688 排查破價串貨。', 'Amazon, Walmart, eBay, Google Shopping und 1688 auf MAP-Verstöße prüfen.'],
  ],
  R34: [
    ['TikTok viral velocity', 'TikTok 爆款标签与趋势拐点追踪', 'TikTok 爆款標籤與趨勢拐點追蹤', 'TikTok-Trendgeschwindigkeit'],
    ['Track TikTok hashtag post velocity, trending boards and Google Trends spillover.', '追踪 TikTok 标签帖播放增速、热榜排名与 Google 搜索外溢拐点。', '追蹤 TikTok 標籤帖播放增速、熱榜排名與 Google 搜尋外溢拐點。', 'TikTok-Hashtag-Wachstum, Trendlisten und Google-Trends-Nachfrage messen.'],
  ],
  R35: [
    ['Xiaohongshu seeding ROI', '小红书种草真实度与淘宝价差', '小紅書種草真實度與淘寶價差', 'Xiaohongshu-Seeding-ROI'],
    ['Check Xiaohongshu sponsored-note ratio, buyer reviews and Taobao price bands.', '核查小红书商业报备占比、店铺真实评价与淘宝天猫价差空间。', '查核小紅書商業報備佔比、店舖真實評價與淘寶天貓價差空間。', 'Xiaohongshu-Werbeanteil, Käuferbewertungen und Taobao-Preise vergleichen.'],
  ],
  R36: [
    ['Shopify DTC brand X-ray', 'Shopify DTC 品牌全维度透视', 'Shopify DTC 品牌全維度透視', 'Shopify-DTC-Markenanalyse'],
    ['Fuse SimilarWeb, Meta/Google/TikTok ads, tech stack, Trustpilot and catalog.', '融合流量、三平台在投广告、技术栈、Trustpilot 与公开商品目录。', '融合流量、三平台在投廣告、技術棧、Trustpilot 與公開商品目錄。', 'Traffic, Meta/Google/TikTok-Anzeigen, Tech-Stack, Trustpilot und Katalog bündeln.'],
  ],
  R37: [
    ['SaaS switching matrix', 'SaaS 品类流失与竞品切换矩阵', 'SaaS 品類流失與競品切換矩陣', 'SaaS-Wechselmatrix'],
    ['Compare G2 alternatives, Capterra cons and Reddit migration threads.', '融合 G2 替代竞品、Capterra 差评痛点与 Reddit 迁移讨论定位切换机会。', '融合 G2 替代競品、Capterra 負評痛點與 Reddit 遷移討論定位切換機會。', 'G2-Alternativen, Capterra-Kritik und Reddit-Wechseldiskussionen bündeln.'],
  ],
  R38: [
    ['China factory truth pack', '中国工厂海关出口与制裁穿透包', '中國工廠海關出口與制裁穿透包', 'China-Fabrik-Tiefenprüfung'],
    ['Verify Tendata customs exports, 1688 wholesale, USCC and UFLPA/OFAC lists.', '穿透核验腾道海关出口、1688 报价、统一社会信用代码与 UFLPA/OFAC。', '穿透查驗騰道海關出口、1688 報價、統一社會信用代碼與 UFLPA/OFAC。', 'Zollexporte, 1688-Angebote, USCC-Prüfsumme und UFLPA/OFAC-Listen prüfen.'],
  ],
  R39: [
    ['Hotel OTA parity audit', '酒店跨 OTA 价差与隐藏差评体检', '酒店跨 OTA 價差與隱藏負評體檢', 'Hotel-OTA-Preisparität'],
    ['Compare Google Hotels, Booking and Airbnb nightly rates plus guest complaints.', '对照 Google Hotels、Booking 与 Airbnb 实时房价及地图隐藏收费差评。', '比對 Google Hotels、Booking 與 Airbnb 即時房價及地圖隱藏收費負評。', 'Google Hotels, Booking und Airbnb-Preise sowie Beschwerderisiken vergleichen.'],
  ],
  R40: [
    ['AI-resistant SEO gaps', '抗 AI 侵蚀高价值 SEO 词库蓝图', '抗 AI 侵蝕高價值 SEO 詞庫藍圖', 'KI-resistente SEO-Lücken'],
    ['Cross Ahrefs keyword volume/KD and DR against Google AI Overview and Trends.', '融合 Ahrefs 词量难度、域名权重与 Google AI Overview 筛选可攻占词库。', '融合 Ahrefs 詞量難度、網域權重與 Google AI Overview 篩選可攻佔詞庫。', 'Ahrefs-Keywords und DR mit Google AI Overview und Trends auf Chancen prüfen.'],
  ],
  R41: [
    ['B2B reachability pack', 'B2B 决策人邮箱与活跃度核验包', 'B2B 決策人信箱與活躍度核驗包', 'B2B-Erreichbarkeitsprüfung'],
    ['Verify corporate email patterns, DNS MX/SPF/DMARC, org funding and LinkedIn activity.', '融合 Hunter 邮箱格式、Apollo 企业画像、融资与 DNS 邮局记录核查触达率。', '融合 Hunter 信箱格式、Apollo 企業畫像、融資與 DNS 郵局紀錄查核觸達率。', 'E-Mail-Muster, DNS MX/SPF/DMARC, Finanzierung und LinkedIn-Aktivität prüfen.'],
  ],
  R42: [
    ['US statute & recall brief', '美国法规条文与召回执法简报', '美國法規條文與召回執法簡報', 'US-Gesetze & Rückrufe'],
    ['Resolve US Bluebook statute citations alongside Exa guidance and CPSC/FDA recalls.', '核验美国联邦/州法条引文，叠加 Exa 监管动态与 CPSC/openFDA 实时召回。', '查驗美國聯邦/州法條引文，疊加 Exa 監管動態與 CPSC/openFDA 即時召回。', 'US-Gesetzeszitate mit Exa-Hinweisen und CPSC/FDA-Rückrufen abgleichen.'],
  ],
  R43: [
    ['US merchant fraud shield', '美国实体地址与空壳公司防诈盾', '美國實體地址與空殼公司防詐盾', 'US-Händler-Betrugsschutz'],
    ['Detect CMRA virtual mailboxes, vacant addresses, young domains and OFAC risks.', '融合 Lob USPS 地址核验、流量、地图评价、GLEIF LEI、RDAP 与 OFAC 防壳。', '融合 Lob USPS 地址核驗、流量、地圖評價、GLEIF LEI、RDAP 與 OFAC 防殼。', 'USPS/CMRA-Postfächer, Traffic, Maps, GLEIF LEI, RDAP und OFAC prüfen.'],
  ],
  R44: [
    ['Web3/AI comp radar', 'Web3 与 AI 工程薪酬招聘雷达', 'Web3 與 AI 工程薪酬招聘雷達', 'Web3/AI-Gehaltsradar'],
    ['Benchmark engineering salary bands across Web3.career, Wellfound, Built In and GitHub.', '跨 Web3.career、Wellfound、Built In、Surf 融资与 GitHub 对标工程薪酬。', '跨 Web3.career、Wellfound、Built In、Surf 融資與 GitHub 對標工程薪酬。', 'Gehaltsbänder und Hiring-Tempo über Web3.career, Wellfound, Built In und GitHub.'],
  ],
  R45: [
    ['VC dry powder radar', 'VC 新募基金弹药与主题契合雷达', 'VC 新募基金彈藥與主題契合雷達', 'VC-Dry-Powder-Radar'],
    ['Track freshly closed VC funds, lead deal velocity, YC partners and SEC Form D.', '追踪近期关账 VC 基金弹药、领投节奏、YC 合伙人与 SEC Form D 备案。', '追蹤近期關帳 VC 基金彈藥、領投節奏、YC 合夥人與 SEC Form D 備案。', 'Frisch geschlossene VC-Fonds, Lead-Deals, YC-Partner und SEC Form D prüfen.'],
  ],
  R46: [
    ['Auto lease vs buy TCO', '美国汽车租赁与购车 36 月总成本', '美國汽車租賃與購車 36 月總成本', 'Auto-Leasing vs. Kauf TCO'],
    ['Compare 36-month lease vs buy TCO using CARFAX, Edmunds, Cars.com, AAA fuel/EV and NHTSA.', '融合 CARFAX 月供估价、Cars.com 可比、AAA 油电价与 NHTSA 精算 36 月成本。', '融合 CARFAX 月供估價、Cars.com 可比、AAA 油電價與 NHTSA 精算 36 月成本。', '36-Monats-Leasing vs. Kauf mit CARFAX, Cars.com, AAA-Energiepreisen und NHTSA.'],
  ],
  R47: [
    ['Crypto hype vs TVL', '加密叙事心智与链上 TVL 泡沫监测', '加密敘事心智與鏈上 TVL 泡沫監測', 'Krypto-Hype vs. TVL'],
    ['Contrast X mindshare and sentiment against DefiLlama TVL, 24h fees and Surf valuation.', '对照 X 心智份额与多空情绪、DefiLlama 锁仓手续费与 Surf 估值识别泡沫。', '對照 X 心智份額與多空情緒、DefiLlama 鎖倉手續費與 Surf 估值識別泡沫。', 'X-Mindshare und Stimmung gegen DefiLlama-TVL, Gebühren und Surf-Bewertung prüfen.'],
  ],
  R48: [
    ['Cyber & CVE exposure', '企业外部技术栈与 CVE 暴露审计', '企業外部技術棧與 CVE 暴露審計', 'Cyber- & CVE-Risiko'],
    ['Audit domain tech stack, TLS expiry, DNS SPF/DMARC and OSV.dev advisories.', '扫描企业域名技术栈、SSL 证书到期、DNS 安全记录与 OSV.dev 开源漏洞。', '掃描企業網域技術棧、SSL 憑證到期、DNS 安全紀錄與 OSV.dev 開源漏洞。', 'Domain-Stack, TLS-Ablauf, DNS SPF/DMARC und OSV.dev-Schwachstellen prüfen.'],
  ],
  R49: [
    ['Podcast/newsletter fit', '播客与专栏赞助匹配度及广告密度审计', '播客與專欄贊助匹配度及廣告密度審計', 'Podcast/Newsletter-Sponsoring'],
    ['Audit creator reach, episode transcript sponsor density, press safety and web visits.', '核查播客与 Newsletter 受众规模、口播广告密度、舆论安全与站点流量。', '查核播客與 Newsletter 受眾規模、口播廣告密度、輿論安全與站點流量。', 'Reichweite, Transkript-Werbedichte, Brand-Safety und Website-Traffic prüfen.'],
  ],
  R50: [
    ['Freight weather & tariff', '全球货运枢纽气象油价与关税风险雷达', '全球貨運樞紐氣象油價與關稅風險雷達', 'Fracht-Wetter- & Zollradar'],
    ['Score port/hub weather, US NWS alerts, AAA diesel, GDELT disruption news and HTS tariffs.', '融合两家气象预报、NWS 预警、AAA 柴油价、GDELT 港口中断与 USITC 关税。', '融合兩家氣象預報、NWS 預警、AAA 柴油價、GDELT 港口中斷與 USITC 關稅。', 'Hafenwetter, NWS-Warnungen, AAA-Diesel, GDELT-Meldungen und USITC-Zölle bündeln.'],
  ],
};

export function recipeText(recipe: RecipeDefinition, locale: Locale) {
  const copy = recipes[recipe.id];
  const i = locales.indexOf(locale);
  return {
    name: copy?.[0][i] ?? recipe.shortLabel,
    task: copy?.[1][i] ?? recipe.discoverability.llmsRoutingTask,
  };
}

export function sourceState(recipe: RecipeDefinition, policy: RecipeSourcePolicy, locale: Locale) {
  const missing = recipe.requiredIngredients.filter(id => !policy.enabled[id]);
  const configured = policy.configured && !missing.length;
  const msg = messages(locale);
  return {
    configured,
    missing,
    label: msg(configured ? 'sourceConfigured' : policy.configured ? 'sourcePartial' : 'sourceOff'),
  };
}
