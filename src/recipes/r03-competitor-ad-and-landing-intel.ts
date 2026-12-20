import { z } from 'zod';
import { createRecipeCallScope, RecipeUpstreamError } from '../core/monid-recipes.js';
import { safePublicFetch } from '../core/safe-http.js';
import {
  asArray,
  asRecord,
  defineRecipe,
  normalizeDomainToken,
  pickString,
  RecipeMetaSchema,
  RecipeSourceReceiptSchema,
  truncateStr,
} from './types.js';

export const R03InputSchema = z
  .strictObject({
    brand_or_domain: z
      .string()
      .trim()
      .min(2)
      .max(120)
      .describe('Competitor brand name or public domain to audit across live ad libraries (e.g. "ridge.com" or "Ridge Wallet").'),
    country: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z]{2}$/, 'country must be a 2-letter ISO code (e.g. US, GB, DE).')
      .default('US')
      .describe('Two-letter ISO country code for live ad library filtering (default: US).'),
    platforms: z
      .array(z.enum(['meta', 'google', 'tiktok']))
      .min(1)
      .max(3)
      .default(['meta', 'google'])
      .describe('Ad libraries to query in parallel via Monid: meta, google, and/or tiktok (default: ["meta", "google"]).'),
    verify_landing_pages: z
      .boolean()
      .default(true)
      .describe('Set true to fetch up to 2 unique public ad landing pages and audit live price, stock, and promo drift.'),
  })
  .describe('Audit a competitor’s live Meta, Google & TikTok ads, extract winning hooks, and verify landing-page offer drift.');

const CreativeWinnerSchema = z.object({
  platform: z.enum(['meta', 'google', 'tiktok']),
  ad_id: z.string(),
  headline: z.string(),
  cta: z.string().nullable(),
  landing_url: z.string().nullable(),
  started_at: z.string().nullable(),
  active_days: z.number().int().nonnegative().nullable(),
  hook_angles: z.array(z.string()).max(4),
});

const LandingAuditItemSchema = z.object({
  landing_url: z.string(),
  platform: z.enum(['meta', 'google', 'tiktok']),
  ad_headline: z.string(),
  http_status: z.number().int().nullable(),
  verdict: z.string(),
  recommended_action: z.string(),
  conflict_count: z.number().int().nonnegative(),
  critical_count: z.number().int().nonnegative(),
  top_conflict_codes: z.array(z.string()).max(4),
});

export const R03OutputSchema = z.object({
  verdict: z.enum([
    'AGGRESSIVE_SCALING_WITH_DRIFT',
    'AGGRESSIVE_SCALING_CLEAN',
    'ACTIVE_TESTING',
    'LOW_OR_INACTIVE_SPEND',
  ]),
  summary: z.string(),
  target: z.object({
    brand_or_domain: z.string(),
    domain: z.string().nullable(),
    country: z.string(),
    platforms_queried: z.array(z.enum(['meta', 'google', 'tiktok'])),
  }),
  channel_coverage: z.object({
    total_unique_ads: z.number().int().nonnegative(),
    meta_active_ads: z.number().int().nonnegative().nullable(),
    google_active_ads: z.number().int().nonnegative().nullable(),
    tiktok_active_ads: z.number().int().nonnegative().nullable(),
    longest_running_days: z.number().int().nonnegative().nullable(),
  }),
  creative_themes: z.array(z.object({ angle: z.string(), ads_count: z.number().int().positive() })).max(6),
  top_longest_running_ads: z.array(CreativeWinnerSchema).max(6),
  landing_page_audits: z.array(LandingAuditItemSchema).max(2),
  coverage_gaps: z.array(z.string()).max(8),
  sources: z.array(RecipeSourceReceiptSchema),
  meta: RecipeMetaSchema,
});

interface NormalizedAd {
  platform: 'meta' | 'google' | 'tiktok';
  adId: string;
  headline: string;
  body: string;
  cta: string | null;
  landingUrl: string | null;
  startedAt: string | null;
  activeDays: number | null;
  hookAngles: string[];
}

