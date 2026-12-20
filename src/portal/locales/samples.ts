import type { WorkbenchPresetView } from '../presets.js';

type Locale = 'zh-Hans' | 'zh-Hant' | 'de';
type Text = readonly [simplified: string, traditional: string, german: string];
type Rule = readonly [RegExp, ...Text];
const language = { 'zh-Hans': 0, 'zh-Hant': 1, de: 2 } as const;

// Only presentation fields are translated. IDs, raw evidence, API payloads and
// all calculated numbers are copied from the current server-side sample.
const phrases: Record<string, Text> = {
  'Unknown': ['未知', '未知', 'Unbekannt'],
  'None': ['无', '無', 'Keine'],
  'Unspecified': ['未指定', '未指定', 'Keine Angabe'],
  'BLOCK': ['拦截', '攔截', 'Gesperrt'],
  'REWRITE': ['改写', '改寫', 'Ändern'],
  'PASS': ['通过', '通過', 'Bestanden'],
  'REVIEW': ['复核', '複核', 'Prüfen'],
  'HOLD': ['暂缓', '暫緩', 'Stopp'],
  'VERIFY': ['核实', '確認', 'Prüfen'],
  'CHECK': ['待核实', '待確認', 'Prüfen'],
  'VALID': ['有效', '有效', 'Gültig'],
  'DIFFERS': ['不一致', '不一致', 'Abweichung'],
  'ALIGNED': ['一致', '一致', 'Passend'],
  'MISMATCH': ['不符', '不符', 'Unpassend'],
  'CRITICAL': ['紧急', '緊急', 'Kritisch'],
  'HIGH': ['高', '高', 'Hoch'],
  'MEDIUM': ['中', '中', 'Mittel'],
  'LOW': ['低', '低', 'Niedrig'],
  'HIGH · ': ['高风险 · ', '高風險 · ', 'Hohes Risiko · '],
  'LOW · ': ['低风险 · ', '低風險 · ', 'Geringes Risiko · '],
  'MEDIUM · ': ['中风险 · ', '中風險 · ', 'Mittleres Risiko · '],
  'CRITICAL · ': ['严重风险 · ', '嚴重風險 · ', 'Kritisches Risiko · '],
  'Review': ['待复核', '待複核', 'Prüfen'],

  // Landed cost
  '#1 Plush Toy': ['#1 毛绒玩具', '#1 絨毛玩具', '#1 Plüschtier'],
  '#1 Carton Cliff': ['#1 箱高与运费', '#1 箱高與運費', '#1 Kartonhöhe'],
  '#1 Lithium Bank': ['#1 移动电源', '#1 行動電源', '#1 Powerbank'],
  'Plush toy keychain': ['毛绒玩具钥匙扣', '絨毛玩具鑰匙圈', 'Plüschtier als Schlüsselanhänger'],
  'Carton height and shipping costs': ['箱高对运费的影响', '箱高對運費的影響', 'Kartonhöhe und Frachtkosten'],
  'Lithium Power Bank': ['锂电池移动电源', '鋰電池行動電源', 'Powerbank mit Lithium-Akku'],
  'Compare freight charges before and after reducing the carton height from 28 cm to 20 cm.': [
    '对比纸箱高度从 28 cm 降至 20 cm 前后的运费。',
    '比較紙箱高度從 28 cm 降至 20 cm 前後的運費。',
    'Vergleichen Sie die Frachtkosten bei 28 cm und 20 cm Kartonhöhe.',
  ],
  'Check the age classification and US toy safety requirements before ordering.': [
    '下单前请核实年龄分级和美国玩具安全要求。',
    '下單前請確認適用的年齡分級和美國玩具安全要求。',
    'Prüfen Sie vor der Bestellung die Alterseinstufung und die US-Sicherheitsvorschriften für Spielzeug.',
  ],
  'Check which US toy safety rules apply before shipping.': [
    '发货前请核实适用的美国玩具安全规定。',
    '出貨前請確認適用的美國玩具安全規定。',
    'Prüfen Sie vor dem Versand, welche US-Sicherheitsvorschriften für Spielzeug gelten.',
  ],
  'Confirm the battery test report, carrier acceptance and any battery surcharges.': [
    '请核实电池测试报告、承运商是否收运以及电池附加费。',
    '請確認電池測試報告、承運商是否收運及電池附加費。',
    'Prüfen Sie den Batterieprüfbericht, die Annahme durch den Frachtführer und mögliche Batteriezuschläge.',
  ],
  'Individual costs are rounded separately and may differ from the total by a cent.': [
    '各项费用单独四舍五入，相加后可能与总额相差一美分。',
    '各項費用分別四捨五入，加總後可能與總額相差一美分。',
    'Durch Einzelrundungen kann die Summe um einen Cent vom Gesamtbetrag abweichen.',
  ],
  'Cost per unit': ['单件到岸成本', '單件到岸成本', 'Kosten/Stück'],
  'Landed / Unit': ['单件到岸成本', '單件到岸成本', 'Kosten/Stück'],
  'Effective Duty': ['实际关税税率', '實際關稅稅率', 'Effektiver Zollsatz'],
  'Goods (FOB)': ['货值（FOB）', '貨值（FOB）', 'Ware (FOB)'],
  'Duty': ['关税', '關稅', 'Zoll'],
  'Customs fees': ['海关规费', '海關規費', 'Zollgebühren'],
  'Freight': ['运费', '運費', 'Fracht'],
  'Omitted': ['未计入', '未計入', 'Nicht enthalten'],
  'Unit Landed Composition (100% Scale)': ['单件到岸成本构成（100%）', '單件到岸成本組成（100%）', 'Einstandskosten pro Stück (100%)'],
  'Purchase limits · ': ['采购上限 · ', '採購上限 · ', 'Einkaufsgrenzen · '],
  'Rate-Card Freight Optimization: ': ['费率表运费对比 · ', '費率表運費比較 · ', 'Ersparnis laut Frachttarif · '],
  '[!] Duty & Hazmat Alert: ': ['[!] 关税与危险品提示 · ', '[!] 關稅與危險品提示 · ', '[!] Zoll und Gefahrgut · '],
  'No mandatory PGA flags': ['未触发其他政府机构的强制要求提示', '未觸發其他政府機關的強制要求提示', 'Keine Hinweise auf zwingende PGA-Auflagen'],

  // Listing claims
  '#3 Compliance Linter': ['#3 商品合规', '#3 商品合規', '#3 Produktprüfung'],
  'CPSC eFiling & Copy Linter': ['CPSC 电子申报与商品文案核查', 'CPSC 電子申報與商品文案檢查', 'CPSC eFiling und Werbeaussagen'],
  'A 14+ collectible box marketed to children. Review the listing claims and test actual exposure before deciding on a California warning.': [
    '标注 14+ 的收藏卡盒却面向儿童推广。请核查商品文案并测试实际暴露水平，再判断是否需要加州警示。',
    '標示 14+ 的收藏卡盒卻面向兒童推廣。請檢查商品文案並測試實際暴露程度，再判斷是否需要加州警示。',
    'Eine Sammelkartenbox ab 14 wird für Kinder beworben. Prüfen Sie die Aussagen und messen Sie die tatsächliche Exposition, bevor Sie über einen Warnhinweis für Kalifornien entscheiden.',
  ],
  'Check the product certificate, filing requirements and the claims made in the listing.': [
    '请核实产品证书、申报要求和商品页上的宣传内容。',
    '請確認產品證書、申報要求及商品頁上的宣傳內容。',
    'Prüfen Sie das Produktzertifikat, die Meldepflichten und die Werbeaussagen im Angebot.',
  ],
  'Copy Verdict': ['文案审核结果', '文案審核結果', 'Textprüfung'],
  'CPSC eFiling': ['CPSC 电子申报', 'CPSC 電子申報', 'CPSC eFiling'],
  'Mandatory': ['强制申报', '強制申報', 'Pflicht'],
  'Document Checks': ['文件核查项', '文件檢查項目', 'Dokumentprüfungen'],
  'CA Prop 65': ['加州第 65 号提案', '加州第 65 號提案', 'Kalifornien, Prop 65'],
  'HIGH Risk': ['高风险', '高風險', 'Hohes Risiko'],
  'LOW Risk': ['低风险', '低風險', 'Geringes Risiko'],
  'MEDIUM Risk': ['中风险', '中風險', 'Mittleres Risiko'],
  'Compliance Gate & Listing Audit Signal Split (100% Scale)': ['合规与商品信息核查项分布（100%）', '合規與商品資訊檢查項目分布（100%）', 'Prüfpunkte für Regelkonformität und Angebot (100%)'],
  'Docs': ['必备文件', '必備文件', 'Pflichtunterlagen'],
  'Channel Flags': ['渠道警告', '通路警示', 'Kanalwarnungen'],
  'Copy/P65 Risks': ['文案与 P65 风险', '文案與 P65 風險', 'Text-/P65-Risiken'],
  'ID checks': ['标识码核查', '識別碼檢查', 'ID-Prüfungen'],
  'FIX_LISTING · ': ['修正商品信息 · ', '修正商品資訊 · ', 'Angebot korrigieren · '],
  'Remove or substantiate flagged claims before publishing.': [
    '发布前请删除标记的宣传语或提供依据。', '發布前請刪除標記的宣傳語或提供佐證。', 'Entfernen oder belegen Sie die markierten Aussagen vor der Veröffentlichung.',
  ],
  'Recall search skipped.': ['已跳过召回查询。', '已略過召回查詢。', 'Rückrufsuche übersprungen.'],
  'Recall search partial.': ['召回查询仅部分完成。', '召回查詢僅部分完成。', 'Rückrufsuche nur teilweise durchgeführt.'],

  // Supplier screening
  '#4 Supplier Audit': ['#4 供应商核查', '#4 供應商審查', '#4 Lieferanten'],
  'China Supplier & Payee Review': ['中国供应商与收款方核查', '中國供應商與收款方審查', 'Chinesische Lieferanten und Zahlungsempfänger'],
  'Sample payment request from a Dongguan supplier. The wire instructions name a different company. Check who may collect the deposit.': [
    '东莞供应商发来付款申请，电汇指示却列出另一家公司。请核实谁有权收取预付款。',
    '東莞供應商提出付款申請，電匯指示卻列出另一家公司。請確認誰有權收取預付款。',
    'In den Überweisungsdaten eines Lieferanten aus Dongguan steht ein anderer Firmenname. Prüfen Sie, wer die Anzahlung entgegennehmen darf.',
  ],
  'Payment Review': ['付款审核', '付款審核', 'Zahlung'],
  'Before sending a deposit': ['支付预付款前', '支付預付款前', 'Vor der Anzahlung'],
  'Payee Name': ['收款方名称', '收款方名稱', 'Empfängername'],
  'Compare with the seller': ['与卖方名称核对', '與賣方名稱核對', 'Mit Verkäufer abgleichen'],
  'USCC Checksum': ['统一社会信用代码校验位', '統一社會信用代碼檢查碼', 'USCC-Prüfziffer'],
  'Registration not checked': ['尚未核实企业登记', '尚未確認公司登記', 'Registereintrag ungeprüft'],
  'Trade Controls': ['贸易管制', '貿易管制', 'Handelskontrollen'],
  'Supplier evidence by source': ['各来源的供应商核查信息', '各來源的供應商審查資料', 'Lieferantennachweise nach Quelle'],
  'Counts do not indicate clearance': ['数量不代表审核通过', '數量不代表審查通過', 'Die Anzahl belegt keine Freigabe'],
  'Business profile': ['企业概况', '企業概況', 'Firmenprofil'],
  'Different names': ['名称不一致', '名稱不一致', 'Andere Namen'],
  'Before payment · ': ['付款前 · ', '付款前 · ', 'Vor der Zahlung · '],
  'Hold wire. Confirm payee via a known phone number and obtain a signed collection mandate.': [
    '暂停电汇。请拨打已知可信号码核实收款方，并取得签署的代收款授权书。',
    '暫停電匯。請撥打已知可信的電話確認收款方，並取得已簽署的代收款授權書。',
    'Setzen Sie die Überweisung aus. Bestätigen Sie den Empfänger telefonisch über eine bekannte Nummer und verlangen Sie eine unterschriebene Inkassovollmacht.',
  ],
  'Different payee. Confirm authority by independent callback.': [
    '收款方不同。请通过独立渠道取得电话号码，回拨核实收款授权。',
    '收款方不同。請透過獨立管道取得電話號碼，回撥確認收款授權。',
    'Abweichender Empfänger. Prüfen Sie die Vollmacht per Rückruf über eine unabhängig ermittelte Nummer.',
  ],

  // Certification
  '#5 Cert Forensics': ['#5 认证核查', '#5 認證檢查', '#5 Zertifikate'],
  'UL Scope & FCC Lab Review': ['UL 认证范围与 FCC 实验室核查', 'UL 認證範圍與 FCC 實驗室檢查', 'UL-Geltungsbereich und FCC-Prüflabor'],
  'Bluetooth power bank · UL 1642 covers the cell. Check finished-product evidence, the transmitter grant and OEM authorization.': [
    '蓝牙移动电源的 UL 1642 认证针对电芯。请核查成品证明、发射器授权和 OEM 授权。',
    '藍牙行動電源的 UL 1642 認證針對電芯。請檢查成品證明、發射器許可和 OEM 授權。',
    'Bei dieser Bluetooth-Powerbank deckt UL 1642 die Zelle ab. Prüfen Sie die Nachweise für das Endprodukt, die Sendezulassung und die OEM-Vollmacht.',
  ],
  'Review Priority': ['核查优先级', '檢查優先順序', 'Priorität'],
  'UL Scope Gate': ['UL 认证范围', 'UL 認證範圍', 'UL-Geltungsbereich'],
  'FCC Evidence': ['FCC 证明', 'FCC 證明', 'FCC-Nachweis'],
  'GET GRANT': ['索取授权书', '索取許可文件', 'Zulassung anfordern'],
  'Check the transmitter ID': ['核实发射器 ID', '確認發射器 ID', 'Sender-ID prüfen'],
  'Holder vs. OEM': ['持证人与代工厂', '持證人與代工廠', 'Inhaber und OEM'],
  'Confirm brand authorization': ['核实品牌授权', '確認品牌授權', 'Markenvollmacht prüfen'],
  'Evidence to request from the supplier': ['需向供应商索取的证明', '須向供應商索取的證明', 'Vom Lieferanten anzufordernde Nachweise'],
  'Each area counted once': ['每类只计一次', '每類只計一次', 'Jeder Bereich zählt einmal'],
  'UL scope': ['UL 认证范围', 'UL 認證範圍', 'UL-Umfang'],
  'FCC grant': ['FCC 授权', 'FCC 許可', 'FCC-Zulassung'],
  'Test site': ['测试场地', '測試場地', 'Prüfort'],
  'Brand authority': ['品牌授权', '品牌授權', 'Markenvollmacht'],
  'Scope review · ': ['核查适用范围 · ', '確認適用範圍 · ', 'Geltungsbereich · '],
  'Check UL 2056 for the finished power bank. Verify the file and grant in the UL and FCC directories.': [
    '请核实移动电源成品是否符合 UL 2056，并分别在 UL 和 FCC 目录中核实档案与授权。',
    '請確認行動電源成品是否符合 UL 2056，並分別在 UL 和 FCC 目錄中查核檔案與許可。',
    'Prüfen Sie UL 2056 für die fertige Powerbank. Gleichen Sie die Akte im UL-Verzeichnis und die Zulassung im FCC-Verzeichnis ab.',
  ],
  'Next steps · ': ['后续核查 · ', '後續查核 · ', 'Nächste Schritte · '],
  'Confirm file, holder and model in UL Product iQ. Verify FCC lab site, designation, scope, expiry and ownership. Obtain signed OEM or private-label authorization.': [
    '在 UL Product iQ 核实档案、持证人和型号。核查 FCC 实验室的场地、指定资格、认可范围、到期日和所有权。取得签署的 OEM 或贴牌授权书。',
    '在 UL Product iQ 確認檔案、持證人及型號。查核 FCC 實驗室的場地、指定資格、認可範圍、到期日及所有權。取得已簽署的 OEM 或貼牌授權書。',
    'Gleichen Sie Akte, Inhaber und Modell in UL Product iQ ab. Prüfen Sie Standort, Benennung, Geltungsbereich, Ablaufdatum und Eigentumsverhältnisse des FCC-Labors. Fordern Sie eine unterzeichnete OEM- oder Eigenmarkenvollmacht an.',
  ],

  '#10 Entity Domain': ['#10 主体与域名', '#10 主體與網域', '#10 Firma und Domain'],
  'Entity, Payee & Domain Audit': ['企业主体、收款方与域名核查', '企業主體、收款方與網域檢查', 'Firma, Zahlungsempfänger und Domain'],
  'Compare the supplier’s registered name, payment recipient and email domain before wiring funds.': [
    '电汇前请比对供应商登记名称、收款方和电子邮箱域名。',
    '電匯前請比對供應商登記名稱、收款方和電子郵件網域。',
    'Gleichen Sie vor der Überweisung den eingetragenen Firmennamen, den Zahlungsempfänger und die E-Mail-Domain ab.',
  ],
  'Verify who can collect the payment through a trusted contact before sending funds.': [
    '转账前请通过可信联系人核实收款授权。', '轉帳前請透過可信任的聯絡人確認收款授權。',
    'Klären Sie vor der Überweisung mit einer vertrauenswürdigen Kontaktperson, wer das Geld entgegennehmen darf.',
  ],
  'Consistency Gate': ['一致性核查', '一致性檢查', 'Abgleich'],
  'HIGH RISK': ['高风险', '高風險', 'Hohes Risiko'],
  'NO MATCH': ['未匹配', '未比對到', 'Kein Treffer'],
  'RDAP SKIPPED · DNS SKIPPED': ['已跳过 RDAP 和 DNS 查询', '已略過 RDAP 和 DNS 查詢', 'RDAP und DNS übersprungen'],
  'High Flags': ['高风险提示', '高風險警示', 'Hohe Risiken'],
  'Verify Queue': ['待核实', '待確認', 'Zu prüfen'],
  'Medium/Info': ['中风险或提示', '中風險或提示', 'Mittel/Info'],
  'Sanctions Clear': ['制裁快照无匹配', '制裁快照無相符項', 'Kein Listentreffer'],
  'Counterparty Evidence & Contradiction Distribution (100% Scale)': ['交易对手证据与矛盾项分布（100%）', '交易對象佐證與矛盾項分布（100%）', 'Nachweise und Widersprüche zum Geschäftspartner (100%)'],
  'HOLD AND CALL BACK · ': ['暂缓付款并回拨 · ', '暫緩付款並回撥 · ', 'Zahlung stoppen und zurückrufen · '],
  'Hold payment. Call a previously verified number, never a number from the change request.': [
    '暂停付款，拨打此前已核实的电话号码。切勿使用变更申请中提供的号码。',
    '暫停付款，撥打先前已確認的電話號碼。切勿使用變更申請中提供的號碼。',
    'Setzen Sie die Zahlung aus. Rufen Sie eine bereits bestätigte Nummer an. Verwenden Sie niemals die Nummer aus der Änderungsanfrage.',
  ],
  'No contradictions triggered': ['未发现矛盾项', '未發現矛盾項', 'Keine Widersprüche festgestellt'],

  // Software and online retail
  '#11 OSS Health': ['#11 开源包检查', '#11 開源套件檢查', '#11 OSS-Prüfung'],
  'npm and PyPI packages': ['npm 与 PyPI 软件包', 'npm 與 PyPI 套件', 'npm- und PyPI-Pakete'],
  'Check two sample packages for license conflicts, security advisories and maintenance risks.': [
    '检查两个示例软件包的许可证冲突、安全公告和维护风险。',
    '檢查兩個範例套件的授權條款衝突、安全公告及維護風險。',
    'Prüfen Sie zwei Beispielpakete auf Lizenzkonflikte, Sicherheitshinweise und Wartungsrisiken.',
  ],
  'Review the security advisory, license terms and maintenance status before installing.': [
    '安装前请查阅安全公告、许可条款和维护状态。',
    '安裝前請查閱安全公告、授權條款及維護狀態。',
    'Prüfen Sie vor der Installation den Sicherheitshinweis, die Lizenzbedingungen und den Wartungsstatus.',
  ],
  'Install Gate': ['安装审核', '安裝審核', 'Installation'],
  'Advisories': ['安全公告', '安全公告', 'Sicherheitshinweise'],
  'License Gate': ['许可证审核', '授權條款審核', 'Lizenzprüfung'],
  'Commercial SaaS copyleft policy': ['商业 SaaS 的 Copyleft 政策', '商業 SaaS 的 Copyleft 政策', 'Copyleft-Regeln für kommerzielle SaaS'],
  'Flagged Score': ['风险包评分', '風險套件評分', 'Wert des markierten Pakets'],
  'Dependency Batch Verdict Distribution (100% Scale)': ['依赖包审核结果分布（100%）', '相依套件審核結果分布（100%）', 'Prüfergebnisse der Abhängigkeiten (100%)'],
  'Live Lookup: Offline CI Metadata': ['查询来源 · 离线 CI 元数据', '查詢來源 · 離線 CI 中繼資料', 'Quelle · Offline-Metadaten aus der CI'],
  'Live Lookup: Enabled': ['已启用实时查询', '已啟用即時查詢', 'Live-Abfrage aktiviert'],
  'Unverified': ['未核实', '未確認', 'Ungeprüft'],
  'Blocked': ['已拦截', '已攔截', 'Gesperrt'],
  'Approved': ['已通过', '已通過', 'Freigegeben'],
  'Next action · ': ['下一步 · ', '下一步 · ', 'Nächster Schritt · '],
  'No risk flags triggered': ['未触发风险提示', '未觸發風險警示', 'Keine Risikohinweise'],
  '#12 Shopify Diff': ['#12 Shopify 变更', '#12 Shopify 變更', '#12 Shopify'],
  'Shopify catalog changes': ['Shopify 商品目录变更', 'Shopify 商品目錄變更', 'Änderungen im Shopify-Katalog'],
  'Compare two store snapshots for new products, price changes, promotions and stockouts.': [
    '对比两次店铺快照，查看新品、价格变动、促销与缺货情况。',
    '比較兩次商店快照，查看新品、價格變動、促銷與缺貨情況。',
    'Vergleichen Sie zwei Datenstände des Shops auf neue Produkte, Preisänderungen, Aktionen und ausverkaufte Artikel.',
  ],
  'Product changes': ['商品变动', '商品變動', 'Sortiment'],
  'PROMO_STARTED': ['促销开始（PROMO_STARTED）', '促銷開始（PROMO_STARTED）', 'Aktionsbeginn (PROMO_STARTED)'],
  'Price Shifts': ['价格变动', '價格變動', 'Preisänderungen'],
  'Promo Events': ['促销变动', '促銷變動', 'Aktionen'],
  'Stock Events': ['库存变动', '庫存變動', 'Bestandsänderungen'],
  'No confirmed in-stock cut': ['未确认现货降价', '未確認現貨降價', 'Keine bestätigte Preissenkung bei Lagerware'],
  'No compare-at shift': ['划线价未变', '劃線價未變', 'Vergleichspreis unverändert'],
  'Availability unknown': ['库存状态未知', '庫存狀態未知', 'Verfügbarkeit unbekannt'],
  'Detected Storefront Diff Event Mix (100% Scale)': ['店铺变动类型分布（100%）', '商店變動類型分布（100%）', 'Änderungen im Shop nach Art (100%)'],
  'SKU Delta': ['SKU 增减', 'SKU 增減', 'SKU-Zu-/Abgänge'],
  'Price Moves': ['调价', '調價', 'Preisänderungen'],
  'Promo Shifts': ['促销变动', '促銷變動', 'Aktionswechsel'],
  'Repricing check · ': ['调价前核实 · ', '調價前確認 · ', 'Preisabgleich · '],
  '[!] Diff Highlights: ': ['[!] 主要变化 · ', '[!] 主要變動 · ', '[!] Wichtigste Änderungen · '],
  '#13 SaaS Diff': ['#13 SaaS 费用', '#13 SaaS 費用', '#13 SaaS-Preise'],
  'SaaS Pricing & Tier Change Diff': ['SaaS 定价与套餐变动', 'SaaS 定價與方案變動', 'SaaS-Preise und Tarifänderungen'],
  'The Starter plan switched from a workspace price to a per-seat price. Compare the same team on both plans before renewing.': [
    'Starter 套餐从按工作区计费改为按席位计费。续订前请按相同团队规模对比新旧费用。',
    'Starter 方案從按工作區計費改為按席位計費。續訂前請以相同團隊規模比較新舊費用。',
    'Der Starter-Tarif wird jetzt pro Nutzer statt pro Arbeitsbereich berechnet. Vergleichen Sie vor der Verlängerung beide Preise für dasselbe Team.',
  ],
  'Annual change': ['年费变化', '年費變動', 'Jahresdifferenz'],
  'Discount needed': ['所需降幅', '所需降幅', 'Nötiger Rabatt'],
  'To keep the old budget': ['保持原预算所需', '維持原預算所需', 'Für das bisherige Budget'],
  'New monthly bill': ['新月费', '新月費', 'Neuer Monatsbetrag'],
  'Billed seats': ['计费席位', '計費席位', 'Berechnete Nutzer'],
  'Subscription only': ['仅含订阅费', '僅含訂閱費', 'Nur Abonnement'],
  'Including usage': ['含用量费', '含用量費', 'Inklusive Nutzung'],
  'Changes across all plans': ['所有套餐的变动', '所有方案的變動', 'Änderungen in allen Tarifen'],
  'Price hikes': ['涨价', '漲價', 'Preiserhöhungen'],
  'Billing changes': ['计费单位变更', '計費單位變更', 'Neue Abrechnung'],
  'Limit cuts': ['额度下调', '額度調降', 'Niedrigere Limits'],
  'Added or removed': ['新增或取消套餐', '新增或取消方案', 'Neu oder entfernt'],
  'Negotiate · ': ['议价建议 · ', '議價建議 · ', 'Verhandlung · '],
  'Renewal · ': ['续订 · ', '續訂 · ', 'Verlängerung · '],
  'Price basis · ': ['计费依据 · ', '計費依據 · ', 'Preisbasis · '],

  // Official listings
  '#14 Job Verify': ['#14 职位核实', '#14 職缺查核', '#14 Stellenprüfung'],
  'Job Board Official ATS Verification': ['对照雇主招聘系统核实职位', '對照雇主招聘系統查核職缺', 'Stellenanzeige mit dem Arbeitgeber abgleichen'],
  'A job board lists a worldwide remote role. Check the employer’s posting for the same job ID and a proposed work location in Colorado.': [
    '招聘平台称该职位可在全球远程办公。请按相同职位 ID 核对雇主公告，确认能否在科罗拉多州工作。',
    '招聘平台稱該職缺可在全球遠端工作。請依相同職缺 ID 核對雇主公告，確認能否在科羅拉多州工作。',
    'Ein Jobportal bietet eine Stelle weltweit im Homeoffice an. Prüfen Sie anhand derselben Stellen-ID beim Arbeitgeber, ob Arbeit aus Colorado möglich ist.',
  ],
  'Work location': ['工作地点', '工作地點', 'Arbeitsort'],
  'Outside area': ['超出范围', '超出範圍', 'Außerhalb'],
  'Official posting': ['雇主公告', '雇主公告', 'Originalanzeige'],
  'Active': ['招聘中', '徵才中', 'Aktiv'],
  'Check status': ['核实状态', '確認狀態', 'Status prüfen'],
  'No matching ID': ['无匹配 ID', '無相符 ID', 'Keine passende ID'],
  'Listed locations': ['列明的地区', '列明的地區', 'Genannte Gebiete'],
  'No exclusions listed': ['未列明排除地区', '未列明排除地區', 'Keine Ausschlüsse angegeben'],
  'Deadline': ['申请截止日', '申請截止日', 'Bewerbungsfrist'],
  'Not listed': ['未列明', '未列明', 'Nicht angegeben'],
  'Work authorization required': ['需工作许可', '須有工作許可', 'Arbeitserlaubnis erforderlich'],
  'Check work eligibility': ['核实工作资格', '確認工作資格', 'Arbeitsberechtigung prüfen'],
  'Places named in the posting': ['招聘公告列出的地区', '招聘公告列出的地區', 'Gebiete in der Stellenanzeige'],
  'Countries allowed': ['允许的国家', '允許的國家', 'Erlaubte Länder'],
  'States allowed': ['允许的州', '允許的州', 'Erlaubte US-Staaten'],
  'Countries excluded': ['排除的国家', '排除的國家', 'Länder ausgeschlossen'],
  'States excluded': ['排除的州', '排除的州', 'Ausgeschl. US-Staaten'],
  'Skip for this location · ': ['该地点不适用 · ', '該地點不適用 · ', 'Arbeitsort ausgeschlossen · '],
  'Application · ': ['申请 · ', '申請 · ', 'Bewerbung · '],
  'Official listing · ': ['雇主原文 · ', '雇主原文 · ', 'Originalanzeige · '],
  'Check the employer’s board': ['请查看雇主招聘页', '請查看雇主招聘頁', 'Stellenportal des Arbeitgebers prüfen'],
  // Citation and schedule verification
  '#17 Citations': ['#17 引用核查', '#17 引用檢查', '#17 Quellenprüfung'],
  'Web Citation Link-Rot & Fact Drift Audit': ['网页引用失效与事实变动核查', '網頁引用失效與事實變動檢查', 'Defekte Quellenlinks und geänderte Angaben'],
  'Check a rule, an outdated subscription price and an archived specification. Use the repair order to update the document.': [
    '核查一项规则、过期的订阅价格和归档的规范，按修复顺序更新文档。',
    '查核一項規則、過期的訂閱價格及封存的規範，按修復順序更新文件。',
    'Prüfen Sie eine Regel, einen veralteten Abopreis und eine archivierte Spezifikation. Aktualisieren Sie das Dokument in der empfohlenen Reihenfolge.',
  ],
  'First repair': ['优先修复', '優先修復', 'Zuerst prüfen'],
  'No flags': ['无异常提示', '無異常警示', 'Keine Hinweise'],
  'Fresh': ['仍有效', '仍有效', 'Aktuell'],
  'Quote and figures match': ['引文与数字相符', '引文與數字符合', 'Zitat und Zahlen stimmen'],
  'Changed': ['内容变动', '內容變動', 'Geändert'],
  'Recheck the claim': ['重新核实说法', '重新確認說法', 'Aussage prüfen'],
  'Broken': ['链接失效', '連結失效', 'Link defekt'],
  'Replace the link': ['替换链接', '更換連結', 'Link ersetzen'],
  'Citation checks': ['引用核查', '引用檢查', 'Quellenprüfung'],
  'Blocked or unknown': ['访问受阻或未知', '存取受阻或未知', 'Blockiert oder unklar'],
  'Repair order · ': ['修复顺序 · ', '修復順序 · ', 'Reihenfolge der Korrekturen · '],
  'Sources · ': ['来源 · ', '來源 · ', 'Quellen · '],
  'replace source': ['替换来源', '更換來源', 'Quelle ersetzen'],
  'recheck claim': ['复核说法', '複核說法', 'Aussage prüfen'],
  'verified fresh': ['已确认有效', '已確認有效', 'Aktualität bestätigt'],
  'drift detected': ['发现内容变动', '發現內容變動', 'Änderung erkannt'],
  'link broken': ['链接失效', '連結失效', 'Link defekt'],
  'access blocked': ['访问受阻', '存取受阻', 'Zugriff blockiert'],
  'unverified': ['未核实', '未確認', 'Ungeprüft'],
  '#18 Store Hours': ['#18 营业时间', '#18 營業時間', '#18 Öffnungszeiten'],
  'Local Store Hours & Holiday Conflict Check': ['门店营业时间与节假日冲突核查', '門市營業時間與假日衝突檢查', 'Öffnungszeiten und Feiertagsabweichungen'],
  'Visit advice': ['到店建议', '到店建議', 'Besuchstipp'],
  'Call first': ['先致电', '先致電', 'Anrufen'],
  'Christmas Day': ['圣诞节', '聖誕節', 'Erster Weihnachtstag'],
  'Check local schedule': ['核实当地营业时间', '確認當地營業時間', 'Öffnungszeiten vor Ort prüfen'],
  'Arrival': ['到店时间', '到店時間', 'Ankunft'],
  'Usual hours': ['常规营业时间', '平常營業時間', 'Reguläre Zeiten'],
  'Official schedule': ['官方公布时间', '官方公布時間', 'Offizielle Angabe'],
  'Map hours': ['地图营业时间', '地圖營業時間', 'Kartendienst'],
  'Directory listing': ['商家目录所列', '商家目錄所列', 'Verzeichniseintrag'],
  'Weekly schedule comparison': ['每周营业时间对比', '每週營業時間比較', 'Vergleich der Wochenpläne'],
  'Same hours': ['时间一致', '時間一致', 'Gleiche Zeiten'],
  'Different times': ['时间不同', '時間不同', 'Andere Zeiten'],
  'Open vs closed': ['营业与否不一致', '營業與否不一致', 'Offen/geschlossen'],
  'Missing hours': ['缺少时间', '缺少時間', 'Fehlende Zeiten'],
  'Call first · ': ['请先致电 · ', '請先致電 · ', 'Vorher anrufen · '],
  'Visit · ': ['到店 · ', '到店 · ', 'Besuch · '],
  'Hours differ · ': ['时间差异 · ', '時間差異 · ', 'Abweichungen · '],
  'No differences found': ['未发现差异', '未發現差異', 'Keine Abweichungen festgestellt'],
  'MON': ['周一', '週一', 'Mo.'],
  'TUE': ['周二', '週二', 'Di.'],
  'WED': ['周三', '週三', 'Mi.'],
  'THU': ['周四', '週四', 'Do.'],
  'FRI': ['周五', '週五', 'Fr.'],
  'SAT': ['周六', '週六', 'Sa.'],
  'SUN': ['周日', '週日', 'So.'],
  'closed': ['休息', '休息', 'geschlossen'],
  'unknown': ['未知', '未知', 'unbekannt'],
  'vs': ['对比', '對照', 'gegenüber'],

  'No match': ['无匹配', '無相符項目', 'Kein Treffer'],
};

