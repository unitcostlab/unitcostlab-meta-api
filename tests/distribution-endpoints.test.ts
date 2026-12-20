import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { after, describe, it } from 'node:test';
import { getStudioToolCatalog } from '../src/core/catalog.js';
import { createAppRuntime } from '../src/core/runtime.js';
import { createHttpApp } from '../src/shells/http-server.js';

process.env.LOG_SILENT = '1';

describe('38-tool distribution endpoints, marketplace proxy auth & OAuth 2.1', () => {
  const runtime = createAppRuntime({
    configOverrides: {
      publicBaseUrl: 'https://api.unitcostlab.com',
      htsDbPath: ':memory:',
      ledgerDbPath: ':memory:',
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

  it('serves all 38 dedicated single-tool OpenAPI 3.1 specs at /openapi/:slug.json', async () => {
    assert.equal(catalog.length, 38);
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
    const sampleSlugs = [catalog[0]!.slug, catalog[15]!.slug, catalog[37]!.slug];
    for (const slug of sampleSlugs) {
      const expectedTool = catalog.find((t) => t.slug === slug)!;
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
    const res = await app.request('/mcp/max-fob-reverse-calc', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 2,
        method: 'tools/call',
        params: { name: 'calculate_max_fob_reverse', arguments: {} },
      }),
    });
    assert.equal(res.status, 401);
    const wwwAuth = res.headers.get('www-authenticate') ?? '';
    assert.ok(wwwAuth.includes('resource_metadata="https://api.unitcostlab.com/.well-known/oauth-protected-resource/mcp/max-fob-reverse-calc"'));
  });

  it('authorizes RapidAPI / Zyla / MCPize proxy secrets cleanly without Stripe debit', async () => {
    const tool = catalog.find((t) => t.slug === 'max-fob-reverse-calc')!;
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

    const mcpizeRes = await app.request('/mcp/max-fob-reverse-calc', {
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

    const prMeta = await app.request('/.well-known/oauth-protected-resource/mcp/max-fob-reverse-calc');
    assert.equal(prMeta.status, 200);
    const prJson = (await prMeta.json()) as { resource: string; authorization_servers: string[] };
    assert.equal(prJson.resource, 'https://api.unitcostlab.com/mcp/max-fob-reverse-calc');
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

  it('exposes x402scan OpenAPI discovery metadata and returns 402 for unauthenticated empty probes', async () => {
    const specRes = await app.request('/openapi.json');
    assert.equal(specRes.status, 200);
    const spec = (await specRes.json()) as {
      info: { contact?: { email?: string }; 'x-guidance'?: string };
      paths: Record<string, { post?: { 'x-payment-info'?: { price?: { amount?: string } } }; get?: { security?: unknown[] } }>;
    };
    assert.equal(spec.info.contact?.email, 'support@unitcostlab.com');
    assert.ok(spec.info['x-guidance'] && spec.info['x-guidance'].length > 20);
    assert.deepEqual(spec.paths['/v1/account/balance']?.get?.security, []);
    for (const tool of catalog) {
      const pi = spec.paths[tool.routePath]?.post?.['x-payment-info'];
      assert.equal(pi?.price?.amount, tool.priceUsd.toFixed(6), tool.slug);
    }

    const x402Runtime = createAppRuntime({
      configOverrides: {
        publicBaseUrl: 'https://api.unitcostlab.com',
        htsDbPath: ':memory:',
        ledgerDbPath: ':memory:',
        x402: {
          enabled: true,
          payTo: '0x1111111111111111111111111111111111111111',
          network: 'eip155:8453',
          facilitatorUrl: 'https://facilitator.payai.network',
          facilitatorApiKey: '',
          cdpApiKeyName: '',
          cdpApiKeyPrivateKey: '',
        },
      },
    });
    try {
      const mockFacilitator = {
        verify: async () => ({ isValid: false }),
        settle: async () => ({ success: false }),
        getSupported: async () => ({
          kinds: [{ x402Version: 2, scheme: 'exact', network: 'eip155:8453' }],
          extensions: ['bazaar'],
          signers: {},
        }),
      };
      const x402App = createHttpApp(x402Runtime, {
        x402FacilitatorClient: mockFacilitator as never,
        x402SyncOnStart: true,
      });

      const emptyProbe = await x402App.request('/v1/cn-us-landed-cost', { method: 'POST' });
      assert.equal(emptyProbe.status, 402);
      assert.ok(emptyProbe.headers.get('payment-required'));

      const emptyObjReq = await x402App.request('/v1/packaging-fee-cliff', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: '{}',
      });
      assert.equal(emptyObjReq.status, 400);
    } finally {
      x402Runtime.close();
    }
  });
});
