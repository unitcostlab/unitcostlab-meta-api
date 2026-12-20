import { RECIPES, type RecipeDefinition } from '../recipes/index.js';
import { recipeText } from './locales/recipes.js';
import { locales, scenarioText, toolText } from './locales/index.js';
import type { MatrixScenarioPreset, StudioToolCatalogEntry } from '../core/catalog.js';
import { routingTask, scenarioInput } from './discovery.js';

export interface ScenarioSelection {
  tool: StudioToolCatalogEntry;
  scenario: MatrixScenarioPreset;
}

interface Match {
  tool: StudioToolCatalogEntry;
  scenarios: readonly MatrixScenarioPreset[];
}

export interface DirectoryResult {
  query: string;
  maxCredits?: number;
  minimumCredits?: number;
  overBudget: number;
  matches: Match[];
}

// Translate buyer vocabulary to terms from the public catalog, never to product IDs.
// The same term can legitimately match several tools (e.g. recalls, quotes or ratings).
const termsZh: Record<string, string> = {
  關稅: 'tariff', 運費: 'freight', 供應商: 'supplier', 採購: 'sourcing', 報價: 'quote', 關鍵字: 'keyword',
  折扣價: 'discount', 促銷: 'promo', 薪資: 'salary', 隱私: 'privacy', 軟體: 'software', 套件: 'package',
  發票: 'invoice', 報關: 'customs', 證書: 'certificate', 缺貨: 'stockout', 庫存: 'stock', 資安: 'security',
  中國: 'china', 美國: 'us', 退貨: 'returns', 網域: 'domain', 單價: 'unit price', 匯率: 'currency', 廣告: 'ad',
  中国: 'china', 美国: 'us', 欧洲: 'european', 加拿大: 'canada',
  到岸: 'landed', 关税: 'tariff', 运费: 'freight', 毛绒: 'plush', 玩具: 'toy', 锂电: 'lithium', 扑克: 'playing card',
  包装: 'packaging', 纸箱: 'carton', 箱规: 'carton', 毫米: 'millimeter', 附加费: 'surcharge',
  商品合规: 'listing compliance', 申报: 'efiling', 商品描述: 'listing', 召回: 'recall',
  供应商: 'supplier', 制裁: 'sanctions', 信用代码: 'uscc', 工厂: 'factory', 证书: 'certificate',
  实验室: 'lab', 招聘: 'job', 薪酬: 'salary', 薪资: 'salary', 透明: 'transparency',
  促销: 'promo', 最低价: 'lowest price', 折扣: 'discount', 隐私: 'privacy', 清单: 'manifest',
  反推: 'reverse', 离岸价: 'fob', 目标利润: 'target margin', 毛利: 'margin', 报价: 'quote',
  收款: 'payee', 域名: 'domain', 邮件: 'email', 诈骗: 'fraud', 漏洞: 'vulnerability', 许可证: 'license',
  缺货: 'stockout', 降价: 'price drop', 续费: 'renewal', 席位: 'seat', 远程: 'remote',
  幽灵岗位: 'ghost job', 广告: 'ad', 落地页: 'landing', 单价: 'unit price', 汇率: 'currency', 优惠码: 'promo code',
  引用: 'citation', 失效: 'broken', 链接: 'link', 漂移: 'drift', 营业时间: 'hours',
  节假日: 'holiday', 门店: 'branch', 关键词: 'keyword', 聚类: 'clustering', 话题: 'topic',
  跨平台: 'cross platform', 起订: 'moq', 批发: 'wholesale', 退货: 'returns', 批次: 'lot',
  论文: 'academic', 撤稿: 'retraction', 预印本: 'preprint', 评分: 'rating', 差评: 'complaint',
  发票: 'invoice', 欧盟: 'eu', 英国: 'uk', 公司: 'company', 更名: 'rename', 名称变更: 'rename',
  增值税: 'vat', 应用: 'app', 崩溃: 'crash', 评论: 'review',
  教程: 'tutorial', 配件: 'part', 品牌: 'brand', 渠道: 'channel', 价差: 'price gap',
  升级: 'upgrade', 迁移: 'migration', 地图: 'map', 地点: 'place', 重复: 'duplicate', 去重: 'dedupe', 提单: 'bill lading',
  预算: 'budget', 爬虫: 'crawler', 网站: 'site', 盲盒: 'blind box', 卡牌: 'card',
  评级: 'grading', 出价: 'bid', 闪卡: 'foil', 补货: 'restock', 打样: 'sample',
  痛点: 'sourcing', 采购: 'sourcing', 汽车: 'vehicle', 车辆: 'vehicle', 电动车: 'ev', 新能源车: 'ev',
  回本: 'payback', 食品: 'food', 过敏: 'allergen', 芝麻: 'sesame', 音乐: 'music',
  艺人: 'artist', 曲目: 'track', 户外: 'outdoor', 活动: 'event', 天气: 'weather', 预警: 'alert',
};

