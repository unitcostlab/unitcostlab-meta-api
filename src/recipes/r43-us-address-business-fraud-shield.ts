import { z } from 'zod';
import { createRecipeCallScope, RecipeUpstreamError } from '../core/monid-recipes.js';
import { safePublicFetch } from '../core/safe-http.js';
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
  truncateStr,
} from './types.js';

const CAP_USD = 0.08;
const MAX_PAYLOAD_BYTES = 4096;

const inputSchema = z.strictObject({
  business_name: z.string().trim().min(2).max(140)
    .describe('Legal or DBA name of the US merchant or counterparty being onboarded (e.g. "Cloudflare Inc").'),
  primary_line: z.string().trim().min(3).max(200)
    .describe('US street address line 1 to verify via USPS/Lob CASS (e.g. "101 Townsend St").'),
  city: z.string().trim().min(2).max(80)
    .describe('US city name (e.g. "San Francisco").'),
  state: z.string().trim().toUpperCase().regex(/^[A-Z]{2}$/)
    .describe('Two-letter uppercase US state code (e.g. "CA", "DE", "WY").'),
  zip_code: z.string().trim().regex(/^\d{5}(-\d{4})?$/)
    .describe('5-digit US ZIP or ZIP+4 code (e.g. "94107").'),
  domain: z.string().trim().toLowerCase().regex(/^[a-z0-9.-]+\.[a-z]{2,}$/)
    .describe('Merchant website root domain for SimilarWeb traffic and RDAP registration-age checks (e.g. "cloudflare.com").'),
  google_maps_place: z.string().trim().min(3).max(140).optional()
    .describe('Optional Google Maps place query or place ID override for storefront review verification.'),
});

const outputSchema = z.object({
  verdict: z.enum([
    'VERIFIED_PHYSICAL_MERCHANT',
    'VIRTUAL_MAILBOX_OR_CMRA_CAUTION',
    'HIGH_SHELL_COMPANY_RISK',
    'SANCTIONS_HOLD',
    'LIMITED_EVIDENCE',
  ]),
  business_name: z.string(),
  fraud_risk_score_0_to_100: z.number().int().min(0).max(100),
  summary: z.string(),
  address_verification: z.object({
    standardized_address: z.string().nullable(),
    deliverability: z.string().nullable(),
    cmra_virtual_mailbox: z.boolean().nullable(),
    vacant_flag: z.boolean().nullable(),
    residential_or_commercial: z.string().nullable(),
  }),
  digital_and_entity_footprint: z.object({
    similarweb_monthly_visits: z.number().int().nullable(),
    google_maps_reviews_sampled: z.number().int(),
    rdap_domain_age_days: z.number().int().nullable(),
    gleif_lei_found: z.boolean(),
    sanctions_hit: z.boolean(),
  }),
  risk_flags: z.array(z.string()).max(6),
  limitations: z.array(z.string()).max(6),
  sources: z.array(RecipeSourceReceiptSchema).max(8),
  meta: RecipeMetaSchema,
});

function parseBoolFlag(value: unknown): boolean | null {
  if (typeof value === 'boolean') return value;
  if (typeof value === 'string') {
    const s = value.trim().toLowerCase();
    if (s === 'y' || s === 'yes' || s === 'true' || s === '1') return true;
    if (s === 'n' || s === 'no' || s === 'false' || s === '0') return false;
  }
  return null;
}