// Match complete phrases so a changed decision or new regulatory notice
// cannot accidentally inherit a translation of a different outcome.
const landed: readonly Rule[] = [
  [/^(\d+) units from China to the US by express air · (\$\S+) FOB each$/,
    '$1 件，中国空运快递至美国 · 单件 FOB $2',
    '$1 件，中國空運快遞至美國 · 單件 FOB $2',
    '$1 Stück per Luftexpress aus China in die USA · FOB $2 je Stück'],
  [/^(\d+) units × (\$\S+) FOB · ([\d.]+%) duty including ([\d.]+)\. Confirm UN 38\.3, carrier acceptance and battery fees\.$/,
    '$1 件 × $2 FOB · 关税税率 $3，含 $4。请核实 UN 38.3、承运商是否收运及电池费用。',
    '$1 件 × $2 FOB · 關稅稅率 $3，含 $4。請確認 UN 38.3、承運商是否收運及電池費用。',
    '$1 Stück × $2 FOB · $3 Zoll inkl. $4. Prüfen Sie UN 38.3, die Annahme durch den Frachtführer und Batteriegebühren.'],
  [/^(\$\S+) total \(([\d.]+)x FOB\)$/, '总计 $1（FOB 的 $2 倍）', '合計 $1（FOB 的 $2 倍）', 'Gesamt $1 ($2 × FOB)'],
  [/^(MPF \S+) · No HMF$/, '$1 · 无 HMF', '$1 · 無 HMF', '$1 · keine HMF'],
  [/^([\d.]+)kg billed \/ ([\d.]+)kg actual$/, '计费重 $1 kg / 实重 $2 kg', '計費重 $1 kg / 實重 $2 kg', 'Berechnet $1 kg / tatsächlich $2 kg'],
  [/^Air freight saves (\$\S+) at benchmark rates\. With express, a ([\d.]+%) margin requires (\$\S+) per sale\. At the stated sale price, pay up to (\$\S+) FOB per unit\.$/,
    '按基准运价，普通空运可节省 $1。选用快递时，要达到 $2 的利润率，每件需卖到 $3。按给定售价，单件 FOB 采购价上限为 $4。',
    '按基準運價，一般空運可節省 $1。選用快遞時，要達到 $2 的利潤率，每件須賣到 $3。按指定售價，單件 FOB 採購價上限為 $4。',
    'Luftfracht spart zum Referenztarif $1. Bei Expressversand erfordert eine Marge von $2 einen Stückpreis von $3. Beim angegebenen Verkaufspreis sind höchstens $4 FOB je Stück möglich.'],
  [/^Height from ([\d.]+)cm to ([\d.]+)cm: ([\d.]+)kg -> ([\d.]+)kg, (\$\S+) -> (\$\S+), save (\$\S+) \/ ([\d.]+%)\.$/,
    '箱高 $1 cm → $2 cm，计费重 $3 kg → $4 kg，运费 $5 → $6，节省 $7（$8）。',
    '箱高 $1 cm → $2 cm，計費重 $3 kg → $4 kg，運費 $5 → $6，節省 $7（$8）。',
    'Höhe $1 cm → $2 cm, Frachtgewicht $3 kg → $4 kg, Kosten $5 → $6. Ersparnis $7 ($8).'],
  [/^\[!\] (\S+) PGA \((.+)\): $/, '[!] 监管机构（PGA）风险 $1（$2）· ', '[!] 監管機關（PGA）風險 $1（$2）· ', '[!] PGA-Risiko $1 ($2) · '],
  [/^([\d.]+%) stacked duty (\(.+\)) \+ Ocean HMF (\$\S+)\.$/,
    '叠加关税税率 $1 $2，另计海运港口维护费（HMF）$3。',
    '累計關稅稅率 $1 $2，另計海運港口維護費（HMF）$3。',
    'Kumulierter Zollsatz $1 $2 zuzüglich Hafengebühr (HMF) von $3 bei Seefracht.'],
];