const HOOK_PATTERNS: ReadonlyArray<{ angle: string; pattern: RegExp }> = [
  { angle: 'discount_promo', pattern: /\b(?:\d{1,2}%\s*off|save\s*\$?\d+|promo|coupon|code|flash\s*sale|deal|clearance)\b/i },
  { angle: 'urgency_scarcity', pattern: /\b(?:limited\s*(?:time|stock)|ends\s*(?:soon|tonight|today)|selling\s*fast|last\s*chance|hurry|almost\s*gone)\b/i },
  { angle: 'social_proof', pattern: /\b(?:\d[\d,+]*\s*(?:reviews?|customers?|5-star|sold)|#\s*1\b|best\s*seller|award|trusted\s*by)\b/i },
  { angle: 'free_shipping_trial', pattern: /\b(?:free\s*shipping|free\s*trial|money[\s-]*back|risk[\s-]*free|lifetime\s*warranty|guarantee)\b/i },
  { angle: 'feature_benefit', pattern: /\b(?:waterproof|lightweight|rfid|ergonomic|faster|instant|durable|upgrade|all-in-one|ai-powered)\b/i },
];

function classifyHooks(text: string): string[] {
  const angles: string[] = [];
  for (const { angle, pattern } of HOOK_PATTERNS) {
    if (pattern.test(text)) angles.push(angle);
  }
  return angles.length ? angles.slice(0, 4) : ['brand_general'];
}

function parseStartDate(raw: unknown, nowMs: number): { iso: string | null; activeDays: number | null } {
  let ts: number | null = null;
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    ts = raw > 1e12 ? raw : raw > 1e9 ? raw * 1000 : null;
  } else if (typeof raw === 'string' && raw.trim()) {
    const num = Number(raw.trim());
    if (Number.isFinite(num) && num > 1e9) {
      ts = num > 1e12 ? num : num * 1000;
    } else {
      const parsed = Date.parse(raw.trim());
      if (Number.isFinite(parsed)) ts = parsed;
    }
  }
  if (ts === null || ts > nowMs + 86_400_000) return { iso: null, activeDays: null };
  const days = Math.max(0, Math.floor((nowMs - ts) / 86_400_000));
  return { iso: new Date(ts).toISOString().slice(0, 10), activeDays: days };
}

const AD_LIBRARY_VIEWER_HOST_RE = /(?:^|\.)(?:adstransparency\.google\.com|library\.tiktok\.com)$/i;

const EU_EEA_COUNTRIES = new Set([
  'AT', 'BE', 'BG', 'HR', 'CY', 'CZ', 'DK', 'EE', 'FI', 'FR', 'DE', 'GR', 'HU', 'IE',
  'IT', 'LV', 'LT', 'LU', 'MT', 'NL', 'PL', 'PT', 'RO', 'SK', 'SI', 'ES', 'SE', 'IS', 'LI', 'NO',
]);

const REGION_NAMES = new Intl.DisplayNames(['en'], { type: 'region' });

function countryCodeToLocation(code: string): string {
  try {
    return REGION_NAMES.of(code.toUpperCase()) ?? code.toUpperCase();
  } catch {
    return code.toUpperCase();
  }
}

function sanitizePublicLandingUrl(raw: string | null): string | null {
  if (!raw) return null;
  try {
    const u = new URL(raw.trim());
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return null;
    if (u.username || u.password) return null;
    if (AD_LIBRARY_VIEWER_HOST_RE.test(u.hostname)) return null;
    return u.toString();
  } catch {
    return null;
  }
}

function extractAdList(payload: unknown): Record<string, unknown>[] {
  const root = asRecord(payload);
  if (!root) return asArray(payload).map(asRecord).filter(Boolean) as Record<string, unknown>[];
  const candidates = [
    root.ads,
    root.top_ads,
    root.bottom_ads,
    root.shopping_ads,
    root.local_ads,
    root.results,
    root.data,
    root.creatives,
    root.items,
    asRecord(root.data)?.ads,
    asRecord(root.data)?.results,
    asRecord(root.data)?.creatives,
  ];
  for (const list of candidates) {
    if (Array.isArray(list) && list.length > 0) {
      return list.map(asRecord).filter(Boolean) as Record<string, unknown>[];
    }
  }
  return [];
}

const GENERIC_REDIRECT_HOST_RE =
  /(?:^|\.)(?:l\.facebook\.com|lm\.facebook\.com|bit\.ly|t\.co|linktr\.ee|amzn\.to|amazon\.com|sho\.pe|tinyurl\.com|ow\.ly|fb\.me|instagram\.com|youtube\.com|youtu\.be|tiktok\.com)$/i;

function normalizeBrandAlphaNum(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, '');
}

