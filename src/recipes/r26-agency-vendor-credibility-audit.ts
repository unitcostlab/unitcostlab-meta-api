import { z } from 'zod';
import { isValidIsoDate } from '../core/temporal-rules.js';
import { createRecipeCallScope, RecipeUpstreamError } from '../core/monid-recipes.js';
import { safePublicFetch } from '../core/safe-http.js';
import {
  asArray,
  asRecord,
  assertMultiSourceQuorum,
  defineRecipe,
  pickNumber,
  pickString,
  RecipeMetaSchema,
  RecipeSourceReceiptSchema,
  round2,
  truncateStr,
} from './types.js';

const CAP_USD = 0.11;
const MAX_PAYLOAD_BYTES = 4096;

const inputSchema = z.strictObject({
  clutch_slug: z.string().trim().min(2).max(100)
    .describe('Clutch agency profile slug (e.g. "simform", "bairesdev", "thoughtbot").'),
  domain: z.string().trim().toLowerCase().regex(/^[a-z0-9.-]+\.[a-z]{2,}$/, 'Valid root domain required.')
    .describe('Agency primary website domain for Trustpilot, Ahrefs DR and RDAP registration-age checks (e.g. "simform.com").'),
  linkedin_url: z.string().url().optional()
    .describe('Optional LinkedIn company URL to cross-check claimed headcount vs verified staff count.'),
  quoted_hourly_rate_usd: z.number().min(10).max(1500).optional()
    .describe('Optional hourly rate quoted in the vendor proposal to test against Clutch published rate bands.'),
});

const outputSchema = z.object({
  verdict: z.enum([
    'VERIFIED_CREDIBLE_AGENCY',
    'MIXED_VERIFY_REFERENCES',
    'REVIEW_OR_SIZE_DISCREPANCY',
    'HIGH_VENDOR_RISK',
    'LIMITED_EVIDENCE',
  ]),
  agency: z.string(),
  domain: z.string(),
  summary: z.string(),
  clutch_signals: z.object({
    rating: z.number().nullable(),
    reviews_sampled: z.number().int(),
    hourly_rate_band: z.string().nullable(),
    min_project_size: z.string().nullable(),
    claimed_employees: z.string().nullable(),
    founded_year: z.number().int().nullable(),
  }),
  independent_corroboration: z.object({
    trustpilot_rating: z.number().nullable(),
    trustpilot_review_count: z.number().int().nullable(),
    rating_gap_clutch_minus_tp: z.number().nullable(),
    ahrefs_domain_rating: z.number().nullable(),
    linkedin_headcount: z.number().int().nullable(),
    domain_age_years: z.number().nullable(),
  }),
  risk_flags: z.array(z.string()).max(6),
  limitations: z.array(z.string()).max(6),
  sources: z.array(RecipeSourceReceiptSchema).max(8),
  meta: RecipeMetaSchema,
});

