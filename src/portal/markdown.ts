import type { AppRuntime } from '../core/runtime.js';
import { STRIPE_CREDIT_PACKS } from '../shells/stripe-webhook.js';
import { TOOL_SEO_METADATA } from '../tools/cn-us-landed-cost/schema.js';
import type { ComputedPortalPreset } from './presets.js';

function packUnitPrice(priceUsd: number, credits: number): string {
  return (priceUsd / credits).toFixed(4);
}

export function renderHomeMarkdown(runtime: AppRuntime, presets: readonly ComputedPortalPreset[]): string {
  const { config, htsStore } = runtime;
  const base = config.publicBaseUrl;
  const starter = STRIPE_CREDIT_PACKS.starter_85!;
  const growth = STRIPE_CREDIT_PACKS.growth_460!;
  const scale = STRIPE_CREDIT_PACKS.scale_2100!;
  const x402Status = config.x402.enabled ? `Live (${config.x402.network} USDC)` : 'Pending Base Payout Wallet';

  const presetLines = presets.map((p) => {
    const s = p.output.landed_cost_summary;
    const d = p.output.duty_stack;
    const c = p.output.customs_clearance;
    return [
      `### ${p.label} (\`${p.output.classification.hts_code}\`)`,
      `- Summary: ${p.summary}`,
      `- Effective Duty: ${d.effective_total_duty_pct}% (MFN ${d.mfn_rate_pct}% + Sec 301 List ${d.section_301_list_pct}% + Forced Labor ${d.section_301_forced_labor_pct}% + Sec 232 ${d.section_232_pct}%, IEEPA ${d.ieepa_status})`,
      `- CBP Clearance: ${c.entry_type} · MPF $${c.mpf_usd.toFixed(2)} · HMF $${c.hmf_usd.toFixed(2)} · De Minimis Eligible: ${String(c.de_minimis_eligible)}`,
      `- Landed Cost: $${s.landed_cost_per_unit_usd.toFixed(2)} / unit ($${s.total_landed_cost_usd.toFixed(2)} total, ${s.landed_multiplier_vs_fob.toFixed(2)}x FOB)`,
      p.output.logistics.packaging_optimization_hint
        ? `- Packaging Optimization: ${p.output.logistics.packaging_optimization_hint}`
        : `- Logistics: ${p.output.logistics.shipping_mode} (${p.output.logistics.freight_source})`,
    ].join('\n');
  });

  return [
    `# UnitCostLab Meta-API Studio (${base})`,
    '',
    `Deterministic CN/HK -> US trade, tariff, CBP clearance & compliance Meta-API studio backed by live USITC \`${htsStore.meta.releaseName}\` (${htsStore.meta.recordCount.toLocaleString('en-US')} HTS rows).`,
    '',
    '## Meta-API Registry',
    '',
    `### 1. LIVE (v1.0.0) — \`POST ${TOOL_SEO_METADATA.routePath}\` ($${config.endpointPriceUsd.toFixed(2)} / call)`,
    `- MCP Tool: \`${TOOL_SEO_METADATA.mcpName}\` via \`${base}/mcp\``,
    `- Schedule: USITC \`${htsStore.meta.releaseName}\` (${htsStore.meta.recordCount.toLocaleString('en-US')} records), CBP FY2027 MPF ($34.58-$670.86) & HMF (0.125%)`,
    `- Access Channels: Stripe Prepaid Credits (Live), Streamable HTTP MCP (Live), Apify Standby PPE (Live), Monid Connector (Live), x402 Base USDC (${x402Status})`,
    `- Billing Guarantee: HTTP 400 / 401 / 402 / 413 / 429 / 503 = $0.00; charged strictly on HTTP 200.`,
    '',
    '### 2. PLANNED (NEXT) — `POST /v1/china-supplier-audit` (Target $0.29-$0.35 / call)',
    '- Status: PLANNED (not yet live). Factory vs. trading-company verification, customs export-record gap detection, U.S. ITA/BIS entity screening & 1688 red flags.',
    '',
    '### 3. PLANNED (ROADMAP) — `POST /v1/ip-merch-sourcing-guard` (Free / Low-fee sourcing guard)',
    '- Status: PLANNED (not yet live). Combined tariff + factory risk pre-flight for creator/brand custom merchandise runs & physical bulk order handoff.',
    '',
    '## Deterministic Golden Samples (Computed Live from Engine)',
    '',
    ...presetLines,
    '',
    '## Prepaid API Credit Packs (Stripe Checkout)',
    '',
    `- Starter Pack: $${starter.priceUsd} / ${starter.credits} calls ($${packUnitPrice(starter.priceUsd, starter.credits)}/call)${config.stripeLinks.starter_85 ? ` — ${config.stripeLinks.starter_85}` : ''}`,
    `- Growth Pack: $${growth.priceUsd} / ${growth.credits} calls ($${packUnitPrice(growth.priceUsd, growth.credits)}/call)${config.stripeLinks.growth_460 ? ` — ${config.stripeLinks.growth_460}` : ''}`,
    `- Scale Pack: $${scale.priceUsd} / ${scale.credits} calls ($${packUnitPrice(scale.priceUsd, scale.credits)}/call)${config.stripeLinks.scale_2100 ? ` — ${config.stripeLinks.scale_2100}` : ''}`,
    '',
    '## Machine Discovery & Documentation',
    '',
    `- API Reference: ${base}/docs`,
    `- Pricing & Channels: ${base}/pricing`,
    `- OpenAPI 3.1 Spec: ${base}/openapi.json`,
    `- Monid Connector: ${base}/monid-connector.json`,
    `- Remote MCP (Streamable HTTP): ${base}/mcp`,
    `- WebMCP Manifest: ${base}/.well-known/webmcp.json`,
    `- LLMs Index: ${base}/llms.txt`,
    `- Health Check: ${base}/healthz`,
    `- Companion Human Calculator: https://unitcostlab.com/tariff-margin`,
    '',
  ].join('\n');
}

