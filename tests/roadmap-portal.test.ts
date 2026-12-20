import { recipeSourcePolicy } from '../src/core/monid-recipes.js';
import { sourceState } from '../src/portal/locales/recipes.js';
import { monitors } from '../src/monitors/registry.js';
import { RECIPES, recipeInputJsonSchema } from '../src/recipes/index.js';
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { AjvJsonSchemaValidator } from '@modelcontextprotocol/sdk/validation/ajv';
import type { JsonSchemaType } from '@modelcontextprotocol/sdk/validation';
import { webGeo } from '../workbench_kit/index.mjs';
import { getStudioToolCatalog } from '../src/core/catalog.js';
import { createAppRuntime, type AppRuntime } from '../src/core/runtime.js';
import { createDirectoryFinder, findRecipes } from '../src/portal/finder.js';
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

describe('UnitCostLab v2.0.0 synchronous portal', () => {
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

  it('keeps 23 original, 34 numbered and 10 additional synchronous scenarios distinct', () => {
    const scenarios = catalog.flatMap(t => t.scenarios);
    assert.equal(scenarios.length, 67);
    assert.equal(new Set(scenarios.map(s => s.taskSlug)).size, 67);
    assert.equal(scenarios.filter(s => s.id).length, 34);
    assert.equal(catalog.slice(0, 11).flatMap(t => t.scenarios).filter(s => !s.id).length, 23);
    assert.equal(catalog.slice(11).flatMap(t => t.scenarios).filter(s => !s.id).length, 10);
  });

  it('lists every synchronous route once in the sitemap and with its own WebMCP contract', async () => {
    const [xml, llms, manifest] = await Promise.all([
      read('/sitemap.xml'), read('/llms.txt'), read('/.well-known/webmcp.json'),
    ]);
    const urls = Array.from(xml.matchAll(/<loc>([^<]+)<\/loc>/g), m => m[1]);
    const pages = catalog.map(t => '/tools/' + t.slug);
    assert.equal(pages.length, 16);
    assert.equal(RECIPES.length, 50);
    const recipePages = ['/recipes', ...RECIPES.map(r => '/recipes/' + r.slug)];
    assert.deepEqual(urls.sort(), ['/', '/docs', '/pricing', '/tools', ...pages, ...recipePages, '/monitors', ...monitors.map(m => '/monitors/'+m.slug)].map(p => origin + p).sort());
    const total = catalog.flatMap(t => t.scenarios).length;
    assert.ok(llms.includes(`v2.0.0 offers 50 flagship recipes at /mcp/recipes and 16 official data APIs`));
    assert.ok(llms.includes(`${total} Scenario Inputs`));
    assert.match(llms, /Free recipe previews and offline official-data examples/);
    const quick = llms.split('## When to Call Which Tool')[1]?.split('\n## ')[0];
    assert.ok(quick);
    assert.ok(llms.includes('/tools?format=json'));
    const { tools } = JSON.parse(manifest) as {
      tools: { method: string; endpoint: string; name: string; description: string; inputSchema: { properties: object } }[];
    };
    const posts = tools.filter(t => t.method === 'POST');
    const recipePaths = new Set(RECIPES.map(r => r.routePath));
    assert.equal(posts.length, 72);
    assert.equal(recipePaths.size, 50);
    for (const recipe of RECIPES) {
      const matches = posts.filter(t => t.endpoint === recipe.routePath);
      assert.equal(matches.length, 1, recipe.slug);
      assert.equal(matches[0]!.name, recipe.mcpName);
      assert.deepEqual(matches[0]!.inputSchema, JSON.parse(JSON.stringify(recipeInputJsonSchema(recipe))), recipe.slug);
    }
    const paid = posts.filter(t => !recipePaths.has(t.endpoint));
    assert.equal(paid.length, 22);
    assert.equal(paid.filter(t => t.endpoint !== '/v1/monitors/preview').length, 16);
    assert.equal(paid.filter(t => t.endpoint === '/v1/monitors/preview').length, 6);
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

  it('keeps 13 computed presets on 11 official APIs and request-only previews for the other five', async () => {
    const [html, md, directory] = await Promise.all([read('/'), read('/', 'text/markdown'), read('/tools')]);
    for (const page of [html, md, directory]) {
      assert.match(page, /13 computed samples for 11 APIs/);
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
    assert.equal(data.presets.length, 13);
    for (const p of data.presets) {
      const code = data.presetSnippets[p.id] ?? data.purchaseSnippets[p.endpointPath] ?? data.snippets;
      checkSnippets(code, catalog.find(t => t.routePath === p.endpointPath)!, p.requestPayload);
    }
    assert.deepEqual(new Set(data.presets.map(p => p.endpointPath)), new Set(catalog.slice(0, 11).map(t => t.routePath)));
    assert.deepEqual(Object.keys(data.liveDefaults), [...RECIPES, ...catalog].map(t => t.routePath));
    assert.equal(products.length, 5);
    for (const { catalog: t, inputSchema } of products) {
      assert.ok(inputSchema.safeParse(t.inputExample).success, t.slug);
      assert.deepEqual(data.liveDefaults[t.routePath], { credits: t.creditsPerCall, payload: t.inputExample }, t.slug);
      assert.ok(html.includes(`href="/tools/${t.slug}"`), t.slug);
      assert.ok(directory.includes(`href="/tools/${t.slug}"`), t.slug);
    }
  });

  it('exposes all 67 scenario inputs and stable links without borrowing results from another tool', async () => {
    const [directory, llms] = await Promise.all([read('/tools', 'text/markdown'), read('/llms.txt')]);
    const scenarios = catalog.flatMap(t => t.scenarios);
    assert.ok(directory.includes(`${scenarios.length} automation scenarios`));
    await Promise.all(catalog.map(async t => {
      const path = '/tools/' + t.slug;
      const [html, md] = await Promise.all([read(path), read(path, 'text/markdown')]);
      assert.equal(html.includes('id="h-live-proof"'), t.index <= 20, path);
      assert.equal(md.includes('## Offline Server-Computed HTTP 200 Example'), t.index <= 20, path);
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

  it('resolves all 67 scenarios by slug, title and task query, plus every exact tool identifier', () => {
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

  it('distinguishes similar buyer tasks across the 16 official APIs, with alternatives or no result when appropriate', () => {
    const finder = createDirectoryFinder(catalog);
    const queries: [string, number][] = [
      ['进口毛绒玩具到美国的到岸成本', 1],
      ['CPSC eFiling', 3],
      ['查中国供应商是否在制裁名单', 4],
      ['FCC certificate lab', 5],
      ['收款邮件域名', 10],
      ['npm vulnerability license', 11],
      ['Shopify stockout', 12],
      ['SaaS 续费席位', 13],
      ['ghost job', 14],
      ['RAG broken links', 17],
      ['门店节假日营业时间', 18],
      ['论文 DOI 撤稿', 23],
      ['欧盟发票增值税 LEI', 25],
      ['Android 应用崩溃', 26],
      ['AI 爬虫 robots.txt', 32],
      ['户外活动天气预警', 38],
      ['app review comparison', 26],
      ['Plush toys to US', 1],
      ['FDA registration scope', 5],
      ['US supplier invoice wire fraud', 10],
      ['CVEs and SBOM checks', 11],
      ['Shopify catalog price changes', 12],
      ['seat renewal costs', 13],
      ['Is this remote listing still active?', 14],
      ['RAG quote changed', 17],
      ['holiday store opening', 18],
      ['DOI retraction', 23],
      ['英国公司名称变更', 25],
      ['robots.txt verification', 32],
      ['thunderstorm at my venue', 38],
      ['从中国进口毛绒关税', 1],
      ['制裁中国供应商', 4],
      ['FCC lab scope', 5],
      ['OSV security advisory', 11],
      ['SaaS 续费涨价', 13],
      ['this employer says remote', 14],
      ['Update my RAG citations', 17],
      ['store hours on holidays', 18],
      ['预印本和DOI', 23],
      ['UK supplier VAT identity', 25],
      ['Android crash reviews', 26],
      ['check AI crawler access', 32],
      ['outdoor event weather alerts', 38],
    ];
    assert.equal(queries.length, 43);
    assert.deepEqual(new Set(queries.map(([, id]) => id)), new Set(catalog.map(t => t.index)));
    for (const [query, expected] of queries) assert.equal(finder.search(query).matches[0]?.tool.index, expected, query);
    for (const r of RECIPES) {
      for (const query of [r.id, r.slug, r.mcpName, r.routePath, 'POST ' + r.routePath, r.shortLabel, r.title]) {
        assert.deepEqual(findRecipes(query).matches.map(hit => hit.id), [r.id], query);
        assert.deepEqual(finder.search(query).matches, [], query);
      }
    }
    assert.equal(findRecipes('卡牌').matches[0]?.id, 'R05');
    assert.deepEqual(finder.search('引用').matches.map(m => m.tool.index).sort(), [17, 23]);
    assert.deepEqual(findRecipes('广告').matches.map(m => m.id), ['R03', 'R32', 'R36', 'R49']);
    assert.deepEqual(finder.search('sale_price_usd').matches.map(m => m.tool.index), [1]);
    for (const q of ['#39', 'B999', '/v1/wrong-recall', 'invalid_price_usd', 'IPO price', '不存在的量子转账']) {
      assert.equal(finder.search(q).matches.length, 0, q);
    }
  });

  it('applies the same budget to HTML, Markdown and JSON, without substituting cheaper irrelevant tools', async () => {
    const path = '/tools?q=China&max_credits=12';
    const [html, md, raw] = await Promise.all([read(path), read(path, 'text/markdown'), read(path + '&format=json')]);
    const found = JSON.parse(raw);
    assert.equal(found.charged, false);
    assert.equal(found.overBudget, 4);
    assert.deepEqual(found.matches.map((m: { name: string }) => m.name), ['calculate_cn_us_landed_cost']);
    assert.match(md, /4 over budget/);
    assert.match(html, /3 over budget/);
    assert.match(html, /1 over budget/);
    for (const page of [html, md]) {
      assert.match(page, /calculate_cn_us_landed_cost/);
      assert.doesNotMatch(page, /audit_china_supplier/);
      assert.doesNotMatch(page, /scan_cn_to_global_product_arbitrage/);
    }
    const blocked = JSON.parse(await read('/tools?format=json&q=C04&max_credits=7'));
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

  it('opens every recipe with its own free request, price, configuration and integration snippets', async () => {
    const account = runtime.creditLedger.createAccount({ label: 'recipe-preview', initialCredits: 65 });
    const catalog = JSON.parse(await read('/v1/recipes'));
    const all = JSON.parse(await read('/tools?format=json'));
    assert.equal(all.totalProducts, 72);
    assert.equal(all.recipes.length, 50);
    assert.ok(all.matches.every((t: { officialData?: { source: string } }) => t.officialData?.source));
    for (const page of ['/', '/tools', '/recipes', '/docs', '/pricing']) {
      const html = await read(page);
      const md = await read(page, 'text/markdown');
      assert.ok(html.indexOf('/recipes/' + RECIPES[0]!.slug) >= 0, page);
      for (const recipe of RECIPES) {
        assert.ok(html.includes('/recipes/' + recipe.slug), recipe.id);
        assert.ok(md.includes('POST ' + (page === '/recipes' ? origin : '') + recipe.routePath), page + ' ' + recipe.id);
      }
    }
    for (const [i, recipe] of RECIPES.entries()) {
      const { id, routePath, mcpName, slug, inputExample } = recipe;
      const hit = all.recipes[i];
      assert.equal(hit.id, id);
      assert.equal(hit.name, mcpName);
      assert.equal(hit.creditsPerCall, recipe.creditsPerCall);
      assert.equal(hit.endpoint, routePath);
      assert.equal(hit.live_ready, catalog.recipes[i].live_ready);
      assert.equal(hit.preview, origin + '/recipes/' + slug + '?format=json');
      const preview = await app.request(hit.preview, { headers: { Authorization: 'Bearer ' + account.rawKey } });
      const detail = JSON.parse(await preview.text());
      assert.equal(detail.charged, false);
      assert.equal(detail.live_ready, hit.live_ready);
      assert.deepEqual(detail.rest, { method: 'POST', url: origin + routePath, body: inputExample });
      assert.ok(recipe.inputSchema.safeParse(inputExample).success, id);
      const html = await read('/?sample=' + id);
      assert.ok(html.includes(`<option value="${routePath}" selected`), id);
      assert.ok(html.includes(`<option value="${id}" selected`), id);
      assert.ok(html.includes('data-view="response" hidden'), id);
      assert.ok(html.includes('id="pane-response" hidden'), id);
      assert.ok(html.includes(webGeo.escHtml(JSON.stringify(inputExample, null, 2)) + '</textarea>'), id);
      const data = JSON.parse(html.match(/id="portal-presets-data"[^>]*>(.*?)<\/script>/s)![1]!);
      assert.equal(data.recipes[i].configured, hit.live_ready);
      assert.deepEqual(data.liveDefaults[routePath], { credits: recipe.creditsPerCall, payload: inputExample });
      assert.ok(data.snippets.curl.code.includes(origin + routePath));
      assert.ok(data.snippets.curl.code.endsWith("--data-raw '" + JSON.stringify(inputExample).replaceAll("'", "'\\''") + "'"));
      assert.ok(data.snippets.ts.code.includes('JSON.stringify(' + JSON.stringify(inputExample) + ')'));
      assert.equal(data.snippets.monid.path, '/monid-recipes-connector.json');
      assert.equal(data.snippets.mcp.path, '/mcp/recipes/' + slug);
      assert.deepEqual(JSON.parse(data.snippets.mcp.code).params, { name: mcpName, arguments: inputExample });
      const path = '/tools?q=' + id + '&max_credits=' + (recipe.creditsPerCall - 1);
      const blocked = JSON.parse(await read(path + '&format=json'));
      assert.deepEqual(blocked.recipes, []);
      assert.ok(blocked.overBudget >= 1);
      assert.ok(!(await read(path)).includes('href="/recipes/' + slug + '"'), id);
      assert.ok(!(await read(path, 'text/markdown')).includes('POST ' + routePath), id);
    }
    assert.equal(runtime.creditLedger.getBalanceByRawKey(account.rawKey).creditsRemaining, 65);
  });

  it('distinguishes missing credentials, partial allowlists and configured sources without probing them', () => {
    const policy = recipeSourcePolicy({});
    const recipe = RECIPES[0]!;
    const partial = { ...policy, configured: true };
    const enabled = { ...policy.enabled };
    for (const key of recipe.requiredIngredients) enabled[key] = true;
    assert.equal(sourceState(recipe, policy, 'en').label, 'Monid not configured');
    assert.equal(sourceState(recipe, partial, 'en').label, 'Required Monid sources missing');
    assert.deepEqual(sourceState(recipe, partial, 'en').missing, recipe.requiredIngredients);
    const state = sourceState(recipe, { ...partial, enabled }, 'en');
    assert.equal(state.configured, true);
    assert.equal(state.label, 'Required Monid sources configured');
    assert.deepEqual(state.missing, []);
  });

  it('previews every request without a debit or borrowed output and validates bodies against WebMCP', async () => {
    const directory = await read('/tools');
    const lookup = JSON.parse(await read('/tools?format=json'));
    const web = JSON.parse(await read('/.well-known/webmcp.json'));
    const ajv = new AjvJsonSchemaValidator();
    const account = runtime.creditLedger.createAccount({ label: 'preview-only', initialCredits: 72 });
    assert.equal(lookup.matches.length, 16);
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