const filler = new Set(('an the how do does should my can for to of and or in on from with by at before after ' +
  'which what is are that this still api mcp post query unknown check find verify compare please need want use help').split(' '));

function tokens(value: string) {
  const words = value.normalize('NFKC').toLowerCase().replace(/\bcross[- ]border\b/g, '')
    .replace(/\bad[/-]cvd\b/g, 'adcvd').replace(/\bpsa\s*(\d+)\b/g, 'psa psa$1')
    .replace(/\bmix[- ]ups?\b/g, 'mixup').replace(/\bunited kingdom\b/g, 'uk')
    .replace(/\bvendors?\b/g, 'supplier')
    .replace(/\bshipping costs?\b/g, 'freight').replace(/\b(?:thunderstorms?|tornadoes|hurricanes?)\b/g, 'weather')
    .match(/[a-z0-9]+/g) ?? [];
  return words.filter(w => w.length > 1 && !filler.has(w)).map(w =>
    w.length > 3 && !w.endsWith('ss') && !w.endsWith('us') ? w.replace(/ies$/, 'y').replace(/s$/, '') : w);
}

// Index keys only. Customer-facing sample values, prices and evidence are not search terms.
export function sampleFields(value: unknown, depth = 0): string[] {
  if (!value || typeof value !== 'object' || depth >= 3) return [];
  if (Array.isArray(value)) return sampleFields(value[0], depth);
  return Object.entries(value).flatMap(([key, child]) => [key, ...sampleFields(child, depth + 1)]);
}

function queryTokens(query: string) {
  const translated = /[\p{Script=Han}]/u.test(query)
    ? Object.entries(termsZh).filter(([zh]) => query.includes(zh)).map(([, en]) => en)
    : [];
  return [...new Set(tokens([query, ...translated].join(' ')))];
}

const recipeIndex = RECIPES.map(recipe => {
  const translations = locales.map(locale => recipeText(recipe, locale));
  const identifiers = [recipe.id, recipe.slug, recipe.mcpName, recipe.title, recipe.shortLabel,
    recipe.routePath, 'POST ' + recipe.routePath, '/mcp/recipes/' + recipe.slug, ...translations.map(copy => copy.name)];
  const terms = [...identifiers, ...recipe.tags, recipe.discoverability.llmsRoutingTask,
    ...Object.keys(recipe.inputExample), ...translations.map(copy => copy.task)];
  const text = terms.join(' ').toLowerCase();
  return { recipe, identifiers: identifiers.map(key => key.toLowerCase()), text, terms: new Set(text.match(/[\p{L}\p{N}]+/gu)) };
});

