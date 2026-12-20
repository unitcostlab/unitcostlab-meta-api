import crypto from 'node:crypto';
import type { Hono } from 'hono';
import { BoundedTtlCache } from '../core/cache.js';
import type { StudioToolCatalogEntry } from '../core/catalog.js';
import type { AppRuntime } from '../core/runtime.js';
import { getRecipeBySlug, RECIPES } from '../recipes/index.js';

interface RegisteredOAuthClient {
  clientId: string;
  clientSecret?: string;
  clientName: string;
  redirectUris: string[];
  tokenEndpointAuthMethod: 'none' | 'client_secret_post';
  createdAt: number;
}

interface PendingAuthCode {
  clientId: string;
  redirectUri: string;
  codeChallenge: string;
  scope: string;
  rawApiKey: string;
  resource?: string;
}

const MAX_OAUTH_CLIENTS = 500;
const OAUTH_CLIENT_TTL_MS = 24 * 60 * 60 * 1000;
const MAX_OAUTH_CODES = 500;
const OAUTH_CODE_TTL_MS = 5 * 60 * 1000;

const TRUSTED_REDIRECT_HOSTS = new Set([
  'claude.ai',
  'www.claude.ai',
  'chatgpt.com',
  'chat.openai.com',
  'platform.openai.com',
  'mcpize.com',
  'www.mcpize.com',
  'glama.ai',
  'lobehub.com',
  'modelscope.cn',
  'www.modelscope.cn',
  'vscode.dev',
  'insiders.vscode.dev',
  'cursor.sh',
  'cursor.com',
]);

