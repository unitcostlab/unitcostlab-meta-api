import { inStudio, mcpRoute } from '../core/matrix.js';
import {
  getStudioToolCatalog,
  MATRIX_GROUP_LABELS,
  type MatrixGroupId,
  type StudioToolCatalogEntry,
} from '../core/catalog.js';
import type { AppRuntime } from '../core/runtime.js';
import { STRIPE_CREDIT_PACKS } from '../shells/stripe-webhook.js';
import { PORTAL_VERSION, curlBody, mcpRequest, routingTask, scenarioCount, scenarioInput, scenarioUrl } from './discovery.js';
import { RECIPES } from '../recipes/index.js';
import { findRecipes, type DirectoryResult, type ScenarioSelection } from './finder.js';
import { findWorkbenchPresetForToolSlug, releaseGuidance, type PortalShowcaseData } from './presets.js';
import { renderRecipesMarkdownSummary } from './recipe-routes.js';

function packUnitPrice(priceUsd: number, credits: number): string {
  return (priceUsd / credits).toFixed(4);
}

const GROUP_ORDER: readonly MatrixGroupId[] = [
  'trade-sourcing',
  'compliance-legal',
  'devops-software',
  'ecommerce-intel',
];

function quickRoutingGuide(catalog: readonly StudioToolCatalogEntry[]): string[] {
  return catalog.map((t) =>
    `- ${routingTask(t)} -> \`${t.mcpName}\` (\`POST ${t.routePath}\`, ${t.creditsPerCall} cr)`,
  );
}

