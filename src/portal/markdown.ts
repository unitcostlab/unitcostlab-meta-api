import type { AppRuntime } from '../core/runtime.js';
import { STRIPE_CREDIT_PACKS } from '../shells/stripe-webhook.js';
import { APP_SDK_PRIVACY_DIFF_SEO_METADATA } from '../tools/app-sdk-privacy-diff/schema.js';
import { CERT_LAB_VERIFY_SEO_METADATA } from '../tools/cert-lab-verify/schema.js';
import { SUPPLIER_AUDIT_SEO_METADATA } from '../tools/china-supplier-audit/schema.js';
import { TOOL_SEO_METADATA } from '../tools/cn-us-landed-cost/schema.js';
import { PACKAGING_CLIFF_SEO_METADATA } from '../tools/packaging-fee-cliff/schema.js';
import { PROMO_PRICE_SEO_METADATA } from '../tools/promo-price-compliance/schema.js';
import { COMPLIANCE_GUARD_SEO_METADATA } from '../tools/us-compliance-guard/schema.js';
import { US_JOB_POSTING_SEO_METADATA } from '../tools/us-job-posting-compliance/schema.js';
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
  const certOut = showcase.matrix.certVerify.output;
  const jobOut = showcase.matrix.jobPosting.output;
  const promoOut = showcase.matrix.promoPrice.output;
  const appSdkOut = showcase.matrix.appSdkPrivacy.output;

  const jobDriftCount = jobOut.channel_diffs.reduce((acc, c) => acc + c.drifts.length, 0);

  return [
    `# UnitCostLab Meta-API Studio (${base})`,
    '',
    'UnitCostLab is a domain-agnostic Meta-API studio for AI agents and automated backends — one prepaid credit ledger, one Remote MCP gateway (`/mcp`), and a strict `HTTP 400/429/503 = $0.00` zero-charge contract. Each endpoint defines its own domain, target audience, and deterministic task.',
    '',
    `Eight live v1.3 production APIs backed by USITC \`${htsStore.meta.releaseName}\` (${htsStore.meta.recordCount.toLocaleString('en-US')} HTS rows), ${sanctionsStore.totalEntries.toLocaleString('en-US')} official DHS UFLPA & OFAC SDN records, US ITA AD/CVD rules, live openFDA, US pay transparency statutes, EU Omnibus / UK DMCC / US FTC pricing rules, and Apple/Google SDK privacy catalogs.`,
    '',
    '## Group 1: Cross-Border Trade, Logistics & Supply Chain (5 Live APIs)',
    '',
    `### 1. LIVE (v1.2) — \`POST ${TOOL_SEO_METADATA.routePath}\` (12 credits / $${config.endpointPriceUsd.toFixed(2)})`,
    '- Domain: Cross-Border Trade & Customs · Built for: Sourcing agents, ERP pricing engines & US importers',
    `- MCP Tool: \`${TOOL_SEO_METADATA.mcpName}\` via \`${base}/mcp\``,
    `- Task: 10-digit USITC \`${htsStore.meta.releaseName}\`, MFN + Sec 301/232 + Forced Labor 9903.05.31, CBP FY2027 MPF/HMF, R03 disambiguation, R04 transit tariff window, and US ITA AD/CVD + UFLPA radar.`,
    '',
    `### 2. LIVE (v1.0) — \`POST ${PACKAGING_CLIFF_SEO_METADATA.routePath}\` (12 credits / $${PACKAGING_CLIFF_SEO_METADATA.priceUsd.toFixed(2)})`,
    '- Domain: Parcel Logistics & Fulfillment · Built for: Amazon FBA sellers, 3PL optimizers & packaging engineers',
    `- MCP Tool: \`${PACKAGING_CLIFF_SEO_METADATA.mcpName}\` via \`${base}/mcp\``,
    '- Task: 2026 US Amazon FBA size tiers & UPS/FedEx Ground AHS/LPS reverse-tolerance millimeter trim optimizer with weight-lock guards.',
    `- Live Computed Proof: ${pkgBest.summary}`,
    '',
    `### 3. LIVE (v1.1) — \`POST ${COMPLIANCE_GUARD_SEO_METADATA.routePath}\` (12 credits / $${COMPLIANCE_GUARD_SEO_METADATA.priceUsd.toFixed(2)})`,
    '- Domain: Product Safety & Marketplace Compliance · Built for: Catalog QA pipelines, compliance teams & listing agents',
    `- MCP Tool: \`${COMPLIANCE_GUARD_SEO_METADATA.mcpName}\` via \`${base}/mcp\``,
    '- Task: Mandatory 2026-07-08 CPSC eFiling, CPC/GCC/Reese’s Law/FCC/UN38.3/MoCRA docs, EPA FIFRA / FDA / FTC / CA Prop 65 (2025-2028) listing copy linter, GTIN check digits, and CPSC recalls.',
    `- Live Computed Proof: eFiling \`${compOut.cpsc_efiling.status}\` · ${compOut.listing_copy_audit.violation_count} copy violation(s) · Prop 65 \`${compOut.listing_copy_audit.prop65_exposure.risk_level}\` · ${compOut.mandatory_documents.length} required docs.`,
    '',
    `### 4. LIVE (v1.0) — \`POST ${SUPPLIER_AUDIT_SEO_METADATA.routePath}\` (24 credits / $${config.supplierAudit.priceUsd.toFixed(2)})`,
    '- Domain: Supply-Chain Due Diligence · Built for: Procurement agents, risk officers & B2B sourcing platforms',
    `- MCP Tool: \`${SUPPLIER_AUDIT_SEO_METADATA.mcpName}\` via \`${base}/mcp\``,
    `- Task: <5ms screening against ${sanctionsStore.totalEntries.toLocaleString('en-US')} official U.S. DHS UFLPA & OFAC SDN records, GB 32100-2015 18-char USCC validator, 14 China industrial belts, and R13 proxy-export protocol.`,
    `- Live Computed Proof: Verdict \`${supOut.verdict}\` · Sanctions \`${supOut.sanctions_screening.status}\` · Export status \`${supOut.export_verification.status}\`.`,
    '',
    `### 5. LIVE (v1.0) — \`POST ${CERT_LAB_VERIFY_SEO_METADATA.routePath}\` (24 credits / $${config.certVerify.priceUsd.toFixed(2)})`,
    '- Domain: Quality Assurance & Lab Forensics · Built for: Marketplace gatekeepers, hardware importers & QA auditors',
    `- MCP Tool: \`${CERT_LAB_VERIFY_SEO_METADATA.mcpName}\` via \`${base}/mcp\``,
    '- Task: Live official openFDA Establishment Registration & 510(k) verification, UL cell-vs-end-product scope fraud, FCC SDoC/Covered List/25-27 China lab scrutiny, CNAS traps, OEM mismatch detection, and DHS/OFAC screening.',
    `- Live Computed Proof: Verdict \`${certOut.verdict}\` · UL \`${certOut.ul_verification.status}\` · FCC \`${certOut.fcc_verification.status}\` · ${certOut.red_flags.length} red flag(s).`,
    '',
    '## Group 2: Cross-Industry Compliance — HR, Retail Pricing & Mobile Privacy (3 Live APIs)',
    '',
    `### 6. LIVE (v1.0) — \`POST ${US_JOB_POSTING_SEO_METADATA.routePath}\` (12 credits / $${US_JOB_POSTING_SEO_METADATA.priceUsd.toFixed(2)})`,
    '- Domain: HR & Recruiting Compliance · Built for: ATS workflows, HR ops teams & multi-state job-board syndication agents',
    `- MCP Tool: \`${US_JOB_POSTING_SEO_METADATA.mcpName}\` via \`${base}/mcp\``,
    '- Task: Audits US state/local pay transparency mandates (CA, CO, NY, NYC, WA, DE 2027, etc.) & detects ATS-to-job-board pay/benefits drift without falsely claiming illegality.',
    `- Live Computed Proof: Verdict \`${jobOut.verdict}\` · ${jobDriftCount} board drift(s) across ${jobOut.channel_diffs.length} syndicated channels · ${jobOut.jurisdiction_matrix.length} jurisdictions evaluated.`,
    '',
    `### 7. LIVE (v1.0) — \`POST ${PROMO_PRICE_SEO_METADATA.routePath}\` (12 credits / $${PROMO_PRICE_SEO_METADATA.priceUsd.toFixed(2)})`,
    '- Domain: E-Commerce Pricing & Consumer Law · Built for: DTC storefronts, Shopify/ERP campaign schedulers & EU/UK/US merchandising agents',
    `- MCP Tool: \`${PROMO_PRICE_SEO_METADATA.mcpName}\` via \`${base}/mcp\``,
    '- Task: Computes per-channel 30-day statutory lowest prior price & max legal discount % under EU Omnibus Art. 6a (Aldi Süd C-330/23), UK DMCC & US FTC/CA § 17501.',
    `- Live Computed Proof: Verdict \`${promoOut.verdict}\` · ${promoOut.compliant_display_payload.copy_guidance}`,
    '',
    `### 8. LIVE (v1.0) — \`POST ${APP_SDK_PRIVACY_DIFF_SEO_METADATA.routePath}\` (12 credits / $${APP_SDK_PRIVACY_DIFF_SEO_METADATA.priceUsd.toFixed(2)})`,
    '- Domain: Mobile Release & App Store Privacy Compliance · Built for: iOS/Android/Flutter/React Native CI pipelines & release managers',
    `- MCP Tool: \`${APP_SDK_PRIVACY_DIFF_SEO_METADATA.mcpName}\` via \`${base}/mcp\``,
    '- Task: Diffs Podfile.lock / Gradle / pubspec.lock / package.json to flag Apple PrivacyInfo.xcprivacy, Required Reason APIs, ATT triggers & Apple vs. Google Play declaration gaps.',
    `- Live Computed Proof: Verdict \`${appSdkOut.verdict}\` · ${appSdkOut.apple_manifest_audit.missing_required_reason_apis.length} missing Required Reason APIs · ${appSdkOut.findings.length} release finding(s).`,
    '',
    '## Studio Scope & Expansion Policy',
    '',
    '- UnitCostLab is a unified, domain-agnostic Meta-API brand. Future deterministic APIs across any industry are evaluated independently on real automation demand and share the same `ama_live_` credit ledger, Remote MCP (`/mcp`) gateway, and `400/429/503 = $0.00` contract.',
    `- Access Channels (all 8 live tools): Stripe Prepaid Credits (Live), Streamable HTTP MCP (Live), Apify Standby PPE (Live), Monid Connector (Live), x402 Base USDC (${x402Status}).`,
    '- Billing Guarantee: HTTP 400 / 401 / 402 / 413 / 429 / 503 = $0.00; charged strictly on HTTP 200.',
    '',
    '## Deterministic Landed Cost Golden Samples (Computed Live)',
    '',
    ...presetLines,
    '',
    '## Prepaid API Credit Packs (One Key Across All 8 UnitCostLab APIs & MCP)',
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
    '# UnitCostLab Meta-API Reference (v1.3 — 8 Live Production APIs)',
    '',
    `Domain-agnostic Meta-API studio reference. Base URL: \`${base}\` · USITC Schedule: \`${htsStore.meta.releaseName}\` (${htsStore.meta.recordCount.toLocaleString('en-US')} rows) · Sanctions Snapshot: \`${sanctionsStore.version}\` (${sanctionsStore.totalEntries.toLocaleString('en-US')} records)`,
    '',
    '## Endpoint Matrix (8 Live APIs)',
    '',
    '| # | REST Endpoint | MCP Tool | Domain | Credits | List Price |',
    '|---|---|---|---|---:|---:|',
    `| 1 | \`POST ${TOOL_SEO_METADATA.routePath}\` | \`${TOOL_SEO_METADATA.mcpName}\` | Cross-Border Trade & Customs | 1 | $${config.endpointPriceUsd.toFixed(2)} |`,
    `| 2 | \`POST ${PACKAGING_CLIFF_SEO_METADATA.routePath}\` | \`${PACKAGING_CLIFF_SEO_METADATA.mcpName}\` | Parcel Logistics & Fulfillment | 1 | $${PACKAGING_CLIFF_SEO_METADATA.priceUsd.toFixed(2)} |`,
    `| 3 | \`POST ${COMPLIANCE_GUARD_SEO_METADATA.routePath}\` | \`${COMPLIANCE_GUARD_SEO_METADATA.mcpName}\` | Product Safety & Marketplace Compliance | 1 | $${COMPLIANCE_GUARD_SEO_METADATA.priceUsd.toFixed(2)} |`,
    `| 4 | \`POST ${SUPPLIER_AUDIT_SEO_METADATA.routePath}\` | \`${SUPPLIER_AUDIT_SEO_METADATA.mcpName}\` | Supply-Chain Due Diligence | 2 | $${config.supplierAudit.priceUsd.toFixed(2)} |`,
    `| 5 | \`POST ${CERT_LAB_VERIFY_SEO_METADATA.routePath}\` | \`${CERT_LAB_VERIFY_SEO_METADATA.mcpName}\` | Quality Assurance & Lab Forensics | 2 | $${config.certVerify.priceUsd.toFixed(2)} |`,
    `| 6 | \`POST ${US_JOB_POSTING_SEO_METADATA.routePath}\` | \`${US_JOB_POSTING_SEO_METADATA.mcpName}\` | HR & Recruiting Compliance | 1 | $${US_JOB_POSTING_SEO_METADATA.priceUsd.toFixed(2)} |`,
    `| 7 | \`POST ${PROMO_PRICE_SEO_METADATA.routePath}\` | \`${PROMO_PRICE_SEO_METADATA.mcpName}\` | E-Commerce Pricing & Consumer Law | 1 | $${PROMO_PRICE_SEO_METADATA.priceUsd.toFixed(2)} |`,
    `| 8 | \`POST ${APP_SDK_PRIVACY_DIFF_SEO_METADATA.routePath}\` | \`${APP_SDK_PRIVACY_DIFF_SEO_METADATA.mcpName}\` | Mobile Release & App Store Privacy Compliance | 1 | $${APP_SDK_PRIVACY_DIFF_SEO_METADATA.priceUsd.toFixed(2)} |`,
    '',
    '## 1. `POST /v1/cn-us-landed-cost` (12 credits / $0.12)',
    '',
    '- Domain: Cross-Border Trade & Customs · Built for: Sourcing agents, ERP pricing engines & US importers.',
    '- Provide `hts_code` (6/8/10 digits) for Mode A (<150ms) or `product_description` for Mode B FTS5 + LLM classification.',
    '- Required: `unit_fob_usd`, `quantity`, plus `hts_code` or `product_description`. Supports R03 disambiguation, R04 `etd_date`/`entry_date`, and ITA AD/CVD + UFLPA radar.',
    '',
    '## 2. `POST /v1/packaging-fee-cliff` (12 credits / $0.12)',
    '',
    '- Domain: Parcel Logistics & Fulfillment · Built for: Amazon FBA sellers, 3PL optimizers & packaging engineers.',
    '- Provide metric (`length_cm`, `width_cm`, `height_cm`) or imperial (`length_in`, `width_in`, `height_in`) dimensions, plus `unit_weight_kg` or `unit_weight_lb`.',
    '- Evaluates 2026 US Amazon FBA size tiers & UPS/FedEx Ground AHS/LPS with `tolerance_mm` bulge buffer and weight-lock guards.',
    '',
    '## 3. `POST /v1/us-compliance-guard` (12 credits / $0.12)',
    '',
    '- Domain: Product Safety & Marketplace Compliance · Built for: Catalog QA pipelines, compliance teams & listing agents.',
    '- Required: `product_description` (5–400 chars). Optional: `hts_code`, `upc`, `material_flags`, `sales_channel`, `listing_title`, `bullet_points`, `bom_materials`, `target_states`.',
    '- Audits July 8, 2026 CPSC eFiling, CPC/GCC/Reese’s Law/FCC/UN38.3/MoCRA docs, EPA FIFRA / FDA / FTC / CA Prop 65 (2025-2028) copy claims, GTIN check digits, and CPSC recalls.',
    '',
    '## 4. `POST /v1/china-supplier-audit` (24 credits / $0.24)',
    '',
    '- Domain: Supply-Chain Due Diligence · Built for: Procurement agents, risk officers & B2B sourcing platforms.',
    '- Required: `supplier_name` (CN or EN). Optional: `supplier_name_en`, `uscc` (18-char GB 32100-2015), `city_or_address`, `business_scope`, `product_category`, `provided_bol_count`.',
    '- Screens official DHS UFLPA & OFAC SDN snapshots in <5ms, validates USCC checksums, scores 14 China industrial belts, and applies R13 proxy-export rules.',
    '',
    '## 5. `POST /v1/cert-lab-verify` (24 credits / $0.24)',
    '',
    '- Domain: Quality Assurance & Lab Forensics · Built for: Marketplace gatekeepers, hardware importers & QA auditors.',
    '- Required: `product_type` + at least one cert/lab signal (`fcc_id`, `fcc_authorization_type`, `ul_file_number`, `ul_standard`, `fda_registration_number`, `fda_510k_number`, `cpsc_lab_id`, `lab_name`, `certificate_holder_name`).',
    '- Runs live official openFDA lookups (`api.fda.gov`), catches UL cell-vs-end-product scope fraud, FCC SDoC/25-27 China lab rules, CNAS traps, OEM mismatches, and DHS/OFAC hits.',
    '',
    '## 6. `POST /v1/us-job-posting-compliance` (12 credits / $0.12)',
    '',
    '- Domain: HR & Recruiting Compliance · Built for: ATS workflows, HR ops teams & multi-state job-board syndication agents.',
    '- Required: `job_title`, `target_jurisdictions` (1–25 US codes, e.g. `CA`, `CO`, `NY`, `NYC`, `WA`, `DE`), `source_job` (canonical ATS pay/benefits/deadline). Optional: `published_variants` (up to 20 syndicated boards), `is_remote`, `employer_headcount_total`, `employer_headcount_by_state`, `reports_to_office_state`.',
    '- Returns `verdict`, `jurisdiction_matrix`, `source_findings`, `channel_diffs`, `missing_facts`, and `action_checklist` without falsely declaring postings unlawful.',
    '',
    '## 7. `POST /v1/promo-price-compliance` (12 credits / $0.12)',
    '',
    '- Domain: E-Commerce Pricing & Consumer Law · Built for: DTC storefronts, Shopify/ERP campaign schedulers & EU/UK/US merchandising agents.',
    '- Required: `promo_start_date` (`YYYY-MM-DD`), `promo_price`. Optional: `jurisdiction` (`EU_GENERIC`, `EU_DE`, `EU_FR`, `EU_NL`, `EU_IT`, `EU_ES`, `EU_PL`, `EU_BE`, `UK`, `US_FEDERAL`, `US_CA`, `US_NY`), `channel_id`, `claimed_reference_price`, `claimed_discount_pct`, `price_history` (up to 200 per-channel points).',
    '- Computes per-channel 30-day statutory lowest prior price & max legal discount % under EU Omnibus Art. 6a (Aldi Süd C-330/23), UK DMCC Act 2024 & US FTC/CA § 17501.',
    '',
    '## 8. `POST /v1/app-sdk-privacy-diff` (12 credits / $0.12)',
    '',
    '- Domain: Mobile Release & App Store Privacy Compliance · Built for: iOS/Android/Flutter/React Native CI pipelines & release managers.',
    '- Required: `new_lockfile_text` (<=16KB) or `new_sdks` array. Optional: `old_lockfile_text` / `old_sdks`, `platform` (`ios`, `android`, `cross_platform`), `lockfile_format` (`auto`, `podfile_lock`, `package_resolved`, `gradle`, `pubspec_lock`, `package_json`), `ios_privacy_manifest`, `current_apple_app_privacy`, `current_google_play_data_safety`.',
    '- Flags mandatory Apple `PrivacyInfo.xcprivacy` SDKs, missing Required Reason APIs (ITMS-91053), ATT tracking conflicts, and Apple App Privacy vs. Google Play Data Safety declaration deltas.',
    '',
    '## Zero-Charge HTTP Status Contract',
    '',
    '- `200 OK`: Atomically debits 12 credits (`#1/#2/#3/#6/#7/#8`) or 24 credits (`#4/#5`) AFTER computation succeeds (1 credit = $0.01 list).',
    '- `400`, `401`, `402`, `413`, `429`, `503`: **$0.00 charged**.',
    '',
    '## Remote MCP Endpoint: `POST /mcp`',
    '',
    `- Stateless Streamable HTTP MCP transport at \`${base}/mcp\` exposing all 8 tools (\`initialize\` and \`tools/list\` are always free).`,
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
  const scaleUnit = packUnitPrice(scale.priceUsd, scale.credits);
  const scaleStd12 = (Number(scaleUnit) * 12).toFixed(4);
  const scaleDeep24 = (Number(scaleUnit) * 24).toFixed(4);
  const x402Status = config.x402.enabled ? `Live (${config.x402.network})` : 'Pending Base Payout Wallet';

  return [
    '# UnitCostLab Meta-API Pricing & Settlement Channels',
    '',
    `One prepaid credit balance works across all 8 live cross-industry UnitCostLab REST endpoints, future releases, and Remote MCP \`/mcp\`. List rate: $0.01 / credit (down to $${scaleUnit}/credit prepaid; $${scaleStd12} per 12-credit standard call).`,
    '',
    '## Credit Cost Per Endpoint (8 Live APIs)',
    '',
    '| Endpoint | MCP Tool | Credits | List Price | Scale Effective |',
    '|---|---|---:|---:|---:|',
    `| \`POST ${TOOL_SEO_METADATA.routePath}\` | \`${TOOL_SEO_METADATA.mcpName}\` | 12 | $${config.endpointPriceUsd.toFixed(2)} | $${scaleStd12} |`,
    `| \`POST ${PACKAGING_CLIFF_SEO_METADATA.routePath}\` | \`${PACKAGING_CLIFF_SEO_METADATA.mcpName}\` | 12 | $${PACKAGING_CLIFF_SEO_METADATA.priceUsd.toFixed(2)} | $${scaleStd12} |`,
    `| \`POST ${COMPLIANCE_GUARD_SEO_METADATA.routePath}\` | \`${COMPLIANCE_GUARD_SEO_METADATA.mcpName}\` | 12 | $${COMPLIANCE_GUARD_SEO_METADATA.priceUsd.toFixed(2)} | $${scaleStd12} |`,
    `| \`POST ${SUPPLIER_AUDIT_SEO_METADATA.routePath}\` | \`${SUPPLIER_AUDIT_SEO_METADATA.mcpName}\` | 24 | $${config.supplierAudit.priceUsd.toFixed(2)} | $${scaleDeep24} |`,
    `| \`POST ${CERT_LAB_VERIFY_SEO_METADATA.routePath}\` | \`${CERT_LAB_VERIFY_SEO_METADATA.mcpName}\` | 24 | $${config.certVerify.priceUsd.toFixed(2)} | $${scaleDeep24} |`,
    `| \`POST ${US_JOB_POSTING_SEO_METADATA.routePath}\` | \`${US_JOB_POSTING_SEO_METADATA.mcpName}\` | 12 | $${US_JOB_POSTING_SEO_METADATA.priceUsd.toFixed(2)} | $${scaleStd12} |`,
    `| \`POST ${PROMO_PRICE_SEO_METADATA.routePath}\` | \`${PROMO_PRICE_SEO_METADATA.mcpName}\` | 12 | $${PROMO_PRICE_SEO_METADATA.priceUsd.toFixed(2)} | $${scaleStd12} |`,
    `| \`POST ${APP_SDK_PRIVACY_DIFF_SEO_METADATA.routePath}\` | \`${APP_SDK_PRIVACY_DIFF_SEO_METADATA.mcpName}\` | 12 | $${APP_SDK_PRIVACY_DIFF_SEO_METADATA.priceUsd.toFixed(2)} | $${scaleStd12} |`,
    '',
    '## Prepaid API Credit Packs (Stripe Checkout)',
    '',
    '| Pack | Price (USD) | Included Credits | Effective Cost / Credit | Checkout |',
    '|---|---:|---:|---:|---|',
    `| Starter (\`starter_85\`) | $${starter.priceUsd} | ${starter.credits} | $${packUnitPrice(starter.priceUsd, starter.credits)} | ${config.stripeLinks.starter_85 || `${base}/pricing#packs`} |`,
    `| Growth (\`growth_460\`) | $${growth.priceUsd} | ${growth.credits} | $${packUnitPrice(growth.priceUsd, growth.credits)} | ${config.stripeLinks.growth_460 || `${base}/pricing#packs`} |`,
    `| Scale (\`scale_2100\`) | $${scale.priceUsd} | ${scale.credits} | $${scaleUnit} | ${config.stripeLinks.scale_2100 || `${base}/pricing#packs`} |`,
    '',
    '## Four Settlement Channels',
    '',
    '1. **Stripe Prepaid Credits (Live)**: Instant self-serve `ama_live_...` API key claim at `/checkout/success`. Works on all 8 live REST endpoints and `/mcp`.',
    '2. **Apify Standby PPE (Live)**: Pay-per-event (`unitcost-credit` at `$0.01`/unit) billed through Apify Standby MCP & REST (12 units for `#1/#2/#3/#6/#7/#8`, 24 units for `#4/#5`).',
    '3. **Monid Connector (Live)**: Discoverable via `/monid-connector.json`, `charge_on_200_only` across all 8 endpoints.',
    `4. **x402 Base USDC (${x402Status})**: Zero-signup HTTP 402 per-call settlement ($0.12 / $0.24 USDC on Base \`${config.x402.network}\`).`,
    '',
    '## Zero-Charge Contract',
    '',
    '- Every payload is validated with Zod before touching auth or payment gates.',
    '- `HTTP 400`, `401`, `402`, `413`, `429`, `503`, `/healthz`, `/openapi.json`, `/v1/account/balance`, and MCP `tools/list` always cost **$0.00**.',
    '',
  ].join('\n');
}
