import { z } from 'zod';
import { createRecipeCallScope, RecipeUpstreamError } from '../core/monid-recipes.js';
import {
  asArray,
  asRecord,
  assertMultiSourceQuorum,
  defineRecipe,
  parseAnyNumber,
  parseUsdNumber,
  pickString,
  RecipeMetaSchema,
  RecipeSourceReceiptSchema,
  round2,
  truncateStr,
} from './types.js';

const CAP_USD = 0.07;
const MAX_PAYLOAD_BYTES = 4096;
const HIDDEN_COMPLAINT_RE = /\b(resort fee|hidden fee|noise|noisy|thin walls|mold|dirty|bedbug|bed bug|cockroach|construction|unclean|cancel|scam|parking fee)\b/i;

const inputSchema = z.strictObject({
  destination_or_hotel: z.string().trim().min(2).max(120)
    .describe('Destination city or hotel name to compare across Booking, Airbnb and Google Hotels (e.g. "Downtown Austin TX" or "Hilton Miami Downtown").'),
  check_in: z.string().trim().date()
    .describe('Check-in date in YYYY-MM-DD format (e.g. "2027-02-10").'),
  check_out: z.string().trim().date()
    .describe('Check-out date in YYYY-MM-DD format (e.g. "2027-02-13").'),
  adults: z.number().int().min(1).max(8).default(2)
    .describe('Number of adult guests for nightly pricing parity (default 2).'),
  google_maps_place_id: z.string().trim().min(4).max(120).optional()
    .describe('Optional Google Maps place ID or URL to scan recent guest reviews for hidden fees, noise or cleanliness complaints.'),
}).refine((i) => i.check_out > i.check_in, { path: ['check_out'], message: 'Check-out must be after check-in.' });

const outputSchema = z.object({
  verdict: z.enum([
    'STRONG_ARBITRAGE_OR_PARITY_GAP',
    'BALANCED_OTA_PARITY',
    'HIDDEN_FEE_OR_COMPLAINT_RISK',
    'LIMITED_EVIDENCE',
  ]),
  destination_or_hotel: z.string(),
  nights: z.number().int(),
  summary: z.string(),
  ota_parity: z.object({
    google_hotels_median_nightly_usd: z.number().nullable(),
    booking_median_nightly_usd: z.number().nullable(),
    airbnb_median_nightly_usd: z.number().nullable(),
    cheapest_channel: z.enum(['google_hotels', 'booking', 'airbnb']).nullable(),
    max_channel_spread_pct: z.number().nullable(),
    total_properties_compared: z.number().int(),
  }),
  guest_risk_audit: z.object({
    reviews_scanned: z.number().int(),
    hidden_complaint_hits: z.number().int(),
    complaint_rate_pct: z.number(),
  }),
  limitations: z.array(z.string()).max(6),
  sources: z.array(RecipeSourceReceiptSchema).max(8),
  meta: RecipeMetaSchema,
});

type RefundPolicyBucket = 'refundable' | 'non_refundable' | 'unknown';

interface PricedRateSample {
  price: number;
  property: string;
  cohort: string;
  complete: boolean;
}

const NON_REFUNDABLE_RE = /\b(non[- ]?refundable|no[- ]?refund|no free cancellation|strict cancellation)\b/i;
const REFUNDABLE_RE = /\b(free cancellation|fully refundable|refundable|flexible cancellation)\b/i;

function classifyRefundPolicy(obj: Record<string, unknown> | null): RefundPolicyBucket {
  if (!obj) return 'unknown';
  if (obj.non_refundable === true || obj.nonRefundable === true || obj.refundable === false || obj.is_refundable === false || obj.free_cancellation === false || obj.freeCancellation === false) {
    return 'non_refundable';
  }
  if (obj.free_cancellation === true || obj.freeCancellation === true || obj.refundable === true || obj.is_refundable === true) {
    return 'refundable';
  }
  const policyText = [
    pickString(obj, ['cancellation_policy', 'cancellationPolicy', 'rate_type', 'rateType', 'cancellation', 'policy', 'title', 'name', 'hotel_name', 'description']) ?? '',
    asArray(obj.tags).map(String).join(' '),
    asArray(obj.badges).map(String).join(' '),
  ].join(' ');
  if (NON_REFUNDABLE_RE.test(policyText)) return 'non_refundable';
  if (REFUNDABLE_RE.test(policyText)) return 'refundable';
  return 'unknown';
}