export const r43 = defineRecipe({
  id: 'R43',
  slug: 'us-address-business-fraud-shield',
  mcpName: 'shield_us_business_address_fraud',
  shortLabel: 'US Merchant Fraud Shield',
  title: 'US Merchant Physical Address & Shell-Company Fraud Shield',
  domain: 'KYB Onboarding & Merchant Fraud Prevention',
  audience: 'Payments risk teams, fintech KYB underwriters, and B2B trade-credit analysts',
  matrixGroup: 'compliance-legal',
  creditsPerCall: 40,
  upstreamCostCapUsd: CAP_USD,
  latencyTarget: '4–14s live Lob × SimilarWeb × Google Maps × GLEIF × RDAP × OFAC',
  maxPayloadBytes: MAX_PAYLOAD_BYTES,
  tags: ['recipes', 'pro', 'kyb', 'fraud', 'lob', 'usps', 'cmra', 'gleif', 'ofac'],
  requiredIngredients: ['lob_address_verify', 'similarweb_overview'],
  optionalIngredients: ['google_maps_reviews'],
  freeSources: ['GLEIF LEI Entity API', 'RDAP Domain Registration Age', 'OFAC/BIS/UFLPA Sanctions Store'],
  description: 'Detects shell companies and virtual-mailbox merchants by fusing Lob USPS/CMRA address verification, SimilarWeb traffic, Google Maps reviews, GLEIF LEI, RDAP domain age and OFAC sanctions.',
  inputExample: {
    business_name: 'Cloudflare Inc',
    primary_line: '101 Townsend St',
    city: 'San Francisco',
    state: 'CA',
    zip_code: '94107',
    domain: 'cloudflare.com',
  },
  inputSchema,
  outputSchema,
  discoverability: {
    slug: 'us-address-business-fraud-shield',
    mcpName: 'shield_us_business_address_fraud',
    useWhen: 'Use before onboarding a US merchant or extending B2B credit to detect virtual mailboxes (CMRA), vacant addresses, young domains and shell-company risk.',
    minimumInput: 'Requires business_name, US primary_line/city/state/zip_code and domain.',
    valueAndOutput: 'Fuses Lob USPS CMRA/DPV verification, SimilarWeb visits, Maps reviews, GLEIF LEI, RDAP age and OFAC screening into a 0-100 fraud score.',
    scopeBoundary: 'Not for non-US postal addresses, consumer credit bureau scores, or personal identity KYC.',
    llmsRoutingTask: 'Screen a US merchant for shell-company or CMRA virtual-mailbox fraud via Lob USPS, SimilarWeb, Maps, GLEIF LEI, RDAP and OFAC',
    registryTitle: 'US Address & Shell-Company Fraud Shield | UnitCostLab',
    registryDescription: 'Lob USPS/CMRA × SimilarWeb × Maps × GLEIF × RDAP × OFAC merchant fraud shield — $0.40/call.',
  },
  async execute(runtime, input) {
    if (!runtime.recipeRunner) {
      throw new RecipeUpstreamError('Monid recipe runner is not configured.');
    }
    const startedAt = Date.now();
    const cleanDomain = normalizeDomainToken(input.domain) ?? input.domain;
    const fetcher = runtime.recipePublicFetcher ?? safePublicFetch;
    const scope = createRecipeCallScope({
      runner: runtime.recipeRunner,
      cache: runtime.recipeCache,
      maxUpstreamCostUsd: CAP_USD,
    });

    const rdapPromise = fetcher(`https://rdap.org/domain/${encodeURIComponent(cleanDomain)}`, {
      timeoutMs: 4500,
      headers: { Accept: 'application/rdap+json, application/json' },
    })
      .then((res) => {
        if (!res.ok) return null;
        const parsed = asRecord(JSON.parse(res.bodyText));
        const events = asArray(parsed?.events).map(asRecord).filter((e): e is Record<string, unknown> => Boolean(e));
        const reg = events.find((e) => (pickString(e, ['eventAction']) ?? '').toLowerCase() === 'registration');
        const dateStr = pickString(reg ?? null, ['eventDate']);
        if (res.truncated || !dateStr || !Number.isFinite(Date.parse(dateStr))) return null;
        if (typeof parsed?.ldhName === 'string' && parsed.ldhName.toLowerCase() !== cleanDomain) return null;
        scope.recordSource({ source: 'rdap:domain_registration', kind: 'official_live', status: 'OK', cost_usd: 0, fetched_at: new Date().toISOString() });
        const ts = Date.parse(dateStr);
        return Number.isFinite(ts) ? Math.max(0, Math.floor((Date.now() - ts) / (24 * 60 * 60 * 1000))) : null;
      })
      .catch(() => null);

    const normalize = (s: string | null) => s?.normalize('NFKC').toLowerCase()
      .replace(/\bstreet\b/g, 'st').replace(/\bavenue\b/g, 'ave').replace(/\broad\b/g, 'rd')
      .replace(/[^\p{L}\p{N}]/gu, '') ?? '';
    const addressMatches = (address: string | null) => {
      const normalized = normalize(address);
      const expected = normalize(input.primary_line + ', ' + input.city + ', ' + input.state + ' ' + input.zip_code.slice(0, 5));
      return normalized === expected || normalized === expected + 'usa' || normalized === expected + 'us';
    };
    const businessMatches = (name: string | null) => normalize(name) === normalize(input.business_name);
    const gleifPromise = fetcher(
      `https://api.gleif.org/api/v1/lei-records?filter[entity.legalName]=${encodeURIComponent(input.business_name)}&page[size]=3`,
      { timeoutMs: 4500, headers: { Accept: 'application/vnd.api+json, application/json' } },
    )
      .then((res) => {
        if (!res.ok) return false;
        const parsed = asRecord(JSON.parse(res.bodyText));
        if (res.truncated || !Array.isArray(parsed?.data)) return false;
        const rows = parsed.data;
        scope.recordSource({ source: 'gleif:lei_registry', kind: 'official_live', status: 'OK', cost_usd: 0, fetched_at: new Date().toISOString() });
        return rows.some((row) => {
          const entity = asRecord(asRecord(asRecord(row)?.attributes)?.entity);
          if (!businessMatches(pickString(asRecord(entity?.legalName), ['name'])) || entity?.status !== 'ACTIVE') return false;
          const hq = asRecord(entity.headquartersAddress);
          return normalize(String(asArray(hq?.addressLines)[0] ?? '')) === normalize(input.primary_line)
            && normalize(pickString(hq, ['city'])) === normalize(input.city)
            && pickString(hq, ['region'])?.replace(/^US-/, '') === input.state
            && pickString(hq, ['postalCode'])?.slice(0, 5) === input.zip_code.slice(0, 5);
        });
      })
      .catch(() => false);

    const mapsPlace = input.google_maps_place ?? `${input.business_name}, ${input.city}, ${input.state}`;

    const [lobRes, swRes, mapsRes, rdapAgeDays, gleifFound] = await Promise.all([
      scope.callMonid(
        'lob_address_verify',
        {
          recipient: input.business_name,
          primary_line: input.primary_line,
          city: input.city,
          state: input.state,
          zip_code: input.zip_code,
        },
        { required: false },
      ),
      scope.callMonid('similarweb_overview', { domain: cleanDomain }, { required: false }),
      scope.callMonid('google_maps_reviews', { place: mapsPlace, sort: 'newest', limit: 10 }, { required: false }),
      rdapPromise,
      gleifPromise,
    ]);

    if (!lobRes && !swRes && !mapsRes) {
      throw new RecipeUpstreamError('All live Lob, SimilarWeb and Google Maps KYB sources failed ($0.00 charged).');
    }
    assertMultiSourceQuorum(scope, 2, 'R43 us-address-business-fraud-shield');

    const lobObj = asRecord(asRecord(lobRes?.value)?.data) ?? asRecord(lobRes?.value);
    const analysis = asRecord(lobObj?.deliverability_analysis) ?? lobObj;
    const components = asRecord(lobObj?.components);
    const stdPrimary = pickString(lobObj, ['primary_line']);
    const stdCity = pickString(components, ['city']) ?? pickString(lobObj, ['city']) ?? input.city;
    const stdState = pickString(components, ['state']) ?? pickString(lobObj, ['state']) ?? input.state;
    const stdZip = pickString(components, ['zip_code']) ?? pickString(lobObj, ['zip_code']) ?? input.zip_code;
    const standardizedAddress = stdPrimary ? truncateStr(`${stdPrimary}, ${stdCity}, ${stdState} ${stdZip}`, 140) : null;
    const deliverability = pickString(lobObj, ['deliverability']);
    const cmraFlag = parseBoolFlag(analysis?.dpv_cmra ?? lobObj?.dpv_cmra ?? lobObj?.is_cmra);
    const vacantFlag = parseBoolFlag(analysis?.dpv_vacant ?? lobObj?.dpv_vacant ?? lobObj?.is_vacant);
    const rdi = pickString(components, ['address_type']) ?? pickString(lobObj, ['address_type', 'rdi']);

    const swOuter = asRecord(swRes?.value);
    const swObj = asRecord(swOuter?.data) ?? swOuter;
    const swFound = swOuter?.found !== false && swObj?.found !== false;
    const visitsRaw = swFound
      ? (pickNumber(swObj, ['monthlyVisits', 'visits', 'totalVisits', 'monthly_visits'])
        ?? pickNumber(asRecord(swObj?.engagements ?? swObj?.engagments ?? swObj?.engagement), ['visits', 'monthlyVisits']))
      : null;
    const visits = visitsRaw !== null ? Math.round(visitsRaw) : null;

    const mapsObj = asRecord(mapsRes?.value);
    const place = asRecord(mapsObj?.place) ?? asRecord(mapsObj?.place_info) ?? mapsObj;
    const mapsRows = asArray(mapsObj?.reviews ?? mapsObj?.results ?? mapsObj?.data ?? mapsRes?.value).filter((value) => {
      const review = asRecord(value);
      const name = pickString(review, ['business_name', 'place_name']) ?? pickString(place, ['name', 'title', 'business_name']);
      const address = pickString(review, ['business_address', 'place_address']) ?? pickString(place, ['address', 'formatted_address']);
      return businessMatches(name) && addressMatches(address) && !!(review?.rating || review?.text || review?.snippet);
    });

    const sanctionsHits = runtime.sanctionsStore.screen([input.business_name]).filter((h) => h.match_score >= 0.85);
    scope.recordSource({
      source: `unitcostlab:sanctions_${runtime.sanctionsStore.version}`,
      kind: 'local_rules',
      status: 'OK',
      cost_usd: 0,
    });

    const riskFlags: string[] = [];
    let risk = 20;
    if (sanctionsHits.length > 0) {
      risk = 98;
      riskFlags.push(`OFAC/BIS/UFLPA sanctions match (${sanctionsHits[0]!.list}).`);
    }
    if (deliverability && /undeliverable|no_match/i.test(deliverability)) {
      risk += 35;
      riskFlags.push(`Lob USPS reports address deliverability="${deliverability}".`);
    }
    if (cmraFlag === true) {
      risk += 28;
      riskFlags.push('USPS CMRA flag triggered: address belongs to a commercial mail receiving agency / virtual mailbox.');
    }
    if (vacantFlag === true) {
      risk += 25;
      riskFlags.push('USPS DPV indicates the physical premises are currently vacant.');
    }
    if (rdapAgeDays !== null && rdapAgeDays < 180) {
      risk += 20;
      riskFlags.push(`Young domain registration (${rdapAgeDays} days old via RDAP).`);
    }
    if (visits !== null && visits < 2_000 && mapsRows.length === 0) {
      risk += 14;
      riskFlags.push('Minimal web traffic (<2k/mo) and zero sampled Google Maps storefront reviews.');
    }
    if (gleifFound) risk -= 12;
    if (visits !== null && visits >= 50_000) risk -= 10;
    if (mapsRows.length >= 5) risk -= 8;
    const boundedRisk = Math.max(0, Math.min(100, Math.round(risk)));

    const hasVerifiedLobReceipt = Boolean(lobRes && addressMatches(standardizedAddress) && deliverability?.toLowerCase() === 'deliverable');
    const hasOperatingFootprint = mapsRows.length >= 1 && cmraFlag === false && vacantFlag === false;

    if (lobRes && deliverability && !addressMatches(standardizedAddress)) riskFlags.push('Postal address missing or inconsistent with requested location.');
    if (!lobRes || !deliverability) {
      riskFlags.push('USPS/Lob address receipt missing — web traffic alone cannot certify a physical merchant address.');
    } else if (hasVerifiedLobReceipt && !hasOperatingFootprint) {
      riskFlags.push('Address is USPS-deliverable, but matched storefront reviews or explicit non-CMRA and occupancy checks are missing.');
    }

    let verdict: z.infer<typeof outputSchema>['verdict'] = 'VERIFIED_PHYSICAL_MERCHANT';
    if (sanctionsHits.length > 0) {
      verdict = 'SANCTIONS_HOLD';
    } else if (boundedRisk >= 62 || vacantFlag === true || (deliverability && /undeliverable|no_match/i.test(deliverability))) {
      verdict = 'HIGH_SHELL_COMPANY_RISK';
    } else if (!hasVerifiedLobReceipt) {
      // High-consequence KYB guard: never certify physical address without a verified Lob/USPS receipt.
      verdict = cmraFlag === true ? 'VIRTUAL_MAILBOX_OR_CMRA_CAUTION' : 'LIMITED_EVIDENCE';
    } else if (cmraFlag === true || boundedRisk >= 38) {
      verdict = 'VIRTUAL_MAILBOX_OR_CMRA_CAUTION';
    } else if (!hasOperatingFootprint) {
      // Postal deliverability alone does not prove active physical operations by this merchant.
      verdict = 'LIMITED_EVIDENCE';
    }

    const limitations: string[] = [];
    if (!lobRes || !deliverability) {
      limitations.push('Lob USPS address verification receipt unavailable; physical address, CMRA and vacancy status are unconfirmed.');
    }
    if (hasVerifiedLobReceipt && !hasOperatingFootprint) {
      limitations.push('USPS deliverability only confirms a valid mail drop, not that this business actively operates on-site.');
    }
    if (rdapAgeDays === null) limitations.push('RDAP domain registration timestamp unavailable.');
    limitations.push('Registered-agent addresses in DE/WY/NV frequently trigger CMRA flags for legitimate startups; review alongside web traffic and LEI.');

    const summary = truncateStr(
      `${input.business_name} (${input.city}, ${input.state}): ${verdict} (fraud risk ${boundedRisk}/100). USPS=${deliverability ?? 'n/a'}, CMRA=${cmraFlag ?? 'n/a'}, vacant=${vacantFlag ?? 'n/a'}, visits=${visits ?? 'n/a'}, GLEIF LEI=${gleifFound}.`,
      360,
    );

    const output = outputSchema.parse({
      verdict,
      business_name: input.business_name,
      fraud_risk_score_0_to_100: boundedRisk,
      summary,
      address_verification: {
        standardized_address: standardizedAddress,
        deliverability,
        cmra_virtual_mailbox: cmraFlag,
        vacant_flag: vacantFlag,
        residential_or_commercial: rdi,
      },
      digital_and_entity_footprint: {
        similarweb_monthly_visits: visits,
        google_maps_reviews_sampled: mapsRows.length,
        rdap_domain_age_days: rdapAgeDays,
        gleif_lei_found: gleifFound,
        sanctions_hit: sanctionsHits.length > 0,
      },
      risk_flags: riskFlags.slice(0, 6),
      limitations: limitations.slice(0, 6),
      sources: scope.receipts.slice(0, 8),
      meta: {
        recipe_id: 'R43',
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