export function findRecipes(query = '', maxCredits?: number) {
  const text = query.trim().toLowerCase();
  const direct = text && recipeIndex.find(row => row.identifiers.includes(text));
  const words = text.match(/[\p{L}\p{N}]+/gu) ?? [];
  let candidates: readonly RecipeDefinition[] = [];
  if (!text) candidates = RECIPES;
  else if (direct) candidates = [direct.recipe];
  else if (words.length && !/^(?:#|[rbc]\d+|(?:post )?\/?(?:v1|mcp)\/)/.test(text)) {
    candidates = recipeIndex
      .filter(row => words.every(word => /\p{Script=Han}/u.test(word) ? row.text.includes(word) : row.terms.has(word)))
      .map(row => row.recipe);
  }
  const matches = candidates.filter(r => maxCredits === undefined || r.creditsPerCall <= maxCredits);
  return {
    matches,
    minimumCredits: candidates.length && !matches.length ? Math.min(...candidates.map(r => r.creditsPerCall)) : undefined,
    overBudget: candidates.length - matches.length,
  };
}

export function createDirectoryFinder(catalog: readonly StudioToolCatalogEntry[]) {
  const selections = new Map<string, ScenarioSelection>();
  const exact = new Map<string, Match>();
  const frequency = new Map<string, number>();
  const translated = locales.filter(lang => lang !== 'en');
  const index = catalog.map(tool => {
    const names: string[] = [];
    for (const lang of translated) {
      const copy = toolText(tool, lang);
      if (!copy) continue;
      exact.set(copy.name.toLowerCase(), { tool, scenarios: tool.scenarios });
      names.push(copy.name, copy.task);
    }
    const { scenarios } = tool;
    for (const key of [tool.slug, tool.routePath, 'POST ' + tool.routePath, tool.mcpName, '#' + tool.index, tool.title]) {
      exact.set(key.toLowerCase(), { tool, scenarios });
    }
    const heading = new Set(tokens(tool.title));
    const common = new Set(tokens([tool.title, tool.slug, tool.domain, routingTask(tool), ...tool.tags].join(' ')));
    const vocabulary = new Set(common);
    const entries = scenarios.map(scenario => {
      selections.set(scenario.taskSlug, { tool, scenario });
      for (const key of [scenario.taskSlug, scenario.id, scenario.title, scenario.searchIntentQuery]) {
        if (key) exact.set(key.toLowerCase(), { tool, scenarios: [scenario] });
      }
      const descriptions: string[] = [];
      for (const lang of translated) {
        const copy = scenarioText(scenario, lang);
        exact.set(copy.title.toLowerCase(), { tool, scenarios: [scenario] });
        descriptions.push(copy.title, copy.summary);
      }
      const title = new Set(tokens(scenario.title + ' ' + scenario.searchIntentQuery));
      const fields = new Set(sampleFields(scenarioInput(tool, scenario)));
      const details = new Set([...tokens(scenario.summary), ...tokens([...fields].join(' ')).filter(t => t.length >= 5)]);
      for (const term of title) vocabulary.add(term);
      for (const term of details) vocabulary.add(term);
      return { scenario, title, details, fields, translated: descriptions.join(' ').toLowerCase() };
    });
    for (const term of vocabulary) frequency.set(term, (frequency.get(term) ?? 0) + 1);
    return { tool, heading, common, entries, translated: names.join(' ').toLowerCase() };
  });

  // Keep identifier lookups and existing English/Chinese rankings intact.
  // Match other queries against the translated copy, never sample values.
  function translatedMatches(query: string): Match[] {
    const parts = query.normalize('NFKC').toLowerCase().match(/[\p{L}\p{N}]+/gu)
      ?.filter(word => /\p{Script=Han}/u.test(word) || (word.length >= 3 && !/^(und|die|der|das|von|für|mit|api)$/.test(word)));
    if (!parts?.length) return [];
    return index.flatMap(row => {
      const remaining = parts.filter(part => !row.translated.includes(part));
      const scenarios = remaining.length
        ? row.entries.filter(entry => remaining.every(part => entry.translated.includes(part))).map(entry => entry.scenario)
        : row.tool.scenarios;
      return scenarios.length ? [{ tool: row.tool, scenarios }] : [];
    });
  }

  function rank(query: string): Match[] {
    if (!query) return catalog.map(tool => ({ tool, scenarios: tool.scenarios }));
    const direct = exact.get(query.toLowerCase());
    if (direct) return [direct];
    if (recipeIndex.some(row => row.identifiers.includes(query.toLowerCase()))) return [];
    // Never reinterpret a mistyped identifier as a different operation.
    if (/^(?:#\d+$|[bc]\d+$|(?:post )?\/?v1\/)/i.test(query)) return [];
    if (/^[a-z][a-z\d]*_\w+$/i.test(query)) {
      const field = query.toLowerCase();
      return index.flatMap(({ tool, entries }) => {
        const scenarios = entries.filter(entry => entry.fields.has(field)).map(entry => entry.scenario);
        return scenarios.length ? [{ tool, scenarios }] : [];
      });
    }
    const terms = queryTokens(query);
    if (!terms.length) return translatedMatches(query);
    const weights = terms.map(term => Math.log((catalog.length + 1) / (frequency.get(term) ?? 1)));
    const ranked: (Match & { count: number; score: number })[] = [];
    for (const { tool, heading, common, entries } of index) {
      const scores = entries.map(({ scenario, title, details }) => {
        let score = 0;
        let count = 0;
        for (const [i, word] of terms.entries()) {
          const weight = (title.has(word) ? 3 : details.has(word) ? 1 : 0) +
            (heading.has(word) ? 3 : common.has(word) ? 2 : 0);
          if (weight) count++;
          score += weight * weights[i]!;
        }
        return { scenario, score, count };
      }).filter(s => s.count > terms.length / 2)
        .sort((a, b) => b.count - a.count || b.score - a.score);
      const best = scores[0];
      if (best) ranked.push({
        tool, count: best.count, score: best.score,
        scenarios: scores.filter(s => s.count === best.count).map(s => s.scenario),
      });
    }
    if (!ranked.length) return translatedMatches(query);
    // Keep alternatives with the same coverage. A lower price cannot turn a partial hit into a match.
    ranked.sort((a, b) => b.count - a.count || b.score - a.score || a.tool.index - b.tool.index);
    return ranked.filter(row => row.count === ranked[0]?.count);
  }

  return {
    scenario: (slug: string) => selections.get(slug),
    search(query: string, maxCredits?: number): DirectoryResult {
      const candidates = rank(query);
      const matches = candidates.filter(({ tool }) => maxCredits === undefined || tool.creditsPerCall <= maxCredits);
      const minimumCredits = candidates.length && !matches.length
        ? Math.min(...candidates.map(({ tool }) => tool.creditsPerCall))
        : undefined;
      return { query, maxCredits, minimumCredits, matches, overBudget: candidates.length - matches.length };
    },
  };
}
