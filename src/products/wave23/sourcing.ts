import { z } from 'zod';
import { defineProduct } from '../define.js';
import { day, fitsResponse, key, mentions, money, rowIndices, text, unique } from './shared.js';

const Voice = z.object({
  id: key, author: key, source: key, market: key, quote: text,
  giveaway: z.boolean().default(false), kind: z.enum(['request', 'objection', 'praise']).default('request'),
}).strict();
const Input = z.object({
  product: key, target_market: key, requirement: key, aliases: z.array(key).max(12).default([]),
  evidence: z.array(Voice).max(300), title: text, detail: z.string().max(4000),
  sample_check: z.object({
    metric: key, unit: key, minimum: z.number().finite(), maximum: z.number().finite().optional(),
    observed: z.number().finite().optional(), procedure: text,
  }).strict().refine(s => s.maximum === undefined || s.maximum >= s.minimum, 'Sample limits are reversed').optional(),
  artwork: z.object({
    accession: key, rights_url: z.string().url().max(500), work_status: z.enum(['public_domain', 'restricted', 'unknown']),
    image_rights_verified: z.boolean(), matched_sku_ids: z.array(key).max(300), examined_skus: z.number().int().min(1).max(10000),
  }).strict().refine(a => unique(a.matched_sku_ids).length <= a.examined_skus, 'Invalid comparison count').optional(),
  release: z.object({
    as_of: day, airing: day, official_launch: day, licensed_market: z.boolean(), stock: z.enum(['out', 'in', 'unknown']),
    restock: day.optional(),
  }).strict().optional(),
}).strict();
const voices = [
  { id: '01', source: 'clip-A', market: 'US', quote: 'Want wider pockets', author: 'A' },
  { id: '02', source: 'clip-B', market: 'US', quote: 'Need more sleeve clearance', author: 'B' },
];
const binder = {
  product: '9-slot binder', target_market: 'US', requirement: 'wider pockets', aliases: ['sleeve clearance'],
  evidence: voices, title: 'Collector binder', detail: 'Nine pockets per page',
  sample_check: { metric: '净开口宽度', unit: 'mm', minimum: 68, observed: 65, procedure: '装入双层卡套，量取每列净开口，满载倒置检查滑落。' },
};

