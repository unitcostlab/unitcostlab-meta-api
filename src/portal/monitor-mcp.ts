import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js';
import { CallToolRequestSchema, ListToolsRequestSchema, type CallToolResult, type Tool } from '@modelcontextprotocol/sdk/types.js';
import type { Context, Env, Hono } from 'hono';
import { z } from 'zod';
import { zodToJsonSchema } from 'zod-to-json-schema';
import type { AppRuntime } from '../core/runtime.js';
import { readBoundedText } from '../core/safe-http.js';
import { jobSchema, limits, recipeJobSchema } from '../monitors/contracts.js';
import { recipeDetails } from '../monitors/recipe.js';
import { monitors } from '../monitors/registry.js';
import type { MonitorDefinition } from '../monitors/types.js';
import { PORTAL_VERSION } from './discovery.js';

export function monitorAnalysisName(slug: string): string {
  return 'analyze_' + slug.replaceAll('-', '_');
}

const rpcLimit = limits.max_body_bytes + 4096;
const job = z.strictObject({ job_id: z.string().uuid().describe('Job UUID returned by create_monitor_job or list_monitor_jobs for this key.') });
const charge = z.number().int().min(0).max(limits.max_credits_per_job)
  .describe('Exact approved credits. Use 0 for a recipe report or a free repeat claim.');
const claim = job.extend({ version: z.number().int().min(1).max(99).describe('Positive report version from get_monitor_job.'), confirm_credits: charge });
const append = job.extend({
  samples: z.array(z.object({ observed_at: z.string().datetime({ offset: true }) }).passthrough())
    .min(1).max(limits.max_samples).describe('New complete samples matching the original job input and scope.'),
});
const analysis = z.strictObject({
  input: z.object({}).passthrough(),
  confirm_credits: charge,
  idempotency_key: z.string().regex(/^[!-~]{1,128}$/).describe('Unique per analysis. Reuse only when retrying the same input.'),
});

function tool(name: string, title: string, description: string, schema: z.ZodTypeAny, kind: 'read' | 'write' | 'paid'): Tool {
  const inputSchema = zodToJsonSchema(schema, {
    $refStrategy: 'none', target: 'jsonSchema7', applyRegexFlags: true, pipeStrategy: 'input',
  }) as Tool['inputSchema'];
  return {
    name, title, description, inputSchema,
    annotations: { title, readOnlyHint: kind === 'read', destructiveHint: kind === 'paid', openWorldHint: false },
  };
}

// One wire contract for MCP and OpenAPI. Each variant binds the slug, target
// schema and price together so a job cannot silently switch billing modes.
export function monitorJobContract(products: MonitorDefinition[]): Tool['inputSchema'] {
  const slugs = products.map(p => p.slug) as [string, ...string[]];
  const json = (schema: z.ZodTypeAny) => {
    const { $schema, ...rest } = zodToJsonSchema(schema, {
      $refStrategy: 'none', target: 'jsonSchema7', applyRegexFlags: true, pipeStrategy: 'input',
    });
    return rest;
  };
  const base = json(recipeJobSchema.partial({ source: true, confirm_credits: true }).extend({
    product: z.enum(slugs).describe('Monitor slug. Select its recipe or upload schema.'),
    input: z.object({}).passthrough().describe('Recipe target with source=recipe, or authorized snapshots when source is omitted.'),
  }));
  return { ...base, type: 'object', oneOf: products.flatMap(p => {
    const recipe = recipeDetails(p.slug);
    const product = z.literal(p.slug).describe('Monitor slug for ' + p.title);
    const upload = json(jobSchema.extend({ product, input: p.schema.describe('Authorized uploads for ' + p.title) }));
    if (!recipe) return [upload];
    const plan = json(recipeJobSchema.extend({
      product, confirm_credits: z.literal(recipe.credits_per_run).describe('Credits approved per successful check.'),
    })) as { properties: Record<string, unknown> };
    plan.properties.input = { description: recipe.minimum_input, ...recipe.schema };
    return [plan, upload];
  }) } as Tool['inputSchema'];
}