export function renderDocsMarkdown(runtime: AppRuntime): string {
  const { config, htsStore } = runtime;
  const base = config.publicBaseUrl;

  return [
    '# UnitCostLab Meta-API Reference',
    '',
    `Base URL: \`${base}\` · Active USITC Schedule: \`${htsStore.meta.releaseName}\` (${htsStore.meta.recordCount.toLocaleString('en-US')} rows)`,
    '',
    '## Primary Endpoint: `POST /v1/cn-us-landed-cost`',
    '',
    '- Auth: `Authorization: Bearer ama_live_...` (Stripe prepaid credits), Apify Standby PPE, Monid broker, or x402 Base USDC when enabled.',
    '- Response budget: compact deterministic JSON `<= 3 KB`.',
    '- Execution modes: Mode A `deterministic_hts` (pass `hts_code`, <150ms local SQLite) or Mode B `fts_llm_classified` (pass `product_description`).',
    '',
    '### Request Body Fields',
    '',
    '| Field | Type | Required | Default / Notes |',
    '|---|---|---|---|',
    '| `hts_code` | string (6/8/10 digits) | Conditional | Preferred for 100% deterministic Mode A (e.g. `9503.00.0073`) |',
    '| `product_description` | string (5-400 chars) | Conditional | Used when `hts_code` is omitted (triggers FTS5 + LLM Mode B) |',
    '| `origin_country` | `"CN"` \\| `"HK"` | No | `"CN"` (v1.0 corridor: CN/HK only) |',
    '| `destination_country` | `"US"` | No | `"US"` (v1.0 corridor: US only) |',
    '| `unit_fob_usd` | number (>0, <=1,000,000) | Yes | Unit FOB price in USD |',
    '| `quantity` | integer (1..10,000,000) | Yes | Shipment unit quantity |',
    '| `shipping_mode` | enum | No | `"express_air"` (`express_air`, `air_freight`, `ocean_lcl`, `ocean_fcl`) |',
    '| `freight_usd` | number \\| null | No | Omit to estimate via volumetric/actual benchmark rate card |',
    '| `unit_weight_kg` | number (>0) | No | Per-unit weight in kg |',
    '| `carton_cm` | `{length,width,height}` | No | Master carton outer dimensions in cm |',
    '| `units_per_carton` | integer (>=1) | No | Units packed per master carton |',
    '| `target_audience` | enum | No | `"general"` (`general`, `children_under_12`, `adult_collectible_14plus`) |',
    '| `material_flags` | string[] (max 8) | No | `[]` (`steel`, `aluminum`, `lithium_battery`, `button_battery`, `wireless_rf`, `food_contact`, `cosmetic_skin`, `wood_plant`) |',
    '| `include_cpsc_recalls` | boolean | No | `true` (set `false` to skip live CPSC recall lookup) |',
    '',
    '### Zero-Charge HTTP Status Contract',
    '',
    '- `200 OK`: Charged 1 credit ($0.12) atomically after deterministic computation succeeds.',
    '- `400 Bad Request` (`INVALID_JSON`, `VALIDATION_ERROR`, `HTS_NOT_FOUND`, `CLASSIFICATION_NO_MATCH`): **$0.00 charged** (pre-validated before payment gate).',
    '- `401 Unauthorized` (`AUTH_REQUIRED`, `INVALID_API_KEY`): **$0.00 charged**.',
    '- `402 Payment Required` (`INSUFFICIENT_CREDITS` or x402 challenge): **$0.00 charged**.',
    '- `413 Payload Too Large` (`PAYLOAD_TOO_LARGE`, >32 KB): **$0.00 charged**.',
    '- `429 Too Many Requests` (`RATE_LIMIT_EXCEEDED`): **$0.00 charged**.',
    '- `503 Service Unavailable` (`UPSTREAM_UNAVAILABLE` or cost guardrail): **$0.00 charged**.',
    '',
    '## Remote MCP Endpoint: `POST /mcp`',
    '',
    `- Stateless Streamable HTTP MCP transport at \`${base}/mcp\`.`,
    '- `tools/list` is always free ($0.00). `tools/call` on `calculate_cn_us_landed_cost` charges only on non-error tool success.',
    '',
    '## Account Balance Check: `GET /v1/account/balance`',
    '',
    '- Always free ($0.00). Requires `Authorization: Bearer ama_live_...`. Returns `credits_remaining`, `total_purchased`, `total_consumed`.',
    '',
    '## Roadmap (Planned, Not Yet Live)',
    '',
    '- `POST /v1/china-supplier-audit` (PLANNED NEXT): Factory vs. trading-company verification & BIS/ITA screening.',
    '- `POST /v1/ip-merch-sourcing-guard` (PLANNED ROADMAP): Pre-flight tariff + factory risk guard for custom merch runs.',
    '',
  ].join('\n');
}

