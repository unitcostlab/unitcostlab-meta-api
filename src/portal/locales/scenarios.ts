// Human-facing titles and summaries only. The source scenario owns the slug and payload.
export const scenarios: Record<string, Record<'zh-Hans' | 'zh-Hant' | 'de', readonly [string, string]>> = {
  // cn-us-landed-cost
  'cn-us-tariff-plush-toy-hts-9503': {
    'zh-Hans': ['中国玩具出口美国的到岸成本与 CPSC 风险（HTS 9503）', '计算毛绒玩具在 2026 年叠加适用的 301 条款和 9903.05.31 关税、美国海关（CBP）货物处理费（MPF）下限，并提示 CPSC 风险。'],
    'zh-Hant': ['中國玩具出口美國的到岸成本與 CPSC 風險（HTS 9503）', '計算毛絨玩具在 2026 年疊加適用的 301 條款和 9903.05.31 關稅、美國海關（CBP）貨物處理費（MPF）下限，並提示 CPSC 風險。'],
    de: ['Einstandskosten und CPSC-Risiken für Spielzeug aus China in den USA (HTS 9503)', 'Für Plüschtiere die kumulierten Zölle nach Section 301 und 9903.05.31 für 2026 berechnen, den Mindestbetrag der Warenabfertigungsgebühr (CBP MPF) berücksichtigen und CPSC-Hinweise prüfen.'],
  },
  'cn-us-playing-cards-freight-margin': {
    'zh-Hans': ['中国扑克牌出口美国，比较三种运费报价和 FOB 上限', '用 500 副牌的示例报价比较快递、空运和海运拼箱（LCL）。计入港口维护费（HMF），核算 480 副可售牌能否达到 30% 的边际贡献率。'],
    'zh-Hant': ['中國撲克牌出口美國，比較三種運費報價和 FOB 上限', '用 500 副牌的範例報價比較快遞、空運和海運拼箱（LCL）。計入港口維護費（HMF），核算 480 副可售牌能否達到 30% 的邊際貢獻率。'],
    de: ['Spielkarten aus China – drei Frachtangebote und FOB-Obergrenzen vergleichen', 'Beispielangebote für 500 Kartenspiele per Express, Luftfracht oder Seefracht als Sammelgut (LCL) vergleichen. Die Hafengebühr (HMF) einrechnen und für 480 verkäufliche Spiele prüfen, ob die angestrebte Deckungsbeitragsquote von 30 % erreicht wird.'],
  },
  'cn-us-lithium-electronics-tariff-adcvd': {
    'zh-Hans': ['中国含锂电池电子产品转运与反倾销、反补贴税（AD/CVD）筛查', '核查电子产品 HTS 编码、海运 HMF、UN38.3 危险品提示，以及经越南或马来西亚转运的反规避风险。'],
    'zh-Hant': ['中國含鋰電池電子產品轉運與反傾銷、反補貼稅（AD/CVD）篩查', '查核電子產品 HTS 編碼、海運 HMF、UN38.3 危險品提示，以及經越南或馬來西亞轉運的反規避風險。'],
    de: ['Elektronik mit Lithiumbatterien aus China – Umladung und AD/CVD prüfen', 'HTS-Codes, Hafengebühr (HMF) bei Seefracht, Gefahrguthinweise nach UN38.3 und Risiken einer Zollumgehung über Vietnam oder Malaysia prüfen.'],
  },
  'cn-us-landed-cost-b058': {
    'zh-Hans': ['按已公布的关税调整时间核对进口申报日期', '核查跨越美国进口规则变更日的货物，区分 HTS 快照税率与未来适用的规则。'],
    'zh-Hant': ['按已公佈的關稅調整時間核對進口申報日期', '查核跨越美國進口規則變更日的貨物，區分 HTS 快照稅率與未來適用的規則。'],
    de: ['Anmeldedatum mit veröffentlichten Zollstichtagen abgleichen', 'Eine Sendung zum Zeitpunkt einer US-Regeländerung prüfen. Den Zollsatz des HTS-Datenstands von künftigen Regelungen trennen.'],
  },
  // us-compliance-guard
  'cpsc-efiling-pga-readiness-audit': {
    'zh-Hans': ['2026 年 CPSC eFiling 与 ACE PGA 申报字段完整性检查', '核对申报日期、申报路径和缺失字段。即使三个 ID 齐全，更换制造商也可能需要新的 CPC 和登记版本。'],
    'zh-Hant': ['2026 年 CPSC eFiling 與 ACE PGA 申報欄位完整性檢查', '核對申報日期、申報路徑和缺失欄位。即使三個 ID 齊全，更換製造商也可能需要新的 CPC 和登記版本。'],
    de: ['CPSC eFiling 2026 – Meldefelder für ACE PGA prüfen', 'Anmeldedatum, Meldeweg und fehlende Felder prüfen. Bei einem Herstellerwechsel können trotz aller drei IDs ein neues CPC und eine neue Registerversion erforderlich sein.'],
  },
  'amazon-listing-epa-fda-prop65-linter': {
    'zh-Hans': ['亚马逊商品文案合规检查（EPA FIFRA、FDA、FTC 和加州 65 号提案）', '发布前按固定规则检查涉及农药、疾病、UL、美国制造和加州 65 号提案的表述风险。'],
    'zh-Hant': ['亞馬遜商品文案合規檢查（EPA FIFRA、FDA、FTC 和加州 65 號提案）', '發布前按固定規則檢查涉及農藥、疾病、UL、美國製造和加州 65 號提案的表述風險。'],
    de: ['Amazon-Produkttexte prüfen (EPA FIFRA, FDA, FTC und California Prop 65)', 'Vor Veröffentlichung anhand fester Regeln problematische Aussagen zu Pestiziden, Krankheiten, UL, „Made in USA“ und Prop 65 erkennen.'],
  },
  'us-compliance-guard-b075': {
    'zh-Hans': ['按召回型号和批次筛查在售商品', '区分命中召回的批次、替换批次和信息不明的商品。采取行动前请核对召回公告原文。'],
    'zh-Hant': ['按召回型號和批次篩查在架商品', '區分命中召回的批次、替換批次和資訊不明的商品。採取行動前請核對召回公告原文。'],
    de: ['Aktive Angebote mit zurückgerufenem Modell und Los abgleichen', 'Das betroffene Los von Ersatzlosen und nicht zuordenbaren Angeboten unterscheiden. Vor Maßnahmen die Originalmeldung prüfen.'],
  },
  // china-supplier-audit
  'dhs-uflpa-ofac-supplier-sanctions-screen': {
    'zh-Hans': ['付定金前筛查中国供应商（DHS UFLPA 与 OFAC SDN）', '比对卖方、收款人、出口商、工厂及直接所有人。付定金前区分 DHS、OFAC 名单匹配与需复核的 BIS、CMIC 线索。'],
    'zh-Hant': ['付訂金前篩查中國供應商（DHS UFLPA 與 OFAC SDN）', '比對賣方、收款方、出口商、工廠及直接所有人。付訂金前區分 DHS、OFAC 名單匹配與需複核的 BIS、CMIC 線索。'],
    de: ['Chinesische Lieferanten vor der Anzahlung prüfen (DHS UFLPA und OFAC SDN)', 'Verkäufer, Zahlungsempfänger, Exporteur, Fabrik und direkte Eigentümer abgleichen. Vor der Anzahlung DHS- und OFAC-Treffer von BIS- und CMIC-Prüffällen unterscheiden.'],
  },
  'china-uscc-factory-vs-trader-verification': {
    'zh-Hans': ['核查中国统一社会信用代码（GB 32100），区分工厂与贸易公司', '用 verify_registration 核对卖方的统一社会信用代码（USCC）与 GLEIF 法定名称。工厂身份、所有权和代理出口须另行核实。'],
    'zh-Hant': ['查核中國統一社會信用代碼（GB 32100），區分工廠與貿易公司', '用 verify_registration 核對賣方的統一社會信用代碼（USCC）與 GLEIF 法定名稱。工廠身分、所有權和代理出口須另行核實。'],
    de: ['Chinesischen USCC nach GB 32100 prüfen und Hersteller von Händlern unterscheiden', 'Mit verify_registration den USCC des Verkäufers mit den bei GLEIF eingetragenen Firmennamen abgleichen. Herstellerstatus, Eigentum und Export über Dritte separat prüfen.'],
  },
  // cert-lab-verify
  'ul-fcc-powerbank-cert-scope-fraud-check': {
    'zh-Hans': ['核对 UL 1642、UL 2056 与 FCC 实验室认可范围', '核实 UL 认证是否涵盖成品。通过官方名录核查 FCC 授权和具体检测场所。'],
    'zh-Hant': ['核對 UL 1642、UL 2056 與 FCC 實驗室認可範圍', '核實 UL 認證是否涵蓋成品。通過官方名錄查核 FCC 授權和具體檢測場所。'],
    de: ['UL 1642 und UL 2056 abgrenzen und FCC-Laborumfang prüfen', 'Prüfen, ob die UL-Zertifizierung das Endprodukt umfasst. FCC-Zulassungen und den konkreten Prüfstandort in den amtlichen Verzeichnissen nachschlagen.'],
  },
  'openfda-510k-establishment-cross-check': {
    'zh-Hans': ['实时比对 openFDA 510(k) 记录与机构注册信息', '比对机构登记与上市许可记录，再核实准确的主设备标识符（DI）、当前流通状态和未结召回公告。'],
    'zh-Hant': ['即時比對 openFDA 510(k) 紀錄與機構註冊資訊', '比對機構登記與上市許可紀錄，再核實準確的主裝置識別碼（DI）、目前流通狀態和未結召回公告。'],
    de: ['openFDA live – 510(k) mit Betriebsregistrierung abgleichen', 'Betrieb und Freigabe abgleichen, dann die exakte primäre Produktkennung (DI), den aktuellen Vertriebsstatus und offene Rückrufmeldungen prüfen.'],
  },
  'cert-lab-verify-b088': {
    'zh-Hans': ['对照器械记录核查 FDA 510(k) 声明', '标签型号与所提供的记录不符时，提示可能存在冒用许可编号的情况。仍需另行向 FDA 核实。'],
    'zh-Hant': ['對照器械紀錄查核 FDA 510(k) 聲明', '標籤型號與所提供的紀錄不符時，提示可能存在冒用許可編號的情況。仍需另行向 FDA 核實。'],
    de: ['Angegebene FDA-510(k)-Freigabe mit Produktdaten abgleichen', 'Bei abweichenden Modellangaben auf Etikett und vorgelegtem Datensatz auf eine möglicherweise fremde Freigabenummer hinweisen. Die Prüfung bei der FDA erfolgt gesondert.'],
  },
  // entity-domain-consistency
  'b2b-payee-email-rdap-domain-age-audit': {
    'zh-Hans': ['核查收款人及付款指示变更', '将收款人和 Reply-To 域名与供应商档案比对。银行信息变更时，请拨打已知号码核实。'],
    'zh-Hant': ['查核收款方及付款指示變更', '將收款方和 Reply-To 網域名稱與供應商檔案比對。銀行資訊變更時，請撥打已知號碼核實。'],
    de: ['Geänderte Zahlungsanweisungen und Zahlungsempfänger prüfen', 'Empfänger und Reply-To-Domain mit den Lieferantendaten abgleichen. Änderungen der Bankverbindung über eine bekannte Telefonnummer bestätigen.'],
  },
  'vendor-dns-spf-dmarc-sanctions-precheck': {
    'zh-Hans': ['签约前核查供应商邮件域名 DNS 配置与 DHS/OFAC 制裁名单', '获取最新 RDAP、MX、SPF 和 DMARC 结果。缺少必要证据时停止流程。此检查不授权付款。'],
    'zh-Hant': ['簽約前查核供應商電子郵件網域名稱 DNS 設定與 DHS/OFAC 制裁名單', '取得最新 RDAP、MX、SPF 和 DMARC 結果。缺少必要證據時停止流程。此檢查不授權付款。'],
    de: ['Vor Vertragsschluss DNS der Maildomain und DHS-/OFAC-Sanktionslisten prüfen', 'Aktuelle RDAP-, MX-, SPF- und DMARC-Ergebnisse abrufen. Bei fehlenden Pflichtnachweisen abbrechen. Die Prüfung erteilt keine Zahlungsfreigabe.'],
  },
  'entity-domain-consistency-b061': {
    'zh-Hans': ['按快照复核邮件域名的 SPF 查询次数', '统计触发 DNS 查询的 SPF 项，包括嵌套的 include。区分快照不完整、循环引用和查询超过 10 次的路径。'],
    'zh-Hant': ['按快照複核電子郵件網域名稱的 SPF 查詢次數', '統計觸發 DNS 查詢的 SPF 項，包括巢狀的 include。區分快照不完整、循環引用和查詢超過 10 次的路徑。'],
    de: ['SPF-Abfragelimit einer Maildomain anhand eines Datenstands prüfen', 'SPF-Terme einschließlich verschachtelter include-Verweise zählen. Unvollständige DNS-Daten, Schleifen und Pfade mit mehr als zehn Abfragen unterscheiden.'],
  },
  'entity-domain-consistency-b054': {
    'zh-Hans': ['排除授权网站后复核疑似仿冒品牌的域名', '将观察到的域名与已核实的店铺域名比对。拼写相似值得复核，不能据此认定欺诈。'],
    'zh-Hant': ['排除授權網站後複核疑似仿冒品牌的網域名稱', '將觀察到的網域名稱與已核實的商店網域名稱比對。拼寫相似值得複核，不能據此認定欺詐。'],
    de: ['Ähnliche Markendomains nach Ausschluss autorisierter Websites prüfen', 'Beobachtete Domains mit dem verifizierten Shop abgleichen. Eine ähnliche Schreibweise gibt Anlass zur Prüfung, belegt aber keinen Betrug.'],
  },
  // oss-package-health-audit
  'coding-agent-npm-slopsquat-osv-license-gate': {
    'zh-Hans': ['依据离线证据决定是否安装 npm 包（$0.04）', '按许可证政策、已报告的安全公告和维护证据，比对两份模拟软件包快照。'],
    'zh-Hant': ['根據離線資料決定是否安裝 npm 套件（$0.04）', '按授權政策、已報告的安全公告和維護證據，比對兩份模擬套件快照。'],
    de: ['npm-Installation anhand lokaler Nachweise bewerten (0,04 USD)', 'Zwei simulierte Paketstände anhand der Lizenzrichtlinie, gemeldeter Sicherheitshinweise und Wartungsnachweise vergleichen.'],
  },
  'pypi-dependency-cve-copyleft-ci-audit': {
    'zh-Hans': ['在 CI 中核查 PyPI 依赖的 OSV 漏洞和 Copyleft 义务', '同时检查已安装版本和候选版本，查找与当前版本最接近且通过本次检查的稳定版。'],
    'zh-Hant': ['在 CI 中查核 PyPI 相依套件的 OSV 漏洞和 Copyleft 義務', '同時檢查已安裝版本和候選版本，尋找與目前版本最接近且通過本次檢查的穩定版。'],
    de: ['PyPI-Abhängigkeiten in der CI auf OSV-Schwachstellen und Copyleft prüfen', 'Installierte Versionen und Kandidaten gemeinsam prüfen. Die nächstgelegene stabile Version suchen, die diese Prüfung bestanden hat.'],
  },
  'oss-package-health-audit-c05': {
    'zh-Hans': ['核查标准支持结束后运行环境还能获得哪些支持', '重新构建发布镜像前，区分社区支持与已确认的延长支持。'],
    'zh-Hant': ['查核標準支援結束後執行環境還能獲得哪些支援', '重新建置發布映像檔前，區分社群支援與已確認的延長支援。'],
    de: ['Laufzeitumgebung nach Ende des Standardsupports bewerten', 'Vor dem Neubau des Release-Images Community-Support von bestätigtem erweitertem Support unterscheiden.'],
  },
  'oss-package-health-audit-b055': {
    'zh-Hans': ['发布前检查含 npm 和 PyPI 组件的软件物料清单（SBOM）', '将元数据不完整的组件交由复核，并按商业构建政策标出受限许可证。'],
    'zh-Hant': ['發布前檢查含 npm 和 PyPI 元件的軟體物料清單（SBOM）', '將中繼資料不完整的元件交由複核，並按商業建置政策標出受限授權條款。'],
    de: ['Gemischte npm- und PyPI-SBOM vor der Freigabe prüfen', 'Unvollständige Metadaten zur Prüfung vorlegen und Lizenzen kennzeichnen, die laut Richtlinie für kommerzielle Builds eingeschränkt sind.'],
  },
  'oss-package-health-audit-b056': {
    'zh-Hans': ['核查混合发布版本中锁定的 Rust crate', '核实 Cargo.lock 中的确切版本是否已撤回，区分安全公告覆盖不足与快照中未见风险。'],
    'zh-Hant': ['查核混合發布版本中鎖定的 Rust crate', '核實 Cargo.lock 中的確切版本是否已撤回，區分安全公告覆蓋不足與快照中未見風險。'],
    de: ['Fixierte Rust-Crates in einem gemischten Release prüfen', 'Die exakten Versionen aus Cargo.lock auf Zurückziehungen (Yanks) prüfen. Fehlende Abdeckung durch Sicherheitshinweise von einem unauffälligen Datenstand unterscheiden.'],
  },
  'oss-package-health-audit-b072': {
    'zh-Hans': ['核实软件包已迁移还是已停止维护', '区分有文档可查的迁移与已归档但没有明确接替项目的代码库。'],
    'zh-Hant': ['核實套件已遷移還是已停止維護', '區分有文件可查的遷移與已歸檔但沒有明確接替專案的程式碼儲存庫。'],
    de: ['Paketmigration oder Wartungsende klären', 'Eine dokumentierte Migration von einem archivierten Repository ohne bestätigten Nachfolger unterscheiden.'],
  },
  'oss-package-health-audit-b085': {
    'zh-Hans': ['比较两个 SDK 的功能支持情况', '依据官方发行说明评估功能差异，避免直接比较不同语言中互不相关的版本号。'],
    'zh-Hant': ['比較兩個 SDK 的功能支援情況', '依據官方發行說明評估功能差異，避免直接比較不同語言中互不相關的版本號碼。'],
    de: ['Funktionsumfang zweier SDKs vergleichen', 'Funktionslücken anhand offizieller Versionshinweise bewerten. Unabhängige Versionsnummern unterschiedlicher Programmiersprachen nicht gegeneinander aufrechnen.'],
  },
  'oss-package-health-audit-b011': {
    'zh-Hans': ['比较发布时的讨论热度与软件包下载量', '选取发布前后等长时段，排除更名的软件包和镜像下载量。变化趋势无法证明实际采用情况。'],
    'zh-Hant': ['比較發布時的討論熱度與套件下載量', '選取發布前後等長時段，排除更名的套件和鏡像站下載量。變化趨勢無法證明實際採用情況。'],
    de: ['Erwähnungen zum Start mit Paketdownloads vergleichen', 'Gleich lange Zeiträume vor und nach dem Release betrachten. Umbenannte Pakete und Downloads von Spiegelservern ausnehmen. Trends belegen keine tatsächliche Nutzung.'],
  },
  // shopify-catalog-diff
  'shopify-competitor-price-promo-stockout-diff': {
    'zh-Hans': ['追踪 Shopify 竞品降价、促销与缺货变化（$0.05）', '区分有货商品的实际降价与仅调整参考价的促销。用完整快照比对同一商品规格。'],
    'zh-Hant': ['追蹤 Shopify 競品降價、促銷與缺貨變化（$0.05）', '區分有貨商品的實際降價與僅調整參考價的促銷。用完整快照比對同一商品規格。'],
    de: ['Shopify – Preissenkungen, Aktionen und Lieferausfälle der Konkurrenz vergleichen (0,05 USD)', 'Preissenkungen lieferbarer Artikel von Aktionen mit lediglich geändertem Referenzpreis unterscheiden. Identische Varianten in vollständigen Datenständen vergleichen.'],
  },
  'shopify-live-catalog-snapshot-extractor': {
    'zh-Hans': ['为下次商品目录比对建立 Shopify Storefront API 基准', '将 Storefront API 导出数据标准化，供后续复查。若要使用公开页面，请用 store_domain 替换 current_products。'],
    'zh-Hant': ['為下次商品目錄比對建立 Shopify Storefront API 基準', '將 Storefront API 匯出資料標準化，供後續複查。若要使用公開頁面，請用 store_domain 替換 current_products。'],
    de: ['Referenzstand über die Shopify Storefront API anlegen', 'Einen Export der Storefront API für spätere Katalogvergleiche vereinheitlichen. Bei einer öffentlichen Seite current_products durch store_domain ersetzen.'],
  },
  // saas-pricing-diff
  'saas-pricing-diff-op-a10': {
    'zh-Hans': ['续约时可减少多少席位', '核对席位减订上限、可重新分配的余量与待复核的使用分配。'],
    'zh-Hant': ['續約時可減少多少席位', '核對席位減訂上限、可重新分配的餘額與待複核的使用分配。'],
    de: ['Grenze für den Abbau von Lizenzen', 'Bei der Verlängerung die Obergrenze, verfügbare Lizenzen und zu prüfende Zuweisungen abgleichen.'],
  },
  'saas-flat-to-per-seat-hike-shrinkflation-diff': {
    'zh-Hans': ['识别 SaaS 从包价改为按席位计费及配额缩水（$0.05）', '以 4 个席位的团队为例，识别从工作区包价悄然改为按席位收费、取消免费档以及事件配额削减 50% 的变化。'],
    'zh-Hant': ['識別 SaaS 從包價改為按席次計費及配額縮水（$0.05）', '以 4 個席次的團隊為例，識別從工作區包價悄然改為按席次收費、取消免費方案以及事件配額削減 50% 的變化。'],
    de: ['SaaS – Wechsel von Pauschalpreis zu Nutzerpreis und Quotenkürzung erkennen (0,05 USD)', 'Für ein Team mit vier Lizenzen den verdeckten Wechsel vom Pauschalpreis je Arbeitsbereich zur Abrechnung pro Nutzer, den Wegfall des Gratisplans und 50 % weniger Ereignisse erkennen.'],
  },
  'saas-html-pricing-table-baseline-extractor': {
    'zh-Hans': ['从 HTML 或文本快照提取结构化 SaaS 套餐价格', '将原始定价页 HTML 整理为精简的结构化快照，便于每周或每月比对。'],
    'zh-Hant': ['從 HTML 或文本快照提取結構化 SaaS 方案價格', '將原始定價頁面 HTML 整理為精簡的結構化快照，便於每週或每月比對。'],
    de: ['SaaS-Preisstaffeln aus HTML oder Text extrahieren', 'Das HTML der Preisseite in einen kompakten, strukturierten Datenstand für wöchentliche oder monatliche Vergleiche überführen.'],
  },
  'saas-pricing-diff-b063': {
    'zh-Hans': ['按分段计费账单核对 SaaS 续费金额', '追踪更名的套餐，按新旧费率重算同一用量，找出账单明细中相互抵消的错误。'],
    'zh-Hant': ['按分段計費帳單核對 SaaS 續費金額', '追蹤更名的方案，按新舊費率重算同一用量，找出帳單明細中相互抵消的錯誤。'],
    de: ['SaaS-Verlängerung mit einer gestaffelten Rechnung abgleichen', 'Einen umbenannten Tarif zuordnen, dieselbe Nutzung zu beiden Sätzen neu berechnen und gegenläufige Fehler in den Rechnungspositionen aufdecken.'],
  },
  // job-board-verify
  'job-board-remote-worldwide-vs-us-state-drift': {
    'zh-Hans': ['核实第三方招聘信息与隐含的远程办公州别限制（$0.06）', '招聘网站声称可在全球远程工作，官方招聘系统（ATS）却限定加州、华盛顿州和纽约州（CA/WA/NY），并要求具备美国工作许可。核对两者差异。'],
    'zh-Hant': ['核實第三方徵才資訊與隱含的遠距工作州別限制（$0.06）', '徵才網站聲稱可在全球遠端工作，官方徵才系統（ATS）卻限定加州、華盛頓州和紐約州（CA/WA/NY），並要求具備美國工作許可。核對兩者差異。'],
    de: ['Externe Stellenanzeige und versteckte regionale Einschränkungen für Fernarbeit prüfen (0,06 USD)', 'Die Angabe „weltweit remote“ mit der offiziellen ATS-Anzeige abgleichen. Sie erlaubt nur CA, WA und NY und setzt eine US-Arbeitserlaubnis voraus.'],
  },
  'ghost-job-official-board-absence-audit': {
    'zh-Hans': ['按官方在招职位清单核查疑似过期或虚挂的岗位', '对照完整的官方职位快照，找出已过期或无法确认的招聘信息，并列出最相近的在招职位。'],
    'zh-Hant': ['按官方開放職缺清單查核疑似過期或虛掛的職缺', '對照完整的官方職位快照，找出已過期或無法確認的徵才資訊，並列出最相近的開放職缺。'],
    de: ['Mögliche Phantomstellen anhand der vollständigen offiziellen Stellenliste prüfen', 'Veraltete oder unbestätigte Anzeigen ermitteln, die in der vollständigen offiziellen Liste fehlen, und ähnliche offene Stellen anzeigen.'],
  },
  'job-board-verify-c07': {
    'zh-Hans': ['从同名职位中找出对应的官方招聘信息', '两地办公室招聘同一岗位时，按确切的职位需求编号（ID）匹配。'],
    'zh-Hant': ['從同名職位中找出對應的官方徵才資訊', '兩地辦公室徵才同一職缺時，按確切的職位需求編號（ID）匹配。'],
    de: ['Gleichnamige Stellen der richtigen offiziellen Anzeige zuordnen', 'Bei identischer Berufsbezeichnung an zwei Standorten die exakte Stellenausschreibungs-ID verwenden.'],
  },
  'job-board-verify-b023': {
    'zh-Hans': ['核查远程岗位的州别与时区限制', '核对官方允许的美国工作州和工时重叠要求，检查是否真能在全球远程工作。'],
    'zh-Hant': ['查核遠端職缺的州別與時區限制', '核對官方允許的美國工作州和工時重疊要求，檢查是否真能在全球遠端工作。'],
    de: ['Einschränkungen für Fernarbeit nach Bundesstaat und Zeitzone prüfen', 'Die Angabe „weltweit remote“ mit den offiziell zugelassenen US-Bundesstaaten und der geforderten zeitlichen Überschneidung abgleichen.'],
  },
  'job-board-verify-b094': {
    'zh-Hans': ['比对招聘平台迁移前后的 ATS 工作地点', '确认平台迁移后，先按 ID 核对重新发布的记录，再统计新增职位和办公地点变更。列表不完整时不提供净变化数。'],
    'zh-Hant': ['比對徵才平台遷移前後的 ATS 工作地點', '確認平台遷移後，先按 ID 核對重新發布的紀錄，再統計新增職位和辦公地點變更。列表不完整時不提供淨變化數。'],
    de: ['ATS-Standorte nach bestätigtem Plattformwechsel vergleichen', 'Bestätigte Wiederveröffentlichungen per ID abgleichen, bevor neue Stellen und Standortwechsel gezählt werden. Bei unvollständigen Listen entfällt die Nettobilanz.'],
  },
  // citation-freshness-check
  'rag-citation-link-rot-quote-number-drift-batch': {
    'zh-Hans': ['批量核查 RAG 引用中的失效链接、引文与数字变化（$0.05）', '一次调用即可核对最新引文，找出已发生变动的价格（从 29 美元涨到 49 美元），并单列返回 HTTP 404 的失效引用。'],
    'zh-Hant': ['批次查核 RAG 引用中的失效連結、引文與數字變化（$0.05）', '一次呼叫即可核對最新引文，找出已發生變動的價格（從 29 美元漲到 49 美元），並單列回傳 HTTP 404 的失效引用。'],
    de: ['RAG-Quellen gesammelt auf tote Links und geänderte Zitate oder Zahlen prüfen (0,05 USD)', 'Mit einem Aufruf aktuelle Zitate prüfen, veraltete Preise erkennen (29 statt inzwischen 49 USD) und tote Quellen mit HTTP 404 gesondert ausweisen.'],
  },
  'editorial-canonical-redirect-paywall-audit': {
    'zh-Hans': ['识别付费墙和跨域跳转的引用来源', '在 AI 摘要或合规文件使用可能过时的引用前，标出跨域跳转、付费墙和访问限制。'],
    'zh-Hant': ['識別付費牆和跨域重新導向的引用來源', '在 AI 摘要或合規文件使用可能過時的引用前，標出跨域重新導向、付費牆和存取限制。'],
    de: ['Quellen mit Bezahlschranke oder domainübergreifender Weiterleitung erkennen', 'Weiterleitungen auf fremde Domains, Bezahlschranken und Zugriffssperren markieren, bevor veraltete Quellen in KI-Zusammenfassungen oder Compliance-Dokumente einfließen.'],
  },
  'citation-freshness-check-b064': {
    'zh-Hans': ['定位知识库中过时的数值表述', '区分实际调价、格式差异与上游请求超时，返回受影响句子的位置。'],
    'zh-Hant': ['定位知識庫中過時的數值表述', '區分實際調價、格式差異與上游請求逾時，回傳受影響句子的位置。'],
    de: ['Veraltete Zahlenangaben in der Wissensdatenbank finden', 'Echte Preisänderungen von Formatunterschieden und Zeitüberschreitungen beim Anbieter unterscheiden. Die Fundstelle des betroffenen Satzes ausgeben.'],
  },
  // local-hours-holiday-check
  'store-hours-google-maps-christmas-holiday-audit': {
    'zh-Hans': ['核对官网与地图营业时间及美国节假日风险（$0.03）', '找出官网与地图在周五、周日营业时间上的冲突，并提示圣诞节当天营业安排尚未确认。'],
    'zh-Hant': ['核對官網與地圖營業時間及美國節假日風險（$0.03）', '找出官網與地圖在週五、週日營業時間上的衝突，並提示聖誕節當天營業安排尚未確認。'],
    de: ['Offizielle Öffnungszeiten mit Karteneintrag und US-Feiertagen abgleichen (0,03 USD)', 'Abweichungen zwischen Website und Karte für Freitag und Sonntag erkennen und auf unbestätigte Öffnungszeiten am ersten Weihnachtsfeiertag hinweisen.'],
  },
  'localbusiness-jsonld-schedule-consistency-check': {
    'zh-Hans': ['提取 LocalBusiness JSON-LD 营业时间并核对常规营业安排', '直接解析官网 HTML 中的 OpeningHoursSpecification JSON-LD，核实是否与地图营业时间一致。'],
    'zh-Hant': ['提取 LocalBusiness JSON-LD 營業時間並核對常規營業安排', '直接解析官網 HTML 中的 OpeningHoursSpecification JSON-LD，核實是否與地圖營業時間一致。'],
    de: ['Öffnungszeiten aus LocalBusiness-JSON-LD auslesen und regulären Wochentag prüfen', 'OpeningHoursSpecification direkt aus dem JSON-LD der offiziellen HTML-Seite auslesen und mit den Zeiten des Karteneintrags abgleichen.'],
  },
  'local-hours-holiday-check-b068': {
    'zh-Hans': ['按门店生成地图营业时间复核工单', '逐店比对店面与目录中的营业时段，区分跨午夜营业与全天停业。'],
    'zh-Hant': ['按門市生成地圖營業時間複核工單', '逐店比對店面與目錄中的營業時段，區分跨午夜營業與全天停業。'],
    de: ['Prüfaufträge für Kartenöffnungszeiten je Filiale erstellen', 'Die Öffnungszeiten jedes Geschäfts mit dem Verzeichnis abgleichen. Einen Betrieb über Mitternacht von einer geschlossenen Filiale unterscheiden.'],
  },
  'local-hours-holiday-check-c08': {
    'zh-Hans': ['核对两家分店的节假日公告', '将注明日期的停业公告和已确认的营业安排分别与地图比对。不能仅凭节假日认定门店停业。'],
    'zh-Hant': ['核對兩家分店的節假日公告', '將註明日期的停業公告和已確認的營業安排分別與地圖比對。不能僅憑節假日認定門市停業。'],
    de: ['Feiertagsmitteilungen zweier Filialen prüfen', 'Eine datierte Schließung und eine bestätigte Öffnung mit der Karte abgleichen. Ein Feiertag allein belegt keine Schließung.'],
  },
  'local-hours-holiday-check-b030': {
    'zh-Hans': ['区分今年与去年的节假日特殊安排', '覆盖常规每周营业时间前，先核对目标门店和具体日期。'],
    'zh-Hant': ['區分今年與去年的節假日特殊安排', '覆蓋常規每週營業時間前，先核對目標門市和具體日期。'],
    de: ['Feiertagsausnahmen dieses Jahres von denen des Vorjahres trennen', 'Die richtige Filiale und das genaue Kalenderdatum prüfen, bevor der Wochenplan überschrieben wird.'],
  },
  'local-hours-holiday-check-b108': {
    'zh-Hans': ['按当地时间核对跨年仓库截单时间', '将带时区偏移量的备货完成时间与合同规定的东京新年假期截单时间比较。'],
    'zh-Hant': ['按當地時間核對跨年倉庫截單時間', '將帶時區偏移量的備貨完成時間與合約規定的東京新年假期截單時間比較。'],
    de: ['Versandschluss zum Jahreswechsel in Ortszeit prüfen', 'Zum Jahreswechsel prüfen, ob der Zeitpunkt der Versandbereitschaft unter Berücksichtigung des UTC-Versatzes vor dem vereinbarten Annahmeschluss in Tokio liegt.'],
  },
  'local-hours-holiday-check-b103': {
    'zh-Hans': ['核对美国 NWS 气象预警与发货时段', '将发货时段内影响仓库的预警与承运商已确认的停运消息分开报告。'],
    'zh-Hant': ['核對美國 NWS 氣象警報與出貨時段', '將出貨時段內影響倉庫的警報與承運商已確認的停運消息分開報告。'],
    de: ['NWS-Warnungen mit dem Versandzeitfenster abgleichen', 'Zeitlich überlappende Warnungen am Lager getrennt von bestätigten Transportunterbrechungen des Versanddienstleisters melden.'],
  },
  // academic-citation-integrity
  'academic-citation-integrity-b035': {
    'zh-Hans': ['对预印本与试验报告分组', '识别彼此关联的版本，避免合并同一研究的不同终点。'],
    'zh-Hant': ['對預印本與試驗報告分組', '識別彼此關聯的版本，避免合併同一研究的不同終點。'],
    de: ['Preprints und Studienberichte gruppieren', 'Zusammengehörige Fassungen erkennen, ohne unterschiedliche Endpunkte derselben Studie zusammenzufassen.'],
  },
  'academic-citation-integrity-c01': {
    'zh-Hans': ['在三个登记库中核查同一 DOI', '将相互矛盾的撤稿记录提交复核，忽略同一结果集中属于其他 DOI 的记录。'],
    'zh-Hant': ['在三個登記庫中查核同一 DOI', '將相互矛盾的撤稿紀錄提交複核，忽略同一結果集中屬於其他 DOI 的紀錄。'],
    de: ['Einen DOI in drei Registern prüfen', 'Widersprüchliche Angaben zum Publikationsrückzug zur Prüfung weiterleiten und einen Treffer mit anderem DOI ausnehmen.'],
  },
  'journal-corrections-and-editorial-concerns': {
    'zh-Hans': ['区分图表更正与期刊编辑部的关注声明', '退回一张图表，核实是否需要更新。对收到关注声明的论文，即使另有更正，也标记为需编辑复核。'],
    'zh-Hant': ['區分圖表更正與期刊編輯部的關注聲明', '退回一張圖表，核實是否需要更新。對收到關注聲明的論文，即使另有更正，也標記為需編輯複核。'],
    de: ['Abbildungskorrekturen von redaktionellen Bedenken unterscheiden', 'Bei einer Abbildung nachprüfen lassen, ob eine Aktualisierung nötig ist. Einen Beitrag mit „Expression of Concern“ auch bei vorliegender Korrektur zur redaktionellen Prüfung markieren.'],
  },
  'bibliography-missing-registry-retry-list': {
    'zh-Hans': ['为未核实的参考文献生成重查清单', '合并写法不同的同一 DOI。将仅有服务中断和未查到记录两项结果的文献列入重查清单，另列未标记异常的文献。'],
    'zh-Hant': ['為未核實的參考文獻生成重查清單', '合併寫法不同的同一 DOI。將僅有服務中斷和未查到紀錄兩項結果的文獻列入重查清單，另列未標記異常的文獻。'],
    de: ['Erneute Prüfung unbestätigter Quellen planen', 'Schreibvarianten desselben DOI zusammenführen. Eine Quelle mit ausschließlich einem Ausfall und einem fehlenden Eintrag erneut prüfen lassen, eine unauffällige Quelle getrennt führen.'],
  },
  // eu-global-entity-kyb-graph
  'eu-global-entity-kyb-graph-c04': {
    'zh-Hans': ['筛查企业曾用名及直接母公司', '按确切的法人机构识别编码（LEI）追溯关联名称，在本地 DHS 和 OFAC 名单中核查。'],
    'zh-Hant': ['篩查企業曾用名及直接母公司', '按確切的法人機構識別編碼（LEI）追溯關聯名稱，在本地 DHS 和 OFAC 名單中查核。'],
    de: ['Frühere Firmennamen und direkte Muttergesellschaft prüfen', 'Mit der exakten LEI verknüpfte Namen in den lokal vorliegenden DHS- und OFAC-Listen nachverfolgen.'],
  },
  'eu-global-entity-kyb-graph-b101': {
    'zh-Hans': ['筛查欧洲供应商', '在同一份材料中比对 LEI、增值税号（VAT）、发件人域名与提供的 RDAP 证据。'],
    'zh-Hant': ['篩查歐洲供應商', '在同一份資料中比對 LEI、增值稅號（VAT）、寄件者網域名稱與提供的 RDAP 證據。'],
    de: ['Europäischen Lieferanten prüfen', 'LEI, Umsatzsteuer-Identifikationsnummer (VAT), Absenderdomain und vorgelegte RDAP-Nachweise gemeinsam abgleichen.'],
  },
  'eu-global-entity-kyb-graph-b042': {
    'zh-Hans': ['核查商户名称未公开的欧盟发票', '分别判断税号是否有效，以及是否缺少公开的企业名称。'],
    'zh-Hant': ['查核商戶名稱未公開的歐盟發票', '分別判斷稅號是否有效，以及是否缺少公開的企業名稱。'],
    de: ['EU-Rechnung bei nicht veröffentlichtem Firmennamen prüfen', 'Die Gültigkeit der Steuernummer getrennt vom Fehlen eines öffentlich einsehbaren Firmennamens bewerten.'],
  },
  'eu-global-entity-kyb-graph-b043': {
    'zh-Hans': ['核实英国公司更名记录', '根据同一注册号下带日期的备案文件，追溯旧发票上的公司名称。'],
    'zh-Hant': ['核實英國公司更名紀錄', '根據同一註冊號下帶日期的備案文件，追溯舊發票上的公司名稱。'],
    de: ['Umfirmierung einer britischen Gesellschaft prüfen', 'Den Namen auf einer alten Rechnung über datierte Einreichungen unter derselben Registernummer zurückverfolgen.'],
  },
  'vendor-merge-identical-company-names': {
    'zh-Hans': ['两个 LEI 对应同一名称时暂停合并供应商', '核对完全相同的公司名称能否唯一确定一家企业。关联任一登记资料前，先向供应商索取 LEI。'],
    'zh-Hant': ['兩個 LEI 對應同一名稱時暫停合併供應商', '核對完全相同的公司名稱能否唯一確定一家企業。關聯任一登記資料前，先向供應商索取 LEI。'],
    de: ['Lieferantenzusammenführung bei zwei LEIs mit gleichem Namen aussetzen', 'Prüfen, ob der exakte Firmenname nur ein Unternehmen bezeichnet. Vor Zuordnung zu einem der beiden Registereinträge die LEI des Lieferanten anfordern.'],
  },
  'invoice-vat-holder-conflicts-with-lei': {
    'zh-Hans': ['增值税与 LEI 登记名称不一致时核对发票', '供应商名称与其 LEI 一致，但有效的增值税（VAT）登记资料指向另一商户。将发票标记为待核对。'],
    'zh-Hant': ['增值稅與 LEI 登記名稱不一致時核對發票', '供應商名稱與其 LEI 一致，但有效的增值稅（VAT）登記資料指向另一商戶。將發票標記為待核對。'],
    de: ['Rechnung bei abweichenden Namen in VAT- und LEI-Daten abgleichen', 'Einen Lieferanten prüfen, dessen Name zur LEI passt, während der gültige Umsatzsteuereintrag ein anderes Unternehmen nennt. Die Rechnung zum Abgleich markieren.'],
  },
  // app-market-review-triage
  'app-market-review-triage-c02': {
    'zh-Hans': ['判断同一版本的地区性回归问题是否应优先处理', '比较同一 iOS 构建版本在美国和日本的用户评价。'],
    'zh-Hant': ['判斷同一版本的地區性回歸問題是否應優先處理', '比較同一 iOS 建置版本在美國和日本的使用者評價。'],
    de: ['Regionale Regression innerhalb derselben Version priorisieren', 'US-amerikanische und japanische Rezensionen desselben iOS-Builds vergleichen.'],
  },
  'app-market-review-triage-b031': {
    'zh-Hans': ['比较不同移动平台版本的功能是否一致', '依据发布清单，匹配版本号不同的 iOS 和 Android 版本。'],
    'zh-Hant': ['比較不同行動平台版本的功能是否一致', '依據發布清單，匹配版本號碼不同的 iOS 和 Android 版本。'],
    de: ['Funktionsumfang mobiler Releases vergleichen', 'Anhand des Release-Manifests einander entsprechende iOS- und Android-Versionen mit unterschiedlichen Versionsnummern zuordnen.'],
  },
  'app-market-review-triage-b032': {
    'zh-Hans': ['对照差评核查应用商店关键词', '从美国区近期评价中找出仍未解决的同步问题。'],
    'zh-Hant': ['對照負評查核應用程式商店關鍵字', '從美國區近期評價中找出仍未解決的同步問題。'],
    de: ['Store-Keywords mit negativen Rezensionen abgleichen', 'In aktuellen US-Rezensionen nach ungelösten Synchronisationsproblemen suchen.'],
  },
  'app-market-review-triage-b089': {
    'zh-Hans': ['按设备定位 Android 评价中的问题', '列出受影响的设备类别前，先排除已解决的导出问题。'],
    'zh-Hant': ['按裝置定位 Android 評價中的問題', '列出受影響的裝置類別前，先排除已解決的匯出問題。'],
    de: ['Probleme in Android-Rezensionen nach Gerät eingrenzen', 'Bereits behobene Exportprobleme ausschließen, bevor die betroffenen Geräteklassen aufgelistet werden.'],
  },
  'mobile-release-parity-during-staged-rollout': {
    'zh-Hans': ['分阶段发布期间暂缓比较功能', '两家应用商店均显示版本 5.0。报告导航功能缺失或按低评分给平台排名前，先核对发布 ID。'],
    'zh-Hant': ['分階段發布期間暫緩比較功能', '兩家應用程式商店均顯示版本 5.0。回報導覽功能缺失或按低評分給平台排名前，先核對發布 ID。'],
    de: ['Funktionsvergleich während des stufenweisen Rollouts aussetzen', 'Beide Stores zeigen Version 5.0. Zuerst die Release-IDs prüfen, bevor eine fehlende Navigationsfunktion gemeldet oder eine Rangfolge nach niedrigen Bewertungen erstellt wird.'],
  },
  'regional-crash-sample-after-review-deduplication': {
    'zh-Hans': ['优先处理地区性崩溃问题前核查样本量', '保留可跟进的崩溃报告，同时确认样本较少的地区近期评价是否足以支持地区间比较。'],
    'zh-Hant': ['優先處理地區性當機問題前查核樣本量', '保留可跟進的當機報告，同時確認樣本較少的地區近期評價是否足以支援地區間比較。'],
    de: ['Stichprobengröße vor der Priorisierung regionaler App-Abstürze prüfen', 'Verwertbare Absturzberichte behalten und prüfen, ob die Region mit weniger Rezensionen für einen Vergleich genügend aktuelle Bewertungen hat.'],
  },
  // ai-site-readiness-audit
  'ai-site-readiness-audit-b062': {
    'zh-Hans': ['检查 AI 爬虫能否访问网站公开文件', '区分明确禁止抓取根路径、文件缺失与内容无法读取三种情况。'],
    'zh-Hant': ['檢查 AI 爬蟲能否存取網站公開檔案', '區分明確禁止抓取根路徑、檔案缺失與內容無法讀取三種情況。'],
    de: ['Zugriff von KI-Crawlern auf öffentliche Dateien prüfen', 'Explizite Zugriffssperren für den Stammpfad, fehlende Dateien und unlesbare Inhalte unterscheiden.'],
  },
  'retry-truncated-robots-before-policy-changes': {
    'zh-Hans': ['修改爬虫规则前重新获取不完整的 robots.txt', '收到的部分文件以通配符禁止规则结尾。先取得完整规则，再判断两个爬虫是否有任何一个需要例外。'],
    'zh-Hant': ['修改爬蟲規則前重新取得不完整的 robots.txt', '收到的部分檔案以萬用字元禁止規則結尾。先取得完整規則，再判斷兩個爬蟲是否有任何一個需要例外。'],
    de: ['Unvollständige robots.txt vor Regeländerungen erneut abrufen', 'Der sichtbare Teil der Datei endet mit einer Sperre per Platzhalter. Die vollständigen Regeln einholen, bevor über Ausnahmen für einen der beiden Bots entschieden wird.'],
  },
  'check-storefront-migration-sitemap-and-json-ld': {
    'zh-Hans': ['网店迁移后核查站点地图跳转和结构化数据缺失', '未观察到禁止搜索爬虫抓取根路径的规则。检查跳转后的站点地图，以及缺少结构化数据类型的首页模板。'],
    'zh-Hant': ['網店遷移後查核網站地圖重新導向和結構化資料缺失', '未觀察到禁止搜尋爬蟲抓取根路徑的規則。檢查重新導向後的網站地圖，以及缺少結構化資料類型的首頁範本。'],
    de: ['Nach einem Shopumzug Sitemap-Weiterleitungen und verlorene strukturierte Daten prüfen', 'Die weitergeleitete Sitemap und die Startseitenvorlage mit fehlendem Schema-Typ untersuchen. Für den Suchcrawler wurde keine Sperre des Stammpfads beobachtet.'],
  },
  // outdoor-event-weather-guard
  'outdoor-event-weather-guard-b025': {
    'zh-Hans': ['核查活动场地附近的恶劣天气', '核对实际位置及跨越 UTC 零点的活动时段。'],
    'zh-Hant': ['查核活動場地附近的惡劣天氣', '核對實際位置及跨越 UTC 零點的活動時段。'],
    de: ['Unwetter in der Nähe des Veranstaltungsorts prüfen', 'Den tatsächlichen Standort und den über Mitternacht UTC hinausreichenden Veranstaltungszeitraum prüfen.'],
  },
  'check-heat-advisory-by-venue-zone': {
    'zh-Hans': ['按场地所在区域代码核查高温提示', '将仍有效的区域高温提示转交市集主办方。排除恰在市集开场时失效的严重天气警报。'],
    'zh-Hant': ['按場地所在區域代碼查核高溫提示', '將仍有效的區域高溫提示轉交市集主辦方。排除恰在市集開場時失效的嚴重天氣警報。'],
    de: ['Hitzehinweis anhand des Zonencodes des Veranstaltungsorts prüfen', 'Den aktiven zonenbezogenen Hinweis an den Marktveranstalter weiterleiten. Eine Unwetterwarnung ausnehmen, die genau zur Marktöffnung endet.'],
  },
  'resolve-missing-venue-zone-before-race-start': {
    'zh-Hans': ['比赛开始前补齐场地的气象预警覆盖信息', '风暴预警与比赛时段重叠，但未提供可供点位核查的多边形范围。需获取起跑线所在地的预警分区。'],
    'zh-Hant': ['比賽開始前補齊場地的氣象警報覆蓋資訊', '風暴警報與比賽時段重疊，但未提供可供點位查核的多邊形範圍。需取得起跑線所在地的警報分區。'],
    de: ['Lücken in der Warngebietsabdeckung vor Rennbeginn klären', 'Die Warnzone für den Start ermitteln, wenn sich eine Sturmwarnung mit der Rennzeit überschneidet, aber kein Polygon zur punktgenauen Prüfung enthält.'],
  },
};