const rules: Partial<Record<WorkbenchPresetView['id'], readonly Rule[]>> = {
  'plush-toy': landed,
  'carton-r01': landed,
  'lithium-bank': landed,
  'compliance-guard': [
    [/^(\d+) flagged claims · Risk ([A-Z]+)$/, '$1 项宣传语被标记 · 风险等级 $2', '$1 項宣傳語被標記 · 風險等級 $2', 'Markierte Aussagen: $1 · Risikostufe $2'],
    [/^Effective ([\d-]+)$/, '$1 生效', '$1 生效', 'Gültig ab $1'],
    [/^(\d+) missing filing fields$/, '缺少 $1 个申报字段', '缺少 $1 個申報欄位', 'Fehlende Meldefelder: $1'],
    [/^(\d+) named chemicals · UPC OK$/, '列明 $1 种化学物质 · UPC 校验通过', '列明 $1 種化學物質 · UPC 驗證通過', 'Genannte Stoffe: $1 · UPC gültig'],
    [/^(\d+) named chemicals · UPC CHK$/, '列明 $1 种化学物质 · 请核实 UPC', '列明 $1 種化學物質 · 請確認 UPC', 'Genannte Stoffe: $1 · UPC prüfen'],
  ],
  'supplier-audit': [
    [/^([\d,]+) DHS\/OFAC rows · (\S+)$/, '$1 条 DHS/OFAC 记录 · $2', '$1 筆 DHS/OFAC 紀錄 · $2', 'DHS/OFAC-Einträge: $1 · $2'],
    [/^(\d+) hits$/, '$1 条匹配', '$1 筆相符', '$1 Treffer'],
  ],
  'cert-lab-verify': [
    [/^(\S+) · (\d+) red flags$/, '$1 · $2 项风险提示', '$1 · $2 項風險警示', '$1 · Warnsignale: $2'],
    [/^(\d+) red flags · (\d+) actions$/, '$1 项风险提示 · $2 项措施', '$1 項風險警示 · $2 項措施', 'Warnsignale: $1 · Maßnahmen: $2'],
    [/^Requires (.+)$/, '需符合 $1', '須符合 $1', 'Erforderlich: $1'],
  ],
  'entity-domain': [
    [/^(\S+) · DISABLED$/, '$1 · 实时查询已停用', '$1 · 即時查詢已停用', '$1 · Live-Abfragen deaktiviert'],
    [/^Risk: (\S+) · (\d+) findings$/, '风险等级 $1 · $2 项发现', '風險等級 $1 · $2 項發現', 'Risikostufe $1 · Befunde: $2'],
    [/^(\d+) snapshot hits$/, '快照匹配 $1 条', '快照相符 $1 筆', 'Treffer im Datenstand: $1'],
    [/^(\d+) high$/, '$1 项高风险', '$1 項高風險', 'Hohes Risiko: $1'],
    [/^(\d+) medium\/info contradictions$/, '$1 项中风险或提示级矛盾', '$1 項中風險或提示級矛盾', 'Widersprüche (Mittel/Info): $1'],
    [/^(\d+) items$/, '$1 项', '$1 項', 'Anzahl: $1'],
    [/^Snapshot: (.+)$/, '快照 · $1', '快照 · $1', 'Datenstand · $1'],
  ],
  'oss-health': [
    [/^(\d+) packages · (.+)$/, '$1 个软件包 · $2', '$1 個套件 · $2', 'Pakete: $1 · $2'],
    [/^(\d+\/\d+) approved · (\d+) blocked$/, '$1 通过 · $2 个被拦截', '$1 通過 · $2 個被攔截', 'Freigegeben: $1 · Gesperrt: $2'],
    [/^(\d+) reported$/, '$1 条公告', '$1 則公告', 'Meldungen: $1'],
    [/^(\d+) Critical\/High$/, '$1 项严重或高风险', '$1 項嚴重或高風險', 'Kritisch/hoch: $1'],
    [/^(\d+) conflict$/, '$1 项冲突', '$1 項衝突', 'Konflikte: $1'],
    [/^Replace the deprecated or yanked release (.+)\.$/, '请替换已弃用或撤回的版本 $1。', '請替換已棄用或撤回的版本 $1。', 'Ersetzen Sie die veraltete oder zurückgezogene Version $1.'],
    [/^\[!\] (.+) Flags: $/, '[!] $1 风险标记 · ', '[!] $1 風險標記 · ', '[!] Hinweise zu $1 · '],
  ],
  'shopify-diff': [
    [/^(\S+) · (\d+) products$/, '$1 · $2 款商品', '$1 · $2 款商品', '$1 · Produkte: $2'],
    [/^(.+) active products$/, '上架商品 $1 款', '上架商品 $1 款', 'Aktive Produkte: $1'],
    [/^(\d+) cut \/ (\d+) up$/, '降价 $1 / 涨价 $2', '降價 $1 / 漲價 $2', '$1 günstiger / $2 teurer'],
    [/^(\d+) shift$/, '$1 次变动', '$1 次變動', 'Änderungen: $1'],
    [/^(\d+) out \/ (\d+) in$/, '缺货 $1 / 补货 $2', '缺貨 $1 / 補貨 $2', '$1 ausverkauft / $2 wieder da'],
    [/^([\d.]+%) in stock where known$/, '已知库存规格中 $1 有货', '已知庫存規格中 $1 有貨', 'Lieferbar bei bekanntem Bestand: $1'],
    [/^Same basket · (\d+) variants · (\S+) · In stock both times (\S+)$/,
      '同一商品篮 · $1 个规格 · $2 · 两次均有货的规格 $3',
      '同一商品組合 · $1 種規格 · $2 · 兩次均有貨的規格 $3',
      'Gleicher Warenkorb · Varianten: $1 · $2 · Beide Male lieferbar: $3'],
    [/^Same basket · (\d+) variants · (\S+)$/, '同一商品篮 · $1 个规格 · $2', '同一商品組合 · $1 種規格 · $2', 'Gleicher Warenkorb · Varianten: $1 · $2'],
    [/^(.+) is in stock at (\$\S+), down from (\$\S+) \((.+)\)\. Verify the offer before matching\.$/,
      '$1 有货，售价从 $3 降至 $2（$4）。跟价前请核实优惠。',
      '$1 有貨，售價從 $3 降至 $2（$4）。跟價前請確認優惠。',
      '$1 ist lieferbar und kostet jetzt $2 statt $3 ($4). Prüfen Sie das Angebot, bevor Sie den Preis anpassen.'],
  ],
  'saas-pricing': [
    [/^(.+) · (\d+) seats$/, '$1 · $2 个席位', '$1 · $2 個席位', '$1 · Nutzer: $2'],
    [/^Previously (.+)$/, '此前 $1', '先前 $1', 'Bisher $1'],
    [/^(\d+) previous · (\d+) current$/, '原有 $1 个 · 当前 $2 个', '原有 $1 個 · 目前 $2 個', 'Vorher $1 · jetzt $2'],
    [/^Ask for a ([\d.]+%) discount on (.+) to keep the annual subscription at (\S+)\. The new price adds (\S+) a year\.$/,
      '要将 $2 年费维持在 $3，请争取降价 $1。按新价每年将多付 $4。',
      '要將 $2 年費維持在 $3，請爭取降價 $1。按新價每年將多付 $4。',
      'Verhandeln Sie für $2 einen Rabatt von $1, damit das Jahresabo bei $3 bleibt. Der neue Preis kostet jährlich $4 mehr.'],
    [/^(\S+) per workspace → (\S+) per seat\. (\d+) seat fits the previous budget\.$/,
      '每工作区 $1 → 每席位 $2。原预算可容纳 $3 个席位。',
      '每工作區 $1 → 每席位 $2。原預算可容納 $3 個席位。',
      '$1 pro Arbeitsbereich → $2 pro Nutzer. Das bisherige Budget reicht für $3 Nutzer.'],
  ],
  'job-board': [
    [/^(\d+) jobs · (.+)$/, '$1 个职位 · $2', '$1 個職缺 · $2', 'Stellen: $1 · $2'],
    [/^Requested · (.+)$/, '申请地点 · $1', '申請地點 · $1', 'Gewünscht · $1'],
    [/^Excludes (.+)$/, '排除 $1', '排除 $1', 'Ausgeschlossen: $1'],
    [/^Time zones · (.+)$/, '时区 · $1', '時區 · $1', 'Zeitzonen · $1'],
    [/^The employer lists (.+) and excludes (.+)\. Confirm any exception before applying\.$/,
      '雇主列出的地区为 $1，排除 $2。申请前请确认是否允许例外。',
      '雇主列出的地區為 $1，排除 $2。申請前請確認是否允許例外。',
      'Der Arbeitgeber nennt $1 und schließt $2 aus. Klären Sie mögliche Ausnahmen vor der Bewerbung.'],
  ],
  'citation-check': [
    [/^(\d+) citations · (\d+) live requests$/, '$1 条引用 · $2 次实时请求', '$1 筆引用 · $2 次即時請求', 'Quellen: $1 · Live-Anfragen: $2'],
    [/^Source (\d+)$/, '来源 $1', '來源 $1', 'Quelle $1'],
    [/^(\d+) need attention$/, '$1 项待处理', '$1 項待處理', 'Zu prüfen: $1'],
  ],
  'local-hours': [
    [/^A (\d+)-minute visit starts at (\S+) local time\. Compare the usual Friday hours with holiday notices before travelling\.$/,
      '预计当地时间 $2 到店，停留 $1 分钟。出发前请对照周五常规营业时间和节假日公告。',
      '預計當地時間 $2 到店，停留 $1 分鐘。出發前請對照週五平常的營業時間和假日公告。',
      'Sie planen einen Besuch von $1 Minuten ab $2 Uhr Ortszeit. Vergleichen Sie die regulären Freitagszeiten vor der Anfahrt mit den Feiertagshinweisen.'],
    [/^Need (\d+) continuous min$/, '需连续营业 $1 分钟', '須連續營業 $1 分鐘', '$1 Min. ohne Unterbrechung nötig'],
    [/^(\d+) of (\d+) days disagree$/, '$2 天中有 $1 天不一致', '$2 天中有 $1 天不一致', 'Abweichungen an $1 von $2 Tagen'],
    [/^Ask the store to confirm a (\d+)-minute visit starting at (\S+) on Christmas Day\. The weekly schedule alone cannot confirm it\.$/,
      '请向门店确认圣诞节 $2 起能否停留 $1 分钟。仅凭每周营业时间无法确认。',
      '請向門市確認聖誕節 $2 起能否停留 $1 分鐘。僅憑每週營業時間無法確認。',
      'Fragen Sie beim Geschäft nach, ob am ersten Weihnachtstag ab $2 Uhr ein Besuch von $1 Minuten möglich ist. Der Wochenplan allein reicht dafür nicht aus.'],
  ],
};

