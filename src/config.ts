import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const PROJECT_ROOT = path.resolve(__dirname, '..');

function envBool(key: string, defaultValue: boolean): boolean {
  const raw = process.env[key];
  if (raw === undefined || raw === '') return defaultValue;
  return raw === '1' || raw.toLowerCase() === 'true';
}

function envNum(key: string, defaultValue: number): number {
  const raw = process.env[key];
  if (raw === undefined || raw === '') return defaultValue;
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? parsed : defaultValue;
}

export interface AppConfig {
  port: number;
  host: string;
  nodeEnv: string;
  publicBaseUrl: string;
  htsDbPath: string;
  ledgerDbPath: string;
  rulesDir: string;
  endpointPriceUsd: number;
  maxRequestUpstreamCostUsd: number;
  llm: {
    apiBaseUrl: string;
    apiKey: string;
    model: string;
    inputCostPer1M: number;
    outputCostPer1M: number;
    timeoutMs: number;
  };
  x402: {
    enabled: boolean;
    payTo: string;
    network: `${string}:${string}`;
    facilitatorUrl: string;
    facilitatorApiKey: string;
    cdpApiKeyName: string;
    cdpApiKeyPrivateKey: string;
  };
  auth: {
    required: boolean;
    stripeWebhookSecret: string;
    adminApiToken: string;
    rapidApiProxySecret?: string;
    zylaProxySecret?: string;
    mcpizeProxySecret?: string;
  };
  stripeLinks: {
    starter_85: string;
    growth_460: string;
    scale_2100: string;
  };
  stripePaymentLinkIds: {
    starter_85: string;
    growth_460: string;
    scale_2100: string;
  };
  rateLimit: {
    windowMs: number;
    maxHits: number;
    maxBuckets: number;
  };
  cpscRecallsTimeoutMs: number;
  precisionRecallTimeoutMs: number;
  supplierAudit: {
    priceUsd: number;
    maxUpstreamCostUsd: number;
    tradeApiUrl: string;
    tradeApiKey: string;
    tradeApiTimeoutMs: number;
    monidGatewayPath?: string;
    monidApiKey?: string;
  };
  certVerify: {
    priceUsd: number;
    fdaTimeoutMs: number;
  };
}