export const sourcing = defineProduct({
  index: 34, slug: 'overseas-pain-to-sourcing-brief', shortLabel: '#34 Sourcing Brief',
  title: 'Overseas buyer feedback to sample requirement',
  domain: 'Product sourcing', audience: 'Sourcing agents, product designers and licensed merchandise teams',
  matrixGroup: 'trade-sourcing', creditsPerCall: 6, tags: ['sourcing', 'sampling', 'localization'],
  description: 'Check measurable sample tolerances against independent local requests. Flag conflicting feedback, licensing restrictions and scheduled restocks before commissioning a run.',
  inputSchema: Input,
  outputSchema: z.object({
    product: key, requirement: key, verdict: z.string(), catalog: z.string(), target_authors: z.number(), excluded: z.number(),
    markets: z.array(z.object({ market: key, authors: z.number(), sources: z.number(), objections: z.number(), requests: z.number(), evidence_ids: z.array(key) })).optional(),
    compact: z.object({ evidence_by_market: z.array(rowIndices), decode: z.string() }).optional(),
    sample: z.object({ metric: key, procedure: text, minimum: z.number(), maximum: z.number().optional(), unit: key,
      shortfall: z.number().nullable(), excess: z.number().nullable(), result: z.string() }).nullable(),
    demand: z.object({ requests: z.number(), objections: z.number(), mixed_authors: z.number(), requests_needed: z.number(),
      signal: z.string() }).describe('Only independent requests in the target market count. A request and an objection from one author require review.'),
    artwork: z.object({ accession: key, rights_url: z.string(), review: z.string(), matching_share_pct: z.number() }).nullable(),
    window: z.object({ signal: z.string(), days_from_airing: z.number() }).nullable(),
  }),
  inputExample: binder,
  scenarios: [
    { id: 'B014', title: 'Translate sleeve fit complaints into a factory check', summary: 'Compare measured pocket width with the requested clearance.', payload: binder },
    { id: 'B106', title: 'Deduplicate unboxing feedback across creators', summary: 'Remove giveaway entries and repeated authors.', payload: {
      ...binder, evidence: [...voices, { ...voices[0], id: '03', source: 'clip-B' }, { ...voices[0], id: '04', author: 'C', giveaway: true }] } },
    { id: 'B018', title: 'Check title omissions against specification copy', summary: 'Check buyer synonyms against product details before proposing a new feature.', payload: {
      ...binder, detail: 'Wider pockets, measured per column', sample_check: { ...binder.sample_check, observed: 69 } } },
    { id: 'B050', title: 'Separate localization objections by market', summary: 'Count independent local authors and retain original evidence IDs.', payload: {
      ...binder, evidence: [...voices, ...voices.map(v => ({ ...v, id: 'jp-' + v.id, market: 'JP', kind: 'objection' }))] } },
    { id: 'B037', title: 'Check a museum motif before sampling', summary: 'Retain the accession and image-use status alongside sampled catalog saturation.', payload: {
      product: 'Lily motif cover', target_market: 'FR', requirement: 'Lily', evidence: [], title: 'Cover', detail: '',
      artwork: { accession: 'M-12', rights_url: 'https://example.com/collection/12', work_status: 'public_domain',
        image_rights_verified: false, matched_sku_ids: ['a', 'b', 'a'], examined_skus: 20 } } },
    { id: 'B041', title: 'Check a licensed launch window', summary: 'Compare local requests, airing date, release date and verified stock.', payload: {
      product: 'Comet keychain', target_market: 'US', requirement: 'Comet', title: 'Keychain', detail: '',
      evidence: voices.map(v => ({ ...v, quote: 'Bring back Comet' })),
      release: { airing: '2026-10-01', as_of: '2026-10-14', official_launch: '2026-10-10', licensed_market: true, stock: 'out' } } },
  ],
  run(input) {
    const terms = [input.requirement, ...input.aliases];
    const match = (s: string) => terms.some(t => mentions(s, t));
    const grouped = new Map<string, Map<string, z.output<typeof Voice>>>();
    const seen = new Set<string>();
    const mixed = new Set<string>();
    const priority = { praise: 0, request: 1, objection: 2 };
    for (const voice of input.evidence) {
      const key = JSON.stringify([voice.source, voice.id, voice.kind]);
      if (voice.giveaway || seen.has(key) || !match(voice.quote)) continue;
      seen.add(key);
      const bucket = grouped.get(voice.market) ?? new Map<string, z.output<typeof Voice>>();
      const previous = bucket.get(voice.author);
      if (voice.market === input.target_market && previous && voice.kind !== previous.kind &&
          previous.kind !== 'praise' && voice.kind !== 'praise') mixed.add(voice.author);
      if (!previous || priority[voice.kind] > priority[previous.kind]) bucket.set(voice.author, voice);
      grouped.set(voice.market, bucket);
    }
    const markets = [...grouped].map(([market, byAuthor]) => {
      const rows = [...byAuthor.values()];
      return { market, authors: rows.length, sources: unique(rows.map(v => v.source)).length,
        requests: rows.filter(v => v.kind === 'request').length, objections: rows.filter(v => v.kind === 'objection').length,
        evidence_ids: rows.map(v => v.id) };
    });
    const target = markets.find(m => m.market === input.target_market);
    const requests = target?.requests ?? 0, objections = target?.objections ?? 0;
    const demand = { requests, objections, mixed_authors: mixed.size, requests_needed: Math.max(0, 2 - requests),
      signal: objections && (requests || mixed.size) ? 'REVIEW_MIXED_FEEDBACK' : objections ? 'REVIEW_LOCAL_OBJECTIONS' :
        requests < 2 ? 'INSUFFICIENT_LOCAL_EVIDENCE' : 'LOCAL_REQUESTS_OBSERVED' };
    const catalog = match(input.title) ? 'IN_TITLE' : match(input.detail) ? 'DETAIL_ONLY' : 'NOT_MENTIONED';
    const check = input.sample_check;
    const observed = check?.observed;
    // Small manufacturing tolerances can be well below a hundredth of a unit.
    const gap = (delta: number) => Number(Math.max(0, delta).toPrecision(12));
    const sample = check ? { metric: check.metric, procedure: check.procedure, minimum: check.minimum,
      maximum: check.maximum, unit: check.unit,
      shortfall: observed === undefined ? null : gap(check.minimum - observed),
      excess: observed === undefined || check.maximum === undefined ? null : gap(observed - check.maximum),
      result: observed === undefined ? 'REQUEST_SAMPLE_CHECK' : observed < check.minimum ||
        (check.maximum !== undefined && observed > check.maximum) ? 'REVISE_SAMPLE' :
        check.maximum === undefined ? 'MEETS_MEASURED_MINIMUM' : 'WITHIN_TOLERANCE' } : null;
    const a = input.artwork;
    const artwork = a ? {
      accession: a.accession, rights_url: a.rights_url,
      review: a.work_status !== 'public_domain' || !a.image_rights_verified ? 'HOLD_FOR_RIGHTS' : 'REVIEW_IMAGE_MATCHES',
      matching_share_pct: money(100 * unique(a.matched_sku_ids).length / a.examined_skus),
    } : null;
    const r = input.release;
    const window = r ? {
      signal: !r.licensed_market ? 'CHECK_LICENSE' : r.as_of < r.official_launch ? 'PRE_LAUNCH' :
        (target?.requests ?? 0) < 2 ? 'INSUFFICIENT_LOCAL_REQUESTS' : r.stock !== 'out' ? 'NO_CONFIRMED_STOCKOUT' :
        r.restock && r.restock >= r.as_of ? 'RESTOCK_SCHEDULED' : 'REVIEW_STOCKOUT',
      days_from_airing: (Date.parse(r.as_of) - Date.parse(r.airing)) / 86400000,
    } : null;
    const verdict = artwork?.review === 'HOLD_FOR_RIGHTS' ? artwork.review :
      window && window.signal !== 'REVIEW_STOCKOUT' ? window.signal :
      objections ? demand.signal : requests >= 2 && sample?.result === 'REVISE_SAMPLE' ? sample.result :
      artwork?.review ?? window?.signal ??
      (requests < 2 ? demand.signal : sample?.result ?? 'REQUEST_SAMPLE_CHECK');
    const summary = { product: input.product, requirement: input.requirement, verdict, demand, catalog, target_authors: target?.authors ?? 0,
      excluded: input.evidence.length - markets.reduce((sum, m) => sum + m.authors, 0), sample, artwork, window };
    if (fitsResponse({ ...summary, markets })) return { ...summary, markets };
    const indices = new Map(input.evidence.map((v, i) => [v, i]));
    const evidence_by_market = [...grouped.values()].map(authors => [...authors.values()].map(v => indices.get(v)!));
    return { ...summary, compact: { evidence_by_market,
      decode: 'Rows are zero-based evidence indices, one per author in each market. Count unique sources, requests (default kind) and objections in each group.' } };
  },
});
