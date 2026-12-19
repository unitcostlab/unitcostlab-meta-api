import type { AppRuntime } from '../core/runtime.js';
import { STRIPE_CREDIT_PACKS } from '../shells/stripe-webhook.js';
import { SUPPLIER_AUDIT_SEO_METADATA } from '../tools/china-supplier-audit/schema.js';
import { TOOL_SEO_METADATA } from '../tools/cn-us-landed-cost/schema.js';
import { PACKAGING_CLIFF_SEO_METADATA } from '../tools/packaging-fee-cliff/schema.js';
import { COMPLIANCE_GUARD_SEO_METADATA } from '../tools/us-compliance-guard/schema.js';
import type { PortalShowcaseData } from './presets.js';

function packUnitPrice(priceUsd: number, credits: number): string {
  return (priceUsd / credits).toFixed(4);
}

export function renderHomeMarkdown(runtime: AppRuntime, showcase: PortalShowcaseData): string {
  const { config, htsStore, sanctionsStore } = runtime;
  const base = config.publicBaseUrl;
  const starter = STRIPE_CREDIT_PACKS.starter_85!;
  const growth = STRIPE_CREDIT_PACKS.growth_460!;
  const scale = STRIPE_CREDIT_PACKS.scale_2100!;
  const x402Status = config.x402.enabled ? `Live (${config.x402.network} USDC)` : 'Pending Base Payout Wallet';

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

  const pkgBest = showcase.matrix.packaging.output.best_action;
  const compOut = showcase.matrix.compliance.output;
  const supOut = showcase.matrix.supplier.output;

  return [
    `# UnitCostLab Meta-API Studio (${base})`,
    '',
    `Four deterministic CN/HK -> US trade, packaging fee-cliff, US compliance & China supplier audit APIs and Remote MCP tools backed by live USITC \`${htsStore.meta.releaseName}\` (${htsStore.meta.recordCount.toLocaleString('en-US')} HTS rows) and ${sanctionsStore.totalEntries.toLocaleString('en-US')} official DHS UFLPA & OFAC SDN sanctions records.`,
    '',
    '## Four Live Production Meta-APIs',
    '',
    `### 1. LIVE (v1.1) — \`POST ${TOOL_SEO_METADATA.routePath}\` (1 credit / $${config.endpointPriceUsd.toFixed(2)})`,
    `- MCP Tool: \`${TOOL_SEO_METADATA.mcpName}\` via \`${base}/mcp\``,
    `- Capabilities: 10-digit USITC \`${htsStore.meta.releaseName}\`, MFN + Sec 301/232 + Forced Labor 9903.05.31, CBP FY2027 MPF/HMF, R03 HTS disambiguation question, and R04 transit tariff window risk.`,
    '',
    `### 2. LIVE (v1.0) — \`POST ${PACKAGING_CLIFF_SEO_METADATA.routePath}\` (1 credit / $${PACKAGING_CLIFF_SEO_METADATA.priceUsd.toFixed(2)})`,
    `- MCP Tool: \`${PACKAGING_CLIFF_SEO_METADATA.mcpName}\` via \`${base}/mcp\``,
    `- Capabilities: 2026 US Amazon FBA size tiers & UPS/FedEx Ground AHS/LPS reverse-tolerance millimeter trim optimizer (guards against weight-locked false savings & inner-floor violations).`,
    `- Live Computed Proof: ${pkgBest.summary}`,
    '',
    `### 3. LIVE (v1.0) — \`POST ${COMPLIANCE_GUARD_SEO_METADATA.routePath}\` (1 credit / $${COMPLIANCE_GUARD_SEO_METADATA.priceUsd.toFixed(2)})`,
    `- MCP Tool: \`${COMPLIANCE_GUARD_SEO_METADATA.mcpName}\` via \`${base}/mcp\``,
    `- Capabilities: Mandatory 2026-07-08 CPSC eFiling determination, CPC/GCC/Reese’s Law/FCC/UN38.3/FDA MoCRA document matrix, Amazon TCG adult-collectible false-positive alert, GTIN/UPC leading-zero validator, and live CPSC recall screening.`,
    `- Live Computed Proof: eFiling \`${compOut.cpsc_efiling.status}\` · ${compOut.mandatory_documents.length} required docs · ${compOut.channel_listing_warnings.length} listing warning(s).`,
    '',
    `### 4. LIVE (v1.0) — \`POST ${SUPPLIER_AUDIT_SEO_METADATA.routePath}\` (2 credits / $${config.supplierAudit.priceUsd.toFixed(2)})`,
    `- MCP Tool: \`${SUPPLIER_AUDIT_SEO_METADATA.mcpName}\` via \`${base}/mcp\``,
    `- Capabilities: <5ms screening against ${sanctionsStore.totalEntries.toLocaleString('en-US')} official U.S. DHS UFLPA & OFAC SDN records, GB 32100-2015 18-char USCC validator, factory vs. trader scoring across 14 China industrial belts, and R13 proxy-export anti-false-negative protocol (zero fabricated BOL records).`,
    `- Live Computed Proof: Verdict \`${supOut.verdict}\` · Sanctions \`${supOut.sanctions_screening.status}\` · Export status \`${supOut.export_verification.status}\`.`,
    '',
    `- Access Channels (all 4 tools): Stripe Prepaid Credits (Live), Streamable HTTP MCP (Live), Apify Standby PPE (Live), Monid Connector (Live), x402 Base USDC (${x402Status}).`,
    '- Billing Guarantee: HTTP 400 / 401 / 402 / 413 / 429 / 503 = $0.00; charged strictly on HTTP 200.',
    '',
    '## Deterministic Landed Cost Golden Samples (Computed Live)',
    '',
    ...presetLines,
    '',
    '## Prepaid API Credit Packs (One Key Across All 4 APIs & MCP)',
    '',
    `- Starter Pack: $${starter.priceUsd} / ${starter.credits} credits ($${packUnitPrice(starter.priceUsd, starter.credits)}/credit)${config.stripeLinks.starter_85 ? ` — ${config.stripeLinks.starter_85}` : ''}`,
    `- Growth Pack: $${growth.priceUsd} / ${growth.credits} credits ($${packUnitPrice(growth.priceUsd, growth.credits)}/credit)${config.stripeLinks.growth_460 ? ` — ${config.stripeLinks.growth_460}` : ''}`,
    `- Scale Pack: $${scale.priceUsd} / ${scale.credits} credits ($${packUnitPrice(scale.priceUsd, scale.credits)}/credit)${config.stripeLinks.scale_2100 ? ` — ${config.stripeLinks.scale_2100}` : ''}`,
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
  const { config, htsStore, sanctionsStore } = runtime;
  const base = config.publicBaseUrl;

  return [
    '# UnitCostLab Meta-API Reference (v1.1 — 4 Live Production APIs)',
    '',
    `Base URL: \`${base}\` · USITC Schedule: \`${htsStore.meta.releaseName}\` (${htsStore.meta.recordCount.toLocaleString('en-US')} rows) · Sanctions Snapshot: \`${sanctionsStore.version}\` (${sanctionsStore.totalEntries.toLocaleString('en-US')} records)`,
    '',
    '## Endpoint Matrix',
    '',
    '| # | REST Endpoint | MCP Tool | Credits | List Price | Core Purpose |',
    '|---|---|---|---:|---:|---|',
    `| 1 | \`POST ${TOOL_SEO_METADATA.routePath}\` | \`${TOOL_SEO_METADATA.mcpName}\` | 1 | $${config.endpointPriceUsd.toFixed(2)} | 2026 CN/HK->US tariff, CBP MPF/HMF, R03 disambiguation & R04 transit risk |`,
    `| 2 | \`POST ${PACKAGING_CLIFF_SEO_METADATA.routePath}\` | \`${PACKAGING_CLIFF_SEO_METADATA.mcpName}\` | 1 | $${PACKAGING_CLIFF_SEO_METADATA.priceUsd.toFixed(2)} | 2026 US FBA & UPS/FedEx AHS/LPS reverse mm trim & ROI |`,
    `| 3 | \`POST ${COMPLIANCE_GUARD_SEO_METADATA.routePath}\` | \`${COMPLIANCE_GUARD_SEO_METADATA.mcpName}\` | 1 | $${COMPLIANCE_GUARD_SEO_METADATA.priceUsd.toFixed(2)} | 2026-07 CPSC eFiling, CPC/GCC/FCC/UN38.3/MoCRA, TCG alert & CPSC recalls |`,
    `| 4 | \`POST ${SUPPLIER_AUDIT_SEO_METADATA.routePath}\` | \`${SUPPLIER_AUDIT_SEO_METADATA.mcpName}\` | 2 | $${config.supplierAudit.priceUsd.toFixed(2)} | DHS UFLPA / OFAC SDN screening, GB 32100 USCC, 14 industrial belts & R13 |`,
    '',
    '## 1. `POST /v1/cn-us-landed-cost` (1 credit / $0.12)',
    '',
    '- Provide `hts_code` (6/8/10 digits) for instant deterministic Mode A (<150ms) or `product_description` for Mode B FTS5 + LLM classification.',
    '- Required: `unit_fob_usd`, `quantity`, plus `hts_code` or `product_description`.',
    '- v1.1 additions: `classification.disambiguation` (R03 follow-up question when confidence < 0.85 or duty spread >= 5%) and optional `etd_date` / `entry_date` (`YYYY-MM-DD`) unlocking `transit_tariff_risk` (R04 19 CFR 141.68 window alerts).',
    '',
    '## 2. `POST /v1/packaging-fee-cliff` (1 credit / $0.12)',
    '',
    '- Provide metric (`length_cm`, `width_cm`, `height_cm`) or imperial (`length_in`, `width_in`, `height_in`) dimensions, plus `unit_weight_kg` or `unit_weight_lb`.',
    '- Optional: `channels` (`amazon_fba_us`, `ups_ground`, `fedex_ground`), `unit_price_usd`, `zone` (`2`, `3_4`, `5_6`, `7_8`), `annual_units`, `tolerance_mm` (default 2mm bulge margin), `min_inner_mm`, `include_fba_fuel_surcharge`, `is_peak_season`.',
    '- Hard-guards against weight-locked false savings and inner-floor violations (`resize_effective: false`, `$0.00` savings).',
    '',
    '## 3. `POST /v1/us-compliance-guard` (1 credit / $0.12)',
    '',
    '- Required: `product_description` (5–400 chars). Optional: `hts_code`, `upc` (8–14 digit string preserving leading zeros with GS1 Mod-10 check), `brand`, `model`, `target_audience`, `material_flags` (incl. `magnets`), `sales_channel` (`amazon_us`, `shopify_us`, `tiktok_shop_us`, `general_import`), `include_cpsc_recalls`.',
    '- Outputs mandatory July 8, 2026 CPSC eFiling & CBP PGA Message Set status, lab test cost ranges, Amazon TCG adult-collectible false-positive appeal advice, and live CPSC recall screening.',
    '',
    '## 4. `POST /v1/china-supplier-audit` (2 credits / $0.24)',
    '',
    '- Required: `supplier_name` (CN or EN). Optional: `supplier_name_en`, `uscc` (18-char GB 32100-2015), `city_or_address`, `business_scope`, `product_category`, `claimed_certifications`, `claimed_direct_us_exports`, `provided_bol_count`.',
    '- Screens official U.S. DHS UFLPA & U.S. Treasury OFAC SDN snapshots in <5ms, validates GB 32100 USCC modulo-31 checksum, scores factory vs. trading signals across 14 China industrial belts, and applies the R13 proxy-export anti-false-negative protocol with zero fabricated BOL records.',
    '',
    '## Zero-Charge HTTP Status Contract',
    '',
    '- `200 OK`: Atomically debits 1 credit (`#1/#2/#3`) or 2 credits (`#4`) AFTER computation succeeds.',
    '- `400`, `401`, `402`, `413`, `429`, `503`: **$0.00 charged**.',
    '',
    '## Remote MCP Endpoint: `POST /mcp`',
    '',
    `- Stateless Streamable HTTP MCP transport at \`${base}/mcp\` exposing all 4 tools (\`tools/list\` is always free).`,
    '- Account Balance Check: `GET /v1/account/balance` is always free ($0.00).',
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
    `One prepaid credit balance works across all 4 live REST endpoints and Remote MCP \`/mcp\`. List rate: $0.12 / credit (down to $${packUnitPrice(scale.priceUsd, scale.credits)}/credit prepaid).`,
    '',
    '## Credit Cost Per Endpoint',
    '',
    '| Endpoint | MCP Tool | Credits | List Price | Scale Pack Effective |',
    '|---|---|---:|---:|---:|',
    `| \`POST ${TOOL_SEO_METADATA.routePath}\` | \`${TOOL_SEO_METADATA.mcpName}\` | 1 | $${config.endpointPriceUsd.toFixed(2)} | $${packUnitPrice(scale.priceUsd, scale.credits)} |`,
    `| \`POST ${PACKAGING_CLIFF_SEO_METADATA.routePath}\` | \`${PACKAGING_CLIFF_SEO_METADATA.mcpName}\` | 1 | $${PACKAGING_CLIFF_SEO_METADATA.priceUsd.toFixed(2)} | $${packUnitPrice(scale.priceUsd, scale.credits)} |`,
    `| \`POST ${COMPLIANCE_GUARD_SEO_METADATA.routePath}\` | \`${COMPLIANCE_GUARD_SEO_METADATA.mcpName}\` | 1 | $${COMPLIANCE_GUARD_SEO_METADATA.priceUsd.toFixed(2)} | $${packUnitPrice(scale.priceUsd, scale.credits)} |`,
    `| \`POST ${SUPPLIER_AUDIT_SEO_METADATA.routePath}\` | \`${SUPPLIER_AUDIT_SEO_METADATA.mcpName}\` | 2 | $${config.supplierAudit.priceUsd.toFixed(2)} | $${(Number(packUnitPrice(scale.priceUsd, scale.credits)) * 2).toFixed(4)} |`,
    '',
    '## Prepaid API Credit Packs (Stripe Checkout)',
    '',
    '| Pack | Price (USD) | Included Credits | Effective Cost / Credit | Checkout |',
    '|---|---:|---:|---:|---|',
    `| Starter (\`starter_85\`) | $${starter.priceUsd} | ${starter.credits} | $${packUnitPrice(starter.priceUsd, starter.credits)} | ${config.stripeLinks.starter_85 || `${base}/pricing#packs`} |`,
    `| Growth (\`growth_460\`) | $${growth.priceUsd} | ${growth.credits} | $${packUnitPrice(growth.priceUsd, growth.credits)} | ${config.stripeLinks.growth_460 || `${base}/pricing#packs`} |`,
    `| Scale (\`scale_2100\`) | $${scale.priceUsd} | ${scale.credits} | $${packUnitPrice(scale.priceUsd, scale.credits)} | ${config.stripeLinks.scale_2100 || `${base}/pricing#packs`} |`,
    '',
    '## Four Settlement Channels',
    '',
    '1. **Stripe Prepaid Credits (Live)**: Instant self-serve `ama_live_...` API key claim at `/checkout/success`. Works on all 4 REST endpoints and `/mcp`.',
    '2. **Apify Standby PPE (Live)**: Pay-per-event billed through Apify Standby MCP & REST (1 event for `#1/#2/#3`, 2 events for `#4`).',
    '3. **Monid Connector (Live)**: Discoverable via `/monid-connector.json`, `charge_on_200_only` across all 4 endpoints.',
    `4. **x402 Base USDC (${x402Status})**: Zero-signup HTTP 402 per-call settlement ($0.12 / $0.24 USDC on Base \`${config.x402.network}\`).`,
    '',
    '## Zero-Charge Contract',
    '',
    '- Every payload is validated with Zod before touching auth or payment gates.',
    '- `HTTP 400`, `401`, `402`, `413`, `429`, `503`, `/healthz`, `/openapi.json`, `/v1/account/balance`, and MCP `tools/list` always cost **$0.00**.',
    '',
  ].join('\n');
}