export function renderPricingMarkdown(runtime: AppRuntime): string {
  const { config } = runtime;
  const base = config.publicBaseUrl;
  const starter = STRIPE_CREDIT_PACKS.starter_85!;
  const growth = STRIPE_CREDIT_PACKS.growth_460!;
  const scale = STRIPE_CREDIT_PACKS.scale_2100!;
  const x402Status = config.x402.enabled ? `Live (${config.x402.network})` : 'Pending Base Payout Wallet';

  return [
    '# UnitCostLab Meta-API Pricing & Settlement Channels',
    '',
    `Pay strictly per successful \`HTTP 200\` call ($${config.endpointPriceUsd.toFixed(2)} list price, down to $${packUnitPrice(scale.priceUsd, scale.credits)}/call with prepaid packs).`,
    '',
    '## Prepaid API Credit Packs (Stripe Checkout)',
    '',
    '| Pack | Price (USD) | Included Calls | Effective Unit Cost | Checkout |',
    '|---|---:|---:|---:|---|',
    `| Starter (\`starter_85\`) | $${starter.priceUsd} | ${starter.credits} | $${packUnitPrice(starter.priceUsd, starter.credits)} | ${config.stripeLinks.starter_85 || `${base}/pricing#packs`} |`,
    `| Growth (\`growth_460\`) | $${growth.priceUsd} | ${growth.credits} | $${packUnitPrice(growth.priceUsd, growth.credits)} | ${config.stripeLinks.growth_460 || `${base}/pricing#packs`} |`,
    `| Scale (\`scale_2100\`) | $${scale.priceUsd} | ${scale.credits} | $${packUnitPrice(scale.priceUsd, scale.credits)} | ${config.stripeLinks.scale_2100 || `${base}/pricing#packs`} |`,
    '',
    '## Four Settlement Channels',
    '',
    '1. **Stripe Prepaid Credits (Live)**: Instant self-serve `ama_live_...` API key claim at `/checkout/success`. Works on both REST and `/mcp`.',
    '2. **Apify Standby PPE (Live)**: Pay-per-event `landed-cost-calc` billed through Apify Standby MCP & REST.',
    '3. **Monid Connector (Live)**: Discoverable via `/monid-connector.json`, $0.12 charge on HTTP 200 only.',
    `4. **x402 Base USDC (${x402Status})**: Zero-signup HTTP 402 per-call settlement ($0.12 USDC on Base \`${config.x402.network}\`).`,
    '',
    '## Zero-Charge Contract',
    '',
    '- Every payload is validated with Zod before touching auth or payment gates.',
    '- `HTTP 400`, `401`, `402`, `413`, `429`, `503`, `/healthz`, `/openapi.json`, `/v1/account/balance`, and MCP `tools/list` always cost **$0.00**.',
    '',
  ].join('\n');
}