export function renderHomeMarkdown(runtime: AppRuntime, showcase: PortalShowcaseData): string {
  const { config, htsStore, sanctionsStore } = runtime;
  const base = config.publicBaseUrl;
  const catalog = getStudioToolCatalog(config);
  const starter = STRIPE_CREDIT_PACKS.starter_85!;
  const growth = STRIPE_CREDIT_PACKS.growth_460!;
  const scale = STRIPE_CREDIT_PACKS.scale_2100!;
  const x402Status = config.x402.enabled ? `Live (${config.x402.network} USDC)` : 'Pending Base Payout Wallet';

  const groupSections: string[] = [];
  for (const groupId of GROUP_ORDER) {
    const meta = MATRIX_GROUP_LABELS[groupId];
    const tools = catalog.filter((t) => t.matrixGroup === groupId);
    groupSections.push(`## ${meta.title} (${tools.length} APIs)`, '');
    for (const tool of tools) {
      const wb = findWorkbenchPresetForToolSlug(showcase, tool.slug);
      groupSections.push(
        `### #${tool.index} LIVE — \`POST ${tool.routePath}\` (${tool.creditsPerCall} credits / $${tool.priceUsd.toFixed(2)})`,
        `- Dedicated Landing Page: ${base}/tools/${tool.slug}`,
        `- Domain: ${tool.domain} · Built for: ${tool.audience}`,
        `- MCP Tool: \`${tool.mcpName}\` via \`${base}${mcpRoute(tool)}\``,
        `- Latency: ${tool.latencyTarget}`,
        `- Description: ${tool.description}`,
        ...(wb ? [`- Live Computed Proof: ${wb.calloutTitle}${wb.calloutText}`] : []),
        '',
      );
    }
  }

  const presetLines = showcase.presets.map((p) => {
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
    'UnitCostLab is a domain-agnostic Meta-API studio for AI agents and automated backends — one fine-grained prepaid credit ledger (`$0.01/credit` list), one Remote MCP gateway (`/mcp`), and a strict `HTTP 400/429/503 = $0.00` zero-charge contract. Each endpoint defines its own domain, target audience, and deterministic task.',
    '',
    `v${PORTAL_VERSION} includes ${RECIPES.length} multi-source recipes and ${catalog.length} official data APIs and ${scenarioCount(catalog)} scenarios. The workbench offers ${showcase.workbenchPresets.length} computed samples for ${new Set(showcase.workbenchPresets.map(p => p.endpointPath)).size} APIs. Each tool page includes example inputs. Sources vary by task and include user snapshots, USITC \`${htsStore.meta.releaseName}\` (${htsStore.meta.recordCount.toLocaleString('en-US')} HTS rows) and ${sanctionsStore.totalEntries.toLocaleString('en-US')} official DHS UFLPA and OFAC SDN records.`,
    '',
    renderRecipesMarkdownSummary(base),
    '## When to Call Which Tool (Quick Agent Routing Map)',
    '',
    ...quickRoutingGuide(catalog),
    '',
    ...groupSections,
    '## Studio Scope & Expansion Policy',
    '',
    '- UnitCostLab is a unified, domain-agnostic Meta-API brand. New deterministic APIs across any industry ship on the same `ama_live_` credit ledger (`1 credit = $0.01`), Remote MCP (`/mcp`) gateway, and `400/429/503 = $0.00` contract.',
    `- All ${catalog.length + RECIPES.length} tools share REST and Streamable HTTP MCP access. Check Apify and Monid availability per channel. x402 Base USDC (${x402Status}).`,
    '- Billing Guarantee: HTTP 400 / 401 / 402 / 413 / 429 / 503 = $0.00; charged strictly on HTTP 200.',
    '',
    '## Deterministic Landed Cost Golden Samples (Computed Offline)',
    '',
    ...presetLines,
    '',
    `## Prepaid API Credit Packs (One Key Across All ${catalog.length + RECIPES.length} UnitCostLab APIs & MCP)`,
    '',
    `- Starter Pack: $${starter.priceUsd} / ${starter.credits.toLocaleString('en-US')} credits ($${packUnitPrice(starter.priceUsd, starter.credits)}/credit)${config.stripeLinks.starter_85 ? ` — ${config.stripeLinks.starter_85}` : ''}`,
    `- Growth Pack: $${growth.priceUsd} / ${growth.credits.toLocaleString('en-US')} credits ($${packUnitPrice(growth.priceUsd, growth.credits)}/credit)${config.stripeLinks.growth_460 ? ` — ${config.stripeLinks.growth_460}` : ''}`,
    `- Scale Pack: $${scale.priceUsd} / ${scale.credits.toLocaleString('en-US')} credits ($${packUnitPrice(scale.priceUsd, scale.credits)}/credit)${config.stripeLinks.scale_2100 ? ` — ${config.stripeLinks.scale_2100}` : ''}`,
    '',
    '## Machine Discovery & Documentation',
    '',
    `- Full Tool Directory (${catalog.length + RECIPES.length} Pages): ${base}/tools`,
    `- API Reference: ${base}/docs`,
    `- Pricing & Channels: ${base}/pricing`,
    `- OpenAPI 3.1 Spec: ${base}/openapi.json`,
    `- Monid Connector: ${base}/monid-connector.json`,
    `- Remote MCP (Streamable HTTP): ${base}/mcp/recipes · Official data: ${base}/mcp/pack/data`,
    `- WebMCP Manifest: ${base}/.well-known/webmcp.json`,
    `- LLMs Index: ${base}/llms.txt`,
    `- Health Check: ${base}/healthz`,
    `- Companion Human Calculator: https://unitcostlab.com/tariff-margin`,
    '',
  ].join('\n');
}

export function renderScenarioMarkdown(base: string, { tool, scenario }: ScenarioSelection) {
  const body = scenarioInput(tool, scenario);
  return [
    `# ${scenario.title}`, '', scenario.summary, '',
    `Free preview. A successful call costs ${tool.creditsPerCall} credits ($${tool.priceUsd.toFixed(2)} list).`,
    `Edit the sample at ${base}${scenarioUrl(scenario)} or inspect ${base}/tools/${tool.slug}#${scenario.taskSlug}.`,
    '', `## POST ${base}${tool.routePath}`, '', '```json', JSON.stringify(body, null, 2), '```',
    '', `## POST ${base}${mcpRoute(tool)}`, '', '```json', JSON.stringify(mcpRequest(tool, body), null, 2), '```', '',
  ].join('\n');
}

export function renderToolsDirectoryMarkdown(
  runtime: AppRuntime,
  search?: DirectoryResult,
  recipes: ReturnType<typeof findRecipes> | null = findRecipes(search?.query, search?.maxCredits),
): string {
  const { config } = runtime;
  const base = config.publicBaseUrl;
  const catalog = getStudioToolCatalog(config);
  const lookup = `Free task lookup: GET ${base}/tools?format=json&q=ASIN&max_credits=20. Filter by task, field, route, MCP name or scenario ID. Follow a preview for REST and MCP inputs.`;
  const recipeCount = recipes?.matches.length ?? 0;
  const recipeSummary = recipeCount ? renderRecipesMarkdownSummary(base, recipes!.matches) : '';
  if (search) {
    const minimums = [recipes?.minimumCredits, search.minimumCredits].filter((n): n is number => n !== undefined);
    const minimum = !recipeCount && !search.matches.length && minimums.length ? Math.min(...minimums) : undefined;
    return [
      `# ${recipeCount + search.matches.length} matching APIs · ${search.overBudget + (recipes?.overBudget ?? 0)} over budget`, '',
      ...(minimum !== undefined ? [`The lowest match costs ${minimum} credits per successful call.`, ''] : []),
      lookup, '',
      recipeSummary,
      ...search.matches.flatMap(({ tool, scenarios }) => [
        `## ${tool.shortLabel} · ${tool.creditsPerCall} credits ($${tool.priceUsd.toFixed(2)})`,
        `${routingTask(tool)} — POST ${tool.routePath} · ${tool.mcpName}`, '',
        ...scenarios.map(s => `- [${s.title}](${base}${scenarioUrl(s, true)})`), '',
      ]),
    ].join('\n');
  }

  const lines: string[] = [
    `# UnitCostLab Meta-API Matrix Directory (${recipeCount + catalog.length} APIs — v${PORTAL_VERSION})`,
    '',
    lookup, '', recipeSummary,
    `${scenarioCount(catalog)} automation scenarios. One prepaid credit balance (\`$0.01/credit\` list), one Remote MCP server (\`${base}/mcp\`), and strict \`HTTP 400/429/503 = $0.00\` across all ${recipeCount + catalog.length} endpoints.`,
    '',
    '## When to Call Which Tool (Quick Agent Routing Map)',
    '',
    ...quickRoutingGuide(catalog),
    '',
  ];

  for (const groupId of GROUP_ORDER) {
    const meta = MATRIX_GROUP_LABELS[groupId];
    const tools = catalog.filter((t) => t.matrixGroup === groupId);
    lines.push(`## ${meta.title}`, '', meta.subtitle, '');
    for (const tool of tools) {
      lines.push(
        `### #${tool.index} ${tool.title}`,
        `- Landing Page: ${base}/tools/${tool.slug}`,
        `- Endpoint: \`POST ${tool.routePath}\` · MCP: \`${tool.mcpName}\``,
        `- Rate: ${tool.creditsPerCall} credits ($${tool.priceUsd.toFixed(2)} list) · Latency: ${tool.latencyTarget}`,
        `- Audience: ${tool.audience}`,
        `- Scenarios: ${tool.scenarios.map((s) => `[\`${s.searchIntentQuery}\`](${base}/tools/${tool.slug}#${s.taskSlug})`).join(' · ')}`,
        '',
      );
    }
  }

  return lines.join('\n');
}

const LANDED_COST_GUIDE = [
  '- Provide a 6-, 8- or preferably 10-digit `hts_code`. English (5+ characters) and Chinese (2+) `product_description` searches return candidates to confirm.',
  '- Read `meta.quote_status` and `warnings`. Paid `partial` totals exclude freight. Enter shipment `freight_usd` or packed `unit_weight_kg`, `carton_cm` and `units_per_carton`. Add `compare_shipping` for landed totals across four modes.',
  '- For carrier-only comparisons use `freight_quotes_usd` with 2–4 comparable totals including `shipping_mode`. Leave `freight_usd` unset. Confirm `informational_material` for Chapter 49 if relevant.',
  '- With a sale price, use `pricing` for the selected mode and `shipping_comparison.lowest_margin_pct`, `lowest_meets_target` and `lowest_max_unit_fob_usd` for the lowest landed total.',
  '- A prepaid `Idempotency-Key` protects retries for this endpoint across REST and MCP. Use the same key for the same account, tool and operation. A repeat returns a conflict without replaying output. `X-Request-Id` is for tracing only.',
  '- Provide `net_weight_kg` for shipment-wide per-kg duties, `metal_weight_pct` for covered articles and `other_costs_usd` for non-dutiable extras. AD/CVD deposits are excluded.',
  '- For break-even and target prices, set `pricing.target_margin_pct`, `selling_fee_pct`, `fulfillment_per_unit_usd` and `sellable_units`. Include `sale_price_usd` to compute contribution and independent maximum FOB and freight budgets.',
  '- Check `recall_status`, `additional_flag_codes` and `additional_alert_codes`. Entry dates only enable alerts. They do not change the schedule.',
  '- Required: `unit_fob_usd`, `quantity`, plus `hts_code` or `product_description`.',
  '',
];

export function renderToolDetailMarkdown(
  runtime: AppRuntime,
  tool: StudioToolCatalogEntry,
  showcase: PortalShowcaseData,
): string {
  const { config } = runtime;
  const base = config.publicBaseUrl;
  const wb = findWorkbenchPresetForToolSlug(showcase, tool.slug);
  const scale = STRIPE_CREDIT_PACKS.scale_2100!;
  const scaleUnit = scale.priceUsd / scale.credits;
  const scaleEffective = (scaleUnit * tool.creditsPerCall).toFixed(4);
  const reqObj = wb ? wb.requestPayload : tool.inputExample;

  const lines: string[] = [
    `# UnitCostLab Meta-API #${tool.index}: ${tool.title}`,
    '',
    `- Canonical Page: ${base}/tools/${tool.slug}`,
    `- REST Endpoint: \`POST ${base}${tool.routePath}\``,
    `- Remote MCP Tool: \`${tool.mcpName}\` via \`POST ${base}${mcpRoute(tool)}\``,
    `- Domain: ${tool.domain}`,
    `- Built For: ${tool.audience}`,
    `- Price: ${tool.creditsPerCall} credits ($${tool.priceUsd.toFixed(2)} list · ~$${scaleEffective} at Scale prepaid; 1 credit = $0.01 list)`,
    `- Latency Target: ${tool.latencyTarget}`,
    '- Zero-Charge Contract: `HTTP 400 / 401 / 402 / 413 / 429 / 503 = $0.00`; debited strictly after HTTP 200.',
    '',
    '## What This API Solves',
    '',
    tool.description,
    '',
    ...(tool.slug === 'cn-us-landed-cost' ? LANDED_COST_GUIDE : []),
    ...releaseGuidance(tool.slug).flatMap(line => [line, '']),
    '## High-Intent Automation Scenarios',
    '',
    ...tool.scenarios.flatMap((s) => [
      `### ${s.title}`,
      `- Search / Task Query: \`${s.searchIntentQuery}\``,
      `- Summary: ${s.summary}`,
      `- Free request preview: ${base}${scenarioUrl(s, true)}`,
      `- Scenario: ${base}/tools/${tool.slug}#${s.taskSlug}`,
      '',
      '```json',
      JSON.stringify(scenarioInput(tool, s), null, 2),
      '```',
      '',
    ]),
    '## Quickstart cURL',
    '',
    '```bash',
    `curl -X POST ${base}${tool.routePath} \\`,
    '  -H "Authorization: Bearer ama_live_YOUR_KEY" \\',
    '  -H "Content-Type: application/json" \\',
    `  -d '${curlBody(reqObj)}'`,
    '```',
    '',
    '## Remote MCP Invocation (`POST ' + mcpRoute(tool) + '`)',
    '',
    '```json',
    JSON.stringify(
      {
        jsonrpc: '2.0',
        id: 1,
        method: 'tools/call',
        params: {
          name: tool.mcpName,
          arguments: reqObj,
        },
      },
      null,
      2,
    ),
    '```',
    '',
  ];

  if (wb) {
    lines.push(
      '## Offline Server-Computed HTTP 200 Example',
      '',
      `- Summary: ${wb.summary}`,
      `- Highlight: ${wb.calloutTitle}${wb.calloutText}`,
      '',
      '```json',
      JSON.stringify(wb.responsePayload, null, 2),
      '```',
      '',
    );
  }

  lines.push(
    '## Related Links',
    '',
    `- All ${RECIPES.length + getStudioToolCatalog(config).length} APIs Directory: ${base}/tools`,
    `- Full Reference: ${base}/docs#tool-${tool.slug}`,
    `- Pricing & Credit Packs: ${base}/pricing`,
    `- OpenAPI 3.1 Spec: ${base}/openapi.json`,
    '',
  );

  return lines.join('\n');
}

export function renderDocsMarkdown(runtime: AppRuntime): string {
  const { config, htsStore, sanctionsStore } = runtime;
  const base = config.publicBaseUrl;
  const catalog = getStudioToolCatalog(config);

  const tableRows = [...RECIPES, ...catalog].map(
    (t) =>
      `| ${'id' in t ? t.id : t.index} | \`POST ${t.routePath}\` | \`${t.mcpName}\` | ${t.domain} | ${t.creditsPerCall} | $${t.priceUsd.toFixed(2)} |`,
  );

  const detailBlocks = catalog.flatMap((t) => [
    `## ${t.index}. \`POST ${t.routePath}\` (${t.creditsPerCall} credits / $${t.priceUsd.toFixed(2)})`,
    '',
    `- Dedicated Page: ${base}/tools/${t.slug}`,
    `- Domain: ${t.domain} · Built for: ${t.audience}`,
    `- MCP Tool: \`${t.mcpName}\` · Latency: ${t.latencyTarget}`,
    `- Summary: ${t.description}`,
    ...(t.slug === 'cn-us-landed-cost' ? LANDED_COST_GUIDE : []),
    ...releaseGuidance(t.slug).flatMap(line => [line, '']),
    '',
  ]);

  return [
    `# UnitCostLab Meta-API Reference (v${PORTAL_VERSION} — ${catalog.length + RECIPES.length} Synchronous APIs)`,
    '',
    `Domain-agnostic Meta-API studio reference. Base URL: \`${base}\` · USITC Schedule: \`${htsStore.meta.releaseName}\` (${htsStore.meta.recordCount.toLocaleString('en-US')} rows) · Sanctions Snapshot: \`${sanctionsStore.version}\` (${sanctionsStore.totalEntries.toLocaleString('en-US')} records) · Credit Unit: \`$0.01/credit\` (\`cent_v2\`).`,
    '',
    renderRecipesMarkdownSummary(base),
    `## Endpoint Matrix (${catalog.length + RECIPES.length} APIs)`,
    '',
    '| # | REST Endpoint | MCP Tool | Domain | Credits | List Price |',
    '|---|---|---|---|---:|---:|',
    ...tableRows,
    '',
    ...detailBlocks,
    '## Zero-Charge HTTP Status Contract',
    '',
    '- `200 OK`: Debits the listed rate (1 credit = `$0.01`) AFTER computation succeeds.',
    '- `400`, `401`, `402`, `413`, `429`, `503`: **$0.00 charged**.',
    '',
    '## Remote MCP Endpoint: `POST /mcp`',
    '',
    `- Stateless Streamable HTTP MCP transport at \`${base}/mcp\` exposing ${catalog.filter(inStudio).length + RECIPES.length} tools (\`initialize\` and \`tools/list\` are always free).`,
    '- Account Balance Check: `GET /v1/account/balance` is always free ($0.00).',
    '',
  ].join('\n');
}

export function renderPricingMarkdown(runtime: AppRuntime): string {
  const { config } = runtime;
  const base = config.publicBaseUrl;
  const catalog = getStudioToolCatalog(config);
  const starter = STRIPE_CREDIT_PACKS.starter_85!;
  const growth = STRIPE_CREDIT_PACKS.growth_460!;
  const scale = STRIPE_CREDIT_PACKS.scale_2100!;
  const scalePerCredit = scale.priceUsd / scale.credits;
  const scaleUnit = packUnitPrice(scale.priceUsd, scale.credits);
  const x402Status = config.x402.enabled ? `Live (${config.x402.network})` : 'Pending Base Payout Wallet';

  const rateRows = [...RECIPES, ...catalog].map((t) => {
    const scaleEff = (scalePerCredit * t.creditsPerCall).toFixed(4);
    return `| \`POST ${t.routePath}\` | \`${t.mcpName}\` | ${t.creditsPerCall} | $${t.priceUsd.toFixed(2)} | $${scaleEff} |`;
  });

  return [
    '# UnitCostLab Meta-API Pricing & Settlement Channels',
    '',
    `One prepaid balance covers ${catalog.length + RECIPES.length} UnitCostLab REST endpoints and Remote MCP \`/mcp\`. List rate: $0.01 / credit (down to $${scaleUnit}/credit prepaid).`,
    '',
    `## Credit Cost Per Endpoint (${catalog.length + RECIPES.length} APIs)`,
    '',
    '| Endpoint | MCP Tool | Credits | List Price | Scale Effective |',
    '|---|---|---:|---:|---:|',
    ...rateRows,
    '',
    '## Prepaid API Credit Packs (Stripe Checkout)',
    '',
    '| Pack | Price (USD) | Included Credits | Effective Cost / Credit | Checkout |',
    '|---|---:|---:|---:|---|',
    `| Starter (\`starter_85\`) | $${starter.priceUsd} | ${starter.credits.toLocaleString('en-US')} | $${packUnitPrice(starter.priceUsd, starter.credits)} | ${config.stripeLinks.starter_85 || `${base}/pricing#packs`} |`,
    `| Growth (\`growth_460\`) | $${growth.priceUsd} | ${growth.credits.toLocaleString('en-US')} | $${packUnitPrice(growth.priceUsd, growth.credits)} | ${config.stripeLinks.growth_460 || `${base}/pricing#packs`} |`,
    `| Scale (\`scale_2100\`) | $${scale.priceUsd} | ${scale.credits.toLocaleString('en-US')} | $${scaleUnit} | ${config.stripeLinks.scale_2100 || `${base}/pricing#packs`} |`,
    '',
    '## Four Settlement Channels',
    '',
    `1. **Stripe Prepaid Credits**: Instant self-serve \`ama_live_...\` API key claim at \`/checkout/success\`. Works on all ${catalog.length + RECIPES.length} live REST endpoints and \`/mcp\`.`,
    `2. **Apify Standby & Dataset PPE**: Pay-per-event (\`unitcost-credit\` at \`$0.01\`/unit) billed through the enabled Actor and its published tasks. Check individual listings for availability.`,
    `3. **Monid Connector**: Inspect the provider manifest at \`/monid-connector.json\`. It describes ${catalog.length + RECIPES.length} endpoints and \`charge_on_200_only\` billing.`,
    `4. **x402 Base USDC (${x402Status})**: Zero-signup HTTP 402 per-call settlement (USDC on Base \`${config.x402.network}\`).`,
    '',
    '## Zero-Charge Contract',
    '',
    '- Every payload is validated with Zod before touching auth or payment gates.',
    '- `HTTP 400`, `401`, `402`, `413`, `429`, `503`, `/healthz`, `/openapi.json`, `/v1/account/balance`, and MCP `tools/list` always cost **$0.00**.',
    '',
  ].join('\n');
}
