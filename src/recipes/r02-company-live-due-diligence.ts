import { z } from 'zod';
import { createRecipeCallScope, RecipeUpstreamError } from '../core/monid-recipes.js';
import { DomainNotFoundError } from '../tools/cn-us-landed-cost/service.js';
import { normalizeEntityName } from '../tools/china-supplier-audit/sanctions-store.js';
import {
  asArray,
  asRecord,
  defineRecipe,
  normalizeDomainToken,
  parseAnyNumber,
  pickString,
  RecipeMetaSchema,
  RecipeSourceReceiptSchema,
  truncateStr,
} from './types.js';

export const R02InputSchema = z
  .strictObject({
    domain: z
      .string()
      .trim()
      .min(3)
      .max(180)
      .optional()
      .describe('Public company website domain to audit (e.g. cloudflare.com). Provide domain and/or company_name.'),
    company_name: z
      .string()
      .trim()
      .min(2)
      .max(160)
      .optional()
      .describe('Legal or trade name of the supplier/counterparty to verify across LinkedIn, sanctions & trade logs.'),
    country: z
      .string()
      .trim()
      .regex(/^[A-Z]{2}$/i, 'country must be a 2-letter ISO code.')
      .transform((v) => v.toUpperCase())
      .optional()
      .describe('Optional 2-letter ISO country code (e.g. CN, US, DE) for context and trade lookup.'),
    include_trade_signals: z
      .boolean()
      .default(true)
      .describe('Set true to probe zero-cost Tendata customs importer/exporter count when company_name is given.'),
    declared_payee_name: z
      .string()
      .trim()
      .min(2)
      .max(160)
      .optional()
      .describe('Optional bank beneficiary / payee name on the invoice to cross-check against the contracting company.'),
    declared_manufacturer_name: z
      .string()
      .trim()
      .min(2)
      .max(160)
      .optional()
      .describe('Optional claimed producing factory name when different from the contracting exporter.'),
  })
  .refine((v) => Boolean(v.domain || v.company_name), {
    message: 'Provide at least one of domain or company_name.',
  })
  .describe('Run live multi-source supplier/counterparty due diligence fusing LinkedIn, Similarweb, customs trade probes, DNS/RDAP, and DHS/OFAC sanctions.');

export const R02OutputSchema = z.object({
  verdict: z.enum(['PASS_LOW_RISK', 'VERIFY_CONFLICTS', 'HIGH_RISK_HOLD']),
  summary: z.string(),
  entity_profile: z.object({
    input_domain: z.string().nullable(),
    input_company_name: z.string().nullable(),
    linkedin_name: z.string().nullable(),
    linkedin_website_domain: z.string().nullable(),
    employee_count: z.number().int().nullable(),
    open_jobs_count: z.number().int().nullable(),
    monthly_web_visits: z.number().int().nullable(),
    global_web_rank: z.number().int().nullable(),
    customs_trade_rows: z.number().int().nullable(),
  }),
  infrastructure_and_sanctions: z.object({
    domain_age_days: z.number().int().nullable(),
    mx_valid: z.boolean().nullable(),
    spf_present: z.boolean().nullable(),
    dmarc_present: z.boolean().nullable(),
    sanctions_hit: z.boolean(),
    sanctions_lists: z.array(z.string()).max(6),
  }),
  cross_source_conflicts: z.array(z.string()).max(8),
  coverage_gaps: z.array(z.string()).max(8),
  counterparty_roles: z.object({
    contracting_entity: z.string(),
    declared_payee: z.string().nullable(),
    payee_matches_contracting: z.boolean().nullable(),
    exporter_verified_rows: z.number().int().nullable(),
    declared_manufacturer: z.string().nullable(),
    unresolved_links: z.array(z.string()).max(4),
    conflict_veto: z.boolean(),
  }).optional(),
  sources: z.array(RecipeSourceReceiptSchema),
  meta: RecipeMetaSchema,
});