function describeTools(products: MonitorDefinition[]): Tool[] {
  const recipe = products.length === 1 ? recipeDetails(products[0]!.slug) : undefined;
  const terms = recipe ? recipe.minimum_input + ' $' + recipe.price_usd.toFixed(2) + '/check. ' + recipe.boundary
    : 'Supply a brand, domain, stock ticker or patent query. See /v1/monitors for prices and filters.';
  return [
    ...products.map(p => tool(monitorAnalysisName(p.slug), p.title,
      `Use when comparing authorized, de-identified snapshots for ${p.title}. ${p.description} $${(p.credits / 100).toFixed(2)}/call ($0 on errors). Uploads only. For scheduled collection use create_monitor_job.`,
      analysis.extend({ input: p.schema.describe('Authorized snapshots for ' + p.title),
        confirm_credits: z.literal(p.credits).describe('Approved credits for this one-time analysis.') }), 'paid')),
    {
      name: 'create_monitor_job', title: 'Create a monitoring job',
      description: `Use when tracking changes over time. ${terms} With source=recipe, confirm_credits approves each successful run, including unchanged results. Confirm max_credits before scheduling. Returns a job ID for baseline and change reports. Creation and errors cost $0. Omit source and confirm_credits for uploads billed on first claim. List jobs before retrying.`,
      inputSchema: monitorJobContract(products),
      annotations: { title: 'Create a monitoring job', readOnlyHint: false, destructiveHint: true, openWorldHint: true, idempotentHint: false },
    },
    tool('list_monitor_jobs', 'List monitoring jobs', 'List your unexpired jobs in this monitor scope. Free.', z.strictObject({}), 'read'),
    tool('get_monitor_job', 'Check job status and report prices', 'Get job status and available report versions including claim_credits. Free.', job, 'read'),
    tool('append_monitor_samples', 'Add observations to a job', 'Submit authorized, de-identified samples to an active upload job only. Free.', append, 'write'),
    tool('pause_monitor_job', 'Pause a monitoring job', 'Pause analysis. Expiration is unchanged. Free.', job, 'write'),
    tool('resume_monitor_job', 'Resume a monitoring job', 'Resume a paused job within its original budget. Free.', job, 'write'),
    tool('claim_monitor_report', 'Claim a report version',
      'Get one report with change fields and numeric deltas. Check get_monitor_job first. Confirm the quoted claim_credits. Recipe reports and repeated claims cost 0.',
      claim, 'paid'),
  ];
}

type Data = Record<string, unknown>;
function result(data: Data, isError = false): CallToolResult {
  return { content: [{ type: 'text', text: JSON.stringify(data) }], structuredContent: data, isError };
}

function fail(error: string, extra?: Data) {
  return result({ error, charged: false, ...extra }, true);
}

// Only fixed internal routes are dispatched. Never forward client URLs, cookies, proxy
// credentials, readiness headers or MCP context to the REST gateway.
function monitorClient<E extends Env>(app: Hono<E>, c: Context<E>) {
  return async (path: string, body?: unknown, retry?: string): Promise<CallToolResult> => {
    const headers = new Headers({ authorization: c.req.header('authorization')!, 'content-type': 'application/json' });
    if (retry) headers.set('idempotency-key', retry);
    const res = await app.request('/v1/monitors' + path, {
      method: body === undefined ? 'GET' : 'POST', headers, body: JSON.stringify(body),
    });
    const data = await res.json() as Data;
    if (res.ok) return result(data);
    return result({ ...data, charged: false, http_status: res.status }, true);
  };
}