const budget: readonly Rule[] = [
  [/^(\d+ B) \/ (\d+ B) budget$/, '$1 / 上限 $2', '$1 / 上限 $2', '$1 / Limit $2'],
  [/^(\d+ B) live JSON$/, '$1 · 计算结果 JSON', '$1 · 計算結果 JSON', '$1 · Berechnetes JSON'],
  [/^(\d+ B) sample JSON$/, '$1 · 示例 JSON', '$1 · 範例 JSON', '$1 · Beispiel-JSON'],
];

export function localizeSample<T extends WorkbenchPresetView & {
  breakdown: Array<{ name: string; amount: string; percent: string }>;
  review: string;
}>(sample: T, locale: Locale): T {
  const index = language[locale];
  const id = sample.id;
  const translate = (source: string, templates = rules[id]) => {
    if (Object.hasOwn(phrases, source)) return phrases[source]![index];
    if (templates) {
      for (const [pattern, ...translations] of templates) {
        if (pattern.test(source)) return source.replace(pattern, translations[index]);
      }
    }
    // Preserve unknown source text, identifiers and new findings verbatim.
    return source;
  };

  // Only format monetary and percentage values in the presentation layer.
  // Protocol data, standard numbers and quoted evidence stay verbatim.
  const display = (text: string) => locale !== 'de' ? text : text.replace(
    /\$\d[\d,]*(?:\.\d+)?|\b\d+\.\d+%/g,
    number => number.replace(/[.,]/g, mark => mark === '.' ? ',' : '.'),
  );
  const label = translate(sample.label);
  const rulerTitle = translate(sample.rulerTitle);
  const breakdown = sample.breakdown.map(item => ({
    ...item, name: translate(item.name), amount: display(item.amount), percent: display(item.percent),
  }));
  const rulerSegments = sample.rulerSegments.map((item, i) => {
    const name = breakdown[i]!.name;
    const amount = item.legend.match(/\s+((?:[A-Z]{3} )?\$?[\d,.]+(?: \([\d.]+%\))?)$/);
    return { ...item, legend: amount ? name + ' ' + display(amount[1]!) : item.legend };
  });
  const legend = rulerSegments.map(({ legend, pct }) => legend.endsWith('%)') ? legend : legend + ' (' + display(pct + '%') + ')');
  const rulerAriaLabel = [label, rulerTitle, ...legend].join(locale === 'de' ? ', ' : '，');
  const sentences = (source: string) => source.split(/(?<=\.) (?=[A-Z])/).map(part => translate(part)).join(locale === 'de' ? ' ' : '');
  let calloutText = translate(sample.calloutText);
  let stripText = translate(sample.stripText);

  // Preserve quoted claims, job titles as source evidence.
  if (id === 'compliance-guard') {
    const match = sample.calloutText.match(/^(.+?\.) (.+?) (Recall search \w+\.)$/);
    if (match) {
      const quotes = match[2]!.replaceAll('” and “', ['”和“', '”和“', '” und “'][index]!);
      const quoted = ['标记内容：' + quotes + '。', '標記內容：' + quotes + '。', 'Markiert: ' + quotes + '.'][index];
      calloutText = [translate(match[1]!), quoted, translate(match[3]!)].join(locale === 'de' ? ' ' : '');
    }
  } else if (id === 'citation-check') {
    calloutText = sample.calloutText.replace(/(^| → )(\d+\. )([a-z ]+)(?= · )/g,
      (_, separator, position, action) => separator + position + translate(action));
    stripText = sample.stripText.replace(/ · ([a-z ]+)(?= · \d+\. |$)/g, (_, status) => ' · ' + translate(status));
  } else if (id === 'local-hours') {
    stripText = sample.stripText.replace(/\b(MON|TUE|WED|THU|FRI|SAT|SUN|vs|closed|unknown)\b/g, word => translate(word));
  }

  return {
    ...sample,
    label,
    shortLabel: translate(sample.shortLabel),
    summary: display(translate(sample.summary)),
    review: sentences(sample.review),
    metaRight: display(translate(sample.metaRight)),
    kpis: sample.kpis.map(item => ({
      ...item,
      label: translate(item.label),
      value: display(translate(item.value)),
      sub: display(translate(item.sub)),
    })),
    breakdown,
    rulerSegments,
    rulerTitle,
    rulerAriaLabel,
    rulerMeta: display(translate(sample.rulerMeta)),
    calloutTitle: translate(sample.calloutTitle),
    calloutText: id === 'compliance-guard' ? calloutText : display(calloutText),
    stripTag: translate(sample.stripTag),
    stripText: display(stripText),
    responseBudgetLabel: translate(sample.responseBudgetLabel, budget),
  };
}
