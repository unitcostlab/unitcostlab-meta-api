import { resolveMx, resolveTxt } from 'node:dns/promises';
import { z } from 'zod';
import { createRecipeCallScope, RecipeUpstreamError } from '../core/monid-recipes.js';
import {
  asArray,
  asRecord,
  assertMultiSourceQuorum,
  defineRecipe,
  normalizeDomainToken,
  pickNumber,
  pickString,
  RecipeMetaSchema,
  RecipeSourceReceiptSchema,
  round2,
  truncateStr,
} from './types.js';

const CAP_USD = 0.12;
const MAX_PAYLOAD_BYTES = 4096;

const inputSchema = z.strictObject({
  domain: z.string().trim().toLowerCase().regex(/^[a-z0-9.-]+\.[a-z]{2,}$/)
    .describe('Target B2B company root domain (e.g. "cloudflare.com", "linear.app").'),
  company_name: z.string().trim().min(2).max(120).optional()
    .describe('Optional display name to improve Apollo and Fundable entity matching.'),
  department: z.enum([
    'executive', 'it', 'finance', 'management', 'sales', 'legal',
    'support', 'hr', 'marketing', 'operations', 'product', 'procurement',
  ]).optional()
    .describe('Optional Hunter.io department filter for decision-maker contact discovery.'),
  linkedin_profile_url: z.string().trim().url().optional()
    .describe('Optional personal LinkedIn profile URL (https://www.linkedin.com/in/...) to verify recent posting activity via LinkedPulse.'),
});

const DecisionMakerSchema = z.object({
  full_name: z.string().nullable(),
  position: z.string().nullable(),
  department: z.string().nullable(),
  seniority: z.string().nullable(),
  email_masked: z.string(),
  verification_status: z.string().nullable(),
  confidence: z.number().int().nullable(),
});

const outputSchema = z.object({
  verdict: z.enum([
    'HIGH_REACHABILITY_DECISION_READY',
    'REACHABLE_CATCH_ALL_CAUTION',
    'ACTIVE_ORG_LOW_DIRECT_EMAILS',
    'STALE_OR_UNVERIFIED_TARGET',
    'LIMITED_EVIDENCE',
  ]),
  domain: z.string(),
  company_name: z.string(),
  reachability_score_0_to_100: z.number().int().min(0).max(100),
  summary: z.string(),
  mail_and_contacts: z.object({
    email_pattern: z.string().nullable(),
    accept_all_catchall: z.boolean().nullable(),
    decision_makers_found: z.number().int(),
    valid_verified_count: z.number().int(),
    dns_has_mx: z.boolean().nullable(),
    dns_has_spf: z.boolean().nullable(),
    dns_has_dmarc: z.boolean().nullable(),
    top_contacts: z.array(DecisionMakerSchema).max(5),
  }),
  org_and_activity: z.object({
    industry: z.string().nullable(),
    estimated_employees: z.number().int().nullable(),
    annual_revenue_usd: z.number().nullable(),
    total_funding_usd: z.number().nullable(),
    latest_funding_stage: z.string().nullable(),
    linkedin_active_recently: z.boolean().nullable(),
    linkedin_last_activity_days: z.number().int().nullable(),
  }),
  limitations: z.array(z.string()).max(6),
  sources: z.array(RecipeSourceReceiptSchema).max(8),
  meta: RecipeMetaSchema,
});

function maskEmail(email: string): string {
  const at = email.indexOf('@');
  if (at <= 1) return email;
  const local = email.slice(0, at);
  const host = email.slice(at);
  return `${local.slice(0, 2)}${'*'.repeat(Math.max(1, Math.min(4, local.length - 2)))}${host}`;
}

