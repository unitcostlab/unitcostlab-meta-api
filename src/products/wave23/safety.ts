import { z } from 'zod';
import { recallSeverity } from '../../combos/tools/vehicle-recall-fuel-roi.js';
import { ALLERGEN_SYNONYMS, normalizeAllergenTag } from '../../combos/tools/food-barcode-recall-allergen.js';
import { gtin } from '../../tools/us-compliance-guard/recall-index.js';
import { defineProduct, UnavailableError } from '../define.js';
import { key, amount, day, fitsResponse, median, mentions, money, normalize, rate, rowIndices, unique } from './shared.js';

const identity = key.refine(s => normalize(s).length > 0, 'Supply a non-empty identifier');
const matchKey = (s: string) => s.normalize('NFKC').trim().toLowerCase().replace(/\s+/g, ' ');
const Vehicle = z.object({ make: identity, model: identity, year: z.number().int().min(1980).max(2100) }).strict();
function sameModel(a: z.infer<typeof Vehicle>, b: z.infer<typeof Vehicle>) {
  return a.year === b.year && matchKey(a.make) === matchKey(b.make) && matchKey(a.model) === matchKey(b.model);
}
const Campaign = z.object({
  vehicle: Vehicle, campaign_id: identity, component: identity, date: day,
  park_it: z.boolean(), park_outside: z.boolean(), repair_receipt: key.optional(),
}).strict();
const Energy = z.object({
  city: key, annual_miles: z.number().min(1).max(2e5), premium_usd: amount,
  gas_usd_per_gallon: amount, baseline_mpg: z.number().min(1).max(300), kwh_per_mile: z.number().positive().max(5),
  home_usd_kwh: amount, fast_usd_kwh: amount, home_pct: rate,
  ownership_years: z.number().int().min(1).max(30).optional().describe('Years to recover the purchase premium from energy savings alone.'),
}).strict();
const Quote = z.object({
  source: identity, vehicle: Vehicle, trim: identity, condition: identity, miles: z.number().int().min(0).max(2e6), price_usd: amount.positive(),
}).strict();

function energyComparison(e: z.infer<typeof Energy>) {
  const annual = (pct: number) => {
    const price = (e.home_usd_kwh * pct + e.fast_usd_kwh * (100 - pct)) / 100;
    return (e.gas_usd_per_gallon / e.baseline_mpg - e.kwh_per_mile * price) * e.annual_miles;
  };
  const savings = annual(e.home_pct);
  const baseline = { city: e.city, annual_savings_usd: money(savings),
    payback_years: money(savings) > 0 ? money(e.premium_usd / savings) : null,
    break_even_miles: money(savings) > 0 ? Math.ceil(e.premium_usd * e.annual_miles / savings - 1e-9) : null,
    all_home_savings_usd: money(annual(100)), all_fast_savings_usd: money(annual(0)) };
  const years = e.ownership_years;
  if (!years) return baseline;
  const net = (pct: number) => money(annual(pct) * years - e.premium_usd);
  const home = net(100) >= 0, fast = net(0) >= 0;
  // The inequality reverses if public charging is cheaper. Find the first
  // passing share in basis points, rounding net dollars only at the end.
  let threshold_pct: number | null = null;
  if (home !== fast) {
    let fail = home ? 0 : 10000, pass = home ? 10000 : 0;
    while (Math.abs(pass - fail) > 1) {
      const middle = Math.floor((fail + pass) / 2);
      if (net(middle / 100) >= 0) pass = middle;
      else fail = middle;
    }
    threshold_pct = pass / 100;
  }
  return { ...baseline, ownership: { years, net_savings_usd: net(e.home_pct), threshold_pct,
    recoverable_premium_usd: money(Math.max(0, years * savings)),
    home_share_rule: home ? fast ? 'ANY_MIX' : 'MIN_HOME_PCT' : fast ? 'MAX_HOME_PCT' : 'UNREACHABLE' } };
}