function hostBelongsToDomain(host: string, targetDomain: string): boolean {
  const h = host.toLowerCase().replace(/^www\./, '');
  const d = targetDomain.toLowerCase().replace(/^www\./, '');
  return h === d || h.endsWith(`.${d}`);
}

function textMatchesTargetBrand(text: string, target: { domain: string | null; brandQuery: string; rawInput: string }): boolean {
  const lower = text.toLowerCase();
  if (target.domain && lower.includes(target.domain)) return true;
  const compact = normalizeBrandAlphaNum(text);
  const brandCompact = normalizeBrandAlphaNum(target.brandQuery);
  if (brandCompact.length >= 3 && compact.includes(brandCompact)) return true;
  const rawCompact = normalizeBrandAlphaNum(target.rawInput);
  if (rawCompact.length >= 3 && compact.includes(rawCompact)) return true;
  const words = target.brandQuery
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length >= 3);
  if (words.length > 0 && words.every((w) => new RegExp(`\\b${w}\\b`, 'i').test(text))) return true;
  return false;
}

function isAdAttributedToTarget(
  row: Record<string, unknown>,
  snapshot: Record<string, unknown>,
  landingUrl: string | null,
  target: { domain: string | null; brandQuery: string; rawInput: string },
): boolean {
  const advertiserName =
    pickString(snapshot, ['page_name', 'pageName', 'advertiser_name', 'advertiserName', 'brand_name', 'brandName']) ??
    pickString(row, ['page_name', 'pageName', 'advertiser_name', 'advertiserName', 'brand_name', 'brandName']);
  const explicitRowDomain = normalizeDomainToken(
    pickString(row, ['domain', 'advertiser_domain', 'website', 'website_domain']) ??
      pickString(snapshot, ['domain', 'advertiser_domain', 'website', 'website_domain']) ??
      '',
  );
  let landingHost: string | null = null;
  if (landingUrl) {
    try {
      landingHost = normalizeDomainToken(new URL(landingUrl).hostname);
    } catch {
      landingHost = null;
    }
  }

  if (target.domain) {
    if (explicitRowDomain && !hostBelongsToDomain(explicitRowDomain, target.domain)) {
      return false;
    }
    const landingMatchesDomain = landingHost ? hostBelongsToDomain(landingHost, target.domain) : false;
    const advertiserMatchesBrand = advertiserName ? textMatchesTargetBrand(advertiserName, target) : false;
    if (landingHost && !landingMatchesDomain && !GENERIC_REDIRECT_HOST_RE.test(landingHost) && !advertiserMatchesBrand) {
      return false;
    }
    if (advertiserName && !advertiserMatchesBrand && !landingMatchesDomain) {
      return false;
    }
    return true;
  }

  const advertiserMatchesBrand = advertiserName ? textMatchesTargetBrand(advertiserName, target) : false;
  const landingMatchesBrand = landingHost ? textMatchesTargetBrand(landingHost, target) : false;
  if (advertiserName && !advertiserMatchesBrand && !landingMatchesBrand) {
    return false;
  }
  if (landingHost && !GENERIC_REDIRECT_HOST_RE.test(landingHost) && !landingMatchesBrand && !advertiserMatchesBrand) {
    return false;
  }
  return true;
}

