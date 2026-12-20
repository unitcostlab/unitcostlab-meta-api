import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { AjvJsonSchemaValidator } from '@modelcontextprotocol/sdk/validation/ajv';
import type { JsonSchemaType } from '@modelcontextprotocol/sdk/validation';
import { webGeo } from '../workbench_kit/index.mjs';
import { getStudioToolCatalog } from '../src/core/catalog.js';
import { createAppRuntime, type AppRuntime } from '../src/core/runtime.js';
import { createDirectoryFinder } from '../src/portal/finder.js';
import { products } from '../src/products/registry.js';
import { createHttpApp } from '../src/shells/http-server.js';
import { PRODUCT_INPUT_SCHEMAS } from '../src/shells/monid-connector.js';

process.env.LOG_SILENT = '1';

const origin = 'https://api.unitcostlab.com';

type Snippets = Record<'curl' | 'ts' | 'mcp' | 'monid', { code: string }>;

function checkSnippets(code: Snippets, tool: ReturnType<typeof getStudioToolCatalog>[number], input: object) {
  const body = JSON.stringify(input);
  assert.ok(code.curl.code.includes(origin + tool.routePath));
  assert.ok(code.curl.code.endsWith("--data-raw '" + body.replaceAll("'", "'\\''") + "'"));
  assert.ok(code.ts.code.includes(origin + tool.routePath));
  assert.ok(code.ts.code.includes('JSON.stringify(' + body + ')'));
  for (const tab of [code.curl, code.ts]) assert.match(tab.code, /Idempotency-Key/);
  assert.deepEqual(JSON.parse(code.mcp.code).params, { name: tool.mcpName, arguments: input });
  assert.ok(code.monid.code.includes('/monid-connector.json') && code.monid.code.includes(tool.mcpName));
  assert.doesNotMatch(code.monid.code, /POST|Bearer/);
}

