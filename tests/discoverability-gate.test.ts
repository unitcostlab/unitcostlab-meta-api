import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { after, describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { getStudioToolCatalog, type StudioToolCatalogEntry } from '../src/core/catalog.js';
import {
  compileMcpDescription, compileRegistryListing, compileSkillFrontmatterDescription,
  getDiscoverabilitySpecBySlug, TOOL_DISCOVERABILITY_SPECS,
} from '../src/core/discoverability.js';
import { createAppRuntime } from '../src/core/runtime.js';
import { API_VERSION } from '../src/core/version.js';
import {
  compileRecipeMcpDescription, compileRecipeSkillFrontmatterDescription, RECIPES, type RecipeDefinition,
} from '../src/recipes/index.js';
import { createHttpApp } from '../src/shells/http-server.js';
import {
  checkCases, checkCatalog, checkMount, readCases, singlePath, suiteFiles,
} from '../evals/selection.js';

process.env.LOG_SILENT = '1';

const ROOT = process.env.UNITCOSTLAB_RELEASE_DIR ?? fileURLToPath(new URL('..', import.meta.url));
const MCP_HEADERS = { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream' };
const COERCIVE_PATTERN = /\b(must always call|always invoke|you must call|mandatory to call)\b/i;
const initParams = {
  protocolVersion: '2025-03-26', capabilities: {},
  clientInfo: { name: 'discoverability-gate', version: API_VERSION },
};

type Tool = StudioToolCatalogEntry | RecipeDefinition;
type Schema = {
  required?: string[];
  properties?: Record<string, { description?: string }>;
};
interface WireTool {
  name: string;
  description: string;
  inputSchema: Schema;
  outputSchema?: object;
}
interface OpenApi {
  info: { description: string; version: string };
  paths: Record<string, {
    post?: {
      operationId: string;
      description: string;
      requestBody: { content: { 'application/json': { schema: Schema } } };
      responses: { '200': { content: { 'application/json': { schema: object } } } };
    };
  }>;
}

function canonical(tool: Tool) {
  const spec = 'discoverability' in tool ? tool.discoverability : getDiscoverabilitySpecBySlug(tool.slug);
  assert.ok(spec, 'Missing metadata for ' + tool.slug);
  return spec;
}

function assertParameterDocs(schema: Schema, context: string) {
  assert.ok(schema?.properties, context + ' missing input schema properties');
  for (const name of schema.required ?? []) {
    assert.ok(Object.hasOwn(schema.properties, name), context + ' missing required property ' + name);
  }
  for (const [name, field] of Object.entries(schema.properties)) {
    assert.ok(typeof field.description === 'string' && field.description.trim(), context + '.' + name + ' missing description');
  }
}

function operation(doc: OpenApi, tool: Tool) {
  const post = doc.paths[tool.routePath]?.post;
  assert.ok(post, 'Missing POST ' + tool.routePath);
  assert.equal(post.operationId, tool.mcpName, tool.slug + ' operationId');
  return post;
}

function extractSkillFrontmatterDescription(md: string): string {
  const match = md.match(/^---\n([\s\S]*?)\n---/);
  const line = match?.[1]?.split('\n').find(l => l.startsWith('description:'));
  assert.ok(line, 'Missing Skill frontmatter description');
  const raw = line.slice('description:'.length).trim();
  return raw.startsWith('"') ? JSON.parse(raw) : raw;
}

describe('UnitCostLab v2 discoverability and zero-drift gate', () => {
  const runtime = createAppRuntime({
    configOverrides: {
      ledgerDbPath: ':memory:', htsDbPath: ':memory:', publicBaseUrl: 'https://api.unitcostlab.com',
      rateLimit: { windowMs: 60_000, maxHits: 1000, maxBuckets: 100 },
    },
  });
  after(() => runtime.close());
  const app = createHttpApp(runtime);
  const data = getStudioToolCatalog(runtime.config);
  const all = checkCatalog(RECIPES, data);
  const collections = { '/mcp': all, '/mcp/recipes': RECIPES, '/mcp/pack/data': data };
  const allNames = new Set(all.map(tool => tool.mcpName));

  function assertIsolated(text: string, mounted: ReadonlySet<string>, context: string) {
    for (const name of allNames) {
      if (!mounted.has(name)) assert.ok(!text.includes(name), context + ' references unmounted ' + name);
    }
    for (const [, named] of text.matchAll(/\buse ([a-z][a-z0-9]*_[a-z0-9_]+)\b/g)) {
      assert.ok(mounted.has(named!), context + ' routes to unknown tool ' + named);
    }
  }

  async function get<T>(route: string): Promise<T> {
    const res = await app.request(route);
    assert.equal(res.status, 200, route);
    return await res.json() as T;
  }

  async function postMcp(route: string, method: 'initialize' | 'tools/list') {
    const res = await app.request(route, {
      method: 'POST', headers: MCP_HEADERS,
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params: method === 'initialize' ? initParams : {} }),
    });
    assert.equal(res.status, 200, route + ' ' + method);
    const body = await res.json() as { result?: { instructions?: string; tools?: WireTool[] }; error?: unknown };
    assert.equal(body.error, undefined, route + ' ' + method + ' RPC error');
    assert.ok(body.result, route + ' ' + method + ' missing result');
    return body.result;
  }

  it('requires complete canonical metadata and isolated, priced Registry listings for both cohorts', () => {
    assert.deepEqual(TOOL_DISCOVERABILITY_SPECS.map(t => t.slug).sort(), data.map(t => t.slug).sort());
    assert.deepEqual(RECIPES.map(r => r.id), Array.from({ length: RECIPES.length }, (_, i) => 'R' + String(i + 1).padStart(2, '0')));
    for (const tool of all) {
      const spec = canonical(tool);
      assert.equal(spec.slug, tool.slug);
      assert.equal(spec.mcpName, tool.mcpName, tool.slug);
      assert.match(spec.useWhen, /^Use (when|before)\b/, tool.slug);
      assert.ok(spec.minimumInput.trim().length >= 15, tool.slug + ' minimumInput');
      assert.ok(spec.valueAndOutput.trim().length >= 20, tool.slug + ' valueAndOutput');
      assert.ok(spec.scopeBoundary.trim().length >= 10, tool.slug + ' scopeBoundary');
      assert.ok(spec.llmsRoutingTask.trim().length >= 15, tool.slug + ' llmsRoutingTask');
      if (spec.studioRouting) assertIsolated(spec.studioRouting, allNames, tool.slug);
      const listing = 'discoverability' in tool
        ? { title: spec.registryTitle, description: spec.registryDescription } : compileRegistryListing(tool);
      assert.ok(listing.title.length > 0 && listing.title.length <= 100, tool.slug + ' registryTitle');
      assert.ok(listing.title.endsWith('| UnitCostLab'), tool.slug + ' registryTitle brand');
      assert.ok(listing.description.length > 0 && listing.description.length <= 100, tool.slug + ' registryDescription');
      assert.ok(listing.description.includes('$' + tool.priceUsd.toFixed(2)), tool.slug + ' registry price');
      assertIsolated(listing.description, new Set([tool.mcpName]), tool.slug + ' registry');
    }
  });

  for (const [route, targets] of Object.entries(collections)) {
    it(route + ' exposes the exact v2 cohort, calibrated instructions and canonical descriptions', async () => {
      const [init, list] = await Promise.all([postMcp(route, 'initialize'), postMcp(route, 'tools/list')]);
      const instructions = init.instructions ?? '';
      const names = new Set(targets.map(t => t.mcpName));
      assert.ok(instructions.length >= 200, route + ' instructions');
      assert.ok(instructions.includes('$0.00'), route + ' error guarantee');
      assert.doesNotMatch(instructions, COERCIVE_PATTERN);
      assertIsolated(instructions, names, route);
      const tools = list.tools ?? [];
      checkMount(tools.map(t => t.name), targets, route);
      const wire = new Map(tools.map(t => [t.name, t]));
      for (const t of targets) {
        const label = route + ' ' + t.slug;
        const { description, inputSchema } = wire.get(t.mcpName)!;
        const compiled = 'discoverability' in t ? compileRecipeMcpDescription(t, 'bundle', names) : compileMcpDescription(t, 'studio', names);
        assert.equal(description, compiled, label);
        assert.match(description, /^Use (when|before)\b/, label);
        assert.ok(description.includes('$' + t.priceUsd.toFixed(2) + '/call ($0 on errors).'), label + ' price');
        assert.ok(description.length >= 200 && description.length <= 560, label + ' length ' + description.length);
        assert.ok(description.includes(canonical(t).scopeBoundary), label + ' missing scope');
        assertIsolated(description, names, label);
        assertParameterDocs(inputSchema, label);
      }
    });
  }

  it('isolates every single-tool MCP and OpenAPI contract and preserves the aggregate schemas', async () => {
    const aggregate = (await postMcp('/mcp', 'tools/list')).tools!;
    const wire = new Map(aggregate.map(t => [t.name, t]));
    for (const t of all) {
      const route = singlePath(t);
      const oaPath = route.replace(/^\/mcp\//, '/openapi/') + '.json';
      const [init, list, single] = await Promise.all([
        postMcp(route, 'initialize'), postMcp(route, 'tools/list'), get<OpenApi>(oaPath),
      ]);
      const instructions = init.instructions ?? '';
      assert.ok(instructions.length >= 120, route + ' instructions');
      assert.ok(instructions.includes(t.mcpName), route + ' tool name');
      assert.ok(instructions.includes('$' + t.priceUsd.toFixed(2)), route + ' price');
      assert.ok(instructions.includes('$0.00'), route + ' error guarantee');
      assert.doesNotMatch(instructions, COERCIVE_PATTERN);
      checkMount((list.tools ?? []).map(item => item.name), [t], route);
      const item = list.tools![0]!;
      const desc = item.description;
      const compiled = 'discoverability' in t ? compileRecipeMcpDescription(t, 'single') : compileMcpDescription(t, 'single');
      assert.equal(desc, compiled, route + ' description drift');
      assert.match(desc, /^Use (when|before)\b/, route);
      assert.ok(desc.includes('$' + t.priceUsd.toFixed(2) + '/call ($0 on errors).'), route + ' price');
      assert.ok(desc.length >= 180 && desc.length <= 480, route + ' length ' + desc.length);
      assert.ok(desc.includes(canonical(t).scopeBoundary), route + ' scope');
      assert.deepEqual(Object.keys(single.paths), [t.routePath], oaPath);
      const op = operation(single, t);
      assert.equal(op.description, desc, oaPath + ' description drift');
      assertIsolated([instructions, desc, single.info.description, op.description].join('\n'), new Set([t.mcpName]), route);
      assert.deepEqual(item.inputSchema, wire.get(t.mcpName)?.inputSchema, route + ' vs aggregate input');
      assert.deepEqual(item.outputSchema, wire.get(t.mcpName)?.outputSchema, route + ' vs aggregate output');
      assert.deepEqual(item.inputSchema, op.requestBody.content['application/json'].schema, oaPath + ' input');
    }
  });

  it('publishes the same release version across OpenAPI collections', async () => {
    const paths = ['/openapi.json', '/openapi/live-data.json', '/openapi/recipes.json'];
    const docs = await Promise.all(paths.map(route => get<OpenApi>(route)));
    for (const [i, doc] of docs.entries()) assert.equal(doc.info.version, API_VERSION, paths[i]);
  });

  it('matches MCP, OpenAPI, Monid and WebMCP schemas, including required and supporting fields', async () => {
    type Monid = { endpoints: { id: string; input_schema: Schema; output_schema?: object; price_usd: number }[] };
    type RecipeManifest = { endpoints: { mcp_name: string; input_schema: Schema; price_usd: number }[] };
    const [studio, recipeList, dataList, oa, live, recipes, monid, recipeMonid, web] = await Promise.all([
      postMcp('/mcp', 'tools/list'), postMcp('/mcp/recipes', 'tools/list'), postMcp('/mcp/pack/data', 'tools/list'),
      get<OpenApi>('/openapi.json'), get<OpenApi>('/openapi/live-data.json'), get<OpenApi>('/openapi/recipes.json'),
      get<Monid>('/monid-connector.json'), get<RecipeManifest>('/monid-recipes-connector.json'),
      get<{ tools: WireTool[] }>('/.well-known/webmcp.json'),
    ]);

    for (const [label, doc, targets] of [
      ['openapi', oa, all], ['live-data', live, all], ['recipes', recipes, RECIPES],
    ] as const) {
      const posts = Object.entries(doc.paths).filter(([, route]) => route.post);
      assert.deepEqual(posts.map(([key]) => key).sort(), targets.map(t => t.routePath).sort(), label + ' POST routes');
      if (doc !== oa) assert.equal(Object.keys(doc.paths).length, posts.length, label + ' non-product routes');
    }

    checkMount(monid.endpoints.map(e => e.id), all, 'Monid');
    checkMount(recipeMonid.endpoints.map(e => e.mcp_name), RECIPES, 'Monid recipes');
    assert.equal(new Set(web.tools.map(t => t.name)).size, web.tools.length, 'Duplicate WebMCP tools');
    for (const item of web.tools) assertParameterDocs(item.inputSchema, 'WebMCP ' + item.name);
    const focused = new Map([...recipeList.tools!, ...dataList.tools!].map(t => [t.name, t]));
    const combined = new Map(studio.tools!.map(t => [t.name, t]));
    for (const t of all) {
      const wire = combined.get(t.mcpName)!;
      const endpoint = monid.endpoints.find(e => e.id === t.mcpName)!;
      const schema = operation(oa, t).requestBody.content['application/json'].schema;
      assertParameterDocs(schema, t.slug);
      assert.ok(Object.keys(schema.properties!).length > 0, t.slug + ' empty contract');
      assert.deepEqual(wire.inputSchema, schema, t.slug + ' MCP');
      assert.deepEqual(focused.get(t.mcpName)?.inputSchema, schema, t.slug + ' scoped MCP');
      assert.deepEqual(operation(live, t).requestBody.content['application/json'].schema, schema, t.slug + ' live-data');
      assert.deepEqual(endpoint.input_schema, schema, t.slug + ' Monid');
      assert.equal(endpoint.price_usd, t.priceUsd, t.slug + ' Monid price');
      assert.deepEqual(web.tools.find(w => w.name === t.mcpName)?.inputSchema, schema, t.slug + ' WebMCP');
      if ('discoverability' in t) {
        const recipeEndpoint = recipeMonid.endpoints.find(e => e.mcp_name === t.mcpName)!;
        assert.deepEqual(recipeEndpoint.input_schema, schema, t.slug + ' Monid recipes');
        assert.equal(recipeEndpoint.price_usd, t.priceUsd, t.slug + ' Monid recipe price');
        assert.deepEqual(operation(recipes, t).requestBody.content['application/json'].schema, schema, t.slug + ' recipe input');
        const output = operation(oa, t).responses['200'].content['application/json'].schema;
        assert.ok(output, t.slug + ' missing output schema');
        assert.deepEqual(wire.outputSchema, output, t.slug + ' MCP output');
        assert.deepEqual(endpoint.output_schema, output, t.slug + ' Monid output');
        assert.deepEqual(focused.get(t.mcpName)?.outputSchema, output, t.slug + ' recipe MCP output');
        assert.deepEqual(operation(recipes, t).responses['200'].content['application/json'].schema, output, t.slug + ' recipe output');
        assert.deepEqual(operation(live, t).responses['200'].content['application/json'].schema, output, t.slug + ' live-data output');
      }
    }
  });

  it('covers every v2 intent and negative control with consistent labels and no prompt hints', () => {
    const read = (key: keyof typeof suiteFiles) => readCases(path.join(ROOT, 'evals', suiteFiles[key]), all, key);
    const full = read('/mcp');
    for (const key of ['/mcp/recipes', '/mcp/pack/data'] as const) {
      const slugs = new Set(collections[key].map(t => t.slug));
      assert.deepEqual(read(key), full.filter(c => slugs.has(c.tool_slug)), key + ' differs from /mcp benchmark');
    }
  });

  it('rejects tool identifiers even when punctuation, case or spacing hides them', () => {
    const cases = readCases(path.join(ROOT, 'evals', suiteFiles['/mcp']), all, '/mcp');
    const positive = cases.find(c => c.category === 'confusable')!;
    for (const hint of [positive.tool_slug, positive.expected_mcp!, positive.expected_mcp!.replaceAll('_', '  '),
      positive.tool_slug.replaceAll('-', '.').toUpperCase(), positive.confusable_with![0]!, '/mcp/recipes', 'R12']) {
      const leaked = cases.map(c => c === positive ? { ...c, prompt: c.prompt + ' ' + hint } : c);
      assert.throws(() => checkCases(leaked, all, all), /leaked/);
    }
  });

  it('fails closed on stale targets, duplicates, missing positive or negative intents and wrong labels', () => {
    const cases = readCases(path.join(ROOT, 'evals', suiteFiles['/mcp']), all, '/mcp');
    const positive = cases.find(c => c.category === 'confusable')!;
    const negative = cases.find(c => c.category === 'negative')!;
    const changed = (patch: Partial<typeof positive>) => cases.map(c => c === positive ? { ...c, ...patch } : c);
    assert.throws(() => checkCases(changed({ expected_mcp: null }), all, all), /invalid MCP label/);
    assert.throws(() => checkCases(changed({ tool_slug: 'unlisted' }), all, all), /unknown or unmounted/);
    assert.throws(() => checkCases(changed({ confusable_with: ['unlisted'] }), all, all), /stale or self/);
    const recipe = RECIPES[0]!;
    const keep = new Set(['direct', 'colloquial', 'confusable', 'negative']);
    const short = cases.filter(c => c.tool_slug !== recipe.slug || keep.delete(c.category));
    assert.throws(() => checkCases(short, all, all), /four positive intents/);
    assert.throws(() => checkCases(changed({ prompt: negative.prompt }), all, all), /duplicate intent/);
    assert.throws(() => checkCases(cases.filter(c => c.tool_slug !== negative.tool_slug || c.should_call), all, all), /missing negative/);
    const duplicate = all.map(t => t.mcpName);
    duplicate[0] = duplicate[1]!;
    assert.throws(() => checkMount(duplicate, all, '/mcp'), /membership drift/);
  });

  it('checks every published tool document, Skill, README, Registry card and exported OpenAPI contract', async () => {
    const dist = path.join(ROOT, 'ops/distribution');
    const publicLayout = !fs.existsSync(path.join(dist, 'skills'));
    const oa = await get<OpenApi>('/openapi.json');
    const json = (file: string) => JSON.parse(fs.readFileSync(file, 'utf8'));
    const bundle = json(path.join(ROOT, 'server.json'));
    assert.equal(bundle.version, API_VERSION);
    assert.equal(bundle.remotes[0].url, runtime.config.publicBaseUrl + '/mcp/recipes');
    assert.ok(bundle.title?.length > 0 && bundle.title.length <= 100);
    assert.ok(bundle.description?.length > 0 && bundle.description.length <= 100);
    const support = fs.readFileSync(path.join(ROOT, 'docs/tools/README.md'), 'utf8');
    for (const t of all) {
      const recipe = 'discoverability' in t;
      const props = Object.keys(operation(oa, t).requestBody.content['application/json'].schema.properties!);
      const doc = path.join(ROOT, 'docs', 'recipes', t.slug + '.md');
      const assertFields = (file: string, text = fs.readFileSync(file, 'utf8')) => {
        for (const key of props) assert.ok(text.includes('`' + key + '`'), file + ' missing ' + key);
        return text;
      };
      if (recipe) {
        assertFields(doc);
      } else {
        const fragments = support.split(`<a id="${t.slug}"></a>`);
        assert.equal(fragments.length, 2, t.slug + ' missing or duplicated support section');
        const section = fragments[1]!.split('<a id="')[0]!;
        assert.ok(section.includes(t.mcpName) && section.includes(t.routePath), t.slug);
        assertFields(t.slug, section);
      }
      const folders = publicLayout ? [ROOT] : recipe ? [dist, path.join(dist, 'recipes')] : [dist];
      const route = singlePath(t);
      const single = await get<OpenApi>(route.replace(/^\/mcp\//, '/openapi/') + '.json');
      const expected = recipe ? compileRecipeSkillFrontmatterDescription(t) : compileSkillFrontmatterDescription(t);
      const spec = canonical(t);
      for (const folder of folders) {
        const skill = fs.readFileSync(path.join(folder, 'skills', 'unitcostlab-' + t.slug, 'SKILL.md'), 'utf8');
        const description = extractSkillFrontmatterDescription(skill);
        assert.equal(description, expected, t.slug + ' Skill description drift');
        assert.ok(description.includes('$' + t.priceUsd.toFixed(2) + '/call'), t.slug + ' Skill price');
        const readme = assertFields(path.join(folder, 'mcp-servers', t.slug, 'README.md'));
        const url = runtime.config.publicBaseUrl + route;
        assert.ok(readme.includes(url) && skill.includes(url), t.slug + ' wrong dedicated MCP URL');
        assertIsolated(description + '\n' + readme, new Set([t.mcpName]), t.slug + ' Skill/README');
        if (!publicLayout || fs.existsSync(path.join(folder, 'openapi'))) {
          const file = path.join(folder, 'openapi', t.slug + '.json');
          const exported = json(file);
          assert.deepEqual(exported, single, file + ' single-tool OpenAPI drift');
          assert.deepEqual(operation(exported, t).requestBody.content['application/json'].schema,
            operation(oa, t).requestBody.content['application/json'].schema, file + ' vs /openapi.json');
        }
        if (!publicLayout || fs.existsSync(path.join(folder, 'mcp-registry'))) {
          const card = json(path.join(folder, 'mcp-registry', t.slug, 'server.json'));
          assert.equal(card.name, 'com.unitcostlab.api/' + t.slug);
          assert.equal(card.title, spec.registryTitle, t.slug + ' Registry title');
          assert.equal(card.description, spec.registryDescription, t.slug + ' Registry description');
          assert.equal(card.version, API_VERSION, t.slug + ' Registry version');
          assert.equal(card.remotes[0].url, url, t.slug + ' Registry URL');
        }
      }
    }
  });
});