async function probeDnsMailAuth(domain: string): Promise<{
  hasMx: boolean | null;
  hasSpf: boolean | null;
  hasDmarc: boolean | null;
} | null> {
  try {
    const withTimeout = async <T>(p: Promise<T>, ms: number): Promise<T | null> => {
      let timer: NodeJS.Timeout | undefined;
      try {
        return await Promise.race([p.catch(() => null), new Promise<null>((resolve) => {
          timer = setTimeout(() => resolve(null), ms);
        })]);
      } finally {
        clearTimeout(timer);
      }
    };
    const [mx, txt, dmarcTxt] = await Promise.all([
      withTimeout(resolveMx(domain), 2500),
      withTimeout(resolveTxt(domain), 2500),
      withTimeout(resolveTxt(`_dmarc.${domain}`), 2500),
    ]);
    if (mx === null && txt === null && dmarcTxt === null) return null;
    const flatTxt = (txt ?? []).map((chunks) => chunks.join('')).join('\n');
    const flatDmarc = (dmarcTxt ?? []).map((chunks) => chunks.join('')).join('\n');
    return {
      hasMx: mx === null ? null : mx.some((entry) => !!entry.exchange && entry.exchange !== '.'),
      hasSpf: txt === null ? null : /v=spf1\b/i.test(flatTxt),
      hasDmarc: dmarcTxt === null ? null : /v=dmarc1\b/i.test(flatDmarc),
    };
  } catch {
    return null;
  }
}

