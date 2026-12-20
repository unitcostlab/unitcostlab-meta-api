import { z } from 'zod';
import { createRecipeCallScope, RecipeUpstreamError } from '../core/monid-recipes.js';
import { normalizeEntityName } from '../tools/china-supplier-audit/sanctions-store.js';
import {
  asArray,
  asRecord,
  assertMultiSourceQuorum,
  defineRecipe,
  parseAnyNumber,
  pickString,
  RecipeMetaSchema,
  RecipeSourceReceiptSchema,
  round2,
  truncateStr,
} from './types.js';

const CAP_USD = 0.18;
const MAX_PAYLOAD_BYTES = 4096;

const USCC_ALPHABET = '0123456789ABCDEFGHJKLMNPQRTUWXY';
const USCC_WEIGHTS = [1, 3, 9, 27, 19, 26, 16, 17, 20, 29, 25, 13, 8, 24, 10, 30, 28];
const PROVINCE_BELTS: Record<string, string> = {
  '31': 'Shanghai (Yangtze Delta)',
  '32': 'Jiangsu (Electronics/Machinery Belt)',
  '33': 'Zhejiang (Yiwu/Ningbo Consumer Goods Belt)',
  '35': 'Fujian (Footwear/Apparel/Stone Belt)',
  '37': 'Shandong (Industrial/Auto Parts Belt)',
  '44': 'Guangdong (Pearl River Delta Electronics/Hardware Belt)',
  '65': 'Xinjiang (HIGH UFLPA SCRUTINY REGION)',
};
const TRADING_CO_RE = /\b(trading|import|export|international|supply chain|commerce|e-commerce|trade)\b|(贸易|进出口|供应链|商贸|国际贸易)/i;
const FACTORY_RE = /\b(manufacturing|factory|industrial|technology|electronics|plastics|hardware|machinery|textile)\b|(制造|实业|工厂|精密|五金|科技|塑胶|电子|机械)/i;

const inputSchema = z.strictObject({
  supplier_name: z.string().trim().min(2).max(160)
    .describe('English or Chinese legal name of the China supplier/factory (e.g. "Shenzhen Anker Innovations Co., Ltd.").'),
  product_keyword_cn: z.string().trim().min(1).max(100)
    .describe('Chinese product keyword to cross-check real 1688 factory wholesale listings (e.g. "氮化镓充电器").'),
  uscc: z.string().trim().toUpperCase().regex(/^[0-9A-Z]{18}$/).optional()
    .describe('Optional 18-character China Unified Social Credit Code (USCC) for checksum & province industrial-belt validation.'),
  alibaba_1688_url: z.string().trim().url().optional()
    .describe('Optional specific 1688 offer URL to inspect exact tier pricing and MOQ.'),
  linkedin_slug: z.string().trim().min(2).max(100).optional()
    .describe('Optional LinkedIn company slug override if different from supplier_name.'),
  declared_payee_name: z.string().trim().min(2).max(160).optional()
    .describe('Optional bank beneficiary / payee name on the proforma invoice to detect offshore or unrelated-payee wire risk.'),
  declared_manufacturer_name: z.string().trim().min(2).max(160).optional()
    .describe('Optional claimed producing factory name when different from the exporting supplier.'),
});

const outputSchema = z.object({
  verdict: z.enum([
    'VERIFIED_EXPORT_FACTORY',
    'LIKELY_TRADING_MIDDLEMAN',
    'UNVERIFIED_THIN_FOOTPRINT',
    'SANCTIONS_OR_UFLPA_HOLD',
    'LIMITED_EVIDENCE',
  ]),
  supplier_name: z.string(),
  summary: z.string(),
  customs_and_identity: z.object({
    tendata_entity_matches: z.number().int(),
    customs_export_rows_12m: z.number().int().nullable(),
    uscc_valid_checksum: z.boolean().nullable(),
    uscc_province_belt: z.string().nullable(),
    entity_type_signal: z.enum(['factory_indicator', 'trading_company_indicator', 'mixed_or_unclear']),
    linkedin_employees: z.number().int().nullable(),
  }),
  factory_1688_footprint: z.object({
    offers_1688_found: z.number().int(),
    median_1688_price_cny: z.number().nullable(),
    detail_moq: z.number().int().nullable(),
  }),
  compliance_screening: z.object({
    sanctions_hit: z.boolean(),
    matched_lists: z.array(z.string()).max(6),
    uflpa_region_flag: z.boolean(),
  }),
  counterparty_roles: z.object({
    contracting_entity: z.string(),
    declared_payee: z.string().nullable(),
    payee_matches_supplier: z.boolean().nullable(),
    exporter_entity_matched: z.boolean(),
    declared_manufacturer: z.string().nullable(),
    unresolved_links: z.array(z.string()).max(4),
    conflict_veto: z.boolean(),
  }).optional(),
  risk_flags: z.array(z.string()).max(6),
  limitations: z.array(z.string()).max(6),
  sources: z.array(RecipeSourceReceiptSchema).max(8),
  meta: RecipeMetaSchema,
});