function normalizePlatformAds(
  platform: 'meta' | 'google' | 'tiktok',
  payload: unknown,
  nowMs: number,
  target: { domain: string | null; brandQuery: string; rawInput: string },
): { ads: NormalizedAd[]; excludedOffBrand: number } {
  const items = extractAdList(payload).slice(0, 60);
  const out: NormalizedAd[] = [];
  let excludedOffBrand = 0;
  for (let i = 0; i < items.length; i += 1) {
    const row = items[i]!;
    if (row.is_active === false || row.active === false ||
        /^(?:inactive|expired|paused|ended|archived|deleted)$/i.test(pickString(row, ['status', 'active_status']) ?? '')) continue;
    const snapshot =
      asRecord(row.snapshot) ??
      asRecord(row.creative) ??
      asRecord(asArray(row.creatives)[0]) ??
      row;
    const bodyRec = asRecord(snapshot.body);
    const adId =
      pickString(row, ['ad_archive_id', 'ad_id', 'adId', 'creative_id', 'creativeId', 'id', 'archive_id']) ??
      `${platform}-${i + 1}`;
    const headline =
      pickString(snapshot, ['title', 'headline', 'ad_title', 'adTitle', 'link_title', 'page_name', 'pageName']) ??
      pickString(row, ['title', 'headline', 'ad_title', 'adTitle', 'advertiser_name', 'advertiserName', 'brand_name', 'brandName', 'pageName', 'domain']) ??
      '';
    const body =
      pickString(bodyRec, ['text', 'markup']) ??
      pickString(snapshot, ['body_text', 'description', 'snippet', 'caption', 'ad_text', 'text']) ??
      pickString(row, ['description', 'snippet', 'body', 'ad_text', 'text', 'format']) ??
      '';
    const cta =
      pickString(snapshot, ['cta_text', 'ctaText', 'call_to_action', 'cta']) ??
      pickString(row, ['cta_text', 'ctaText', 'call_to_action', 'cta']);
    const landingUrl = sanitizePublicLandingUrl(
      pickString(snapshot, ['link_url', 'linkUrl', 'landing_url', 'landingUrl', 'destination_url', 'destinationUrl', 'website_url', 'tracking_link', 'link', 'url']) ??
        pickString(row, ['landing_url', 'landingUrl', 'destination_url', 'destinationUrl', 'link_url', 'linkUrl', 'website_url', 'tracking_link', 'link', 'url']),
    );
    if (!isAdAttributedToTarget(row, snapshot, landingUrl, target)) {
      excludedOffBrand += 1;
      continue;
    }
    const startRaw =
      row.start_date ??
      row.startDate ??
      row.started_at ??
      row.first_shown ??
      row.firstShown ??
      row.firstShownUtc ??
      row.created_at ??
      snapshot.start_date ??
      snapshot.startDate ??
      snapshot.creation_time;
    const { iso, activeDays } = parseStartDate(startRaw, nowMs);
    const combinedText = `${headline} ${body} ${cta ?? ''}`.trim();
    if (!combinedText && !landingUrl) continue;
    if (!landingUrl && !body && !cta && !iso &&
        !pickString(row, ['advertiser_name', 'advertiserName', 'page_name', 'pageName', 'brand_name', 'brandName']) &&
        !pickString(row, ['ad_archive_id', 'ad_id', 'adId', 'creative_id', 'creativeId', 'archive_id'])) continue;

    out.push({
      platform,
      adId,
      headline: truncateStr(headline || body || `${platform} creative ${adId}`, 140),
      body: truncateStr(body || headline, 420),
      cta: cta ? truncateStr(cta, 40) : null,
      landingUrl,
      startedAt: iso,
      activeDays,
      hookAngles: classifyHooks(combinedText),
    });
  }
  return { ads: out, excludedOffBrand };
}