function compareOffers(offer: z.infer<typeof Quote>, comparables: z.infer<typeof Quote>[]) {
  // A prolific dealer gets one vote, regardless of how many listings it supplied.
  const sources = new Map<string, Map<string, number>>();
  const excluded = { same_source: 0, mismatched_vehicle: 0, mileage: 0, repeated: 0 };
  let matches = 0;
  for (const q of comparables) {
    const source = normalize(q.source);
    if (source === normalize(offer.source)) { excluded.same_source++; continue; }
    if (!sameModel(offer.vehicle, q.vehicle) || matchKey(q.trim) !== matchKey(offer.trim) ||
        matchKey(q.condition) !== matchKey(offer.condition)) { excluded.mismatched_vehicle++; continue; }
    if (Math.abs(q.miles - offer.miles) > 5000) { excluded.mileage++; continue; }
    const offers = sources.get(source) ?? new Map<string, number>();
    const id = q.miles + '/' + q.price_usd;
    if (offers.has(id)) { excluded.repeated++; continue; }
    offers.set(id, q.price_usd);
    sources.set(source, offers);
    matches++;
  }
  const anchor = median([...sources.values()].map(rows => median([...rows.values()])!));
  return { matches, independent_sources: sources.size, excluded, comparable_median_usd: anchor === null ? null : money(anchor),
    offer_delta_usd: anchor === null ? null : money(offer.price_usd - anchor),
    action: sources.size < 2 ? 'GET_ANOTHER_SOURCE' : 'COMPARE_SOURCE_MEDIANS' };
}
const vehicle = { make: 'Example', model: 'A', year: 2024 };
const recall = { vehicle, campaign_id: 'Demo-26', component: 'brakes', date: '2026-03-15', park_it: true, park_outside: false };
const base = { vehicle, as_of: '2026-06-01', nhtsa_campaigns: [recall] };
const car = { source: 'auction', vehicle, trim: 'Sport', condition: 'used', miles: 42000, price_usd: 11000 };
const energy = { city: 'Austin', annual_miles: 12000, premium_usd: 4000, gas_usd_per_gallon: 3.5, baseline_mpg: 25,
  kwh_per_mile: .3, home_usd_kwh: .12, fast_usd_kwh: .47, home_pct: 80 };