function extractNightlySamples(payload: unknown, nights: number, input: z.infer<typeof inputSchema>): PricedRateSample[] {
  const rec = asRecord(payload);
  const rows = asArray(
    rec?.properties ?? rec?.hotels ?? rec?.results ?? rec?.listings ?? rec?.items ?? rec?.data ?? payload,
  );
  const out: PricedRateSample[] = [];
  for (const row of rows) {
    const obj = asRecord(row);
    const rateNight = asRecord(obj?.rate_per_night);
    const totalRate = asRecord(obj?.total_rate);
    const priceObj = asRecord(obj?.price);
    const policy = classifyRefundPolicy(obj);
    if (!obj) continue;
    const currency = obj.currency ?? obj.currency_code ?? priceObj?.currency;
    const nightly = parseUsdNumber(rateNight?.extracted_lowest ?? rateNight?.lowest ?? obj.price_per_night ??
      obj.nightly_price ?? priceObj?.per_night ?? priceObj?.rate, rateNight?.currency ?? currency);
    const total = parseUsdNumber(totalRate?.extracted_lowest ?? totalRate?.lowest ?? obj.total_price ?? priceObj?.total,
      totalRate?.currency ?? currency);
    const price = nightly ?? (total !== null ? total / nights : nights === 1 ? parseUsdNumber(obj.price, currency) : null);
    if (price === null || price <= 0 || price > 50_000) continue;
    const normalize = (s: string | null) => s?.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '') ?? '';
    const property = normalize(pickString(obj, ['hotel_name', 'property_name', 'name']));
    const room = normalize(pickString(obj, ['room_type', 'room_name', 'roomType', 'room']));
    const occupancy = parseAnyNumber(obj.adults ?? obj.guests ?? obj.occupancy) ?? input.adults;
    const taxes = obj.taxes_included ?? obj.tax_included ?? obj.includes_taxes ?? obj.includes_taxes_and_fees;
    const dateIn = pickString(obj, ['check_in', 'check_in_date', 'checkIn']);
    const dateOut = pickString(obj, ['check_out', 'check_out_date', 'checkOut']);
    if (occupancy !== input.adults || (dateIn && dateIn !== input.check_in) || (dateOut && dateOut !== input.check_out)) continue;
    const cohort = JSON.stringify([property, room, occupancy, taxes, policy, obj.cancellation_deadline, obj.meal_plan]);
    const complete = !!room && typeof taxes === 'boolean' && policy !== 'unknown';
    out.push({ price: round2(price), property, cohort, complete });
  }
  return out;
}

function medianPrice(vals: number[]): number | null {
  if (vals.length === 0) return null;
  const s = [...vals].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 === 0 ? round2((s[m - 1]! + s[m]!) / 2) : round2(s[m]!);
}