export const r03CompetitorAdAndLandingIntel = defineRecipe({
  id: 'R03',
  slug: 'competitor-ad-and-landing-intel',
  mcpName: 'audit_competitor_ads_and_landing',
  shortLabel: 'R03 Competitor Ads & Landing Audit',
  title: 'Competitor Live Ad Library & Landing-Page Offer Drift Recipe',
  domain: 'Paid Media Intelligence & Conversion QA',
  audience: 'Performance marketers, DTC founders, CRO agencies & competitive intel agents',
  matrixGroup: 'ecommerce-intel',
  creditsPerCall: 20,
  upstreamCostCapUsd: 0.01,
  latencyTarget: '3–7s live multi-source',
  maxPayloadBytes: 4096,
  tags: ['meta-ads', 'google-ads', 'tiktok-ads', 'ad-library', 'landing-page', 'cro', 'monid-recipe'],
  requiredIngredients: ['facebook_ads', 'google_ads_company'],
  optionalIngredients: ['tiktok_ads', 'google_ads_serp'],
  freeSources: ['SSRF-Guarded Public Landing-Page Fetcher', 'Ad-to-Landing Price/Stock/Promo Drift Auditor'],
  description:
    'Live multi-platform competitor ad spy and landing-page QA fusing Meta Ad Library, Google Ads Transparency, Google Paid Search SERP, optional TikTok ads with live public landing-page price, stock & promo drift detection.',
  inputExample: {
    brand_or_domain: 'ridge.com',
    country: 'US',
    platforms: ['meta', 'google'],
    verify_landing_pages: true,
  },
  inputSchema: R03InputSchema,
  outputSchema: R03OutputSchema,
  discoverability: {
    slug: 'competitor-ad-and-landing-intel',
    mcpName: 'audit_competitor_ads_and_landing',
    useWhen:
      'Use when auditing a competitor’s live Meta, Google, or TikTok ads, ranking long-running creatives, and checking landing-page price, promo, or stock drift.',
    minimumInput: 'Supply brand_or_domain (optional country, platforms, verify_landing_pages).',
    valueAndOutput:
      'Returns the current ad inventory, creative age, common hooks and verified landing-page mismatches.',
    scopeBoundary: 'One snapshot cannot prove spend growth. HTTP 503 costs $0.',
    studioRouting: 'For GEO/AI citations use measure_geo_ai_search_visibility; for company KYB use audit_company_live_due_diligence.',
    llmsRoutingTask: 'Live competitor ad spy (Meta/Google/TikTok) + longest-running hooks + landing-page offer drift audit',
    registryTitle: 'Competitor Live Ad Spy (Meta/Google/TikTok) & Landing QA | UnitCostLab',
    registryDescription: 'Pull live Meta/Google/TikTok ads, rank hooks & verify landing-page offer drift ($0.20/call).',
  },
  async execute(runtime, input) {
    const started = performance.now();
    const nowMs = Date.now();
    const scope = createRecipeCallScope({
      runner: runtime.recipeRunner,
      cache: runtime.recipeCache,
      maxUpstreamCostUsd: 0.01,
    });

    const uniquePlatforms = [...new Set(input.platforms)] as Array<'meta' | 'google' | 'tiktok'>;
    const domain = normalizeDomainToken(input.brand_or_domain);
    const brandQuery = domain ? domain.split('.')[0] ?? input.brand_or_domain : input.brand_or_domain;

    const countryLocation = countryCodeToLocation(input.country);

    // Stage 1: Parallel Monid ad-library + live Google Paid Search SERP pulls (cross-provider AnyAPI × Litescrape)
    const [metaRes, googleRes, googleSerpRes, tiktokRes] = await Promise.all([
      uniquePlatforms.includes('meta')
        ? scope.callMonid(
            'facebook_ads',
            { query: brandQuery, country: input.country, status: 'ACTIVE' },
            { required: false },
          )
        : Promise.resolve(null),
      uniquePlatforms.includes('google') && domain
        ? scope.callMonid(
            'google_ads_company',
            { domain, region: input.country },
            { required: false },
          )
        : Promise.resolve(null),
      uniquePlatforms.includes('google')
        ? scope.callMonid(
            'google_ads_serp',
            { q: brandQuery, location: countryLocation, timeout: 50 },
            { required: false },
          )
        : Promise.resolve(null),
      uniquePlatforms.includes('tiktok')
        ? scope.callMonid(
            'tiktok_ads',
            { query: brandQuery, region: input.country },
            { required: false },
          )
        : Promise.resolve(null),
    ]);

    if (!metaRes && !googleRes && !googleSerpRes && !tiktokRes) {
      throw new RecipeUpstreamError(
        'No live Monid ad-library source succeeded for this competitor audit. Check RECIPE_MONID_* configuration.',
      );
    }

    const coverageGaps: string[] = [];
    if (uniquePlatforms.includes('meta') && !metaRes) coverageGaps.push('Meta Ad Library unavailable; omitted from totals.');
    if (uniquePlatforms.includes('google') && !googleRes && !googleSerpRes) {
      coverageGaps.push(domain
        ? 'Google Ads Transparency and Google Paid Search SERP unavailable. Omitted from totals.'
        : 'Google Paid Search SERP unavailable; brand-only query skipped Google Ads Transparency.');
    } else if (uniquePlatforms.includes('google') && !googleRes && domain) {
      coverageGaps.push('Google Ads Transparency unavailable. Only paid search SERP ads were observable for Google.');
    } else if (uniquePlatforms.includes('google') && !googleRes && !domain) {
      coverageGaps.push('Brand-only query used Google Paid Search SERP; supply a domain to also query Google Ads Transparency.');
    }
    if (uniquePlatforms.includes('tiktok') && !tiktokRes) {
      coverageGaps.push(
        EU_EEA_COUNTRIES.has(input.country)
          ? 'TikTok Commercial Content Library unavailable; omitted from totals.'
          : `TikTok Commercial Content Library only serves EU/EEA regions (${input.country} unavailable); omitted from totals.`,
      );
    }

    const targetIdentity = { domain, brandQuery, rawInput: input.brand_or_domain };
    const metaParsed = metaRes ? normalizePlatformAds('meta', metaRes.value, nowMs, targetIdentity) : { ads: [], excludedOffBrand: 0 };
    const googleCompanyParsed = googleRes ? normalizePlatformAds('google', googleRes.value, nowMs, targetIdentity) : { ads: [], excludedOffBrand: 0 };
    const googleSerpParsed = googleSerpRes ? normalizePlatformAds('google', googleSerpRes.value, nowMs, targetIdentity) : { ads: [], excludedOffBrand: 0 };
    const tiktokParsed = tiktokRes ? normalizePlatformAds('tiktok', tiktokRes.value, nowMs, targetIdentity) : { ads: [], excludedOffBrand: 0 };
    const excludedOffBrand =
      metaParsed.excludedOffBrand +
      googleCompanyParsed.excludedOffBrand +
      googleSerpParsed.excludedOffBrand +
      tiktokParsed.excludedOffBrand;

    const metaAds = metaParsed.ads;
    const googleCompanyAds = googleCompanyParsed.ads;
    const googleSerpAds = googleSerpParsed.ads;
    const googleSeen = new Set<string>();
    const googleAds: NormalizedAd[] = [];
    for (const ad of [...googleCompanyAds, ...googleSerpAds]) {
      const gKey = `${ad.headline.toLowerCase().slice(0, 72)}|${ad.landingUrl ?? ''}`;
      if (googleSeen.has(gKey)) continue;
      googleSeen.add(gKey);
      googleAds.push(ad);
    }
    const tiktokAds = tiktokParsed.ads;
    if (uniquePlatforms.includes('tiktok') && tiktokRes && tiktokAds.length === 0 && !EU_EEA_COUNTRIES.has(input.country)) {
      coverageGaps.push(`TikTok Commercial Content Library covers EU/EEA only; ${input.country} returned 0 active ads.`);
    }

    // Deduplicate ads by platform + normalized headline + landingUrl
    const seen = new Set<string>();
    const dedupedAds: NormalizedAd[] = [];
    for (const ad of [...metaAds, ...googleAds, ...tiktokAds]) {
      const key = `${ad.platform}|${ad.headline.toLowerCase().slice(0, 72)}|${ad.landingUrl ?? ''}`;
      if (seen.has(key)) continue;
      seen.add(key);
      dedupedAds.push(ad);
    }

    // A partial search or an empty page provides no evidence of ad spend.
    if (!dedupedAds.length) throw new RecipeUpstreamError('No verifiable active ads in the returned sample.');

    // Rank longest-running creatives first
    const rankedAds = [...dedupedAds].sort((a, b) => (b.activeDays ?? -1) - (a.activeDays ?? -1));
    const longestRunningDays = rankedAds[0]?.activeDays ?? null;

    // Cluster creative hook angles
    const angleCounts = new Map<string, number>();
    for (const ad of dedupedAds) {
      for (const angle of ad.hookAngles) {
        angleCounts.set(angle, (angleCounts.get(angle) ?? 0) + 1);
      }
    }
    const creativeThemes = [...angleCounts.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6)
      .map(([angle, ads_count]) => ({ angle, ads_count }));

    // Stage 2: Optional SSRF-safe live landing-page fetch + deterministic Ad-Landing Drift audit (max 2 URLs)
    const landingAudits: z.output<typeof LandingAuditItemSchema>[] = [];
    if (input.verify_landing_pages) {
      const candidates: NormalizedAd[] = [];
      const seenUrls = new Set<string>();
      for (const ad of rankedAds) {
        if (!ad.landingUrl) continue;
        if (seenUrls.has(ad.landingUrl)) continue;
        seenUrls.add(ad.landingUrl);
        candidates.push(ad);
        if (candidates.length >= 2) break;
      }
      if (candidates.length === 0) {
        coverageGaps.push('No public HTTPS landing URLs were present in active ad payloads to audit.');
      } else {
        const fetcher = runtime.recipePublicFetcher ?? safePublicFetch;
        const settledPages = await Promise.all(
          candidates.map(async (ad) => {
            try {
              const page = await fetcher(ad.landingUrl!, {
                timeoutMs: 4500,
                maxBytes: 192 * 1024,
                maxRedirects: 2,
                headers: { Accept: 'text/html, application/xhtml+xml;q=0.9, text/plain;q=0.8' },
              });
              scope.recordSource({
                source: `public_landing:${new URL(ad.landingUrl!).hostname}`,
                kind: 'public_web',
                status: page.ok ? 'OK' : 'UNAVAILABLE',
                cost_usd: 0,
                fetched_at: new Date().toISOString(),
                note: `HTTP ${page.status}`,
              });
              if (!page.ok || page.bodyText.trim().length < 10) {
                return {
                  landing_url: ad.landingUrl!,
                  platform: ad.platform,
                  ad_headline: ad.headline,
                  http_status: page.status,
                  verdict: 'LANDING_FETCH_NON_200',
                  recommended_action: 'VERIFY_LANDING',
                  conflict_count: 1,
                  critical_count: page.status >= 400 ? 1 : 0,
                  top_conflict_codes: [`HTTP_${page.status}`],
                };
              }
              const drift = await runtime.adLandingDriftService.check({
                ad_platform: ad.platform,
                ad_headline: ad.headline.length >= 2 ? ad.headline : 'Sponsored Ad',
                ad_body: ad.body || undefined,
                landing_html: page.bodyText.slice(0, 110_000),
              });
              scope.recordSource({
                source: 'local_ad_landing_drift_engine',
                kind: 'local_rules',
                status: 'OK',
                cost_usd: 0,
                note: `${drift.output.verdict} (${drift.output.summary.conflict_count} conflicts)`,
              });
              return {
                landing_url: ad.landingUrl!,
                platform: ad.platform,
                ad_headline: ad.headline,
                http_status: page.status,
                verdict: drift.output.verdict,
                recommended_action: drift.output.recommended_action,
                conflict_count: drift.output.summary.conflict_count,
                critical_count: drift.output.summary.critical_count,
                top_conflict_codes: drift.output.conflicts.map((c) => c.code).slice(0, 4),
              };
            } catch (err) {
              scope.recordSource({
                source: `public_landing:${ad.landingUrl}`,
                kind: 'public_web',
                status: 'UNAVAILABLE',
                cost_usd: 0,
                note: err instanceof Error ? err.message : 'Landing fetch failed',
              });
              coverageGaps.push(`Landing page audit skipped for ${truncateStr(ad.landingUrl!, 70)} (unreachable or blocked).`);
              return null;
            }
          }),
        );
        for (const item of settledPages) {
          if (item) landingAudits.push(item);
        }
      }
    } else {
      scope.recordSource({
        source: 'public_landing_audit',
        kind: 'public_web',
        status: 'SKIPPED',
        cost_usd: 0,
        note: 'verify_landing_pages=false',
      });
    }

    const totalAds = dedupedAds.length;
    const hasDrift = landingAudits.some(
      (a) =>
        a.critical_count > 0 ||
        a.conflict_count > 0 ||
        a.verdict === 'CONFLICT_DETECTED' ||
        a.verdict === 'CRITICAL_AD_WASTE_STOP' ||
        a.verdict === 'LANDING_FETCH_NON_200',
    );
    // One inventory snapshot establishes duration but cannot measure changes in reach or spend.
    const verdict = 'ACTIVE_TESTING';

    const topAngle = creativeThemes[0]?.angle ?? 'none';
    const caveatParts: string[] = [];
    if (excludedOffBrand > 0) caveatParts.push(`excluded ${excludedOffBrand} off-brand ad(s)`);
    caveatParts.push('single-snapshot sample; scaling verdict withheld');
    const caveatSuffix = caveatParts.length ? ` Note: ${caveatParts.join('; ')}.` : '';
    const summary = truncateStr(
      `Found ${totalAds} unique active ads for ${input.brand_or_domain} (${input.country}; longest ${longestRunningDays ?? 'n/a'}d; top hook: ${topAngle}). Verified ${landingAudits.length} landing page(s): ${hasDrift ? 'offer/availability drift detected' : 'no confirmed offer drift'}.${caveatSuffix}`,
      320,
    );

    const output: z.output<typeof R03OutputSchema> = {
      verdict,
      summary,
      target: {
        brand_or_domain: input.brand_or_domain,
        domain,
        country: input.country,
        platforms_queried: uniquePlatforms,
      },
      channel_coverage: {
        total_unique_ads: totalAds,
        meta_active_ads: metaRes ? metaAds.length : null,
        google_active_ads: googleRes || googleSerpRes ? googleAds.length : null,
        tiktok_active_ads: tiktokRes ? tiktokAds.length : null,
        longest_running_days: longestRunningDays,
      },
      creative_themes: creativeThemes,
      top_longest_running_ads: rankedAds.slice(0, 6).map((ad) => ({
        platform: ad.platform,
        ad_id: ad.adId,
        headline: ad.headline,
        cta: ad.cta,
        landing_url: ad.landingUrl,
        started_at: ad.startedAt,
        active_days: ad.activeDays,
        hook_angles: ad.hookAngles,
      })),
      landing_page_audits: landingAudits,
      coverage_gaps: coverageGaps.slice(0, 8),
      sources: [...scope.receipts],
      meta: {
        recipe_id: 'R03',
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

    const validated = R03OutputSchema.parse(output);
    const responseBytes = Buffer.byteLength(JSON.stringify(validated), 'utf8');
    return { output: validated, upstreamCostUsd: scope.upstreamCostUsd, responseBytes };
  },
});