function escapeHtml(raw: string): string {
  return raw
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function isValidRedirectUri(raw: string): boolean {
  try {
    const parsed = new URL(raw);
    if (parsed.protocol === 'https:') return Boolean(parsed.hostname);
    if (parsed.protocol === 'http:') {
      return parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1' || parsed.hostname === '[::1]';
    }
    if (parsed.protocol === 'vscode:' || parsed.protocol === 'cursor:') {
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

function isTrustedDynamicRedirectUri(raw: string): boolean {
  if (!isValidRedirectUri(raw)) return false;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol === 'http:' || parsed.protocol === 'vscode:' || parsed.protocol === 'cursor:') {
      return true;
    }
    const host = parsed.hostname.toLowerCase();
    return TRUSTED_REDIRECT_HOSTS.has(host) || host.endsWith('.claude.ai') || host.endsWith('.openai.com') || host.endsWith('.chatgpt.com');
  } catch {
    return false;
  }
}

function sha256Base64Url(input: string): string {
  return crypto.createHash('sha256').update(input, 'utf8').digest('base64url');
}

function timingSafeTextEqual(a: string, b: string): boolean {
  const ha = crypto.createHash('sha256').update(a, 'utf8').digest();
  const hb = crypto.createHash('sha256').update(b, 'utf8').digest();
  return crypto.timingSafeEqual(ha, hb);
}

function renderAuthorizeHtml(params: {
  publicBaseUrl: string;
  clientId: string;
  clientName: string;
  redirectUri: string;
  state: string;
  scope: string;
  codeChallenge: string;
  codeChallengeMethod: string;
  resource: string;
  toolTitle?: string;
  error?: string;
}): string {
  const heading = params.toolTitle
    ? `Authorize UnitCostLab — ${escapeHtml(params.toolTitle)}`
    : 'Authorize UnitCostLab MCP';
  const errorBlock = params.error
    ? `<div class="err" role="alert">${escapeHtml(params.error)}</div>`
    : '';
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${heading}</title>
<style>
  body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; background: #0f172a; color: #e2e8f0; margin: 0; padding: 32px 16px; display: flex; justify-content: center; }
  .card { width: 100%; max-width: 460px; background: #1e293b; border: 1px solid #334155; border-radius: 12px; padding: 28px; box-sizing: border-box; }
  h1 { margin: 0 0 8px; font-size: 20px; color: #f8fafc; }
  p { margin: 0 0 16px; font-size: 14px; line-height: 1.5; color: #94a3b8; }
  label { display: block; font-size: 13px; font-weight: 600; margin-bottom: 6px; color: #cbd5e1; }
  input[type="password"] { width: 100%; padding: 10px 12px; border-radius: 8px; border: 1px solid #475569; background: #0f172a; color: #f8fafc; font-size: 14px; box-sizing: border-box; }
  button { width: 100%; margin-top: 16px; padding: 11px 16px; border: 0; border-radius: 8px; background: #10b981; color: #022c22; font-size: 14px; font-weight: 700; cursor: pointer; }
  button:hover { background: #34d399; }
  .meta { font-size: 12px; color: #94a3b8; margin-top: 14px; }
  .meta a { color: #38bdf8; }
  .err { background: #7f1d1d; border: 1px solid #dc2626; color: #fecaca; padding: 10px 12px; border-radius: 8px; font-size: 13px; margin-bottom: 14px; }
</style>
</head>
<body>
  <main class="card">
    <h1>${heading}</h1>
    <p><strong>${escapeHtml(params.clientName)}</strong> requests access to invoke read-only UnitCostLab MCP tools on your behalf (scope: <code>${escapeHtml(params.scope || 'mcp:tools')}</code>). Credits are charged only on valid HTTP 200 results; errors charge $0.</p>
    ${errorBlock}
    <form method="POST" action="/oauth/authorize">
      <input type="hidden" name="client_id" value="${escapeHtml(params.clientId)}" />
      <input type="hidden" name="redirect_uri" value="${escapeHtml(params.redirectUri)}" />
      <input type="hidden" name="state" value="${escapeHtml(params.state)}" />
      <input type="hidden" name="scope" value="${escapeHtml(params.scope)}" />
      <input type="hidden" name="code_challenge" value="${escapeHtml(params.codeChallenge)}" />
      <input type="hidden" name="code_challenge_method" value="${escapeHtml(params.codeChallengeMethod)}" />
      <input type="hidden" name="resource" value="${escapeHtml(params.resource)}" />
      <label for="api_key">UnitCostLab Prepaid API Key</label>
      <input id="api_key" name="api_key" type="password" placeholder="ama_live_..." autocomplete="off" required />
      <button type="submit">Approve &amp; Connect</button>
    </form>
    <div class="meta">
      Need a key? <a href="${escapeHtml(params.publicBaseUrl)}/pricing" target="_blank" rel="noopener">Get prepaid credits ($10 / $49 / $199)</a> · <a href="https://unitcostlab.com/privacy" target="_blank" rel="noopener">Privacy</a>
    </div>
  </main>
</body>
</html>`;
}

export interface OAuthStores {
  clients: BoundedTtlCache<RegisteredOAuthClient>;
  codes: BoundedTtlCache<PendingAuthCode>;
  clear: () => void;
}

export function createOAuthStores(): OAuthStores {
  const clients = new BoundedTtlCache<RegisteredOAuthClient>({
    maxEntries: MAX_OAUTH_CLIENTS,
    defaultTtlMs: OAUTH_CLIENT_TTL_MS,
  });
  const codes = new BoundedTtlCache<PendingAuthCode>({
    maxEntries: MAX_OAUTH_CODES,
    defaultTtlMs: OAUTH_CODE_TTL_MS,
  });
  return {
    clients,
    codes,
    clear() {
      clients.clear();
      codes.clear();
    },
  };
}

/**
 * Registers RFC 9728 / RFC 8414 / RFC 7591 + OAuth 2.1 PKCE (S256) endpoints for remote MCP clients
 * (Claude Connectors Directory, ChatGPT Apps Directory, VS Code, Cursor).
 * Access tokens bind directly to existing verified `ama_live_...` keys so billing, revocation,
 * and process restarts remain 100% stateless with bounded memory.
 */
export function registerMcpOAuthRoutes(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  app: Hono<any>,
  runtime: AppRuntime,
  bySlug: ReadonlyMap<string, StudioToolCatalogEntry>,
  stores: OAuthStores,
  collections: ReadonlyMap<string, { title: string }> = new Map(),
): void {
  const baseUrl = runtime.config.publicBaseUrl;

  const protectedResourceDoc = (resourceUrl: string) => ({
    resource: resourceUrl,
    authorization_servers: [baseUrl],
    bearer_methods_supported: ['header'],
    scopes_supported: ['mcp:tools'],
    resource_documentation: `${baseUrl}/docs`,
  });

  app.get('/.well-known/oauth-protected-resource', (c) =>
    c.json(protectedResourceDoc(`${baseUrl}/mcp`)),
  );
  app.get('/.well-known/oauth-protected-resource/mcp', (c) =>
    c.json(protectedResourceDoc(`${baseUrl}/mcp`)),
  );
  for (const path of collections.keys()) {
    app.get('/.well-known/oauth-protected-resource' + path, c => c.json(protectedResourceDoc(baseUrl + path)));
  }
  app.get('/.well-known/oauth-protected-resource/mcp/:slug', (c) => {
    const slug = c.req.param('slug');
    if (!bySlug.has(slug)) {
      return c.json({ error: 'TOOL_NOT_FOUND', slug }, 404);
    }
    return c.json(protectedResourceDoc(`${baseUrl}/mcp/${slug}`));
  });

  app.get('/.well-known/oauth-authorization-server', (c) =>
    c.json({
      issuer: baseUrl,
      authorization_endpoint: `${baseUrl}/oauth/authorize`,
      token_endpoint: `${baseUrl}/oauth/token`,
      registration_endpoint: `${baseUrl}/oauth/register`,
      response_types_supported: ['code'],
      grant_types_supported: ['authorization_code'],
      code_challenge_methods_supported: ['S256'],
      token_endpoint_auth_methods_supported: ['none', 'client_secret_post'],
      scopes_supported: ['mcp:tools'],
      service_documentation: `${baseUrl}/docs`,
    }),
  );

  // RFC 7591 Dynamic Client Registration (bounded LRU/TTL)
  app.post('/oauth/register', async (c) => {
    let body: Record<string, unknown>;
    try {
      body = (await c.req.json()) as Record<string, unknown>;
    } catch {
      return c.json({ error: 'invalid_client_metadata', error_description: 'Body must be JSON' }, 400);
    }

    const rawUris = Array.isArray(body.redirect_uris) ? body.redirect_uris : [];
    const redirectUris = rawUris
      .filter((u): u is string => typeof u === 'string' && isValidRedirectUri(u))
      .slice(0, 10);
    if (redirectUris.length === 0) {
      return c.json(
        { error: 'invalid_redirect_uri', error_description: 'At least one valid https/localhost redirect_uri is required' },
        400,
      );
    }

    const clientName =
      typeof body.client_name === 'string' && body.client_name.trim()
        ? body.client_name.trim().slice(0, 120)
        : 'MCP Client';
    const authMethod: 'none' | 'client_secret_post' =
      body.token_endpoint_auth_method === 'client_secret_post' ? 'client_secret_post' : 'none';
    const clientId = `ucl_cli_${crypto.randomBytes(12).toString('hex')}`;
    const clientSecret =
      authMethod === 'client_secret_post' ? `ucl_sec_${crypto.randomBytes(24).toString('hex')}` : undefined;

    const record: RegisteredOAuthClient = {
      clientId,
      clientSecret,
      clientName,
      redirectUris,
      tokenEndpointAuthMethod: authMethod,
      createdAt: Math.floor(Date.now() / 1000),
    };
    stores.clients.set(clientId, record);

    return c.json(
      {
        client_id: record.clientId,
        ...(record.clientSecret ? { client_secret: record.clientSecret } : {}),
        client_id_issued_at: record.createdAt,
        client_name: record.clientName,
        redirect_uris: record.redirectUris,
        grant_types: ['authorization_code'],
        response_types: ['code'],
        token_endpoint_auth_method: record.tokenEndpointAuthMethod,
      },
      201,
    );
  });

  function resolveAuthorizedClient(clientId: string, redirectUri: string): { ok: true; clientName: string } | { ok: false; error: string } {
    if (!clientId || clientId.length > 200) {
      return { ok: false, error: 'Missing or invalid client_id' };
    }
    if (!redirectUri || !isValidRedirectUri(redirectUri)) {
      return { ok: false, error: 'Invalid redirect_uri' };
    }
    const registered = stores.clients.get(clientId);
    if (registered) {
      if (!registered.redirectUris.includes(redirectUri)) {
        return { ok: false, error: 'redirect_uri does not match registered client' };
      }
      return { ok: true, clientName: registered.clientName };
    }
    if (isTrustedDynamicRedirectUri(redirectUri)) {
      return { ok: true, clientName: clientId };
    }
    return { ok: false, error: 'Unknown client_id. Register first via POST /oauth/register.' };
  }

  function resolveToolTitle(resource: string): string | undefined {
    if (!resource) return undefined;
    try {
      const parsed = new URL(resource);
      const pack = collections.get(parsed.pathname);
      if (pack && parsed.origin === new URL(baseUrl).origin) return 'UnitCostLab ' + pack.title;
      if (parsed.pathname === '/mcp/recipes') return `UnitCostLab Flagship Live-Data Recipes (R01–${RECIPES.at(-1)?.id ?? 'R12'})`;
      const recipeMatch = parsed.pathname.match(/^\/mcp\/recipes\/([a-z0-9-]+)$/);
      if (recipeMatch?.[1]) return getRecipeBySlug(recipeMatch[1])?.title;
      const match = parsed.pathname.match(/^\/mcp\/([a-z0-9-]+)$/);
      if (match?.[1]) return bySlug.get(match[1])?.title;
    } catch {
      return undefined;
    }
    return undefined;
  }

  app.get('/oauth/authorize', (c) => {
    const responseType = c.req.query('response_type') || '';
    const clientId = (c.req.query('client_id') || '').trim();
    const redirectUri = (c.req.query('redirect_uri') || '').trim();
    const state = c.req.query('state') || '';
    const scope = (c.req.query('scope') || 'mcp:tools').trim();
    const codeChallenge = (c.req.query('code_challenge') || '').trim();
    const codeChallengeMethod = (c.req.query('code_challenge_method') || 'S256').trim();
    const resource = (c.req.query('resource') || '').trim();

    if (responseType !== 'code') {
      return c.json({ error: 'unsupported_response_type', error_description: 'Only response_type=code is supported' }, 400);
    }
    if (!codeChallenge || codeChallengeMethod !== 'S256') {
      return c.json({ error: 'invalid_request', error_description: 'PKCE S256 code_challenge is required' }, 400);
    }
    const clientCheck = resolveAuthorizedClient(clientId, redirectUri);
    if (!clientCheck.ok) {
      return c.json({ error: 'invalid_client', error_description: clientCheck.error }, 400);
    }

    return c.html(
      renderAuthorizeHtml({
        publicBaseUrl: baseUrl,
        clientId,
        clientName: clientCheck.clientName,
        redirectUri,
        state,
        scope,
        codeChallenge,
        codeChallengeMethod,
        resource,
        toolTitle: resolveToolTitle(resource),
      }),
    );
  });

  app.post('/oauth/authorize', async (c) => {
    const form = await c.req.parseBody();
    const str = (key: string) => (typeof form[key] === 'string' ? form[key].trim() : '');
    const clientId = str('client_id');
    const redirectUri = str('redirect_uri');
    const state = str('state');
    const scope = str('scope') || 'mcp:tools';
    const codeChallenge = str('code_challenge');
    const codeChallengeMethod = str('code_challenge_method') || 'S256';
    const resource = str('resource');
    const apiKey = str('api_key');

    if (!codeChallenge || codeChallengeMethod !== 'S256') {
      return c.json({ error: 'invalid_request', error_description: 'PKCE S256 code_challenge is required' }, 400);
    }
    const clientCheck = resolveAuthorizedClient(clientId, redirectUri);
    if (!clientCheck.ok) {
      return c.json({ error: 'invalid_client', error_description: clientCheck.error }, 400);
    }

    const bal = apiKey.startsWith('ama_live_')
      ? runtime.creditLedger.getBalanceByRawKey(apiKey)
      : { exists: false, creditsRemaining: 0, keyHash: '' };

    if (!bal.exists) {
      return c.html(
        renderAuthorizeHtml({
          publicBaseUrl: baseUrl,
          clientId,
          clientName: clientCheck.clientName,
          redirectUri,
          state,
          scope,
          codeChallenge,
          codeChallengeMethod,
          resource,
          toolTitle: resolveToolTitle(resource),
          error: 'Invalid UnitCostLab API key. Please check your ama_live_... key and try again.',
        }),
        401,
      );
    }

    const code = `ucl_code_${crypto.randomBytes(24).toString('base64url')}`;
    stores.codes.set(code, {
      clientId,
      redirectUri,
      codeChallenge,
      scope,
      rawApiKey: apiKey,
      resource: resource || undefined,
    });

    const redirect = new URL(redirectUri);
    redirect.searchParams.set('code', code);
    if (state) redirect.searchParams.set('state', state);
    return c.redirect(redirect.toString(), 302);
  });

  app.post('/oauth/token', async (c) => {
    let params: Record<string, string> = {};
    const ct = (c.req.header('content-type') || '').toLowerCase();
    try {
      if (ct.includes('application/json')) {
        const json = (await c.req.json()) as Record<string, unknown>;
        for (const [k, v] of Object.entries(json)) {
          if (typeof v === 'string') params[k] = v.trim();
        }
      } else {
        const body = await c.req.parseBody();
        for (const [k, v] of Object.entries(body)) {
          if (typeof v === 'string') params[k] = v.trim();
        }
      }
    } catch {
      return c.json({ error: 'invalid_request', error_description: 'Malformed token request body' }, 400);
    }

    if (params.grant_type !== 'authorization_code') {
      return c.json({ error: 'unsupported_grant_type' }, 400);
    }

    const code = params.code || '';
    const clientId = params.client_id || '';
    const redirectUri = params.redirect_uri || '';
    const codeVerifier = params.code_verifier || '';

    const pending = code ? stores.codes.get(code) : undefined;
    if (!pending) {
      return c.json({ error: 'invalid_grant', error_description: 'Authorization code is invalid or expired' }, 400);
    }
    // Single-use authorization code: delete immediately regardless of verification outcome
    stores.codes.delete(code);

    if (pending.clientId !== clientId || pending.redirectUri !== redirectUri) {
      return c.json({ error: 'invalid_grant', error_description: 'client_id or redirect_uri mismatch' }, 400);
    }

    const registered = stores.clients.get(clientId);
    if (registered?.tokenEndpointAuthMethod === 'client_secret_post') {
      const providedSecret = params.client_secret || '';
      if (!registered.clientSecret || !timingSafeTextEqual(providedSecret, registered.clientSecret)) {
        return c.json({ error: 'invalid_client', error_description: 'Invalid client_secret' }, 401);
      }
    }

    if (!codeVerifier || !timingSafeTextEqual(sha256Base64Url(codeVerifier), pending.codeChallenge)) {
      return c.json({ error: 'invalid_grant', error_description: 'PKCE code_verifier mismatch' }, 400);
    }

    return c.json({
      access_token: pending.rawApiKey,
      token_type: 'Bearer',
      scope: pending.scope || 'mcp:tools',
    });
  });
}