export const vehicles = defineProduct({
  index: 35, slug: 'vehicle-recall-complaint-roi', shortLabel: '#35 Vehicle Review',
  title: 'Vehicle campaigns, complaint timing and EV payback', domain: 'Fleet and used vehicle decisions',
  audience: 'Fleet safety managers and used car buyers', matrixGroup: 'compliance-legal', creditsPerCall: 6,
  tags: ['nhtsa', 'recalls', 'ev', 'payback'],
  description: 'Prioritize model-year recalls for VIN checks, time pre-campaign complaints, compare source medians and find the charging mix that recovers an EV premium within ownership_years.',
  inputSchema: z.object({
    vehicle: Vehicle, as_of: day, nhtsa_campaigns: z.array(Campaign).max(300).nullable(),
    complaints: z.array(z.object({ id: identity, vehicle: Vehicle, component: identity, date: day }).strict()).max(500).default([]),
    energy: z.array(Energy).max(25).default([]), offer: Quote.optional(), comparables: z.array(Quote).max(100).default([]),
  }).strict().refine(v => !v.offer || sameModel(v.offer.vehicle, v.vehicle), 'Offer identity must match requested vehicle'),
  outputSchema: z.object({
    verdict: z.string(), model_campaign_count: z.number(), verify_campaigns: z.array(z.object({ id: key, severity: key, receipt_supplied: z.boolean() })),
    complaint_signals: z.array(z.object({ component: key, independent_reports: z.number(), campaign_date: day.nullable(), lead_days: z.number().nullable() })),
    decision: z.object({ action: z.enum(['HOLD_FOR_VIN_CHECK', 'CHECK_VIN']), priority_campaign_index: z.number().int().nullable(),
      do_not_drive: z.boolean(), park_outside: z.boolean(), duplicate_campaign_rows: z.number().int() }),
    energy: z.array(z.object({ city: key, annual_savings_usd: z.number(), payback_years: z.number().nullable(),
      all_home_savings_usd: z.number(), all_fast_savings_usd: z.number(), break_even_miles: z.number().nullable(),
      ownership: z.object({ years: z.number(), net_savings_usd: z.number(), threshold_pct: rate.nullable(),
        recoverable_premium_usd: z.number().describe('Maximum purchase premium covered by energy savings over the holding period. Verify safety separately.'),
        home_share_rule: z.enum(['ANY_MIX', 'MIN_HOME_PCT', 'MAX_HOME_PCT', 'UNREACHABLE']) }).optional() })),
    price_check: z.object({ matches: z.number(), independent_sources: z.number(),
      action: z.enum(['GET_ANOTHER_SOURCE', 'COMPARE_SOURCE_MEDIANS']),
      excluded: z.object({ same_source: z.number(), mismatched_vehicle: z.number(), mileage: z.number(), repeated: z.number() }),
      comparable_median_usd: z.number().nullable(), offer_delta_usd: z.number().nullable() }).nullable(),
    boundary: z.string(),
  }),
  inputExample: { ...base, energy: [energy] },
  scenarios: [
    { id: 'C03', title: 'Prioritize a model-year safety review', summary: 'Check severe campaigns before estimating an EV premium.', payload: { ...base, energy: [energy] } },
    { id: 'B070', title: 'Measure the gap from initial complaint to campaign', summary: 'Exclude duplicate complaints and reports after the cutoff.', payload: {
      ...base, complaints: ['2026-03-01', '2026-03-03', '2026-04-01'].map((date, i) => ({ id: 'c' + i, vehicle, component: 'brakes', date })) } },
    { id: 'B007', title: 'Compare city-level fuel and charging economics', summary: 'Test home and rapid charging mixes for two cities.', payload: {
      ...base, nhtsa_campaigns: [], energy: [energy, { ...energy, city: 'Seattle', home_pct: 0 }] } },
    { id: 'B082', title: 'Screen a low vehicle bid for recall follow-up', summary: 'Require another source, matching trim, condition and a similar odometer.', payload: {
      ...base, offer: car, comparables: [{ ...car, source: 'dealer', miles: 44000, price_usd: 13200 }] } },
  ],
  run(input) {
    if (!input.nhtsa_campaigns) throw new UnavailableError('No campaign snapshot supplied. Vehicle recall status is unknown.');
    const firstCampaign = new Map<string, string>();
    const campaigns = new Map<string, { id: string; park_it: boolean; park_outside: boolean; receipt_supplied: boolean }>();
    let duplicate_campaign_rows = 0, priority_campaign_index: number | null = null, highest = -1;
    let do_not_drive = false, park_outside = false;
    for (const [index, c] of input.nhtsa_campaigns.entries()) {
      if (!sameModel(c.vehicle, input.vehicle) || c.date > input.as_of) continue;
      const component = normalize(c.component);
      if (c.date < (firstCampaign.get(component) ?? '9999-12-31')) firstCampaign.set(component, c.date);
      const id = matchKey(c.campaign_id), prior = campaigns.get(id);
      if (prior) duplicate_campaign_rows++;
      campaigns.set(id, { id: prior?.id ?? c.campaign_id, park_it: !!prior?.park_it || c.park_it,
        park_outside: !!prior?.park_outside || c.park_outside, receipt_supplied: prior?.receipt_supplied !== false && !!c.repair_receipt });
      do_not_drive ||= c.park_it;
      park_outside ||= c.park_outside;
      const priority = (c.park_it ? 4 : c.park_outside ? 2 : 0) + Number(!c.repair_receipt);
      if (priority > highest) { highest = priority; priority_campaign_index = index; }
    }
    const verify_campaigns = [...campaigns.values()].map(c => ({
      id: c.id, severity: recallSeverity(c.park_it, c.park_outside), receipt_supplied: c.receipt_supplied,
    }));
    const groups = new Map<string, Map<string, string>>();
    for (const c of input.complaints) {
      const component = normalize(c.component), first = firstCampaign.get(component);
      if (!sameModel(c.vehicle, input.vehicle) || c.date > input.as_of || (first && c.date >= first)) continue;
      const ids = groups.get(component) ?? new Map<string, string>();
      if (c.date < (ids.get(c.id) ?? '9999-12-31')) ids.set(c.id, c.date);
      groups.set(component, ids);
    }
    const complaint_signals = [...groups].map(([component, ids]) => {
      const campaign_date = firstCampaign.get(component) ?? null;
      const earliest = Math.min(...[...ids.values()].map(d => Date.parse(d)));
      return { component, independent_reports: ids.size, campaign_date,
        lead_days: campaign_date ? (Date.parse(campaign_date) - earliest) / 86400000 : null };
    });
    const urgent = [...campaigns.values()].some(c => (c.park_it || c.park_outside) && !c.receipt_supplied);
    return { verdict: urgent ? 'URGENT_VERIFY_BEFORE_USE' : campaigns.size ? 'VERIFY_VIN_AND_RECEIPTS' : 'NO_MATCH_IN_SNAPSHOT',
      model_campaign_count: campaigns.size, verify_campaigns, complaint_signals,
      decision: { action: do_not_drive || park_outside ? 'HOLD_FOR_VIN_CHECK' : 'CHECK_VIN',
        priority_campaign_index, do_not_drive, park_outside, duplicate_campaign_rows },
      energy: input.energy.map(energyComparison), price_check: input.offer ? compareOffers(input.offer, input.comparables) : null,
      boundary: 'Flags describe model campaigns, not verified VIN repair status. Check even with a receipt. Compare within 5,000 miles. Energy-only savings assume constant prices and mileage.' };
  },
});