function verifyUsccChecksum(code: string): boolean {
  if (!/^[0-9A-HJ-NPQRTUWXY]{18}$/.test(code)) return false;
  let sum = 0;
  for (let i = 0; i < 17; i++) {
    const idx = USCC_ALPHABET.indexOf(code[i]!);
    if (idx < 0) return false;
    sum += idx * USCC_WEIGHTS[i]!;
  }
  const expectedIdx = (31 - (sum % 31)) % 31;
  return USCC_ALPHABET[expectedIdx] === code[17];
}

export const r38 = defineRecipe({
  id: 'R38',
  slug: 'china-factory-export-truth-deep',
  mcpName: 'audit_china_factory_export_truth_deep',
  shortLabel: 'China Factory Truth Pack',
  title: 'Deep China Factory Customs, 1688 & Sanctions Penetration Pack',
  domain: 'Global Sourcing & Supply-Chain KYB',
  audience: 'Global procurement directors, compliance teams, and importers wiring >$25k POs',
  matrixGroup: 'trade-sourcing',
  creditsPerCall: 85,
  upstreamCostCapUsd: CAP_USD,
  latencyTarget: '8–28s live customs × 1688 × LinkedIn × UFLPA pack',
  maxPayloadBytes: MAX_PAYLOAD_BYTES,
  tags: ['recipes', 'executive', 'china-factory', 'customs', 'tendata', '1688', 'uflpa', 'sanctions'],
  requiredIngredients: ['tendata_company_list', 'tendata_row_count', 'alibaba1688_search', 'linkedin_company'],
  optionalIngredients: ['alibaba1688_detail'],
  freeSources: ['DHS UFLPA/OFAC/BIS CSL Sanctions Store', 'GB 32100-2015 USCC Checksum & Industrial-Belt Verifier'],
  description: 'Penetrates China factory claims by fusing Tendata customs export rows, 1688 wholesale pricing, LinkedIn headcount, USCC checksum/belt validation and DHS UFLPA/OFAC screening.',
  inputExample: {
    supplier_name: 'Shenzhen Anker Innovations Co., Ltd.',
    product_keyword_cn: '氮化镓充电器',
    uscc: '914403005879045692',
  },
  inputSchema,
  outputSchema,
  discoverability: {
    slug: 'china-factory-export-truth-deep',
    mcpName: 'audit_china_factory_export_truth_deep',
    useWhen: 'Use before wiring large deposits to a China factory to verify customs exports, middleman risk, 1688 pricing and UFLPA/OFAC sanctions.',
    minimumInput: 'Requires supplier_name and product_keyword_cn (optional uscc, alibaba_1688_url).',
    valueAndOutput: 'Fuses Tendata exports, 1688 wholesale medians, LinkedIn staff, USCC checksum and UFLPA/OFAC lists into a factory verdict.',
    scopeBoundary: 'Not for general Western B2B due diligence or US retail MAP violation audits.',
    llmsRoutingTask: 'Verify a China factory via live Tendata customs exports, 1688 wholesale pricing, USCC checksum and DHS UFLPA/OFAC sanctions',
    registryTitle: 'China Factory Customs, 1688 & UFLPA Truth Pack | UnitCostLab',
    registryDescription: 'Tendata customs × 1688 wholesale × LinkedIn × USCC × UFLPA/OFAC factory audit — $0.85/call.',
  },
  async execute(runtime, input) {
    if (!runtime.recipeRunner) {
      throw new RecipeUpstreamError('Monid recipe runner is not configured.');
    }
    const startedAt = Date.now();
    const scope = createRecipeCallScope({
      runner: runtime.recipeRunner,
      cache: runtime.recipeCache,
      maxUpstreamCostUsd: CAP_USD,
    });

    const endDate = new Date().toISOString().slice(0, 10);
    const startDate = new Date(Date.now() - 365 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
    const slug = input.linkedin_slug
      ?? input.supplier_name
        .toLowerCase()
        .replace(/\b(co|ltd|limited|inc|corp|corporation|shenzhen|guangzhou|shanghai|ningbo|yiwu)\b/g, '')
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '');

    const [tdListRes, tdCountRes, f1688Res, f1688DetailRes, liRes] = await Promise.all([
      scope.callMonid('tendata_company_list', { name: input.supplier_name, pageNo: 1, pageSize: 5 }, { required: false }),
      scope.callMonid('tendata_row_count', { catalog: 'exports', startDate, endDate, exporter: input.supplier_name }, { required: false }),
      scope.callMonid('alibaba1688_search', { keyword: input.product_keyword_cn, sort: 'popular', limit: 20 }, { required: false }),
      input.alibaba_1688_url
        ? scope.callMonid('alibaba1688_detail', { url: input.alibaba_1688_url }, { required: false })
        : Promise.resolve(null),
      slug
        ? scope.callMonid('linkedin_company', { company: slug }, { required: false })
        : Promise.resolve(null),
    ]);

    if (!tdListRes && !tdCountRes && !f1688Res && !liRes) {
      throw new RecipeUpstreamError('All live Tendata, 1688 and LinkedIn factory feeds failed ($0.00 charged).');
    }
    assertMultiSourceQuorum(scope, 2, 'R38 china-factory-export-truth-deep');

    const tdListRec = asRecord(asRecord(tdListRes?.value)?.data) ?? asRecord(tdListRes?.value);
    const tdEntities = asArray(
      tdListRec?.list ?? tdListRec?.records ?? tdListRec?.companies ?? tdListRec?.items ?? tdListRec?.rows ?? tdListRec?.results ?? tdListRes?.value,
    );

    const tdCountRec = asRecord(asRecord(tdCountRes?.value)?.data) ?? asRecord(tdCountRes?.value);
    const rawCount = parseAnyNumber(tdCountRec?.count ?? tdCountRec?.total ?? tdCountRec?.rowCount);
    const count = rawCount !== null && Number.isInteger(rawCount) && rawCount >= 0 ? rawCount : null;

    const f1688Rec = asRecord(f1688Res?.value);
    const f1688Rows = asArray(f1688Rec?.results ?? f1688Rec?.items ?? f1688Rec?.products ?? f1688Rec?.data ?? f1688Res?.value)
      .map((r) => asRecord(r))
      .filter((r): r is Record<string, unknown> => Boolean(r));
    const prices1688 = f1688Rows
      .map((r) => parseAnyNumber(r.price_cny ?? r.price_min ?? r.price ?? r.unit_price))
      .filter((n): n is number => n !== null && n > 0)
      .sort((a, b) => a - b);
    const median1688 = prices1688.length > 0 ? round2(prices1688[Math.floor(prices1688.length / 2)]!) : null;

    const detailRec = asRecord(asRecord(f1688DetailRes?.value)?.data) ?? asRecord(f1688DetailRes?.value);
    const detailMoq = parseAnyNumber(detailRec?.moq ?? detailRec?.min_order_quantity);

    const liRec = asRecord(asRecord(liRes?.value)?.company) ?? asRecord(asRecord(liRes?.value)?.data) ?? asRecord(liRes?.value);
    const liName = pickString(liRec, ['name', 'company_name']);
    const liEmployees = parseAnyNumber(liRec?.employee_count ?? liRec?.employeeCount ?? liRec?.staff_count ?? liRec?.staffCount);

    // Local USCC + Sanctions + UFLPA verification
    const usccValid = input.uscc ? verifyUsccChecksum(input.uscc) : null;
    const provinceCode = input.uscc ? input.uscc.slice(2, 4) : null;
    const provinceBelt = provinceCode ? (PROVINCE_BELTS[provinceCode] ?? `Province code ${provinceCode}`) : null;
    const uflpaFlag =
      provinceCode === '65' ||
      /xinjiang|urumqi|kashgar|新疆|乌鲁木齐/i.test(
        [input.supplier_name, input.declared_payee_name ?? '', input.declared_manufacturer_name ?? ''].join(' '),
      );

    const screenNames = [
      input.supplier_name,
      liName,
      input.declared_payee_name,
      input.declared_manufacturer_name,
    ].filter((s): s is string => Boolean(s && s.length >= 2));
    const matchedLists = new Set<string>();
    const hits = runtime.sanctionsStore.screen(screenNames);
    for (const h of hits) {
      if (h.match_score >= 0.85) matchedLists.add(h.list);
    }
    scope.recordSource({
      source: `unitcostlab:sanctions_${runtime.sanctionsStore.version}`,
      kind: 'local_rules',
      status: 'OK',
      cost_usd: 0,
    });

    const isTrading = TRADING_CO_RE.test(input.supplier_name);
    const isFactory = FACTORY_RE.test(input.supplier_name);
    const entitySignal: z.infer<typeof outputSchema>['customs_and_identity']['entity_type_signal'] =
      isTrading && !isFactory ? 'trading_company_indicator' : isFactory && !isTrading ? 'factory_indicator' : 'mixed_or_unclear';

    // 4-role counterparty reconciliation (contracting supplier, payee, customs exporter, manufacturer)
    const normSupplier = normalizeEntityName(input.supplier_name);
    const matchesSupplier = (candidate: string): boolean => {
      const norm = normalizeEntityName(candidate);
      if (!norm || !normSupplier) return false;
      return norm === normSupplier;
    };
    const payeeMatchesSupplier = input.declared_payee_name ? matchesSupplier(input.declared_payee_name) : null;
    const manufacturerMatchesSupplier = input.declared_manufacturer_name ? matchesSupplier(input.declared_manufacturer_name) : null;
    const sameEntity = (record: Record<string, unknown> | null, keys: string[]) => {
      const name = pickString(record, keys);
      const uscc = pickString(record, ['uscc', 'unified_social_credit_code']);
      return !!name && matchesSupplier(name) && (!uscc || !input.uscc || uscc.toUpperCase() === input.uscc);
    };
    const entities = tdEntities.map(asRecord).filter((e) => sameEntity(e, ['company_name', 'companyName', 'name', 'exporter']));
    const exporterEntityMatched = entities.length > 0;
    const countLinked = exporterEntityMatched && sameEntity(tdCountRec, ['exporter', 'exporter_name', 'company_name']);
    const exportRows = countLinked ? count : null;
    const manufacturerVerified = [detailRec, ...f1688Rows].some((row) =>
      sameEntity(row, ['manufacturer_name', 'manufacturer', 'factory_name']) ||
      (row?.is_manufacturer === true && sameEntity(row, ['company_name', 'supplier_name'])));
    const linkedinMatched = liName && matchesSupplier(liName);
    const unresolvedLinks: string[] = [];
    if (payeeMatchesSupplier === false) unresolvedLinks.push('payee_mismatch_with_supplier');
    if (manufacturerMatchesSupplier === false) unresolvedLinks.push('manufacturer_unlinked_to_exporter');
    if (!manufacturerVerified) unresolvedLinks.push('independent_manufacturer_evidence_missing');
    if ((count ?? 0) > 0 && !countLinked) unresolvedLinks.push('export_count_unlinked_to_verified_entity');
    const conflictVeto = matchedLists.size > 0 || uflpaFlag || payeeMatchesSupplier === false;

    const riskFlags: string[] = [];
    if (matchedLists.size > 0) riskFlags.push(`Sanctions/restricted list match: ${[...matchedLists].join(', ')}.`);
    if (uflpaFlag) riskFlags.push('Xinjiang / UFLPA high-scrutiny provenance indicator detected.');
    if (payeeMatchesSupplier === false) riskFlags.push('Payee mismatch veto: declared beneficiary differs from supplier entity; hold wire pending bank-ownership verification.');
    if (manufacturerMatchesSupplier === false) riskFlags.push('Declared manufacturer differs from contracting supplier; factory-to-exporter link unverified.');
    if ((count ?? 0) >= 5 && !countLinked) riskFlags.push('Customs export count is unlinked to a verified Tendata legal entity; cannot certify direct factory.');
    if (usccValid === false) riskFlags.push('Supplied 18-char USCC failed GB 32100-2015 checksum validation.');
    if (entitySignal === 'trading_company_indicator') riskFlags.push('Legal name indicates trading middleman rather than direct manufacturer.');
    if (exportRows === 0) riskFlags.push('Zero direct 12-month customs export rows matched under this legal name.');

    let verdict: z.infer<typeof outputSchema>['verdict'] = 'UNVERIFIED_THIN_FOOTPRINT';
    if (matchedLists.size > 0 || uflpaFlag) {
      verdict = 'SANCTIONS_OR_UFLPA_HOLD';
    } else if (!tdListRes && !tdCountRes && !f1688Res) {
      verdict = 'LIMITED_EVIDENCE';
    } else if (entitySignal === 'trading_company_indicator') {
      verdict = 'LIKELY_TRADING_MIDDLEMAN';
    } else if (
      (exportRows ?? 0) >= 5 &&
      exporterEntityMatched && manufacturerVerified &&
      usccValid !== false &&
      payeeMatchesSupplier !== false &&
      manufacturerMatchesSupplier !== false
    ) {
      verdict = 'VERIFIED_EXPORT_FACTORY';
    }

    const limitations: string[] = [];
    if (!input.uscc) limitations.push('No 18-char USCC supplied; checksum and provincial industrial-belt match skipped.');
    if (exportRows === null) limitations.push('Tendata customs export count unavailable for exact legal-name spelling.');
    limitations.push('Factories exporting via agents/Hong Kong shells may show low direct Tendata bills of lading; request original BL copies.');

    const summary = truncateStr(
      `China factory audit (${input.supplier_name}): ${verdict}. 12m customs rows=${exportRows ?? 'n/a'}, 1688 offers=${f1688Rows.length} (median ¥${median1688 ?? '?'}), sanctions=${matchedLists.size > 0 || uflpaFlag ? 'FLAGGED' : 'clear'}.`,
      360,
    );

    const output = outputSchema.parse({
      verdict,
      supplier_name: input.supplier_name,
      summary,
      customs_and_identity: {
        tendata_entity_matches: entities.length,
        customs_export_rows_12m: exportRows,
        uscc_valid_checksum: usccValid,
        uscc_province_belt: provinceBelt,
        entity_type_signal: entitySignal,
        linkedin_employees: linkedinMatched && liEmployees !== null ? Math.round(liEmployees) : null,
      },
      factory_1688_footprint: {
        offers_1688_found: f1688Rows.length,
        median_1688_price_cny: median1688,
        detail_moq: detailMoq !== null ? Math.round(detailMoq) : null,
      },
      compliance_screening: {
        sanctions_hit: matchedLists.size > 0,
        matched_lists: [...matchedLists].slice(0, 6),
        uflpa_region_flag: uflpaFlag,
      },
      counterparty_roles: {
        contracting_entity: truncateStr(input.supplier_name, 80),
        declared_payee: input.declared_payee_name ? truncateStr(input.declared_payee_name, 80) : null,
        payee_matches_supplier: payeeMatchesSupplier,
        exporter_entity_matched: exporterEntityMatched,
        declared_manufacturer: input.declared_manufacturer_name ? truncateStr(input.declared_manufacturer_name, 80) : null,
        unresolved_links: unresolvedLinks.slice(0, 4),
        conflict_veto: conflictVeto,
      },
      risk_flags: riskFlags.slice(0, 6),
      limitations: limitations.slice(0, 6),
      sources: scope.receipts.slice(0, 8),
      meta: {
        recipe_id: 'R38',
        schema_version: '1.0',
        generated_at: new Date().toISOString(),
        latency_ms: Math.max(0, Date.now() - startedAt),
        upstream_cost_usd: scope.upstreamCostUsd,
        upstream_cost_cap_usd: CAP_USD,
        cache_hits: scope.cacheHits,
        sources_succeeded: scope.receipts.filter((r) => r.status === 'OK' || r.status === 'CACHED').length,
        sources_total: scope.receipts.length,
      },
    });

    return {
      output,
      upstreamCostUsd: scope.upstreamCostUsd,
      responseBytes: Buffer.byteLength(JSON.stringify(output), 'utf8'),
    };
  },
});
