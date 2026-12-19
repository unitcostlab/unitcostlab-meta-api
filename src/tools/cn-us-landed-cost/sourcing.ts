import type { TargetAudience } from './schema.js';

// A shortlist for product descriptions, never a binding classification. Each
// candidate must also exist as a leaf in the installed edition of the HTS.
export interface ProductHint {
  codes: string[];
  question: string;
}

const hint = (question: string, ...codes: string[]): ProductHint => ({ codes, question });

function toy(text: string, audience: TargetAudience): ProductHint {
  // A choking-hazard warning excludes an age group. It is not an age grade.
  const label = text
    .replace(/(?:不适合|不适宜|不适用|禁止|不供)(?:于|给)?\s*(?:未满\s*3\s*岁|3\s*岁以下)(?:的)?(?:儿童|幼儿|婴幼儿)?/g, '')
    .replace(/\bnot (?:suitable )?for (?:children |kids? )?under (?:3|three)\b/gi, '');
  const ageMatch = /(?:^|\D)(\d{1,2})\s*岁|\bages?\s*(\d{1,2})\b/i.exec(label);
  const age = Number(ageMatch?.[1] ?? ageMatch?.[2]);
  const infant = age < 3 || /婴|嬰|幼儿|未满3岁|3岁以下|under (?:3|three)|infant|baby|toddler/i.test(label);
  const adult = age > 12 || /成人|(?:1[3-9])\s*\+|adult/i.test(label);
  const child = age <= 12 || /3\s*[-–至]\s*12/.test(label);
  const childLabel = audience === 'children_under_12' || /儿童|兒童|\b(?:children|kids?)\b/i.test(label);
  const keyring = /钥匙|鑰匙|key\s*(?:chain|ring)|挂件|掛件|bag charm/i.test(text);
  // CROSS N353699 and N340532 distinguish decorative textiles from key holders.
  if (keyring && /装饰包挂|包包挂件|textile bag charm/i.test(text)) {
    return hint('Is the textile charm decorative, or is holding keys its primary function?', '6307909891', '7326908688');
  }
  const codes = infant ? ['9503000071'] : child ? ['9503000073'] : adult ? ['9503000090']
    : childLabel ? ['9503000073', '9503000071'] : audience === 'adult_collectible_14plus'
      ? ['9503000090'] : ['9503000090', '9503000073', '9503000071'];
  if (keyring) {
    return hint('Is this a plaything, a textile charm or a working key ring? Confirm age and metal.',
      codes[0]!, '6307909891', '7326908688');
  }
  return hint('Confirm play value and age grade: under 3, 3–12, or older?', ...codes);
}

function photo(text: string): ProductHint {
  // CROSS N353121 (0.30 mm lithograph) and N349210 (printed image on plastic).
  const question = 'Is the image lithographed on paper up to 0.51 mm thick, thicker, or printed another way?';
  const thickness = /(\d+(?:\.\d+)?)\s*(?:mm|毫米)/i.exec(text);
  if (/非胶印|非石印|数码印刷|digital print|non[- ]litho/i.test(text)) return hint(question, '4911914040');
  if (/胶印|石印|lithograph|offset print/i.test(text) && thickness) {
    return hint(question, Number(thickness[1]) > 0.51 ? '4911913000' : '4911912040');
  }
  return hint(question, '4911912040', '4911914040', '4911913000');
}