export const r41 = defineRecipe({
  id: 'R41',
  slug: 'b2b-decision-maker-verify-pack',
  mcpName: 'verify_b2b_org_reachability',
  shortLabel: 'B2B Reachability Pack',
  title: 'B2B Org Mail-Pattern, Activity & Funding Reachability Pack',
  domain: 'B2B Sales Ops & Outbound Verification',
  audience: 'RevOps teams, enterprise SDRs, and B2B outbound automation agents',
  matrixGroup: 'trade-sourcing',
  creditsPerCall: 65,
  upstreamCostCapUsd: CAP_USD,
  latencyTarget: '4–14s live Hunter × Apollo × LinkedPulse × Fundable × DNS',
  maxPayloadBytes: MAX_PAYLOAD_BYTES,
  tags: ['recipes', 'pro', 'b2b', 'sales-ops', 'hunterio', 'apollo', 'linkedpulse', 'fundable'],
  requiredIngredients: ['hunterio_domain_search', 'apollo_org_enrich'],
  optionalIngredients: ['linkedpulse_activity_check', 'fundable_company'],
  freeSources: ['Live DNS MX, SPF & DMARC mail-deliverability check'],
  description: 'Fuses Hunter.io decision-maker email patterns, Apollo organization and funding data, optional Fundable enrichment or LinkedPulse profile activity and live DNS MX/SPF/DMARC checks.',
  inputExample: {
    domain: 'linear.app',
    company_name: 'Linear',
    department: 'executive',
  },
  inputSchema,
  outputSchema,
  discoverability: {
    slug: 'b2b-decision-maker-verify-pack',
    mcpName: 'verify_b2b_org_reachability',
    useWhen: 'Use before B2B outbound sequences to verify corporate email patterns, decision makers, DNS MX/SPF/DMARC and funding.',
    minimumInput: 'Requires root domain (optional company_name, department, linkedin_profile_url).',
    valueAndOutput: 'Checks Hunter.io contacts, Apollo and DNS. LinkedPulse or Fundable may supplement the result.',
    scopeBoundary: 'Not for consumer emails, bulk scraping >10 contacts, or legal KYB sanctions.',
    llmsRoutingTask: 'Verify B2B org email reachability, decision-maker contacts, LinkedIn activity, DNS MX/SPF/DMARC and funding',
    registryTitle: 'B2B Org Mail-Pattern & Reachability Pack | UnitCostLab',
    registryDescription: 'Hunter.io, Apollo and DNS reachability with optional activity or funding checks — $0.65/call.',
  },
  async execute(runtime, input) {
    if (!runtime.recipeRunner) {
      throw new RecipeUpstreamError('Monid recipe runner is not configured.');
    }
    const startedAt = Date.now();
    const cleanDomain = normalizeDomainToken(input.domain) ?? input.domain;
    const scope = createRecipeCallScope({
      runner: runtime.recipeRunner,
      cache: runtime.recipeCache,
      maxUpstreamCostUsd: CAP_USD,
    });

    const isPersonalLinkedin = Boolean(
      input.linkedin_profile_url && /linkedin\.com\/in\//i.test(input.linkedin_profile_url),
    );

    const [hunterRes, apolloRes, pulseRes, dnsRes] = await Promise.all([
      scope.callMonid(
        'hunterio_domain_search',
        {
          domain: cleanDomain,
          limit: 10,
          decision_maker: true,
          ...(input.department ? { department: input.department } : {}),
        },
        { required: false },
      ),
      scope.callMonid(
        'apollo_org_enrich',
        {
          domain: cleanDomain,
          ...(input.company_name ? { name: input.company_name } : {}),
        },
        { required: false },
      ),
      isPersonalLinkedin
        ? scope.callMonid(
            'linkedpulse_activity_check',
            { linkedin_url: input.linkedin_profile_url! },
            { required: false },
          )
        : Promise.resolve(null),
      probeDnsMailAuth(cleanDomain),
    ]);

    if (!hunterRes || !apolloRes) throw new RecipeUpstreamError('Hunter and Apollo are both required for company reachability.');
    const aRoot = asRecord(asRecord(apolloRes.value)?.organization) ?? asRecord(asRecord(apolloRes.value)?.data) ?? asRecord(apolloRes.value);
    const printed = pickString(aRoot, ['total_funding_printed'])?.match(/^\$([\d.]+)([KMB])$/i);
    const scale = printed?.[2]?.toUpperCase();
    const apolloFunding = pickNumber(aRoot, ['total_funding', 'total_funding_usd'])
      ?? (printed && Number.isFinite(Number(printed[1])) ? Number(printed[1]) * (scale === 'B' ? 1e9 : scale === 'M' ? 1e6 : 1e3) : null);
    const apolloStage = pickString(aRoot, ['latest_funding_stage']);
    const needsFunding = apolloFunding === null || !apolloStage;
    const fundRes = needsFunding
      ? await scope.callMonid('fundable_company', { domain: cleanDomain }, { required: false })
      : null;

    if (dnsRes) {
      scope.recordSource({
        source: 'dns:mx_spf_dmarc',
        kind: 'official_live',
        status: 'OK',
        cost_usd: 0,
        fetched_at: new Date().toISOString(),
      });
    } else {
      scope.recordSource({
        source: 'dns:mx_spf_dmarc',
        kind: 'official_live',
        status: 'UNAVAILABLE',
        cost_usd: 0,
      });
    }

    assertMultiSourceQuorum(scope, 2, 'R41 b2b-decision-maker-verify-pack');

    const hRoot = asRecord(asRecord(hunterRes?.value)?.data) ?? asRecord(hunterRes?.value);
    const pattern = pickString(hRoot, ['pattern', 'email_pattern']);
    const acceptAll = typeof hRoot?.accept_all === 'boolean' ? hRoot.accept_all : null;
    const rawEmails = asArray(hRoot?.emails ?? hRoot?.results ?? hRoot?.contacts)
      .map((e) => asRecord(e))
      .filter((e): e is Record<string, unknown> => Boolean(e))
      .filter((row) => {
        const email = pickString(row, ['value', 'email'])?.toLowerCase();
        if (!email || !z.string().email().safeParse(email).success || email.split('@')[1] !== cleanDomain) return false;
        const dept = pickString(row, ['department'])?.toLowerCase();
        const role = pickString(row, ['position', 'title', 'seniority'])?.toLowerCase() ?? '';
        const executive = /\b(chief|ceo|coo|cto|cfo|executive|founder|president|c-level|owner)\b/.test(role);
        if (input.department) return dept ? dept === input.department
          : input.department === 'executive' ? executive : role.split(/\W+/).includes(input.department);
        return dept === 'executive' || executive || /\b(director|head|vp|manager|partner)\b/.test(role);
      });

    const contacts = rawEmails.slice(0, 5).map((row) => {
      const first = pickString(row, ['first_name', 'firstName']) ?? '';
      const last = pickString(row, ['last_name', 'lastName']) ?? '';
      const fullName = pickString(row, ['full_name', 'name']) ?? (`${first} ${last}`.trim() || null);
      const email = pickString(row, ['value', 'email'])!;
      const ver = asRecord(row.verification);
      const vStatus = pickString(ver, ['status']) ?? pickString(row, ['verification_status', 'status']);
      const conf = pickNumber(row, ['confidence', 'score']);
      return {
        full_name: fullName ? truncateStr(fullName, 60) : null,
        position: pickString(row, ['position', 'title']) ? truncateStr(pickString(row, ['position', 'title'])!, 60) : null,
        department: pickString(row, ['department']),
        seniority: pickString(row, ['seniority']),
        email_masked: maskEmail(email),
        verification_status: vStatus,
        confidence: conf !== null ? Math.round(conf) : null,
      };
    });
    const validVerified = rawEmails.filter((row) => {
      const ver = asRecord(row.verification);
      const st = (pickString(ver, ['status']) ?? pickString(row, ['verification_status']) ?? '').toLowerCase();
      return st === 'valid' || st === 'verified';
    }).length;

    const orgName = input.company_name ?? pickString(aRoot, ['name']) ?? pickString(hRoot, ['organization', 'company']) ?? cleanDomain;
    const industry = pickString(aRoot, ['industry', 'sector']);
    const employeesRaw = pickNumber(aRoot, ['estimated_num_employees', 'employee_count', 'employees']);
    const employees = employeesRaw !== null ? Math.round(employeesRaw) : null;
    const revenue = pickNumber(aRoot, ['annual_revenue', 'estimated_annual_revenue', 'revenue_usd']);

    const fRoot = asRecord(asRecord(fundRes?.value)?.data) ?? asRecord(fundRes?.value);
    const totalFunding = apolloFunding ?? pickNumber(fRoot, ['total_funding_usd', 'totalFundingUsd', 'total_raised']);
    const latestStage = apolloStage ?? pickString(fRoot, ['latest_stage', 'last_funding_type', 'stage']);

    const pRoot = asRecord(asRecord(pulseRes?.value)?.data) ?? asRecord(pulseRes?.value);
    const liActive = typeof pRoot?.is_active === 'boolean'
      ? pRoot.is_active
      : typeof pRoot?.active === 'boolean'
        ? pRoot.active
        : null;
    const liDaysRaw = pickNumber(pRoot, ['days_since_last_activity', 'last_activity_days', 'days_ago']);
    const liDays = liDaysRaw !== null ? Math.max(0, Math.round(liDaysRaw)) : null;

    let score = 35;
    if (dnsRes?.hasMx) score += 15;
    else if (dnsRes?.hasMx === false) score -= 25;
    if (dnsRes?.hasSpf) score += 5;
    if (dnsRes?.hasDmarc) score += 5;
    if (pattern) score += 10;
    if (validVerified >= 2) score += 15;
    else if (rawEmails.length > 0) score += 8;
    if (acceptAll === true) score -= 12;
    if (employees !== null && employees >= 10) score += 8;
    if (totalFunding !== null && totalFunding > 0) score += 7;
    if (liActive === true) score += 8;
    else if (liActive === false) score -= 10;
    const boundedScore = Math.max(0, Math.min(validVerified > 0 && dnsRes?.hasMx ? 100 : 60, Math.round(score)));

    const mxKnown = dnsRes?.hasMx != null;
    const mxVerified = dnsRes?.hasMx === true;
    const hasDirectContacts = rawEmails.length > 0;
    const hasOrgProfile = employees !== null || totalFunding !== null || industry !== null || revenue !== null;
    const skippedChecks = scope.receipts
      .filter((r) => r.status === 'SKIPPED')
      .map((r) => r.source);

    let verdict: z.infer<typeof outputSchema>['verdict'] = 'ACTIVE_ORG_LOW_DIRECT_EMAILS';
    if (dnsRes?.hasMx === false) {
      verdict = 'STALE_OR_UNVERIFIED_TARGET';
    } else if (!mxKnown) {
      verdict = 'LIMITED_EVIDENCE';
    } else if (validVerified === 0) {
      verdict = hasOrgProfile ? 'ACTIVE_ORG_LOW_DIRECT_EMAILS' : 'LIMITED_EVIDENCE';
    } else if (mxVerified && acceptAll === true) {
      verdict = 'REACHABLE_CATCH_ALL_CAUTION';
    } else if (mxVerified && boundedScore >= 68 && validVerified > 0) {
      verdict = 'HIGH_REACHABILITY_DECISION_READY';
    }

    const limitations: string[] = [];
    if (skippedChecks.length > 0) {
      limitations.push(`Budget cap skipped scheduled check(s): ${skippedChecks.join(', ')}.`);
    }
    if (!needsFunding) limitations.push('Apollo supplied funding and stage. Fundable enrichment skipped.');
    if (hasDirectContacts && !validVerified) limitations.push('No role-matched address has a valid verification result.');
    if (!mxKnown) {
      limitations.push('DNS MX record lookup returned unknown/unavailable; mail reachability cannot be certified without verified MX records.');
    }
    if (!hasDirectContacts) {
      limitations.push('Zero direct decision-maker contacts returned by Hunter.io; target cannot be certified as directly reachable.');
    }
    if (!input.linkedin_profile_url) limitations.push('Pass a personal linkedin_profile_url (/in/...) to run LinkedPulse posting liveness checks.');
    else if (!isPersonalLinkedin) limitations.push('LinkedPulse requires a personal LinkedIn /in/ profile URL; company URLs are skipped.');
    if (acceptAll === true) limitations.push('Domain is configured as catch-all (accept_all=true); SMTP bounces may not reveal invalid mailboxes.');
    limitations.push('Email local parts are masked in output for privacy hygiene; use Hunter pattern + org verification before dialing.');

    const summary = truncateStr(
      `${orgName} (${cleanDomain}): ${verdict} (${boundedScore}/100). Pattern=${pattern ?? 'unknown'}, contacts=${rawEmails.length} (verified=${validVerified}), MX=${dnsRes?.hasMx ?? 'n/a'}, staff=${employees ?? 'n/a'}, funding=${totalFunding ? `$${round2(totalFunding / 1e6)}M` : 'n/a'}.`,
      360,
    );

    const output = outputSchema.parse({
      verdict,
      domain: cleanDomain,
      company_name: truncateStr(orgName, 100),
      reachability_score_0_to_100: boundedScore,
      summary,
      mail_and_contacts: {
        email_pattern: pattern,
        accept_all_catchall: acceptAll,
        decision_makers_found: rawEmails.length,
        valid_verified_count: validVerified,
        dns_has_mx: dnsRes ? dnsRes.hasMx : null,
        dns_has_spf: dnsRes ? dnsRes.hasSpf : null,
        dns_has_dmarc: dnsRes ? dnsRes.hasDmarc : null,
        top_contacts: contacts,
      },
      org_and_activity: {
        industry: industry ? truncateStr(industry, 60) : null,
        estimated_employees: employees,
        annual_revenue_usd: revenue !== null ? round2(revenue) : null,
        total_funding_usd: totalFunding !== null ? round2(totalFunding) : null,
        latest_funding_stage: latestStage ? truncateStr(latestStage, 40) : null,
        linkedin_active_recently: liActive,
        linkedin_last_activity_days: liDays,
      },
      limitations: limitations.slice(0, 6),
      sources: scope.receipts.slice(0, 8),
      meta: {
        recipe_id: 'R41',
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