export function loadConfig(overrides: Partial<AppConfig> = {}): AppConfig {
  const resolveRel = (raw: string | undefined, fallbackRel: string) => {
    const val = raw && raw.trim() ? raw.trim() : fallbackRel;
    if (val === ':memory:') return val;
    return path.isAbsolute(val) ? val : path.resolve(PROJECT_ROOT, val);
  };

  const rawNetwork = (process.env.X402_NETWORK || 'eip155:8453').trim();
  const network = (rawNetwork.includes(':') ? rawNetwork : 'eip155:8453') as `${string}:${string}`;

  const defaultFacilitatorUrl =
    network === 'eip155:84532'
      ? 'https://x402.org/facilitator'
      : 'https://facilitator.payai.network';

  const base: AppConfig = {
    port: Math.max(1, Math.min(65535, Math.floor(envNum('PORT', 8787)))),
    host: (process.env.HOST || '0.0.0.0').trim(),
    nodeEnv: (process.env.NODE_ENV || 'development').trim(),
    publicBaseUrl: (process.env.PUBLIC_BASE_URL || 'http://localhost:8787').trim().replace(/\/+$/, ''),
    htsDbPath: resolveRel(process.env.HTS_DB_PATH, 'data/htsus.sqlite'),
    ledgerDbPath: resolveRel(process.env.LEDGER_DB_PATH, 'data/ledger.sqlite'),
    rulesDir: path.resolve(PROJECT_ROOT, 'rules'),
    endpointPriceUsd: envNum('ENDPOINT_PRICE_USD', 0.12),
    maxRequestUpstreamCostUsd: envNum('MAX_REQUEST_UPSTREAM_COST_USD', 0.015),
    llm: {
      apiBaseUrl: (process.env.LLM_API_BASE_URL || 'https://api.openai.com/v1').trim().replace(/\/+$/, ''),
      apiKey: (process.env.LLM_API_KEY || '').trim(),
      model: (process.env.LLM_MODEL || 'gpt-4o-mini').trim(),
      inputCostPer1M: envNum('LLM_INPUT_COST_PER_1M', 0.15),
      outputCostPer1M: envNum('LLM_OUTPUT_COST_PER_1M', 0.6),
      timeoutMs: envNum('LLM_TIMEOUT_MS', 2800),
    },
    x402: {
      enabled: envBool('X402_ENABLED', false),
      payTo: (process.env.X402_PAY_TO || '0x0000000000000000000000000000000000000000').trim(),
      network,
      facilitatorUrl: (process.env.X402_FACILITATOR_URL || defaultFacilitatorUrl).trim(),
      facilitatorApiKey: (process.env.X402_FACILITATOR_API_KEY || '').trim(),
      cdpApiKeyName: (process.env.CDP_API_KEY_NAME || '').trim(),
      cdpApiKeyPrivateKey: (process.env.CDP_API_KEY_PRIVATE_KEY || '').trim(),
    },
    auth: {
      required: envBool('AUTH_REQUIRED', false),
      stripeWebhookSecret: (process.env.STRIPE_WEBHOOK_SECRET || '').trim(),
      adminApiToken: (process.env.ADMIN_API_TOKEN || '').trim(),
      rapidApiProxySecret: (process.env.RAPIDAPI_PROXY_SECRET || '').trim(),
      zylaProxySecret: (process.env.ZYLA_PROXY_SECRET || '').trim(),
      mcpizeProxySecret: (process.env.MCPIZE_PROXY_SECRET || '').trim(),
    },
    stripeLinks: {
      starter_85: (process.env.STRIPE_LINK_STARTER || '').trim(),
      growth_460: (process.env.STRIPE_LINK_GROWTH || '').trim(),
      scale_2100: (process.env.STRIPE_LINK_SCALE || '').trim(),
    },
    stripePaymentLinkIds: {
      starter_85: (process.env.STRIPE_PLINK_STARTER || '').trim(),
      growth_460: (process.env.STRIPE_PLINK_GROWTH || '').trim(),
      scale_2100: (process.env.STRIPE_PLINK_SCALE || '').trim(),
    },
    rateLimit: {
      windowMs: envNum('RATE_LIMIT_WINDOW_MS', 60_000),
      maxHits: envNum('RATE_LIMIT_MAX_HITS', 60),
      maxBuckets: Math.min(2000, Math.max(100, Math.floor(envNum('RATE_LIMIT_MAX_BUCKETS', 1000)))),
    },
    cpscRecallsTimeoutMs: envNum('CPSC_RECALLS_TIMEOUT_MS', 1200),
    precisionRecallTimeoutMs: envNum('CPSC_PRECISION_TIMEOUT_MS', 3500),
    supplierAudit: {
      priceUsd: envNum('SUPPLIER_AUDIT_PRICE_USD', 0.24),
      maxUpstreamCostUsd: envNum('SUPPLIER_AUDIT_MAX_UPSTREAM_COST_USD', 0.06),
      tradeApiUrl: (process.env.SUPPLIER_TRADE_API_URL || '').trim(),
      tradeApiKey: (process.env.SUPPLIER_TRADE_API_KEY || '').trim(),
      tradeApiTimeoutMs: envNum('SUPPLIER_TRADE_API_TIMEOUT_MS', 2500),
      monidGatewayPath: (process.env.SUPPLIER_MONID_GATEWAY_PATH || '').trim(),
      monidApiKey: (process.env.SUPPLIER_MONID_API_KEY || '').trim(),
    },
    certVerify: {
      priceUsd: envNum('CERT_VERIFY_PRICE_USD', 0.24),
      fdaTimeoutMs: envNum('CERT_VERIFY_FDA_TIMEOUT_MS', 2500),
    },
  };

  return {
    ...base,
    ...overrides,
    llm: { ...base.llm, ...(overrides.llm ?? {}) },
    x402: { ...base.x402, ...(overrides.x402 ?? {}) },
    auth: { ...base.auth, ...(overrides.auth ?? {}) },
    stripeLinks: { ...base.stripeLinks, ...(overrides.stripeLinks ?? {}) },
    stripePaymentLinkIds: { ...base.stripePaymentLinkIds, ...(overrides.stripePaymentLinkIds ?? {}) },
    rateLimit: { ...base.rateLimit, ...(overrides.rateLimit ?? {}) },
    supplierAudit: { ...base.supplierAudit, ...(overrides.supplierAudit ?? {}) },
    certVerify: { ...base.certVerify, ...(overrides.certVerify ?? {}) },
  };
}