export function productHint(raw: string, audience: TargetAudience): ProductHint | undefined {
  // Remove only explicit packing modifiers. "盒装卡牌" describes cards,
  // while "卡牌包装盒" describes the box itself.
  const text = raw.normalize('NFKC')
    .replace(/(?:带有?|附带?|含|配)(?:包装盒|彩盒|纸盒)的?|(?:彩盒|纸盒)(?:包装|装(?!饰))/g, ' ')
    .replace(/\b(?:with|in|includes?)\s+(?:(?:a|the)\s+)?(?:paperboard|folding|corrugated)\s+(?:box(?:es)?|cartons?)\b/gi, ' ')
    .trim();
  if (!text) return hint('Describe the packed article or confirm that the empty box is the imported product.');
  // No supported accessory-specific facts. Never quote the product named
  // on the accessory as if it were imported together with it.
  if (/[卡牌]套(?!装)|卡册|卡牌保护[套膜]|收纳盒|收納盒|展示架|徽章背卡|娃娃衣服|(?:cards?|tcg|trading card game)\s+(?:sleeves?|binders?|protectors?)\b|deck box/i.test(text)) {
    return hint('Specify the accessory itself, its material and use. Provide its own HTS code if known.');
  }
  // The article being sold takes priority over a character or contents named on its packaging.
  if (/纸盒|彩盒|包装盒|paperboard (?:box|carton)|folding carton/i.test(text)) {
    const corrugated = !/非瓦楞|non[- ]corrugated/i.test(text) && /瓦楞|corrugated/i.test(text);
    return hint('Is this a separately imported folding paperboard carton, corrugated box or a rigid case?',
      ...(corrugated ? ['4819100040'] : ['4819200040', '4819100040']));
  }
  if (/收纳袋|收納袋|纸质徽章|不锈钢$|^(?:metal|cotton|plastic|stainless steel|sample|fabric)$/i.test(text)) {
    return hint('Specify the article, its construction and primary use.');
  }
  if (/双肩包|背包|书包|書包|backpacks?\b/i.test(text) && !/帐篷|tent\b/i.test(text)) {
    return hint('Is the backpack outer surface man-made textile?', '4202923120');
  }
  if (/明信片|postcards?\b/i.test(text)) return hint('Is this a printed postcard?', '4909002000');
  if (/非(?:游戏|遊戲)[^，,。]{0,12}卡|non[- ](?:game|playing)(?: trading)? cards?|小卡|照片卡|相片卡|写真卡|photo\s*cards?|纸质贴纸|paper stickers?/i.test(text)) {
    return photo(text);
  }
  // CROSS N343062 and N354061 apply to playable cards, including booster packs.
  if (/卡牌游戏|游戏卡牌|扑克牌|撲克牌|桌游卡牌|playing cards?|trading card game|\btcg\b/i.test(text)) {
    return hint('Are these playable cards, not solely printed collectibles?', '9504400000');
  }
  if (/卡牌|集换式|集換式|trading cards?/i.test(text)) {
    return hint('Do the cards have game rules or only printed images?', '9504400000', '4911912040', '4911914040');
  }
  if (/磁贴|冰箱贴|fridge magnet/i.test(text)) {
    return hint('Does a flexible magnet give this article its function?', '8505192000', '8505193000');
  }
  if (/手机壳|手機殼|(?:phone|smartphone) (?:case|cover)/i.test(text)) {
    return hint('Confirm a fitted plastic shell rather than a carrying pouch (CROSS N354748).', '3926909989');
  }
  if (/毛绒|毛絨|棉花娃娃|公仔|手办|手辦|人偶|盲盒|玩具模型|plush|stuffed (?:toy|animal)|action figures?|blind box/i.test(text)) {
    return toy(text, audience);
  }
  if (/亚克力|亞克力|acrylic/i.test(text) && /立牌|摆件|钥匙|display|stand|keychain/i.test(text)) {
    if (/纸.*(?:贴|粘)|paper .*adhered/i.test(text)) return hint('Is the printed image the essential part (CROSS N349210)?', '4911914040', '3926909989');
    return hint('Is the essential feature a plastic support, a printed picture or an ornament?',
      '3926909989', '4911914040', '3926400090');
  }
  if (/徽章|吧唧|珐琅胸针|珐琅别针|(?:lapel|enamel) pins?/i.test(text)) {
    return hint('Confirm wearable base-metal imitation jewelry, including value and construction.', '7117199000');
  }
  if (/保温杯|保溫杯|vacuum (?:flask|mug|bottle)|insulated (?:travel )?mug/i.test(text)) {
    const size = /(\d+(?:\.\d+)?)\s*(ml\b|毫升|l\b|lit(?:er|re)s?|升)/i.exec(text);
    const ml = size ? Number(size[1]) * (/^(ml|毫升)$/i.test(size[2]!) ? 1 : 1000) : 0;
    const capacity = ml > 2000 ? '9617004000' : ml > 1000 ? '9617003000' : '9617001000';
    return hint('Verify vacuum construction and capacity (up to 1 L, 1–2 L, over 2 L).',
      capacity, ...(size ? ['7323930080', '7323930060'] : ['9617003000', '9617004000']));
  }
  if (/stainless steel (?:travel )?mug|不锈钢杯/i.test(text)) {
    return hint('Is the vessel single-wall or vacuum insulated?', '7323930080', '9617001000');
  }
  if (/充电宝|充電寶|移动电源|power banks?/i.test(text)) {
    return hint('Is the main function portable Li-ion storage, separate from a vehicle or stationary system?', '8507600090');
  }
  if (/蓝牙耳机|无线耳机|earbuds?|headphones?/i.test(text)) return hint('Confirm earphones, not a case sold alone.', '8518302000');
  if (/充电器|充電器|wall charger|power adapter/i.test(text)) {
    const watts = Number(/(\d+(?:\.\d+)?)\s*(?:w(?:atts?)?\b|瓦)/i.exec(text)?.[1]);
    const code = watts > 500 ? '8504409540' : watts > 150 ? '8504409530' : watts > 50 ? '8504409520' : '8504409510';
    return hint('Check rated output in watts and whether dedicated to telecom equipment.', code, '8504408500');
  }
  if (/laptop (?:stand|riser)|笔记本(?:电脑)?支架/i.test(text)) {
    return hint('Is the riser designed principally for laptops (CROSS N352935)?', '8473305100', '7616995190');
  }
  if (/棉.*(?:短袖|[tT]恤)|cotton.*t[- ]?shirt|t[- ]?shirt.*cotton/i.test(text)) {
    const girls = /女童|girls?/i.test(text);
    const women = /女式|女款|女生|女士|女性|women|ladies/i.test(text);
    const children = audience === 'children_under_12' || /童装|儿童|男童|boys?|kids?/i.test(text);
    return hint('Confirm knitted cotton T-shirt and wearer group.',
      ...(girls ? ['6109100045'] : women ? ['6109100040'] : children ? ['6109100014', '6109100045'] : ['6109100012', '6109100040']));
  }
  if (/图书|漫画|画册|书籍|manga book/i.test(text)) {
    return hint('Confirm binding, page count excluding covers, and whether an art book.', '4901990093', '4901990092', '4901990070');
  }
  if (/ceramic.*mug|陶瓷杯/i.test(text)) return hint('Is this stoneware or porcelain?', '6912004400', '6911104500');
  if (/口红|lipstick/i.test(text)) return hint('Is it lip make-up?', '3304100000');
  return undefined;
}