const barcode = z.string().regex(/^\d{8,14}$/).refine(s => !!gtin(s), 'Invalid GTIN check digit or length');
// Language prefixes and separators disappear during tag normalization.
const allergenTag = key.regex(/^(?!(?:\s*[A-Za-z]{2}:)?[\s-]*$)/, 'Supply an allergen name after the language prefix');
// Separate declarations from precautionary text before matching synonyms.
// Preserve list scope ("free from milk, soy and egg") but reset at a new claim.
function labelClauses(listing: string) {
  const text = listing.normalize('NFKC').toLowerCase().replace(/[!?]/g, '.')
    .replace(/\b(?:coconut|almond|soy|oat|rice|cashew|plant[- ]based)\s+(?:milk|butter|cream|cheese)\b/g,
      value => value.split(/\s/)[0]!)
    .replace(/\b(?:peanut|sunflower|cocoa|shea)\s+butter\b/g, value => value.split(' ')[0]!)
    .replace(/\b(?:lactose[- ]free|cream of tartar|butter beans?)\b/g, ' ')
    .replace(/\b(?:may (?:also )?contain|might contain|traces? of|(?:made|produced|manufactured|packed|processed) in (?:a |the )?(?:facility|factory)|shared equipment)\b|可能含(?:有)?/g, '.?')
    .replace(/\b(?:free (?:from|of)|does not contain|contains? no|without|no)\b|不含(?:有)?/g, '.!')
    .replace(/\b(?:contains|ingredients|but|however)\b|含有/g, '.');
  return text.split(/[.;。；\n]/u).map(s => s.trim()).filter(Boolean);
}
const food = {
  barcode: '3017620422003', lot: 'L-12', label_revision: '2026-11', allergens: ['en:milk', 'en:soybeans', 'en:nuts'],
  listing: 'Contains hazelnuts and soy', openfda: [{ recall_number: 'EXAMPLE-1', barcodes: ['3017620422003'], lots: ['L-12'], status: 'Ongoing' }],
};