export const r39 = defineRecipe({
  id: 'R39',
  slug: 'travel-hotel-pricing-parity-audit',
  mcpName: 'audit_hotel_ota_pricing_and_risks',
  shortLabel: 'Hotel OTA Parity Audit',
  title: 'Hotel & STR Cross-OTA Pricing Parity & Hidden Complaint Audit',
  domain: 'Travel & Hospitality Revenue Intel',
  audience: 'Corporate travel managers, hospitality revenue teams, and AI booking agents',
  matrixGroup: 'ecommerce-intel',
  creditsPerCall: 35,
  upstreamCostCapUsd: CAP_USD,
  latencyTarget: '6–18s live Google Hotels × Booking × Airbnb parity audit',
  maxPayloadBytes: MAX_PAYLOAD_BYTES,
  tags: ['recipes', 'pro', 'travel', 'hotels', 'booking', 'airbnb', 'google-hotels', 'parity'],
  requiredIngredients: ['booking_search', 'airbnb_search', 'serpapi_google_hotels'],
  optionalIngredients: ['google_maps_reviews'],
  freeSources: ['Fee-adjusted nightly cross-OTA parity spread & complaint risk analyzer'],
  description: 'Compares live nightly hotel and short-term rental rates across Google Hotels, Booking.com and Airbnb while scanning recent Google Maps reviews for hidden fees and complaints.',
  inputExample: {
    destination_or_hotel: 'Downtown Austin TX',
    check_in: '2027-02-10',
    check_out: '2027-02-13',
    adults: 2,
  },
  inputSchema,
  outputSchema,
  discoverability: {
    slug: 'travel-hotel-pricing-parity-audit',
    mcpName: 'audit_hotel_ota_pricing_and_risks',
    useWhen: 'Use when comparing live hotel and short-term rental nightly rates across Google Hotels, Booking.com and Airbnb plus recent guest complaint risks.',
    minimumInput: 'Requires destination_or_hotel, check_in and check_out (optional adults, google_maps_place_id).',
    valueAndOutput: 'Fuses live Google Hotels, Booking, Airbnb and Google Maps reviews into cheapest channel, OTA spread % and complaint risk.',
    scopeBoundary: 'Not for US residential real-estate STR vs LTR investment underwriting.',
    llmsRoutingTask: 'Compare hotel and short-term rental nightly pricing parity across Google Hotels, Booking and Airbnb plus complaint risks',
    registryTitle: 'Hotel & STR Cross-OTA Pricing Parity Audit | UnitCostLab',
    registryDescription: 'Google Hotels × Booking × Airbnb live nightly parity & hidden complaint audit — $0.35/call.',
  },
  async execute(runtime, input) {
    if (!runtime.recipeRunner) {
      throw new RecipeUpstreamError('Monid recipe runner is not configured.');
    }
    const startedAt = Date.now();
    const nightsRaw = Math.round(
      (Date.parse(input.check_out) - Date.parse(input.check_in)) / (24 * 60 * 60 * 1000),
    );
    const nights = nightsRaw;

    const scope = createRecipeCallScope({
      runner: runtime.recipeRunner,
      cache: runtime.recipeCache,
      maxUpstreamCostUsd: CAP_USD,
    });

    const [ghRes, bkRes, abRes, mapsRes] = await Promise.all([
      scope.callMonid(
        'serpapi_google_hotels',
        {
          q: input.destination_or_hotel,
          check_in_date: input.check_in,
          check_out_date: input.check_out,
          adults: input.adults,
          currency: 'USD',
          gl: 'us',
        },
        { required: false },
      ),
      scope.callMonid(
        'booking_search',
        {
          query: input.destination_or_hotel,
          checkIn: input.check_in,
          checkOut: input.check_out,
          adults: input.adults,
          currency: 'USD',
          limit: 8,
        },
        { required: false },
      ),
      scope.callMonid(
        'airbnb_search',
        { q: input.destination_or_hotel, check_in_date: input.check_in, check_out_date: input.check_out, adults: input.adults },
        { required: false },
      ),
      input.google_maps_place_id
        ? scope.callMonid('google_maps_reviews', { place: input.google_maps_place_id, sort: 'newest', limit: 15 }, { required: false })
        : Promise.resolve(null),
    ]);

    if (!ghRes && !bkRes && !abRes) {
      throw new RecipeUpstreamError('All live Google Hotels, Booking and Airbnb pricing feeds failed ($0.00 charged).');
    }
    assertMultiSourceQuorum(scope, 2, 'R39 travel-hotel-pricing-parity-audit');

    const ghSamples = extractNightlySamples(ghRes?.value, nights, input);
    const bkSamples = extractNightlySamples(bkRes?.value, nights, input);
    const abSamples = extractNightlySamples(abRes?.value, nights, input);

    if ([ghSamples, bkSamples, abSamples].filter(rows => rows.some(r => r.property)).length < 2) {
      throw new RecipeUpstreamError('Two channels must return identifiable properties and nightly or total rates ($0.00 charged).');
    }
    const ghPrices = ghSamples.map((s) => s.price);
    const bkPrices = bkSamples.map((s) => s.price);
    const abPrices = abSamples.map((s) => s.price);

    const ghMed = medianPrice(ghPrices);
    const bkMed = medianPrice(bkPrices);
    const abMed = medianPrice(abPrices);

    const channels = { google_hotels: ghSamples, booking: bkSamples, airbnb: abSamples };
    type ChannelId = keyof typeof channels;
    const groups = new Map<string, { property: string; complete: boolean; prices: Map<ChannelId, number[]> }>();
    for (const ch of Object.keys(channels) as ChannelId[]) {
      for (const row of channels[ch]) {
        if (!row.property) continue;
        const group = groups.get(row.cohort) ?? { property: row.property, complete: row.complete, prices: new Map<ChannelId, number[]>() };
        const list = group.prices.get(ch) ?? [];
        list.push(row.price);
        group.prices.set(ch, list);
        groups.set(row.cohort, group);
      }
    }
    const matchedProperties = new Set<string>();
    let cheapest: { ch: ChannelId; val: number } | null = null;
    let spreadPct: number | null = null;
    let complete = false;
    for (const group of groups.values()) {
      if (group.prices.size < 2) continue;
      const sorted = [...group.prices].map(([ch, values]) => ({ ch, val: medianPrice(values)! })).sort((a, b) => a.val - b.val);
      const low = sorted[0]!;
      if (low.val <= 0) continue;
      const spread = round2((sorted.at(-1)!.val - low.val) / low.val * 100);
      // Incomplete matching fields can explain an arithmetic tie, never a parity verdict or price advantage.
      if (!group.complete && spread > 0) continue;
      if (group.complete) matchedProperties.add(group.property);
      if (spreadPct === null || spread > spreadPct || (group.complete && !complete)) {
        cheapest = group.complete && spread > 0 ? low : null;
        spreadPct = spread;
        complete = group.complete;
      }
    }

    const mapsRec = asRecord(mapsRes?.value);
    const revRows = asArray(mapsRec?.reviews ?? mapsRec?.results ?? mapsRec?.items ?? mapsRes?.value)
      .map((r) => asRecord(r))
      .filter((r): r is Record<string, unknown> => Boolean(r));
    const complaintHits = revRows.filter((r) => {
      const txt = pickString(r, ['text', 'snippet', 'review', 'content']) ?? '';
      return HIDDEN_COMPLAINT_RE.test(txt);
    }).length;
    const complaintRate = revRows.length > 0 ? round2((complaintHits / revRows.length) * 100) : 0;

    let verdict: z.infer<typeof outputSchema>['verdict'] = 'BALANCED_OTA_PARITY';
    if (complaintRate >= 25 && complaintHits >= 2) {
      verdict = 'HIDDEN_FEE_OR_COMPLAINT_RISK';
    } else if (!complete) {
      verdict = 'LIMITED_EVIDENCE';
    } else if (spreadPct !== null && spreadPct >= 18) {
      verdict = 'STRONG_ARBITRAGE_OR_PARITY_GAP';
    }

    const limitations: string[] = [];
    if (!complete) {
      limitations.push('No two channels established the same property, room, occupancy, taxes and cancellation policy. No parity verdict.');
    }
    limitations.push('Explicit stay totals are divided by nights. Multi-night prices without a billing period are excluded.');
    if (!input.google_maps_place_id) limitations.push('No google_maps_place_id provided; guest review hidden-fee scan skipped.');
    limitations.push('Displayed nightly rates may exclude local occupancy taxes, cleaning fees or resort fees added at checkout.');

    const summary = truncateStr(
      `OTA parity audit (${input.destination_or_hotel}, ${nights}n): ${verdict}. Google Hotels=$${ghMed ?? '?'}, Booking=$${bkMed ?? '?'}, Airbnb=$${abMed ?? '?'}${cheapest ? `; cheapest=${cheapest.ch}` : ''}${spreadPct !== null ? ` (spread ${spreadPct}%)` : ''}.`,
      360,
    );

    const output = outputSchema.parse({
      verdict,
      destination_or_hotel: input.destination_or_hotel,
      nights,
      summary,
      ota_parity: {
        google_hotels_median_nightly_usd: ghMed,
        booking_median_nightly_usd: bkMed,
        airbnb_median_nightly_usd: abMed,
        cheapest_channel: cheapest ? cheapest.ch : null,
        max_channel_spread_pct: spreadPct,
        total_properties_compared: matchedProperties.size,
      },
      guest_risk_audit: {
        reviews_scanned: revRows.length,
        hidden_complaint_hits: complaintHits,
        complaint_rate_pct: complaintRate,
      },
      limitations: limitations.slice(0, 6),
      sources: scope.receipts.slice(0, 8),
      meta: {
        recipe_id: 'R39',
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