async function call<E extends Env>(
  app: Hono<E>, c: Context<E>, products: MonitorDefinition[], name: string, args: Data,
): Promise<CallToolResult> {
  const api = monitorClient(app, c);
  const product = products.find(p => monitorAnalysisName(p.slug) === name);
  if (product) {
    const spec = analysis.safeParse(args);
    if (!spec.success) return fail('INVALID_ANALYSIS_ARGUMENTS');
    if (spec.data.confirm_credits !== product.credits) {
      return fail('PRICE_CONFIRMATION_REQUIRED', { credits_required: product.credits });
    }
    const header = c.req.header('idempotency-key');
    if (header !== undefined && header !== spec.data.idempotency_key) return fail('IDEMPOTENCY_KEY_MISMATCH');
    return api('/preview', { product: product.slug, input: spec.data.input }, spec.data.idempotency_key);
  }

  const allowed = (slug: unknown) => products.some(p => p.slug === slug);
  if (name === 'create_monitor_job') {
    if (!allowed(args.product)) return fail('UNKNOWN_MONITOR');
    return api('/jobs', args);
  }
  if (name === 'list_monitor_jobs') {
    if (Object.keys(args).length) return fail('INVALID_JOB_ARGUMENTS');
    const res = await api('/jobs');
    if (res.isError) return res;
    const jobs = res.structuredContent!.jobs as Data[];
    return result({ jobs: jobs.filter(j => allowed(j.product)) });
  }

  const action = name === 'claim_monitor_report' ? claim : name === 'append_monitor_samples' ? append : job;
  const parsed = action.safeParse(args);
  if (!parsed.success) return fail('INVALID_JOB_ARGUMENTS');
  const path = '/jobs/' + parsed.data.job_id;
  // Product is immutable. Verify key ownership and product scope before any mutation.
  const status = await api(path);
  if (status.isError) return status;
  const current = status.structuredContent!;
  if (!allowed(current.product)) return fail('JOB_NOT_FOUND', { http_status: 404 });
  switch (name) {
    case 'get_monitor_job': return status;
    case 'append_monitor_samples': return api(path + '/samples', { samples: args.samples });
    case 'pause_monitor_job': return api(path + '/pause', {});
    case 'resume_monitor_job': return api(path + '/resume', {});
    case 'claim_monitor_report': {
      const report = (current.reports as Data[]).find(r => r.version === args.version);
      if (!report) return fail('REPORT_NOT_FOUND', { http_status: 404 });
      if (report.claim_credits !== args.confirm_credits) {
        return fail('PRICE_CONFIRMATION_REQUIRED', { credits_required: report.claim_credits });
      }
      return api(path + '/reports/' + args.version + '/claim', {});
    }
    default: return fail('UNKNOWN_TOOL');
  }
}