export const foods = defineProduct({
  index: 36, slug: 'food-allergen-recall-qa', title: 'Food listing allergens and recall lot QA',
  shortLabel: '#36 Food QA', domain: 'Food catalog quality', audience: 'Grocery catalog and store QA teams',
  matrixGroup: 'compliance-legal', creditsPerCall: 5, tags: ['gtin', 'allergens', 'openfda'],
  description: 'Separate allergen declarations, trace warnings and contradictory claims. Check the GTIN and lot against supplied openFDA notices before reviewing the package.',
  inputSchema: z.object({
    barcode, lot: key.optional(), label_revision: key, allergens: z.array(allergenTag).max(40), listing: z.string().max(4000),
    openfda: z.array(z.object({ recall_number: key, barcodes: z.array(barcode).max(50), lots: z.array(key).max(100), status: key }).strict()).max(100).nullable(),
  }).strict(),
  outputSchema: z.object({ verdict: z.string(), gtin: key, label_revision: key, listing_gaps: z.array(key),
    conflicting_claims: z.array(key), notice_matches: z.array(z.object({ recall_number: key, status: key, signal: z.string() })).optional(),
    compact: z.object({ notices_by_signal: z.record(rowIndices), decode: z.string() }).optional(),
    precaution_only: z.array(key), listing_action: z.string(), recall_action: z.string(),
    recall_coverage: z.string(), boundary: z.string() }),
  inputExample: food,
  scenarios: [{ id: 'C06', title: 'Check allergen copy and a recall lot', summary: 'Compare one label snapshot, GTIN and lot against notice records.', payload: food }],
  run(input) {
    const code = gtin(input.barcode)!;
    const listing_gaps: string[] = [], conflicting_claims: string[] = [], precaution_only: string[] = [];
    const clauses = labelClauses(input.listing);
    for (const tag of unique(input.allergens.map(normalizeAllergenTag))) {
      const terms = Object.hasOwn(ALLERGEN_SYNONYMS, tag) ? ALLERGEN_SYNONYMS[tag]! : [];
      const names = unique([tag, ...terms, ...terms.map(t => t + 's')]).filter(n => n !== 'lecithin' && n !== 'lactose');
      const matching = clauses.filter(c => names.some(n => mentions(c, n)));
      if (matching.some(c => c.startsWith('!') || names.some(n => mentions(c, n + ' free')))) conflicting_claims.push(tag);
      else if (!matching.some(c => !c.startsWith('?'))) {
        listing_gaps.push(tag);
        if (matching.length) precaution_only.push(tag);
      }
    }
    const notices_by_signal: Record<string, number[]> = {};
    const notice_matches = (input.openfda ?? []).flatMap((n, index) => {
      if (!n.barcodes.some(b => gtin(b) === code)) return [];
      const blanket = n.lots.some(l => /^(?:all(?:\s+(?:lot|batch|code)s?)?|\*)$/i.test(l));
      const signal = blanket ? 'ALL_LOTS' : !input.lot || !n.lots.length ? 'REVIEW_LOT' :
        n.lots.some(l => l.toUpperCase() === input.lot!.toUpperCase()) ? 'GTIN_AND_LOT' :
        n.lots.some(l => /[*?~～–—]|\s-\s|\b([a-z]+)\d+-\1\d+\b|至|全部|所有|\b(?:through|thru|to|all|range|before|after|until|unknown)\b/i.test(l))
          ? 'REVIEW_LOT' : 'OTHER_LISTED_LOT';
      (notices_by_signal[signal] ??= []).push(index);
      return [{ recall_number: n.recall_number, status: n.status, signal }];
    });
    const checkNotice = notice_matches.some(n => n.signal !== 'OTHER_LISTED_LOT');
    const listing_action = !input.allergens.length ? 'VERIFY_LABEL' : conflicting_claims.length ? 'CORRECT_CONTRADICTION' :
      listing_gaps.length ? 'VERIFY_DECLARATIONS' : 'NO_GAP_OBSERVED';
    const recall_action = !input.openfda ? 'GET_NOTICES' : checkNotice ? 'CHECK_NOTICE_AND_PACKAGE' : 'NO_MATCH_IN_SUPPLIED_LOTS';
    const verdict = checkNotice ? 'CHECK_NOTICE_AND_PACKAGE' :
      listing_action !== 'NO_GAP_OBSERVED' ? 'REVIEW_LISTING' : !input.openfda ? 'RECALL_UNKNOWN' : 'NO_GAP_OBSERVED';
    const summary = { verdict, gtin: code, label_revision: input.label_revision, listing_gaps, conflicting_claims,
      precaution_only, listing_action, recall_action,
      recall_coverage: input.openfda ? 'SUPPLIED_NOTICES_ONLY' : 'UNKNOWN',
      boundary: 'Listing comparison only. Check official notice scope, current packaging, label revision and lot before disposition.' };
    if (fitsResponse({ ...summary, notice_matches })) return { ...summary, notice_matches };
    return { ...summary, compact: { notices_by_signal,
      decode: 'Zero-based openfda indices grouped by signal. Read each matching recall_number and status from the original notice.' } };
  },
});