function slugifyCompanyForLinkedIn(nameOrDomain: string): string {
  const clean = nameOrDomain
    .replace(/\.[a-z]{2,10}$/i, '')
    .toLowerCase()
    .replace(/\b(inc|llc|ltd|co|corp|corporation|limited|gmbh|pte)\b/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return clean || nameOrDomain.toLowerCase().replace(/[^a-z0-9]+/g, '');
}

export const r02CompanyLiveDueDiligence = defineRecipe({
  id: 'R02',
  slug: 'company-live-due-diligence',
  mcpName: 'audit_company_live_due_diligence',
  shortLabel: 'R02 Company Due Diligence',
  title: 'Company & Supplier Live Multi-Source Due Diligence Recipe',
  domain: 'B2B Counterparty & Supplier Verification',
  audience: 'Procurement agents, AP fraud teams, B2B marketplaces & KYB workflows',
  matrixGroup: 'trade-sourcing',
  creditsPerCall: 25,
  upstreamCostCapUsd: 0.025,
  latencyTarget: '2–6s live multi-source',
  maxPayloadBytes: 4096,
  tags: ['kyb', 'supplier', 'due-diligence', 'linkedin', 'similarweb', 'sanctions', 'rdap', 'monid-recipe'],
  requiredIngredients: ['linkedin_company', 'similarweb_overview'],
  optionalIngredients: ['linkedin_jobs', 'tendata_company_list', 'tendata_row_count'],
  freeSources: ['Live DNS (MX/SPF/DMARC)', 'Live RDAP Domain Age', 'DHS UFLPA & OFAC SDN Sanctions Store'],
  description:
    'Live multi-source B2B company and supplier due diligence combining Monid LinkedIn headcount/jobs, Similarweb traffic, zero-cost Tendata customs probes, DNS/RDAP domain posture, and DHS/OFAC sanctions screening.',
  inputExample: {
    domain: 'cloudflare.com',
    company_name: 'Cloudflare',
    country: 'US',
    include_trade_signals: true,
  },
  inputSchema: R02InputSchema,
  outputSchema: R02OutputSchema,
  discoverability: {
    slug: 'company-live-due-diligence',
    mcpName: 'audit_company_live_due_diligence',
    useWhen:
      'Use when vetting a B2B supplier, vendor or counterparty for KYB before wiring a deposit: LinkedIn headcount/hiring, web traffic, domain age, DNS SPF/DMARC, customs and OFAC/UFLPA sanctions.',
    minimumInput: 'Supply domain and/or company_name (optional country, include_trade_signals).',
    valueAndOutput:
      'Fuses LinkedIn, Similarweb, Tendata customs, RDAP & OFAC/UFLPA into a PASS/VERIFY/HOLD verdict.',
    scopeBoundary: 'Not wire approval; $0 HTTP 503 if feeds fail.',
    studioRouting: 'For ads use audit_competitor_ads_and_landing; for ASIN sourcing use analyze_amazon_asin_profit_compliance.',
    llmsRoutingTask: 'Live company & supplier due diligence: LinkedIn headcount/jobs, Similarweb traffic, customs & sanctions',
    registryTitle: 'Company & Supplier Live Due Diligence (LinkedIn + Traffic + Sanctions) | UnitCostLab',
    registryDescription: 'Verify a company via live LinkedIn, Similarweb, Tendata customs, RDAP & sanctions ($0.25/call).',
  },
  async execute(runtime, input) {
    const started = performance.now();
    const cleanDomain = input.domain ? normalizeDomainToken(input.domain) : null;
    if (input.domain && !cleanDomain) {
      throw new DomainNotFoundError('INVALID_INPUT', 'Invalid public domain supplied.', 400);
    }
    if (!runtime.recipeRunner) {
      throw new RecipeUpstreamError(
        'No live Monid company intelligence ingredients succeeded (configure RECIPE_MONID_*). Zero credits charged.',
      );
    }

    const scope = createRecipeCallScope({
      runner: runtime.recipeRunner,
      cache: runtime.recipeCache,
      maxUpstreamCostUsd: 0.025,
    });

    const companyQuery = input.company_name ?? cleanDomain!;
    const linkedinSlug = slugifyCompanyForLinkedIn(cleanDomain ?? input.company_name!);
    const endDate = new Date().toISOString().slice(0, 10);
    const startDate = new Date(Date.now() - 365 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

    // Parallel Stage: Monid ingredients + free official DNS/RDAP/Sanctions check
    const [liCompRes, liJobsRes, swRes, tdCompRes, tdCountRes, domainCheckRes] = await Promise.all([
      scope.callMonid('linkedin_company', { company: linkedinSlug }, { required: false }),
      scope.callMonid('linkedin_jobs', { q: companyQuery, page: 1 }, { required: false }),
      cleanDomain
        ? scope.callMonid('similarweb_overview', { domain: cleanDomain }, { required: false })
        : Promise.resolve(null),
      input.include_trade_signals && input.company_name
        ? scope.callMonid('tendata_company_list', { name: input.company_name, pageNo: 1, pageSize: 5 }, { required: false })
        : Promise.resolve(null),
      input.include_trade_signals && input.company_name
        ? scope.callMonid(
            'tendata_row_count',
            { catalog: 'exports', startDate, endDate, exporter: input.company_name },
            { required: false },
          )
        : Promise.resolve(null),
      cleanDomain
        ? runtime.entityDomainConsistencyService
            .check({
              claimed_entity_name: companyQuery,
              website_domain: cleanDomain,
              include_live_checks: true,
              include_website_probe: false,
              require_live_evidence: false,
              payee_or_beneficiary_name: input.declared_payee_name,
              previous_verified_payee_name: undefined,
              previous_verified_domain: undefined,
              claimed_certifications: [],
            })
            .catch(() => null)
        : Promise.resolve(null),
    ]);

    const monidLiveHits = [liCompRes, liJobsRes, swRes, tdCompRes, tdCountRes].filter(Boolean).length;
    if (monidLiveHits === 0) {
      throw new RecipeUpstreamError(
        'No live Monid company intelligence ingredients succeeded (configure RECIPE_MONID_*). Zero credits charged.',
      );
    }

    // Parse LinkedIn Company
    const liComp = asRecord(asRecord(liCompRes?.value)?.company) ?? asRecord(liCompRes?.value);
    const linkedinName = pickString(liComp, ['name', 'company_name', 'title']);
    const linkedinWebsiteRaw = pickString(liComp, ['website', 'website_url', 'websiteUrl', 'domain']);
    const linkedinWebsiteDomain = linkedinWebsiteRaw ? normalizeDomainToken(linkedinWebsiteRaw) : null;
    // Ignore presentation differences, but retain company suffixes and every legal-name token.
    const legalName = (name: string) => name.normalize('NFKC').toLowerCase()
      .replace(/[.。]/g, '').replace(/[\s,，]+/g, ' ').trim();
    const nameMatches = !!input.company_name && !!linkedinName && !!legalName(linkedinName) &&
      legalName(input.company_name) === legalName(linkedinName);
    const domainMatches = !!cleanDomain && linkedinWebsiteDomain === cleanDomain;
    if (!nameMatches && !domainMatches) {
      throw new RecipeUpstreamError('Cannot link the company profile to the requested name or domain.');
    }
    const employeeCountRaw = parseAnyNumber(
      liComp?.employee_count ??
        liComp?.employeeCount ??
        liComp?.staff_count ??
        liComp?.staffCount ??
        liComp?.employees ??
        liComp?.company_size,
    );
    const employeeCount = employeeCountRaw !== null ? Math.max(0, Math.round(employeeCountRaw)) : null;

    // Parse LinkedIn Jobs — litescrape:/linkedin/jobs matches keywords loosely across employers,
    // so filter rows by company name when the payload includes employer labels.
    const liJobsRec = asRecord(liJobsRes?.value);
    const liJobsArr = asArray(liJobsRec?.jobs ?? liJobsRec?.results ?? liJobsRec?.data ?? liJobsRes?.value);
    const expectedEmployers = new Set(
      [input.company_name, linkedinName]
        .map((s) => (s ? normalizeEntityName(s) : ''))
        .filter((s) => s.length >= 2),
    );
    const domainBrand = cleanDomain ? cleanDomain.split('.')[0]?.toLowerCase() ?? '' : '';
    const jobsWithEmployer = liJobsArr.filter((row) =>
      Boolean(pickString(asRecord(row), ['company', 'company_name', 'companyName', 'employer'])),
    );
    let openJobsCount: number | null = null;
    if (liJobsRes) {
      if (jobsWithEmployer.length > 0) {
        openJobsCount = jobsWithEmployer.filter((row) => {
          const employerRaw = pickString(asRecord(row), ['company', 'company_name', 'companyName', 'employer']) ?? '';
          const norm = normalizeEntityName(employerRaw);
          if (!norm) return false;
          for (const target of expectedEmployers) {
            if (norm === target || norm.includes(target) || target.includes(norm)) return true;
          }
          return domainBrand.length >= 3 && norm.toLowerCase().includes(domainBrand);
        }).length;
      } else {
        openJobsCount = Math.max(
          liJobsArr.length,
          Math.round(parseAnyNumber(liJobsRec?.total ?? liJobsRec?.count) ?? liJobsArr.length),
        );
      }
    }

    // Parse Similarweb Overview (supports AnyAPI camelCase monthlyVisits/globalRank and found=false)
    const swOuter = asRecord(swRes?.value);
    const swRec = asRecord(swOuter?.data) ?? swOuter;
    const swFound = swOuter?.found !== false && swRec?.found !== false;
    const visitsRaw = swFound
      ? parseAnyNumber(
          swRec?.monthlyVisits ??
            swRec?.monthly_visits ??
            swRec?.visits ??
            asRecord(swRec?.engagements)?.visits ??
            asRecord(swRec?.EstimatedMonthlyVisits)?.latest,
        )
      : null;
    const monthlyWebVisits = visitsRaw !== null ? Math.max(0, Math.round(visitsRaw)) : null;
    const rankRaw = swFound
      ? parseAnyNumber(
          swRec?.globalRank ??
            swRec?.global_rank ??
            asRecord(swRec?.global_rank)?.rank ??
            asRecord(swRec?.GlobalRank)?.Rank,
        )
      : null;
    const globalWebRank = rankRaw !== null && rankRaw > 0 ? Math.round(rankRaw) : null;

    // Parse Tendata trade count
    const tdCountRec = asRecord(asRecord(tdCountRes?.value)?.data) ?? asRecord(tdCountRes?.value);
    // Company search returns possible names, never a count of trade rows.
    const tradeRowsRaw = tdCountRec?.count ?? tdCountRec?.total ?? tdCountRec?.rowCount;
    const tradeRows = typeof tradeRowsRaw === 'string' && /^\d+$/.test(tradeRowsRaw)
      ? Number(tradeRowsRaw) : tradeRowsRaw;
    const customsTradeRows = typeof tradeRows === 'number' && Number.isSafeInteger(tradeRows) && tradeRows >= 0
      ? tradeRows : null;

    // Sanctions screening (contracting name, LinkedIn name, declared payee & manufacturer)
    const namesToScreen = [
      input.company_name,
      linkedinName,
      input.declared_payee_name,
      input.declared_manufacturer_name,
    ].filter((s): s is string => Boolean(s && s.length >= 2));
    const sanctionsLists = new Set<string>();
    if (namesToScreen.length > 0) {
      const hits = runtime.sanctionsStore.screen(namesToScreen);
      for (const h of hits) {
        if (h.match_score >= 0.85) sanctionsLists.add(h.list);
      }
    }
    scope.recordSource({
      source: `unitcostlab:sanctions_${runtime.sanctionsStore.version}`,
      kind: 'local_rules',
      status: 'OK',
      cost_usd: 0,
    });

    // Infrastructure DNS/RDAP posture
    let domainAgeDays: number | null = null;
    let mxValid: boolean | null = null;
    let spfPresent: boolean | null = null;
    let dmarcPresent: boolean | null = null;
    if (domainCheckRes) {
      const ev = domainCheckRes.output.domain_evidence;
      domainAgeDays = ev.domain_age_days ?? null;
      mxValid = ev.has_mx ?? null;
      spfPresent = ev.has_spf ?? null;
      dmarcPresent = ev.has_dmarc ?? null;
      for (const list of domainCheckRes.output.sanctions_check.matched_lists ?? []) {
        sanctionsLists.add(list);
      }
      scope.recordSource({
        source: 'official:dns_rdap_live',
        kind: 'official_live',
        status: domainAgeDays !== null || mxValid !== null ? 'OK' : 'UNAVAILABLE',
        cost_usd: 0,
      });
    }

    // Cross-source conflict analysis
    const conflicts: string[] = [];
    const coverageGaps: string[] = [];
    if (sanctionsLists.size > 0) {
      conflicts.push(`Sanctions match detected on ${[...sanctionsLists].join(', ')}; immediate compliance hold required.`);
    }
    if (input.company_name && !nameMatches) {
      conflicts.push('The requested company name and the profile name could not be matched. Confirm the legal entity.');
    }
    if (!domainMatches) coverageGaps.push('No matching corporate domain was independently verified.');
    if (cleanDomain && linkedinWebsiteDomain && cleanDomain !== linkedinWebsiteDomain) {
      conflicts.push(`Domain mismatch: supplied "${cleanDomain}" differs from LinkedIn official website "${linkedinWebsiteDomain}".`);
    }
    if (domainAgeDays !== null && domainAgeDays < 180) {
      conflicts.push(`Young domain (${domainAgeDays} days old) increases impersonation/shell-vendor risk.`);
    }
    if (mxValid === false) {
      conflicts.push('Domain lacks valid MX records; corporate email authentication is absent.');
    }
    if (monthlyWebVisits !== null && monthlyWebVisits < 500 && employeeCount !== null && employeeCount > 200) {
      conflicts.push(`Scale anomaly: LinkedIn claims ${employeeCount} staff while Similarweb shows <500 monthly visits.`);
    }
    if (input.include_trade_signals && customsTradeRows === null)
      coverageGaps.push('Customs row count unavailable. A name search cannot confirm trade volume.');
    if (!liCompRes) coverageGaps.push('LinkedIn company profile was unavailable.');
    if (cleanDomain && !swRes) coverageGaps.push('Similarweb traffic overview was unavailable.');
    else if (cleanDomain && swRes && !swFound)
      coverageGaps.push('Similarweb reports insufficient traffic (<5K monthly visits or unindexed domain).');
    if (cleanDomain && domainAgeDays === null) coverageGaps.push('Live RDAP registration age was unavailable.');

    // 4-role counterparty verification (contracting entity, payee, exporter, manufacturer)
    const contractingEntity = input.company_name ?? linkedinName ?? cleanDomain!;
    const contractingName = legalName(input.company_name ?? linkedinName ?? '');
    const sameEntity = (candidate: string) => !!contractingName && legalName(candidate) === contractingName;
    const payeeMatchesContracting = input.declared_payee_name ? sameEntity(input.declared_payee_name) : null;
    const manufacturerMatchesContracting = input.declared_manufacturer_name ? sameEntity(input.declared_manufacturer_name) : null;
    const unresolvedLinks: string[] = [];
    if (payeeMatchesContracting === false) {
      unresolvedLinks.push('payee_mismatch_with_contracting_entity');
      coverageGaps.push('Hold payment until written collection authority and the beneficiary account have been independently verified.');
      conflicts.push(
        `Payee mismatch veto: declared payee "${truncateStr(input.declared_payee_name!, 60)}" differs from contracting entity "${truncateStr(contractingEntity, 60)}".`,
      );
    }
    if (manufacturerMatchesContracting === false) {
      unresolvedLinks.push('manufacturer_unlinked_to_exporter');
      coverageGaps.push('Declared manufacturer differs from contracting entity; verify factory authorization and original BL.');
    }
    if (input.include_trade_signals && customsTradeRows === null) {
      unresolvedLinks.push('exporter_customs_unverified');
    }
    const conflictVeto = sanctionsLists.size > 0 || payeeMatchesContracting === false;

    const sanctionsHit = sanctionsLists.size > 0;
    const verdict: z.output<typeof R02OutputSchema>['verdict'] =
      sanctionsHit ||
      (domainAgeDays !== null && domainAgeDays < 60 && (mxValid === false || payeeMatchesContracting === false))
        ? 'HIGH_RISK_HOLD'
        : conflicts.length > 0 ||
          manufacturerMatchesContracting === false ||
          !domainMatches ||
          !linkedinName ||
          domainAgeDays === null ||
          mxValid === null ||
          (employeeCount === null && monthlyWebVisits === null)
          ? 'VERIFY_CONFLICTS'
          : 'PASS_LOW_RISK';

    const summary = truncateStr(
      `${linkedinName ?? companyQuery}: verdict ${verdict}. Staff=${employeeCount ?? 'n/a'}, open_jobs=${openJobsCount ?? 'n/a'}, monthly_visits=${monthlyWebVisits ?? 'n/a'}, customs_rows=${customsTradeRows ?? 'n/a'}, sanctions_hit=${sanctionsHit}.`,
      260,
    );

    const output: z.output<typeof R02OutputSchema> = {
      verdict,
      summary,
      entity_profile: {
        input_domain: cleanDomain,
        input_company_name: input.company_name ?? null,
        linkedin_name: linkedinName ? truncateStr(linkedinName, 100) : null,
        linkedin_website_domain: linkedinWebsiteDomain,
        employee_count: employeeCount,
        open_jobs_count: openJobsCount,
        monthly_web_visits: monthlyWebVisits,
        global_web_rank: globalWebRank,
        customs_trade_rows: customsTradeRows,
      },
      infrastructure_and_sanctions: {
        domain_age_days: domainAgeDays,
        mx_valid: mxValid,
        spf_present: spfPresent,
        dmarc_present: dmarcPresent,
        sanctions_hit: sanctionsHit,
        sanctions_lists: [...sanctionsLists].slice(0, 6),
      },
      cross_source_conflicts: conflicts.slice(0, 8),
      coverage_gaps: coverageGaps.slice(0, 8),
      counterparty_roles: {
        contracting_entity: truncateStr(contractingEntity, 80),
        declared_payee: input.declared_payee_name ? truncateStr(input.declared_payee_name, 80) : null,
        payee_matches_contracting: payeeMatchesContracting,
        exporter_verified_rows: customsTradeRows,
        declared_manufacturer: input.declared_manufacturer_name ? truncateStr(input.declared_manufacturer_name, 80) : null,
        unresolved_links: unresolvedLinks.slice(0, 4),
        conflict_veto: conflictVeto,
      },
      sources: [...scope.receipts],
      meta: {
        recipe_id: 'R02',
        schema_version: '1.0',
        generated_at: new Date().toISOString(),
        latency_ms: Math.max(1, Math.round(performance.now() - started)),
        upstream_cost_usd: scope.upstreamCostUsd,
        upstream_cost_cap_usd: scope.maxUpstreamCostUsd,
        cache_hits: scope.cacheHits,
        sources_succeeded: scope.receipts.filter((r) => r.status === 'OK' || r.status === 'CACHED').length,
        sources_total: scope.receipts.length,
      },
    };

    const validated = R02OutputSchema.parse(output);
    const responseBytes = Buffer.byteLength(JSON.stringify(validated), 'utf8');
    return { output: validated, upstreamCostUsd: scope.upstreamCostUsd, responseBytes };
  },
});