function isRecord(value: unknown): value is Data {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

// Bound nesting before SDK parsing or JSON serialization. Reject embedded API keys,
// including escaped text, so neither an RPC id nor a returned report can echo a key.
function safeFields(value: unknown, depth = 0): boolean {
  if (depth > 32) return false;
  if (typeof value === 'string') return !value.includes('ama_live_');
  if (value && typeof value === 'object') {
    return Object.entries(value).every(([k, v]) =>
      k !== '__proto__' && !k.includes('ama_live_') && safeFields(v, depth + 1));
  }
  return true;
}

export function registerMonitorMcp<E extends Env>(app: Hono<E>, runtime: AppRuntime): void {
  const origin = new URL(runtime.config.publicBaseUrl).origin;
  // A single immutable catalog plus one per product. No caller inputs stored.
  const scopes = new Map(['', ...monitors.map(p => p.slug)].map(slug => {
    const products = slug ? monitors.filter(p => p.slug === slug) : monitors;
    return [slug, { products, tools: describeTools(products) }];
  }));
  async function handle(c: Context<E>) {
    const requestOrigin = c.req.header('origin');
    if (requestOrigin !== undefined && requestOrigin !== origin) {
      return c.json({ error: 'FORBIDDEN_ORIGIN', charged: false }, 403);
    }
    const scope = scopes.get(c.req.param('slug') ?? '');
    if (!scope) return c.json({ error: 'MONITOR_NOT_FOUND', charged: false }, 404);
    if (c.req.method !== 'POST') {
      c.header('Allow', 'POST');
      return c.json({ error: 'METHOD_NOT_ALLOWED', charged: false }, 405);
    }

    // Public discovery and invalid envelopes never reach the REST rate limiter.
    // Use a separate bounded IP bucket here. REST still charges its own account bucket.
    const ip = c.req.header('x-real-ip')?.trim() || c.req.header('x-forwarded-for')?.split(',').at(-1)?.trim() || 'local';
    const limit = runtime.rateLimiter.check('monitor-mcp:' + ip.slice(0, 64));
    if (!limit.allowed) {
      c.header('Retry-After', String(limit.retryAfterSec));
      return c.json({ error: 'RATE_LIMIT_EXCEEDED', charged: false }, 429);
    }
    if (Number(c.req.header('content-length')) > rpcLimit) {
      return c.json({ error: 'PAYLOAD_TOO_LARGE', charged: false }, 413);
    }
    const { text, truncated } = await readBoundedText(c.req.raw, rpcLimit);
    if (truncated) return c.json({ error: 'PAYLOAD_TOO_LARGE', charged: false }, 413);
    let message: unknown;
    try { message = JSON.parse(text); } catch {
      return c.json({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Invalid JSON' } }, 400);
    }
    // One HTTP request, one operation. Never execute an implicit tool notification or batch.
    if (!isRecord(message) || !safeFields(message) || typeof message.method !== 'string' ||
      (message.method === 'tools/call' && (message.id == null || !isRecord(message.params) || 'task' in message.params))) {
      return c.json({ jsonrpc: '2.0', id: null, error: { code: -32600, message: 'Invalid request' } }, 400);
    }
    if (message.method === 'tools/call' && !/^Bearer ama_live_\S+$/i.test(c.req.header('authorization') ?? '')) {
      c.header('WWW-Authenticate', 'Bearer');
      return c.json({ error: 'AUTH_REQUIRED', charged: false }, 401);
    }

    const server = new Server({
      name: 'unitcostlab-' + (c.req.param('slug') || 'monitors'), version: PORTAL_VERSION,
    }, { capabilities: { tools: {} }, instructions: [
      'Use for a one-time snapshot analysis or a scheduled monitor. Ask for missing targets, filters, frequency and cost approval. Never invent identifiers.',
      'Recipe jobs fetch automatically from configured sources and charge each successful check up to max_credits, even without changes. Recipe claims are free.',
      'Uploads use authorized de-identified samples only. Each preview and first upload report claim is paid separately. Prepaid only. 400/401/402/409/413/429/503 cost $0.00.',
      ...scope.products.map(p => {
        const r = recipeDetails(p.slug);
        return p.slug + ' · upload $' + (p.credits / 100).toFixed(2) +
          (r ? ' · ' + r.id + ' $' + r.price_usd.toFixed(2) + '/check. ' + r.minimum_input + ' ' + r.boundary : '');
      }),
    ].join('\n') });
    server.setRequestHandler(ListToolsRequestSchema, () => ({ tools: scope.tools }));
    server.setRequestHandler(CallToolRequestSchema, async ({ params }) => {
      if (!scope.tools.some(t => t.name === params.name)) return fail('UNKNOWN_TOOL');
      try {
        return await call(app, c, scope.products, params.name, params.arguments ?? {});
      } catch {
        // A transport failure after delivery cannot prove whether credits were spent.
        return result({ error: 'DELIVERY_UNCONFIRMED', charged: null }, true);
      }
    });

    const transport = new WebStandardStreamableHTTPServerTransport({
      sessionIdGenerator: undefined, enableJsonResponse: true, maxRequestBodySize: rpcLimit,
    });
    try {
      await server.connect(transport);
      return await transport.handleRequest(c.req.raw, { parsedBody: message });
    } finally {
      await server.close();
    }
  }
  app.all('/mcp/monitors', handle);
  app.all('/mcp/monitors/:slug', handle);
}