export const r26 = defineRecipe({
  id: 'R26',
  slug: 'agency-vendor-credibility-audit',
  mcpName: 'audit_b2b_agency_credibility',
  shortLabel: 'Agency Credibility Audit',
  title: 'B2B Agency & Outsourcing Vendor Credibility Audit',
  domain: 'B2B Vendor Procurement & Outsourcing Diligence',
  audience: 'VP Engineering, procurement leads, startup founders, and marketing buyers',
  matrixGroup: 'trade-sourcing',
  creditsPerCall: 50,
  upstreamCostCapUsd: CAP_USD,
  latencyTarget: '4–12s live multi-source',
  maxPayloadBytes: MAX_PAYLOAD_BYTES,
  tags: ['recipes', 'pro', 'procurement', 'clutch', 'trustpilot', 'ahrefs'],
  requiredIngredients: ['clutch_company_profile', 'clutch_company_reviews', 'trustpilot_review_summary'],
  optionalIngredients: ['linkedin_company', 'ahrefs_domain_rating', 'google_search'],
  freeSources: ['Public RDAP domain registration-age lookup', 'Cross-platform rating divergence detector'],
  description: 'Cross-checks Clutch agency profile & verified project reviews against unfiltered Trustpilot ratings, Ahrefs domain authority, LinkedIn headcount and RDAP domain age.',
  inputExample: {
    clutch_slug: 'simform',
    domain: 'simform.com',
    quoted_hourly_rate_usd: 85,
  },
  inputSchema,
  outputSchema,
  discoverability: {
    slug: 'agency-vendor-credibility-audit',
    mcpName: 'audit_b2b_agency_credibility',
    useWhen: 'Use before signing a dev-shop or marketing agency retainer to cross-check Clutch vs Trustpilot and domain age.',
    minimumInput: 'Requires clutch_slug and domain (optional linkedin_url, quoted_hourly_rate_usd).',
    valueAndOutput: 'Fuses Clutch reviews, Trustpilot summary, Ahrefs DR and RDAP age into divergence flags and a vendor verdict.',
    scopeBoundary: 'Not for SaaS renewals, factory audits, or contract law.',
    llmsRoutingTask: 'Audit a B2B dev shop or marketing agency across Clutch, Trustpilot, Ahrefs DR, LinkedIn and RDAP age',
    registryTitle: 'B2B Agency & Outsourcing Vendor Credibility Audit | UnitCostLab',
    registryDescription: 'Clutch × Trustpilot × Ahrefs × RDAP agency credibility audit — $0.50/call ($0 on err).',
  },
  async execute(runtime, input) {
    if (!runtime.recipeRunner) {
      throw new RecipeUpstreamError('Monid recipe runner is not configured.');
    }
    const startedAt = Date.now();
    const todayIso = new Date().toISOString().slice(0, 10);
    const fetcher = runtime.recipePublicFetcher ?? safePublicFetch;
    const scope = createRecipeCallScope({
      runner: runtime.recipeRunner,
      cache: runtime.recipeCache,
      maxUpstreamCostUsd: CAP_USD,
    });

    const rdapPromise = fetcher(`https://rdap.org/domain/${encodeURIComponent(input.domain)}`, {
      timeoutMs: 4500,
      headers: { Accept: 'application/json' },
    })
      .then((res) => {
        if (!res.ok) return null;
        const parsed = JSON.parse(res.bodyText) as Record<string, unknown>;
        const events = asArray(parsed.events).map(asRecord).filter((e): e is Record<string, unknown> => e !== null);
        const reg = events.find((e) => /registration/i.test(String(e.eventAction ?? '')));
        const dateStr = pickString(reg ?? null, ['eventDate']);
        const ts = dateStr ? Date.parse(dateStr) : Number.NaN;
        if (!Number.isFinite(ts)) return null;
        scope.recordSource({ source: 'rdap:domain_age', kind: 'official_live', status: 'OK', cost_usd: 0 });
        return round2((Date.now() - ts) / (365.25 * 24 * 3600 * 1000));
      })
      .catch(() => null);

    const linkedinSlug = input.linkedin_url
      ? input.linkedin_url.replace(/\/+$/, '').split('/').filter(Boolean).pop() ?? input.clutch_slug
      : null;

    const [cProf, cRev, tpSum, ahrefsDr, liCo, domainAge] = await Promise.all([
      scope.callMonid('clutch_company_profile', { slug: input.clutch_slug }),
      scope.callMonid('clutch_company_reviews', { slug: input.clutch_slug, page: 0 }),
      scope.callMonid('trustpilot_review_summary', { domain: input.domain }),
      scope.callMonid('ahrefs_domain_rating', { target: input.domain, date: todayIso }),
      linkedinSlug ? scope.callMonid('linkedin_company', { company: linkedinSlug }) : Promise.resolve(null),
      rdapPromise,
    ]);

    const serpFallback = !tpSum
      ? await scope.callMonid('google_search', { q: `"${input.domain}" OR "${input.clutch_slug}" reviews complaints`, num: 10 })
      : null;

    const liveOk = [cProf, cRev, tpSum, ahrefsDr, liCo, serpFallback].filter(Boolean).length;
    if (liveOk === 0) {
      throw new RecipeUpstreamError('All live B2B agency diligence Monid sources failed ($0.00 charged).');
    }
    assertMultiSourceQuorum(scope, 2, 'R26 agency-vendor-credibility-audit');

    const cp = asRecord(cProf?.value);
    const agencyName = pickString(cp, ['name', 'company_name', 'title', 'slug']);
    if (!agencyName) throw new RecipeUpstreamError('Clutch did not identify the agency ($0.00 charged).');
    const clutchRating = pickNumber(cp, ['rating', 'overall_rating', 'score']);
    const hourlyBand = pickString(cp, ['hourly_rate', 'hourlyRate', 'avg_hourly_rate']);
    const minProject = pickString(cp, ['min_project_size', 'minProjectSize', 'project_size']);
    const claimedEmp = pickString(cp, ['employees', 'employee_count', 'company_size']);
    const foundedRaw = pickNumber(cp, ['year_founded', 'founded', 'founded_year']);
    const foundedYear = foundedRaw !== null ? Math.round(foundedRaw) : null;

    const cRevObj = asRecord(cRev?.value);
    const rawReviews = asArray(cRevObj?.reviews ?? cRevObj?.results ?? cRev?.value);
    const nameKey = (name: string) => name.toLowerCase().replace(/[^a-z0-9]/g, '');
    const target = nameKey(input.clutch_slug);
    const seen = new Set<string>();
    const reviews = rawReviews.filter((item) => {
      const rec = asRecord(item);
      const text = pickString(rec, ['summary', 'review', 'text', 'comment', 'quote', 'feedback']);
      const day = pickString(rec, ['published_at', 'date', 'review_date', 'created_at'])?.slice(0, 10);
      const subject = pickString(rec, ['company_slug', 'agency', 'vendor_name', 'company_name']) ??
        pickString(cRevObj, ['company_slug', 'agency', 'company_name']);
      if (!text || !day || !isValidIsoDate(day) || day > new Date().toISOString().slice(0, 10) ||
          !subject || nameKey(subject) !== target || nameKey(agencyName) !== target) return false;
      const key = text.toLowerCase().replace(/\s+/g, ' ');
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
    const tpRaw = asRecord(tpSum?.value);
    const tpDomain = pickString(tpRaw, ['domain', 'website', 'business_domain']);
    const tp = tpDomain && tpDomain.toLowerCase().replace(/^www\./, '') !== input.domain.toLowerCase() ? null : tpRaw;
    const tpRating = pickNumber(tp, ['rating', 'trustScore', 'trust_score', 'score', 'average_rating']);
    const tpCountRaw = pickNumber(tp, ['review_count', 'numberOfReviews', 'total_reviews', 'reviews_count']);
    const tpCount = tpCountRaw !== null && Number.isInteger(tpCountRaw) && tpCountRaw >= 0 ? tpCountRaw : null;
    const ahrefsObj = asRecord(ahrefsDr?.value);
    const dr = pickNumber(asRecord(ahrefsObj?.domain_rating ?? ahrefsObj), ['domain_rating', 'dr']);
    const liRec = asRecord(asRecord(liCo?.value)?.data) ?? asRecord(liCo?.value);
    const liHeadRaw = pickNumber(liRec, ['staffCount', 'employee_count', 'employeeCount', 'employees']);
    const liHead = liHeadRaw !== null ? Math.round(liHeadRaw) : null;

    const ratingGap = clutchRating !== null && tpRating !== null && tpCount && tpCount > 0 ? round2(clutchRating - tpRating) : null;
    const hasReadableClutch = reviews.length >= 3;
    const hasIndependentTrustpilot = tpRating !== null && tpRating > 0 && tpRating <= 5 && (tpCount ?? 0) >= 3;
    const hasIndependentReviewEvidence = hasReadableClutch && hasIndependentTrustpilot;

    const riskFlags: string[] = [];
    if (ratingGap !== null && ratingGap >= 1.2) {
      riskFlags.push(`Large Clutch (${clutchRating}) vs Trustpilot (${tpRating}) gap (+${ratingGap} stars) suggests curated reference bias.`);
    }
    if (tpRating !== null && tpRating < 3.2) {
      riskFlags.push(`Unfiltered Trustpilot rating is weak (${tpRating}/5) — request 2 uncurated former-client references.`);
    }
    if (domainAge !== null && domainAge < 2) {
      riskFlags.push(`Agency domain is only ${domainAge} years old — verify operating track record and entity incorporation.`);
    }
    if (dr !== null && dr < 20) {
      riskFlags.push(`Low Ahrefs Domain Rating (${dr}) indicates minimal independent web authority for an established vendor.`);
    }
    if (input.quoted_hourly_rate_usd && hourlyBand) {
      const m = hourlyBand.match(/\$(\d+)\s*-\s*\$?(\d+)/);
      if (m?.[2] && input.quoted_hourly_rate_usd > Number(m[2]) * 1.15) {
        riskFlags.push(`Quoted rate ($${input.quoted_hourly_rate_usd}/hr) exceeds published Clutch band (${hourlyBand}).`);
      }
    }
    if (claimedEmp && liHead !== null) {
      const m = claimedEmp.match(/(\d[\d,]*)/);
      const claimedMin = m?.[1] ? Number(m[1].replace(/,/g, '')) : null;
      if (claimedMin !== null && claimedMin >= 50 && liHead < claimedMin * 0.25) {
        riskFlags.push(`Headcount discrepancy: Clutch claims ${claimedEmp} employees vs ${liHead} verified on LinkedIn.`);
      }
    }

    const serpObj = asRecord(serpFallback?.value);
    const serpRows = asArray(serpObj?.organic_results ?? serpObj?.results ?? serpObj?.items ?? serpFallback?.value).slice(0, 10);
    const serpNegHits = serpRows.filter((row) => {
      const r = asRecord(row);
      const blob = `${pickString(r, ['title']) ?? ''} ${pickString(r, ['snippet', 'description']) ?? ''}`;
      return /\b(?:scam|fraud|lawsuit|complaint|avoid|terrible|overcharged|missed\s+deadline|unresponsive)\b/i.test(blob);
    }).length;
    if (serpFallback && serpNegHits >= 2) {
      riskFlags.push(`Web reputation failover found ${serpNegHits} complaint/dispute search hits while Trustpilot was unavailable.`);
    }

    let verdict: z.infer<typeof outputSchema>['verdict'] = 'MIXED_VERIFY_REFERENCES';
    if (clutchRating === null && tpRating === null && dr === null) {
      verdict = 'LIMITED_EVIDENCE';
    } else if ((tpRating !== null && tpRating < 2.8) || (ratingGap !== null && ratingGap >= 1.8) || riskFlags.length >= 3) {
      verdict = 'HIGH_VENDOR_RISK';
    } else if (
      (ratingGap !== null && ratingGap >= 1.2) ||
      riskFlags.some((f) => /Headcount discrepancy/i.test(f))
    ) {
      verdict = 'REVIEW_OR_SIZE_DISCREPANCY';
    } else if (!hasIndependentReviewEvidence) {
      // A headline Clutch score (e.g. 4.9) with 0 readable reviews and failed/missing Trustpilot cannot certify credibility.
      verdict = 'LIMITED_EVIDENCE';
    } else if (
      (clutchRating ?? 0) >= 4.5 && (clutchRating ?? 0) <= 5 &&
      hasReadableClutch &&
      hasIndependentTrustpilot &&
      (tpRating ?? 0) >= 3.8 &&
      riskFlags.length === 0
    ) {
      verdict = 'VERIFIED_CREDIBLE_AGENCY';
    }

    const limitations: string[] = [];
    if (!hasReadableClutch) {
      limitations.push('Fewer than three distinct dated Clutch reviews matched this agency. The headline rating alone cannot verify credibility.');
    }
    if (!hasIndependentTrustpilot) limitations.push('Trustpilot verification requires a valid score and at least three reviews.');
    if (!input.linkedin_url) limitations.push('Pass linkedin_url to verify claimed Clutch headcount against live LinkedIn employee count.');
    if (tpRating === null) {
      limitations.push(
        serpFallback
          ? `Trustpilot unavailable/degraded; ran Google SERP reputation failover (${serpRows.length} results, ${serpNegHits} dispute hits), withholding full credibility certification.`
          : 'No Trustpilot rating found for this domain; corroborate via independent client references before certifying.',
      );
    }

    const summary = truncateStr(
      `${agencyName} (${input.domain}): ${verdict}. Clutch ${clutchRating ?? 'n/a'}/5 (${reviews.length} sampled) vs Trustpilot ${tpRating ?? 'n/a'}/5, Ahrefs DR=${dr ?? 'n/a'}, domain age=${domainAge ?? 'n/a'}y.`,
      360,
    );

    const output = outputSchema.parse({
      verdict,
      agency: agencyName,
      domain: input.domain,
      summary,
      clutch_signals: {
        rating: clutchRating,
        reviews_sampled: reviews.length,
        hourly_rate_band: hourlyBand,
        min_project_size: minProject,
        claimed_employees: claimedEmp,
        founded_year: foundedYear,
      },
      independent_corroboration: {
        trustpilot_rating: tpRating,
        trustpilot_review_count: tpCount,
        rating_gap_clutch_minus_tp: ratingGap,
        ahrefs_domain_rating: dr,
        linkedin_headcount: liHead,
        domain_age_years: domainAge,
      },
      risk_flags: riskFlags.slice(0, 6),
      limitations: limitations.slice(0, 6),
      sources: scope.receipts.slice(0, 8),
      meta: {
        recipe_id: 'R26',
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
