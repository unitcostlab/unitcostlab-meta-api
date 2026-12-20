import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { after, describe, it } from 'node:test';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { getStudioToolCatalog } from '../src/core/catalog.js';
import { createAppRuntime } from '../src/core/runtime.js';
import { RECIPES } from '../src/recipes/index.js';
import { createHttpApp } from '../src/shells/http-server.js';

process.env.LOG_SILENT = '1';

describe('28-tool distribution endpoints, marketplace proxy auth & OAuth 2.1', () => {
  const runtime = createAppRuntime({
    configOverrides: {
      publicBaseUrl: 'https://api.unitcostlab.com',
      htsDbPath: ':memory:',
      ledgerDbPath: ':memory:',
      rateLimit: { windowMs: 60_000, maxHits: 300, maxBuckets: 200 },
      auth: {
        required: true,
        stripeWebhookSecret: '',
        adminApiToken: 'test-admin-token',
        rapidApiProxySecret: 'rapid-secret-123',
        zylaProxySecret: 'zyla-secret-456',
        mcpizeProxySecret: 'mcpize-secret-789',
      },
      x402: {
        enabled: false,
        payTo: '0x0000000000000000000000000000000000000000',
        network: 'eip155:8453',
        facilitatorUrl: 'https://facilitator.payai.network',
        facilitatorApiKey: '',
        cdpApiKeyName: '',
        cdpApiKeyPrivateKey: '',
      },
    },
  });
  const app = createHttpApp(runtime);
  const catalog = getStudioToolCatalog(runtime.config);

  after(() => {
    runtime.close();
  });

  it('recommends the 12 recipes, with the same order and wire schemas in the aggregate and dedicated collections', async () => {
    const rpc = async (path: string, method: string) => {
      const res = await app.request(path, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream' },
        body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params: method === 'initialize'
          ? { protocolVersion: '2025-03-26', capabilities: {}, clientInfo: { name: 'test', version: '1' } } : {} }),
      });
      assert.equal(res.status, 200, path);
      return (await res.json() as { result: {
        instructions: string; tools: { name: string; inputSchema: object; outputSchema?: object }[];
      } }).result;
    };
    const names = RECIPES.map(t => t.mcpName);
    assert.equal(names.length, 50);
    assert.equal(RECIPES.at(-1)?.slug, 'global-commodity-freight-weather-risk');
    const all = [...names, ...catalog.map(t => t.mcpName)];
    const index = await (await app.request('/mcp-index.json')).json() as {
      recommended: string; studio_tools: string[]; tools: { id: string }[];
    };
    assert.equal(index.recommended, '/mcp/recipes');
    assert.deepEqual(index.studio_tools, all);
    assert.deepEqual(index.tools.map(t => t.id), catalog.map(t => '#' + t.index));
    const card = await (await app.request('/.well-known/mcp/server-card.json')).json() as {
      endpoint: string; remotes: { url: string }[]; tools: { name: string }[];
    };
    assert.equal(card.endpoint, runtime.config.publicBaseUrl + index.recommended);
    assert.equal(card.remotes[0]?.url, card.endpoint);
    assert.deepEqual(card.tools.map(t => t.name), names);
    const init = await rpc('/mcp', 'initialize');
    assert.match(init.instructions, /^UnitCostLab Flagship Live-Data Recipes/);
    assert.match(init.instructions, /503.*\$0\.00/);
    const aggregate = (await rpc('/mcp', 'tools/list')).tools;
    assert.deepEqual(aggregate.map(t => t.name), all);
    const recipes = (await rpc(index.recommended, 'tools/list')).tools;
    assert.deepEqual(recipes.map(t => t.name), names);
    for (const [i, t] of recipes.entries()) {
      assert.deepEqual(t.inputSchema, aggregate[i]?.inputSchema);
      assert.deepEqual(t.outputSchema, aggregate[i]?.outputSchema);
    }
    const data = (await rpc('/mcp/pack/data', 'tools/list')).tools;
    assert.deepEqual(data.map(t => t.name), catalog.map(t => t.mcpName));
    for (const recipe of RECIPES) {
      const path = '/mcp/recipes/' + recipe.slug;
      const single = await rpc(path, 'tools/list');
      assert.deepEqual(single.tools.map(t => t.name), [recipe.mcpName], path);
      const spec = await (await app.request('/openapi/recipes/' + recipe.slug + '.json')).json() as { paths: object };
      assert.deepEqual(Object.keys(spec.paths), [recipe.routePath]);
    }
  });

  it('runs stdio with the same recipe-first default and a recipe-only mode', async () => {
    for (const recipesOnly of [false, true]) {
      const client = new Client({ name: 'stdio-contract-test', version: '1' });
      const transport = new StdioClientTransport({
        command: process.execPath,
        args: ['--import', 'tsx', 'src/shells/mcp-stdio.ts', ...(recipesOnly ? ['--recipes'] : [])],
        env: { HTS_DB_PATH: ':memory:', LEDGER_DB_PATH: ':memory:' },
      });
      try {
        await client.connect(transport);
        assert.equal(client.getServerVersion()?.version, '2.0.0');
        const list = await client.listTools();
        const expected = recipesOnly ? RECIPES : [...RECIPES, ...catalog];
        assert.deepEqual(list.tools.map(t => t.name), expected.map(t => t.mcpName));
      } finally {
        await client.close();
      }
    }
  });

  it('unmounts all 30 retired routes from HTTP, dedicated MCP and OpenAPI', async () => {
    const retired = [
      'packaging-fee-cliff', 'us-job-posting-compliance', 'promo-price-compliance', 'app-sdk-privacy-diff',
      'max-fob-reverse-calc', 'ad-landing-drift', 'unit-price-normalize', 'serp-intent-overlap',
      'cross-platform-topic-echo', 'wholesale-1688-moq-margin-room', 'return-vs-rewrite-triage',
      'local-review-inflection', 'tutorial-faq-gap-falsifier', 'brand-channel-price-gap', 'oss-major-upgrade-risk',
      'place-dedupe-increment', 'customs-bol-budget-probe', 'collectible-bid-grading-suite',
      'overseas-pain-to-sourcing-brief', 'vehicle-recall-complaint-roi', 'food-allergen-recall-qa',
      'music-catalog-split-audit', 'parcel-billing-adjustments', 'purchase-event-reconciliation',
      'chargeback-evidence-gaps', 'negative-keyword-replay', 'game-localization-preflight',
      'site-migration-redirects', 'dst-schedule-preview', 'tls-renewal-coverage',
    ];
    assert.equal(new Set(retired).size, 30);
    for (const slug of retired) {
      const post = { method: 'POST', headers: { 'x-real-ip': '192.0.2.91' }, body: '{}' };
      assert.equal((await app.request('/v1/' + slug, post)).status, 404, slug);
      assert.equal((await app.request('/mcp/' + slug, post)).status, 404, slug);
      assert.equal((await app.request('/openapi/' + slug + '.json')).status, 404, slug);
    }
  });

  it('limits a mixed Actor to mounted operations and its own payment contract', async () => {
    const previous = process.env.UNITCOSTLAB_ENABLED_TOOLS;
    const recipe = RECIPES.find(r => r.id === 'R05')!;
    const data = catalog.find(t => t.index === 38)!;
    const names = [recipe.mcpName, data.mcpName];
    process.env.UNITCOSTLAB_ENABLED_TOOLS = names.join(',');
    try {
      const scoped = createHttpApp(runtime, { apifyChargeFn: async () => assert.fail('Discovery cannot bill PPE') });
      const index = await (await scoped.request('/mcp-index.json')).json() as { studio_tools: string[] };
      assert.deepEqual(index.studio_tools, names);
      const card = await (await scoped.request('/.well-known/mcp/server-card.json')).json() as { tools: { name: string }[] };
      assert.deepEqual(card.tools.map(t => t.name), [recipe.mcpName]);
      const offPlatform = /bearerCreditKey|\bx402\b|PAYMENT-(SIGNATURE|REQUIRED)|ama_live_|analyze_amazon_asin_profit_compliance/i;
      const specs = new Map([
        ['/openapi.json', [recipe.routePath, data.routePath, '/health']],
        ['/openapi/live-data.json', [recipe.routePath, data.routePath]],
        ['/openapi/recipes.json', [recipe.routePath]],
        ['/openapi/recipes/' + recipe.slug + '.json', [recipe.routePath]],
        ['/openapi/' + data.slug + '.json', [data.routePath]],
      ]);
      for (const url of [...specs.keys(), '/monid-connector.json', '/', '/llms.txt']) {
        const res = await scoped.request(url);
        assert.equal(res.status, 200, url);
        const text = await res.text();
        assert.doesNotMatch(text, offPlatform, url);
        if (specs.has(url)) {
          const doc = JSON.parse(text);
          assert.deepEqual(doc.security, [{ apifyToken: [] }]);
          assert.deepEqual(Object.keys(doc.paths), specs.get(url));
        }
      }
      assert.equal((await scoped.request('/v1/account/balance')).status, 404);
      assert.equal((await scoped.request(RECIPES[0]!.routePath, { method: 'POST', body: '{}' })).status, 404);
      assert.equal((await scoped.request('/mcp/recipes/' + RECIPES[0]!.slug, { method: 'POST' })).status, 404);
    } finally {
      if (previous === undefined) delete process.env.UNITCOSTLAB_ENABLED_TOOLS;
      else process.env.UNITCOSTLAB_ENABLED_TOOLS = previous;
    }
  });

  it('serves all 16 dedicated official single-tool OpenAPI 3.1 specs at /openapi/:slug.json', async () => {
    assert.deepEqual(catalog.map(t => t.index), [1, 3, 4, 5, 10, 11, 12, 13, 14, 17, 18, 23, 25, 26, 32, 38]);
    for (const tool of catalog) {
      const res = await app.request(`/openapi/${tool.slug}.json`);
      assert.equal(res.status, 200, `expected 200 for ${tool.slug}`);
      const doc = (await res.json()) as {
        openapi: string;
        info: { title: string; 'x-unitcostlab': { slug: string; mcp_url: string } };
        paths: Record<string, unknown>;
      };
      assert.equal(doc.openapi, '3.1.0');
      assert.ok(doc.info.title.includes(tool.title));
      assert.equal(doc.info['x-unitcostlab'].slug, tool.slug);
      assert.equal(doc.info['x-unitcostlab'].mcp_url, `https://api.unitcostlab.com/mcp/${tool.slug}`);
      assert.deepEqual(Object.keys(doc.paths), [tool.routePath]);
    }
    const missing = await app.request('/openapi/does-not-exist.json');
    assert.equal(missing.status, 404);
  });

  it('serves isolated single-tool MCP endpoints at /mcp/:slug with public tools/list discovery', async () => {
    for (const expectedTool of catalog) {
      const { slug } = expectedTool;
      const res = await app.request(`/mcp/${slug}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json, text/event-stream',
        },
        body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list', params: {} }),
      });
      assert.equal(res.status, 200, `expected 200 tools/list for ${slug}`);
      const payload = (await res.json()) as { result: { tools: Array<{ name: string }> } };
      assert.equal(payload.result.tools.length, 1);
      assert.equal(payload.result.tools[0]!.name, expectedTool.mcpName);
    }

    const missing = await app.request('/mcp/does-not-exist', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list', params: {} }),
    });
    assert.equal(missing.status, 404);
  });

  it('returns RFC 9728 WWW-Authenticate header on unauthenticated MCP tools/call', async () => {
    const res = await app.request('/mcp/local-hours-holiday-check', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 2,
        method: 'tools/call',
        params: { name: 'check_local_hours_holiday', arguments: {} },
      }),
    });
    assert.equal(res.status, 401);
    const wwwAuth = res.headers.get('www-authenticate') ?? '';
    assert.ok(wwwAuth.includes('resource_metadata="https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/local-hours-holiday-check"'));
  });

  it('authorizes RapidAPI / Zyla / MCPize proxy secrets cleanly without Stripe debit', async () => {
    const tool = catalog.find((t) => t.slug === 'local-hours-holiday-check')!;
    const badRes = await app.request(tool.routePath, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-RapidAPI-Proxy-Secret': 'wrong-secret' },
      body: JSON.stringify(tool.inputExample),
    });
    assert.equal(badRes.status, 401);

    const rapidRes = await app.request(tool.routePath, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-RapidAPI-Proxy-Secret': 'rapid-secret-123' },
      body: JSON.stringify(tool.inputExample),
    });
    assert.equal(rapidRes.status, 200);
    assert.equal(rapidRes.headers.get('x-billing-channel'), 'rapidapi');

    const zylaRes = await app.request(tool.routePath, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Zyla-Proxy-Secret': 'zyla-secret-456' },
      body: JSON.stringify(tool.inputExample),
    });
    assert.equal(zylaRes.status, 200);
    assert.equal(zylaRes.headers.get('x-billing-channel'), 'zyla');

    const mcpizeRes = await app.request('/mcp/local-hours-holiday-check', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json, text/event-stream',
        'X-MCPize-Proxy-Secret': 'mcpize-secret-789',
      },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 3,
        method: 'tools/call',
        params: { name: tool.mcpName, arguments: tool.inputExample },
      }),
    });
    assert.equal(mcpizeRes.status, 200);
    const mcpJson = (await mcpizeRes.json()) as { result: { isError?: boolean } };
    assert.notEqual(mcpJson.result.isError, true);
  });

  it('completes full OAuth 2.1 DCR + PKCE S256 flow bound to a verified ama_live_ key', async () => {
    const provisioned = runtime.creditLedger.createAccount({ label: 'oauth-test', initialCredits: 50 });

    const prMeta = await app.request('/.well-known/oauth-protected-resource/mcp/local-hours-holiday-check');
    assert.equal(prMeta.status, 200);
    const prJson = (await prMeta.json()) as { resource: string; authorization_servers: string[] };
    assert.equal(prJson.resource, 'https://api.unitcostlab.com/mcp/local-hours-holiday-check');
    assert.deepEqual(prJson.authorization_servers, ['https://api.unitcostlab.com']);

    const asMeta = await app.request('/.well-known/oauth-authorization-server');
    assert.equal(asMeta.status, 200);

    const regRes = await app.request('/oauth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        client_name: 'Claude Connector Test',
        redirect_uris: ['https://claude.ai/api/mcp/auth_callback'],
        token_endpoint_auth_method: 'none',
      }),
    });
    assert.equal(regRes.status, 201);
    const reg = (await regRes.json()) as { client_id: string };
    assert.ok(reg.client_id.startsWith('ucl_cli_'));

    const verifier = crypto.randomBytes(32).toString('base64url');
    const challenge = crypto.createHash('sha256').update(verifier).digest('base64url');

    const formPage = await app.request(
      `/oauth/authorize?response_type=code&client_id=${encodeURIComponent(reg.client_id)}&redirect_uri=${encodeURIComponent('https://claude.ai/api/mcp/auth_callback')}&code_challenge=${encodeURIComponent(challenge)}&code_challenge_method=S256&state=xyz123`,
    );
    assert.equal(formPage.status, 200);
    const html = await formPage.text();
    assert.ok(html.includes('Approve &amp; Connect'));

    const authBody = new URLSearchParams({
      client_id: reg.client_id,
      redirect_uri: 'https://claude.ai/api/mcp/auth_callback',
      state: 'xyz123',
      scope: 'mcp:tools',
      code_challenge: challenge,
      code_challenge_method: 'S256',
      api_key: provisioned.rawKey,
    });
    const postAuth = await app.request('/oauth/authorize', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: authBody.toString(),
    });
    assert.equal(postAuth.status, 302);
    const loc = new URL(postAuth.headers.get('location')!);
    assert.equal(loc.searchParams.get('state'), 'xyz123');
    const code = loc.searchParams.get('code')!;
    assert.ok(code.startsWith('ucl_code_'));

    const tokenRes = await app.request('/oauth/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'authorization_code',
        code,
        client_id: reg.client_id,
        redirect_uri: 'https://claude.ai/api/mcp/auth_callback',
        code_verifier: verifier,
      }).toString(),
    });
    assert.equal(tokenRes.status, 200);
    const tok = (await tokenRes.json()) as { access_token: string; token_type: string };
    assert.equal(tok.token_type, 'Bearer');
    assert.equal(tok.access_token, provisioned.rawKey);

    // Code must be single-use
    const replayRes = await app.request('/oauth/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'authorization_code',
        code,
        client_id: reg.client_id,
        redirect_uri: 'https://claude.ai/api/mcp/auth_callback',
        code_verifier: verifier,
      }).toString(),
    });
    assert.equal(replayRes.status, 400);
  });
});