describe('UnitCostLab v1.6.0 synchronous portal', () => {
  let runtime: AppRuntime;
  let app: ReturnType<typeof createHttpApp>;
  let catalog: ReturnType<typeof getStudioToolCatalog>;

  before(() => {
    runtime = createAppRuntime({ configOverrides: { ledgerDbPath: ':memory:', publicBaseUrl: origin } });
    app = createHttpApp(runtime);
    catalog = getStudioToolCatalog(runtime.config);
  });

  after(() => runtime.close());

  async function read(path: string, accept = 'text/html') {
    const res = await app.request(path, { headers: { Accept: accept } });
    assert.equal(res.status, 200, path);
    return res.text();
  }

  it('keeps 41 original, 87 numbered and 32 additional synchronous scenarios distinct', () => {
    const scenarios = catalog.flatMap(t => t.scenarios);
    assert.equal(scenarios.length, 160);
    assert.equal(new Set(scenarios.map(s => s.taskSlug)).size, 160);
    assert.equal(scenarios.filter(s => s.id).length, 87);
    assert.equal(catalog.slice(0, 20).flatMap(t => t.scenarios).filter(s => !s.id).length, 41);
    assert.equal(catalog.slice(20).flatMap(t => t.scenarios).filter(s => !s.id).length, 32);
  });

  it('lists every synchronous route once in the sitemap and with its own WebMCP contract', async () => {
    const [xml, llms, manifest] = await Promise.all([
      read('/sitemap.xml'), read('/llms.txt'), read('/.well-known/webmcp.json'),
    ]);
    const urls = Array.from(xml.matchAll(/<loc>([^<]+)<\/loc>/g), m => m[1]);
    const pages = catalog.map(t => '/tools/' + t.slug);
    assert.equal(pages.length, 38);
    assert.deepEqual(urls.sort(), ['/', '/docs', '/pricing', '/tools', ...pages].map(p => origin + p).sort());
    const total = catalog.flatMap(t => t.scenarios).length;
    assert.ok(llms.includes(`38 synchronous APIs and ${total} automation scenarios in v1.6.0`));
    assert.match(llms, /22 server-computed samples for 20 APIs/);
    const quick = llms.split('## When to Call Which Tool')[1]?.split('\n## ')[0];
    assert.ok(quick);
    assert.ok(llms.includes('/tools?format=json'));
    const { tools } = JSON.parse(manifest) as {
      tools: { method: string; endpoint: string; name: string; description: string; inputSchema: { properties: object } }[];
    };
    const paid = tools.filter(t => t.method === 'POST');
    assert.equal(paid.length, 38);
    assert.deepEqual(tools.filter(t => t.method === 'GET').map(t => t.endpoint).sort(), ['/healthz', '/v1/account/balance']);
    for (const t of catalog) {
      assert.ok(quick.includes(origin + '/tools/' + t.slug + ')'), t.slug);
      assert.ok(quick.includes(`POST ${t.routePath}, $${t.priceUsd.toFixed(2)}`), t.routePath);
      const tool = paid.find(entry => entry.name === t.mcpName);
      assert.equal(tool?.endpoint, t.routePath);
      assert.ok(tool && Object.keys(tool.inputSchema.properties).length > 0, t.slug);
      assert.ok(tool.description.includes(`${t.creditsPerCall} credits ($${t.priceUsd.toFixed(2)})`));
      if (t.index > 20) {
        assert.deepEqual(tool.inputSchema, JSON.parse(JSON.stringify(PRODUCT_INPUT_SCHEMAS[t.slug])), t.slug);
      }
    }
  });

  it('keeps 22 computed presets on the original 20 tools and uses only matching requests for #21–38', async () => {
    const [html, md, directory] = await Promise.all([read('/'), read('/', 'text/markdown'), read('/tools')]);
    for (const page of [html, md, directory]) {
      assert.match(page, /22 computed samples for 20 APIs/);
      assert.doesNotMatch(page, /v1\.5\b|22 [^.\n]{0,40}samples (?:across|for) (?:all )?38 APIs/i);
    }
    const embedded = html.match(/<script id="portal-presets-data" type="application\/json">(.+?)<\/script>/)?.[1];
    assert.ok(embedded);
    const data = JSON.parse(embedded) as {
      presets: { id: string; endpointPath: string; requestPayload: object }[];
      snippets: Snippets;
      presetSnippets: Record<string, Snippets>;
      purchaseSnippets: Record<string, Snippets>;
      liveDefaults: Record<string, { credits: number; payload: object }>;
    };
    assert.equal(data.presets.length, 22);
    for (const p of data.presets) {
      const code = data.presetSnippets[p.id] ?? data.purchaseSnippets[p.endpointPath] ?? data.snippets;
      checkSnippets(code, catalog.find(t => t.routePath === p.endpointPath)!, p.requestPayload);
    }
    assert.deepEqual(new Set(data.presets.map(p => p.endpointPath)), new Set(catalog.slice(0, 20).map(t => t.routePath)));
    assert.deepEqual(Object.keys(data.liveDefaults), catalog.map(t => t.routePath));
    assert.equal(products.length, 18);
    for (const { catalog: t, inputSchema } of products) {
      assert.ok(inputSchema.safeParse(t.inputExample).success, t.slug);
      assert.deepEqual(data.liveDefaults[t.routePath], { credits: t.creditsPerCall, payload: t.inputExample }, t.slug);
      assert.ok(html.includes(`href="/tools/${t.slug}"`), t.slug);
      assert.ok(directory.includes(`href="/tools/${t.slug}"`), t.slug);
    }
  });

  it('exposes all 160 scenario inputs and stable links without borrowing results from another tool', async () => {
    const [directory, llms] = await Promise.all([read('/tools', 'text/markdown'), read('/llms.txt')]);
    const scenarios = catalog.flatMap(t => t.scenarios);
    assert.ok(directory.includes(`${scenarios.length} automation scenarios`));
    await Promise.all(catalog.map(async t => {
      const path = '/tools/' + t.slug;
      const [html, md] = await Promise.all([read(path), read(path, 'text/markdown')]);
      assert.equal(html.includes('id="h-live-proof"'), t.index <= 20, path);
      assert.equal(md.includes('## Live Server-Computed HTTP 200 Example'), t.index <= 20, path);
      assert.equal(html.match(/class="scenario-card"/g)?.length, t.scenarios.length, path);
      for (const scenario of t.scenarios) {
        const slug = scenario.taskSlug;
        const link = origin + path + '#' + slug;
        assert.ok(directory.includes(link + ')'), slug);
        assert.ok(llms.includes(link + ')'), slug);
        const input = scenario.payload ?? { ...t.inputExample, ...scenario.inputOverride };
        const json = JSON.stringify(input, null, 2);
        const card = html.split(`id="${slug}" class="scenario-card">`)[1]?.split('</article>')[0];
        assert.ok(card, slug);
        assert.ok(card.includes(webGeo.escHtml(scenario.title)), slug);
        assert.ok(card.includes(webGeo.escHtml(json)), slug);
        assert.ok(card.includes(`data-copy-target="input-${slug}"`), slug);
        assert.ok(card.includes(`href="/?scenario=${slug}"`), slug);
        assert.ok(md.includes(link + '\n\n```json\n' + json + '\n```'), slug);
      }
      if (t.index > 20) {
        const rpc = md.match(/## Remote MCP Invocation[^\n]*\n\n```json\n([\s\S]*?)\n```/)?.[1];
        assert.ok(rpc, path);
        assert.deepEqual(JSON.parse(rpc).params, { name: t.mcpName, arguments: t.inputExample }, path);
        const snippet = html.match(/<pre id="tool-mcp-code"[^>]*>([\s\S]*?)<\/pre>/)?.[1];
        const expected = { ...JSON.parse(rpc), id: t.index };
        assert.equal(snippet, webGeo.escHtml(JSON.stringify(expected, null, 2)), path);
        assert.ok(md.includes(`curl -X POST ${origin}${t.routePath}`), path);
      }
    }));
  });

  it('resolves all 160 scenarios by slug, title and task query, plus every exact tool identifier', () => {
    const finder = createDirectoryFinder(catalog);
    for (const t of catalog) {
      for (const key of [t.mcpName, t.routePath, 'POST ' + t.routePath, t.slug, '#' + t.index]) {
        assert.deepEqual(finder.search(key).matches.map(hit => hit.tool.index), [t.index], key);
      }
      for (const s of t.scenarios) {
        for (const key of [s.taskSlug, s.title, s.searchIntentQuery, s.id]) {
          if (!key) continue;
          const hits = finder.search(key).matches;
          assert.equal(hits.length, 1, key);
          assert.deepEqual(hits[0]?.scenarios.map(row => row.taskSlug), [s.taskSlug], key);
        }
      }
    }
  });

  it('distinguishes similar buyer tasks across the 38 APIs, with alternatives or no result when appropriate', () => {
    const finder = createDirectoryFinder(catalog);
    const tasks = [
      '进口毛绒玩具到美国的到岸成本', 'FBA carton trim', 'CPSC eFiling', '查中国供应商是否在制裁名单', 'FCC certificate lab',
      '招聘薪酬透明', '欧盟促销最低价', 'iOS 隐私清单', '按目标利润反推最高 FOB', '收款邮件域名',
      'npm vulnerability license', 'Shopify stockout', 'SaaS 续费席位', 'ghost job', '广告与落地页',
      '每公斤单价', 'RAG broken links', '门店节假日营业时间', '关键词聚类', '跨平台话题',
      '1688 起订量毛利', '退货批次', '论文 DOI 撤稿', '门店评分下跌', '欧盟发票增值税 LEI',
      'Android 应用崩溃', 'tutorial parts', '品牌渠道价差', 'npm major upgrade migration', '地图门店去重',
      '提单查询预算', 'AI 爬虫 robots.txt', 'PSA 卡牌评级出价', 'plush restock', '电动车回本',
      '食品过敏原召回', '艺人曲目', '户外活动天气预警',
    ];
    assert.equal(tasks.length, catalog.length);
    for (const [i, task] of tasks.entries()) assert.equal(finder.search(task).matches[0]?.tool.index, i + 1, task);
    const variations: [string, number][] = [
      ['盲盒回收', 33], ['app review comparison', 26], ['Plush toys to US', 1],
      ['UPS parcel width', 2], ['FDA registration scope', 5], ['claiming a discount in California', 7],
      ['Calculate FOB ceiling', 9], ['US supplier invoice wire fraud', 10], ['CVEs and SBOM checks', 11],
      ['Shopify catalog price changes', 12], ['seat renewal costs', 13], ['Is this remote listing still active?', 14],
      ['unit prices coffee', 16], ['RAG quote changed', 17], ['holiday store opening', 18],
      ['keyword intent overlap', 19], ['topic reposts on different platforms', 20], ['compare wholesale MOQ tiers', 21],
      ['跨境退货原因', 22], ['DOI retraction', 23], ['英国公司名称变更', 25],
      ['找替换配件', 27], ['dealer versus brand prices', 28], ['major version migration errors', 29],
      ['which places need enrichment', 30], ['Bill of lading cost', 31], ['robots.txt verification', 32],
      ['PSA card bid', 33], ['电动汽车召回', 35], ['过敏原检查', 36],
      ['artist name mix-up', 37], ['thunderstorm at my venue', 38], ['Amazon carton surcharges', 2],
      ['从中国进口毛绒关税', 1], ['制裁中国供应商', 4], ['FCC lab scope', 5],
      ['EU promotion price history', 7], ['PrivacyInfo.xcprivacy check', 8], ['工厂离岸价反推', 9],
      ['OSV security advisory', 11], ['SaaS 续费涨价', 13], ['this employer says remote', 14],
      ['广告价格和落地页冲突', 15], ['咖啡每公斤单价', 16], ['Update my RAG citations', 17],
      ['store hours on holidays', 18], ['keyword overlap', 19], ['1688批发起订量', 21],
      ['退货分析', 22], ['预印本和DOI', 23], ['门店差评', 24],
      ['UK supplier VAT identity', 25], ['Android crash reviews', 26], ['Compare retail channel prices', 28],
      ['package migration risk', 29], ['重复地图地点', 30], ['BOL shipment budget', 31],
      ['check AI crawler access', 32], ['盲盒估值', 33], ['used EV payback', 35],
      ['食品过敏和批次召回', 36], ['outdoor event weather alerts', 38],
    ];
    assert.equal(tasks.length + variations.length, 100);
    for (const [query, expected] of variations) assert.equal(finder.search(query).matches[0]?.tool.index, expected, query);
    assert.match(finder.search('PSA 9').matches[0]!.scenarios[0]!.title, /PSA 9/);
    assert.deepEqual(finder.search('引用').matches.map(m => m.tool.index).sort(), [17, 23]);
    assert.deepEqual(finder.search('广告').matches.map(m => m.tool.index), [15]);
    assert.deepEqual(finder.search('sale_price_usd').matches.map(m => m.tool.index), [1]);
    for (const q of ['#39', 'B999', '/v1/wrong-recall', 'invalid_price_usd', 'IPO price', '不存在的量子转账']) {
      assert.equal(finder.search(q).matches.length, 0, q);
    }
  });

  it('applies the same budget to HTML, Markdown and JSON, without substituting cheaper irrelevant tools', async () => {
    const path = '/tools?q=FOB&max_credits=3';
    const [html, md, raw] = await Promise.all([read(path), read(path, 'text/markdown'), read(path + '&format=json')]);
    const found = JSON.parse(raw);
    assert.equal(found.charged, false);
    assert.equal(found.overBudget, 1);
    assert.deepEqual(found.matches.map((m: { name: string }) => m.name), ['calculate_max_fob_reverse']);
    for (const page of [html, md]) {
      assert.match(page, /1 over budget/);
      assert.match(page, /calculate_max_fob_reverse/);
      assert.doesNotMatch(page, /calculate_cn_us_landed_cost/);
    }
    const blocked = JSON.parse(await read('/tools?format=json&q=C12&max_credits=7'));
    assert.deepEqual(blocked.matches, []);
    assert.equal(blocked.overBudget, 1);
    assert.equal(blocked.minimumCredits, 8);
    assert.match(await read('/tools?max_credits=0'), /No matching API fits this credit limit/);
    const escaped = await app.request('/tools?q=' + encodeURIComponent('"><script>bad()</script>'));
    assert.equal(escaped.headers.get('cache-control'), 'no-store');
    assert.equal(escaped.headers.get('referrer-policy'), 'no-referrer');
    assert.doesNotMatch(await escaped.text(), /<script>bad/);
    for (const filter of ['q=' + 'x'.repeat(201), 'max_credits=-1', 'max_credits=3.5', 'max_credits=3&max_credits=24', 'q=C01&q=C02']) {
      assert.equal((await app.request('/tools?' + filter)).status, 400, filter);
    }
    for (const query of ['scenario=foo', 'scenario=', 'scenario=__proto__', 'scenario=a&scenario=b']) {
      assert.equal((await app.request('/?' + query)).status, 404);
    }
  });

  it('previews every request without a debit or borrowed output and validates bodies against WebMCP', async () => {
    const directory = await read('/tools');
    const lookup = JSON.parse(await read('/tools?format=json'));
    const web = JSON.parse(await read('/.well-known/webmcp.json'));
    const ajv = new AjvJsonSchemaValidator();
    const account = runtime.creditLedger.createAccount({ label: 'preview-only', initialCredits: 72 });
    assert.equal(lookup.matches.length, 38);
    await Promise.all(catalog.map(async (tool, i) => {
      const hit = lookup.matches[i];
      assert.equal(hit.name, tool.mcpName);
      const schema = web.tools.find((t: { name: string }) => t.name === tool.mcpName).inputSchema;
      const validate = ajv.getValidator(schema as JsonSchemaType);
      assert.equal(hit.scenarios.length, tool.scenarios.length);
      await Promise.all(tool.scenarios.map(async (s, j) => {
        const input = s.payload ?? { ...tool.inputExample, ...s.inputOverride };
        const url = '/?scenario=' + s.taskSlug;
        assert.ok(directory.includes(`href="${url}"`));
        assert.ok(directory.includes(`href="/tools/${tool.slug}#${s.taskSlug}"`));
        assert.equal(hit.scenarios[j].preview, origin + url + '&format=json');
        const [res, html, md] = await Promise.all([
          app.request(hit.scenarios[j].preview, { headers: { Authorization: 'Bearer ' + account.rawKey } }),
          read(url), read(url, 'text/markdown'),
        ]);
        const preview = await res.json() as {
          charged: boolean; creditsPerCall: number; rest: object; mcp: { body: { params: object } };
        };
        assert.equal(preview.charged, false);
        assert.equal(preview.creditsPerCall, tool.creditsPerCall);
        assert.deepEqual(preview.rest, { method: 'POST', url: origin + tool.routePath, body: input });
        assert.deepEqual(preview.mcp.body.params, { name: tool.mcpName, arguments: input });
        const validation = validate(input);
        assert.ok(validation.valid, `${s.taskSlug}: ${validation.errorMessage}`);
        assert.ok(md.includes(JSON.stringify(input, null, 2)));
        assert.ok(html.includes(`<option value="${tool.routePath}" selected`));
        assert.ok(html.includes(webGeo.escHtml(JSON.stringify(input, null, 2)) + '</textarea>'));
        assert.doesNotMatch(html, /id="inspector-panel"|id="res-json"|id="live-quote-fields"/);
        const embedded = html.match(/<script id="portal-presets-data" type="application\/json">(.+?)<\/script>/)?.[1];
        assert.ok(embedded);
        const payload = JSON.parse(embedded);
        assert.deepEqual(payload.presets, []);
        assert.deepEqual(payload.liveDefaults, { [tool.routePath]: { credits: tool.creditsPerCall, payload: input } });
        checkSnippets(payload.snippets, tool, input);
      }));
    }));
    assert.equal(runtime.creditLedger.getBalanceByRawKey(account.rawKey).creditsRemaining, 72);
  });
});
