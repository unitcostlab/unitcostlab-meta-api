import { Parser } from 'htmlparser2';
import { z } from 'zod';
import { createRecipeCallScope, RecipeUpstreamError } from '../core/monid-recipes.js';
import { safePublicFetch } from '../core/safe-http.js';
import { isValidIsoDate } from '../core/temporal-rules.js';
import { doi } from '../products/wave1/citation-links.js';
import { publicRecord } from '../products/wave1/public-json.js';
import {
  asArray, asRecord, defineRecipe, pickString, RecipeMetaSchema, RecipeSourceReceiptSchema, truncateStr,
} from './types.js';

const cap = 0.010;
const maxBytes = 4096;
const inputSchema = z.strictObject({
  query: z.string().trim().min(2).max(160).regex(/[\p{L}\p{N}]{2}/u).refine(s => !/[\uD800-\uDFFF]/u.test(s))
    .describe('Invention keywords or one patent publication number including kind code, e.g. wireless charging or US11303135B2.'),
  country: z.string().trim().toUpperCase().regex(/^[A-Z]{2}$/).optional()
    .describe('Optional two-letter patent office code, e.g. US, EP or WO. Filters patent hits only.'),
  cutoff_date: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/).refine(isValidIsoDate, 'Use a valid YYYY-MM-DD cutoff date.').optional()
    .describe('Optional prior-art cutoff date (YYYY-MM-DD). Excludes patents and academic papers published after this date.'),
});
const publication = z.object({
  publication_number: z.string(), title: z.string(), url: z.string(),
  priority_date: z.string().nullable(), published_on: z.string().nullable(), assignee: z.string().nullable(),
  cross_checked: z.boolean(), cpc: z.array(z.string()).max(4),
  best_claim: z.object({ number: z.number(), terms: z.array(z.string()).max(8) }).nullable(),
});
const group = z.object({ key: z.string(), count: z.number() });
const outputSchema = z.object({
  summary: z.string(), query: z.string(), country: z.string().nullable(),
  data_freshness: z.object({ patent_search_at: z.string(), cross_check_at: z.string().nullable() }),
  publications_found: z.number(), cross_checked: z.number(), conflicts: z.array(z.string()).max(4),
  earliest_priority: z.string().nullable(), publications: z.array(publication).min(1).max(6),
  clusters: z.object({ priority_year: z.array(group), cpc: z.array(group), assignee: z.array(group) }),
  academic_overlap: z.array(z.object({
    doi: z.string(), title: z.string(), sources: z.array(z.string()), shared_terms: z.array(z.string()),
    publication_number: z.string(),
  })).max(3),
  limitations: z.array(z.string()), sources: z.array(RecipeSourceReceiptSchema), meta: RecipeMetaSchema,
});
type Report = z.output<typeof outputSchema>;
type Publication = z.output<typeof publication>;
type Row = Record<string, unknown>;
type Hit = { publication: Publication; terms: string[] };
type Registry = 'Crossref' | 'OpenAlex' | 'Europe PMC';
const words = (s: string) => s.normalize('NFKC').toLowerCase().match(/[\p{L}\p{N}]{2,}/gu) ?? [];
const normalize = (s: string) => words(s).join(' ');
const patentUrl = (id: string) => 'https://patents.google.com/patent/' + id + '/en';

function numberOf(value: unknown) {
  if (typeof value !== 'string' || value.length > 48) return null;
  const id = value.toUpperCase().replace(/[\s,-]/g, '');
  return /^[A-Z]{2}[A-Z]{0,2}\d{3,16}[A-Z]\d{0,2}$/.test(id) ? id : null;
}

function validDay(raw: unknown) {
  const day = typeof raw === 'number' && Number.isInteger(raw) && raw >= -10_000_000_000 && raw <= 10_000_000_000
    ? new Date(raw * 1000).toISOString().slice(0, 10) : raw;
  return typeof day === 'string' && isValidIsoDate(day) && day <= new Date().toISOString().slice(0, 10) ? day : null;
}

function cpcCodes(raw: unknown) {
  const values = Array.isArray(raw) ? raw.slice(0, 12) : [raw];
  return [...new Set(values.map(c => typeof c === 'string' ? c.slice(0, 40).replace(/\s+/g, '').toUpperCase() : '')
    .filter(c => /^[A-HY]\d{2}[A-Z]\d{1,4}\/\d{2,6}$/.test(c)))].slice(0, 4);
}

function searchRows(value: unknown, query: string, other: boolean) {
  const root = asRecord(value), data = asRecord(root?.data) ?? root;
  if (!data || root?.error || data.error || root?.success === false || data.success === false) return null;
  for (const echo of [root?.query, root?.q, data.query, data.q]) {
    if (echo !== undefined && (typeof echo !== 'string' || echo.length > 500 ||
        echo.trim().toLowerCase().replace(/\s+/g, ' ') !== query.toLowerCase().replace(/\s+/g, ' '))) return null;
  }
  const rows = other ? data.results : data.patents;
  return Array.isArray(rows) ? rows.slice(0, other ? 32 : 10) : null;
}

function readHit(row: Row | null, country: string | undefined, other: boolean): Publication | null {
  if (!row) return null;
  const id = numberOf(other ? row.publicationNumber : row.publication_number);
  const title = pickString(row, ['title']);
  if (!id || !title || country && !id.startsWith(country)) return null;
  if (row.link != null) {
    const link = typeof row.link === 'string' && row.link.length <= 500 &&
      /^https:\/\/patents\.google\.com\/patent\/([^/?#]+)(?:\/[a-zA-Z-]+)?\/?(?:[?#].*)?$/.exec(row.link);
    if (!link || numberOf(link[1]) !== id) return null;
  }
  const assignee = pickString(row, ['assignee']);
  const priority = validDay(other ? row.priorityUtc : row.priority_date);
  const published = validDay(other ? row.publishedUtc : row.publication_date);
  if (priority && published && priority > published) return null;
  return {
    publication_number: id, title: truncateStr(title, 120), url: patentUrl(id),
    priority_date: priority, published_on: published,
    assignee: assignee && truncateStr(assignee, 64), cross_checked: false,
    cpc: cpcCodes(row.cpc ?? row.cpc_codes), best_claim: null,
  };
}

function conflictsWith(a: Publication, b: Publication) {
  return normalize(a.title) !== normalize(b.title) ||
    (a.priority_date && b.priority_date && a.priority_date !== b.priority_date) ||
    (a.published_on && b.published_on && a.published_on !== b.published_on) ||
    (a.assignee && b.assignee && normalize(a.assignee) !== normalize(b.assignee)) ||
    ((a.priority_date ?? b.priority_date ?? '') > (a.published_on ?? b.published_on ?? '9999-12-31'));
}

function compareHits(primary: unknown[], secondary: unknown[], query: string, country?: string, cutoffDate?: string) {
  const exact = numberOf(query);
  const terms = [...new Set(words(query))].filter(w => !['the', 'and', 'for', 'with', 'from'].includes(w)).slice(0, 12);
  const matched = new Map<string, Hit>(), conflicts = new Set<string>();
  let excludedPostCutoff = 0;
  const pendingDates: string[] = [];
  for (const raw of primary) {
    const row = asRecord(raw);
    const item = readHit(row, country, false);
    if (!item) continue;
    const id = item.publication_number;
    const text = new Set(words(item.title + ' ' + (pickString(row, ['snippet']) ?? '').slice(0, 800)));
    const hits = exact ? [...new Set(words(item.title))].slice(0, 8) : terms.filter(w => text.has(w));
    if (exact ? exact !== id : !hits.length || hits.length < Math.min(2, terms.length)) continue;
    const previous = matched.get(id);
    if (previous && conflictsWith(previous.publication, item)) conflicts.add(id);
    if (!previous) matched.set(id, { publication: item, terms: hits });
  }
  for (const id of conflicts) matched.delete(id);
  const checks = new Map<string, Publication>();
  for (const raw of secondary) {
    const other = readHit(asRecord(raw), country, true);
    if (!other) continue;
    const id = other.publication_number, hit = matched.get(id);
    if (!hit) continue;
    const previous = checks.get(id);
    if (conflictsWith(hit.publication, other) || previous && conflictsWith(previous, other)) conflicts.add(id);
    else checks.set(id, other);
  }
  for (const [id, item] of checks) {
    if (conflicts.has(id)) continue;
    const target = matched.get(id)!.publication;
    target.cross_checked = true;
    target.priority_date ??= item.priority_date;
    target.published_on ??= item.published_on;
    target.assignee ??= item.assignee;
    target.cpc = cpcCodes([...target.cpc, ...item.cpc]);
  }
  if (cutoffDate) {
    for (const [id, hit] of [...matched.entries()]) {
      const disclosureDate = hit.publication.published_on;
      if (!disclosureDate) pendingDates.push(id);
      if (!disclosureDate || disclosureDate > cutoffDate) {
        matched.delete(id);
        excludedPostCutoff += 1;
      }
    }
  }
  return { hits: [...matched.values()], conflicts: [...conflicts], excludedPostCutoff, pendingDates };
}

// A search snippet is never treated as a claim. Only consider numbered claims
// on a page declaring the exact publication, without combining sibling claims.
async function readOriginal(hit: Hit, fetcher: typeof safePublicFetch) {
  const { publication: item, terms } = hit;
  const page = await fetcher(item.url, { maxBytes: 1024 * 1024, timeoutMs: 3500, maxRedirects: 0,
    headers: { Accept: 'text/html' } });
  if (!page.ok || page.truncated || page.finalUrl !== item.url || !/^text\/html\b/i.test(page.contentType)) return false;
  const codes = new Set<string>();
  let id: string | null = null, depth = 0, skip = 0, claims = 0, classifications = 0;
  let field = '', at = 0, text = '', count = 0;
  let best: Publication['best_claim'] = null;
  const parser = new Parser({
    onopentag(tag, attrs) {
      if (++depth > 80 || ++count > 40000) throw new Error('Patent page too large');
      if (skip) return;
      if (['script', 'style', 'template', 'noscript'].includes(tag) || 'hidden' in attrs) { skip = depth; return; }
      if (attrs.itemprop === 'claims') claims = depth;
      if (!classifications && attrs.itemprop === 'classifications') classifications = depth;
      if (at) return;
      if (tag === 'dd' && attrs.itemprop === 'publicationNumber' && !id) field = 'id';
      else if (classifications && attrs.itemprop === 'Code' && codes.size < 12) field = 'code';
      else if (claims && (attrs.class ?? '').split(/\s+/).includes('claim')) field = 'claim';
      else return;
      at = depth; text = '';
    },
    ontext(s) { if (!skip && at && text.length < 8000) text += s.slice(0, 8000); },
    onclosetag() {
      if (depth === at) {
        if (field === 'id') id = numberOf(text);
        if (field === 'code') codes.add(text);
        if (field === 'claim') {
          const n = /^\s*(\d{1,4})\s*[.、]/.exec(text);
          const tokens = new Set(words(text)), found = terms.filter(t => tokens.has(t)).slice(0, 8);
          if (n && found.length > (best?.terms.length ?? 0)) best = { number: Number(n[1]), terms: found };
        }
        at = 0;
      }
      if (depth === claims) claims = 0;
      if (depth === classifications) classifications = 0;
      if (depth === skip) skip = 0;
      depth--;
    },
  });
  parser.end(page.bodyText);
  if (id !== item.publication_number) return false;
  item.cpc = cpcCodes([...item.cpc, ...codes]);
  item.best_claim = best;
  return true;
}

async function papersFor(query: string, fetcher: typeof safePublicFetch) {
  const encoded = encodeURIComponent(query);
  const searches: [Registry, string][] = [
    ['Crossref', 'https://api.crossref.org/works?query.title=' + encoded + '&rows=5&select=DOI,title,issued,published-print,published-online,created'],
    ['OpenAlex', 'https://api.openalex.org/works?search=' + encoded + '&per-page=5&select=doi,title,publication_date,publication_year'],
    ['Europe PMC', 'https://www.ebi.ac.uk/europepmc/webservices/rest/search?query=TITLE:%22' +
      encodeURIComponent(words(query).join(' ')) + '%22&format=json&pageSize=5'],
  ];
  return Promise.all(searches.map(async ([source, url]) => {
    const response = await publicRecord(url, fetcher);
    const data = asRecord(response.data);
    const rows = source === 'Crossref' ? asRecord(data?.message)?.items :
      source === 'OpenAlex' ? data?.results : asRecord(data?.resultList)?.result;
    return { source, rows: Array.isArray(rows) ? rows.slice(0, 5) : null, fetched_at: new Date().toISOString() };
  }));
}

function extractDatePartsIso(field: unknown): string | null {
  const parts = asArray(asRecord(field)?.['date-parts'])[0];
  if (!Array.isArray(parts) || parts.length === 0) return null;
  const year = Number(parts[0]);
  if (!Number.isInteger(year) || year < 1800 || year > 2100) return null;
  // A partial publication date proves availability only by the end of its stated interval.
  const month = parts.length >= 2 ? Number(parts[1]) : 12;
  if (!Number.isInteger(month) || month < 1 || month > 12) return null;
  const day = parts.length >= 3 ? Number(parts[2]) : new Date(Date.UTC(year, month, 0)).getUTCDate();
  const iso = `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  return isValidIsoDate(iso) ? iso : null;
}

function paperPublishedDay(row: Row | null): string | null {
  if (!row) return null;
  const direct = pickString(row, ['firstPublicationDate', 'publication_date', 'published_date', 'published_on']);
  if (direct) {
    if (/^\d{4}-\d{2}-\d{2}$/.test(direct) && isValidIsoDate(direct)) return direct;
    if (/^\d{4}(?:-\d{2})?$/.test(direct)) return extractDatePartsIso({ 'date-parts': [direct.split('-')] });
  }
  const dates = [row['published-print'], row['published-online'], row.issued]
    .map(extractDatePartsIso).filter((date): date is string => !!date).sort();
  if (dates.length) return dates[0]!;
  const yr = row.publication_year ?? row.pubYear;
  if (typeof yr === 'number' || typeof yr === 'string') return extractDatePartsIso({ 'date-parts': [[yr]] });
  return null;
}

function overlap(papers: Awaited<ReturnType<typeof papersFor>>, hits: Hit[], cutoffDate?: string) {
  const records = new Map<string, Report['academic_overlap'][number]>();
  const excludedDois = new Set<string>();
  for (const { source, rows } of papers) {
    for (const value of rows ?? []) {
      const row = asRecord(value), key = doi.safeParse(row?.DOI ?? row?.doi);
      const title = asArray(row?.title)[0] ?? row?.title;
      if (!key.success || typeof title !== 'string' || title.length > 1000) continue;
      if (cutoffDate) {
        const pubDay = paperPublishedDay(row);
        if (!pubDay || pubDay > cutoffDate) {
          excludedDois.add(key.data);
          continue;
        }
      }
      const tokens = new Set(words(title));
      const matches = hits.map(h => ({ id: h.publication.publication_number, terms: h.terms.filter(t => tokens.has(t)),
        minimum: Math.min(2, h.terms.length) }))
        .filter(h => h.terms.length > 0 && h.terms.length >= h.minimum)
        .sort((a, b) => b.terms.length - a.terms.length)[0];
      if (!matches) continue;
      const existing = records.get(key.data);
      if (!existing) records.set(key.data, { title: truncateStr(title, 100), doi: key.data, sources: [source],
        shared_terms: matches.terms.slice(0, 4), publication_number: matches.id });
      else if (normalize(existing.title) === normalize(truncateStr(title, 100)) && !existing.sources.includes(source)) {
        existing.sources.push(source);
      }
    }
  }
  return {
    items: [...records.values()].sort((a, b) => b.sources.length - a.sources.length ||
      b.shared_terms.length - a.shared_terms.length || a.doi.localeCompare(b.doi)).slice(0, 3),
    excludedPostCutoff: excludedDois.size,
  };
}

function groups(values: (string | null)[]) {
  const counts = new Map<string, number>();
  for (const key of values) if (key) counts.set(key, (counts.get(key) ?? 0) + 1);
  return [...counts].map(([key, count]) => ({ key, count }))
    .sort((a, b) => b.count - a.count || a.key.localeCompare(b.key)).slice(0, 3);
}

export const r11 = defineRecipe({
  id: 'R11', slug: 'patent-prior-art-landscape', mcpName: 'patent_prior_art_landscape',
  shortLabel: 'R11 Patent Prior Art', title: 'Patent Prior Art, Claims & Academic Overlap',
  domain: 'Patent and literature search', audience: 'Inventors, IP researchers and R&D teams',
  matrixGroup: 'compliance-legal', creditsPerCall: 20, upstreamCostCapUsd: cap,
  latencyTarget: '3–22s live patent search', maxPayloadBytes: maxBytes,
  tags: ['patent', 'prior-art', 'claims', 'cpc', 'assignee', 'crossref', 'monid-recipe'],
  requiredIngredients: ['google_patents'], optionalIngredients: ['google_patents_serper'],
  freeSources: ['Google Patents publication pages', 'Crossref', 'OpenAlex', 'Europe PMC'],
  description: 'Screen Google Patents publications by CPC, assignee and priority, with related academic papers by DOI. Prior-art cutoffs require publication dates.',
  inputExample: { query: 'wireless charging' }, inputSchema, outputSchema,
  discoverability: {
    slug: 'patent-prior-art-landscape', mcpName: 'patent_prior_art_landscape',
    useWhen: 'Use when scouting patent prior art, invention claims or competing assignees before filing.',
    minimumInput: 'Supply invention keywords or a publication number, optionally a patent office.',
    valueAndOutput: 'Returns Google Patents leads, priority dates, CPC clusters, claim term hits and related papers by DOI.',
    scopeBoundary: 'Screening only. No patentability, novelty or freedom-to-operate opinion.',
    studioRouting: 'For supplier checks use audit_company_live_due_diligence.',
    llmsRoutingTask: 'Patent prior art search, claim terms, CPC clusters and academic overlap',
    registryTitle: 'Patent Prior Art & Academic Overlap | UnitCostLab',
    registryDescription: 'Find patent publications, claim term hits and related academic DOIs ($0.20/call).',
  },
  async execute(runtime, input) {
    if (!runtime.recipeRunner) throw new RecipeUpstreamError('Patent search is not configured.');
    const started = performance.now();
    const scope = createRecipeCallScope({ runner: runtime.recipeRunner, cache: runtime.recipeCache, maxUpstreamCostUsd: cap });
    const fetcher = runtime.recipePublicFetcher ?? safePublicFetch;
    const { query, country, cutoff_date } = input;
    const [main, other] = await Promise.all([
      scope.callMonid('google_patents', { q: query, ...(country && { country }), limit: 10, timeout: 15 }),
      scope.callMonid('google_patents_serper', { query }),
    ]);
    const primary = searchRows(main?.value, query, false), secondary = searchRows(other?.value, query, true);
    if (!main || !primary?.length) throw new RecipeUpstreamError('No usable primary patent search results.');
    const { hits, conflicts, excludedPostCutoff: excludedPatents, pendingDates } = compareHits(primary, secondary ?? [], query, country, cutoff_date);
    if (!hits.length) {
      if (pendingDates.length) throw new RecipeUpstreamError(
        'No confirmed publication by the cutoff. Check publication dates for ' + pendingDates.slice(0, 5).join(', ') + '.',
      );
      throw new RecipeUpstreamError(
        cutoff_date
          ? `No patent publication aligned to the requested query predates cutoff_date ${cutoff_date}.`
          : 'No publication aligned to the requested query and office.',
      );
    }
    const items = hits.map(h => h.publication);
    const checked = items.filter(p => p.cross_checked).length;
    const sample = hits.slice(0, 2);
    const [papers, originals] = await Promise.all([
      papersFor(numberOf(query) ? items[0]!.title : query, fetcher),
      Promise.all(sample.map(h => readOriginal(h, fetcher).catch(() => false))),
    ]);
    const academic = overlap(papers, hits, cutoff_date);
    for (const { source, fetched_at } of papers) {
      const matched = academic.items.some(p => p.sources.includes(source));
      scope.recordSource({ source, kind: 'official_live', status: matched ? 'OK' : 'UNAVAILABLE', cost_usd: 0, fetched_at });
    }
    for (const [i, ok] of originals.entries()) {
      scope.recordSource({ source: 'Google Patents ' + items[i]!.publication_number, kind: 'public_web',
        status: ok ? 'OK' : 'UNAVAILABLE', cost_usd: 0, fetched_at: new Date().toISOString() });
    }
    const limitations = [
      'First page only. Both patent routes query the same Google Patents index (not independent corroboration). Priority is not legal clearance.',
      'Claim terms cover up to two publication pages. DOI overlap uses shared keywords, not citations or novelty.',
    ];
    if (pendingDates.length) limitations.push('Check missing publication dates: ' + pendingDates.slice(0, 5).join(', ') + '. Priority dates excluded from cutoff checks.');
    if (cutoff_date && (excludedPatents > 0 || academic.excludedPostCutoff > 0)) {
      limitations.push(
        `Cutoff ${cutoff_date} excluded ${excludedPatents} patent(s) and ${academic.excludedPostCutoff} paper(s) published after or undated for cutoff.`,
      );
    }
    if (!secondary) limitations.push('Serper cross-check unavailable or query mismatch.');
    else if (checked < items.length) limitations.push('Not all publications matched the second route.');
    if (conflicts.length) limitations.push('Conflicting metadata excluded from cross-checks.');
    if (originals.includes(false)) limitations.push('Some publication pages unavailable or unverified.');
    if (items.some(p => !p.cpc.length)) limitations.push('CPC coverage incomplete.');
    if (papers.some(p => !p.rows)) limitations.push('Some literature registries unavailable.');
    const sources = scope.receipts.map(({ note: _note, ...r }) =>
      r.route === 'serper' && !secondary ? { ...r, status: 'UNAVAILABLE' as const } : r);
    const dates = items.flatMap(i => i.priority_date ? [i.priority_date] : []).sort();
    const report: Report = {
      query, country: country ?? null,
      summary: items.length + ' matching publications, ' + checked + ' matched across both Google Patents routes (same index, not independent corroboration).',
      data_freshness: { patent_search_at: main.fetchedAt, cross_check_at: secondary ? other!.fetchedAt : null },
      publications_found: items.length, cross_checked: checked, conflicts: conflicts.slice(0, 4),
      earliest_priority: dates[0] ?? null, publications: items.slice(0, 6),
      clusters: {
        priority_year: groups(dates.map(d => d.slice(0, 4))),
        cpc: groups(items.flatMap(i => i.cpc)),
        assignee: groups(items.map(i => i.assignee && normalize(i.assignee))),
      },
      academic_overlap: academic.items, limitations, sources,
      meta: {
        recipe_id: 'R11', schema_version: '1.0', generated_at: new Date().toISOString(),
        latency_ms: Math.round(performance.now() - started), upstream_cost_usd: scope.upstreamCostUsd,
        upstream_cost_cap_usd: cap, cache_hits: scope.cacheHits,
        sources_succeeded: sources.filter(s => s.status === 'OK' || s.status === 'CACHED').length, sources_total: sources.length,
        compacted: items.length > 6,
      },
    };
    while (Buffer.byteLength(JSON.stringify(report)) > maxBytes) {
      report.meta.compacted = true;
      if (report.publications.length > 2) report.publications.pop();
      else if (report.academic_overlap.length > 1) report.academic_overlap.pop();
      else if (report.clusters.assignee.length > 1) report.clusters.assignee.pop();
      else if (report.publications.length > 1) report.publications.pop();
      else if (report.academic_overlap.length) report.academic_overlap.pop();
      else throw new RecipeUpstreamError('Patent evidence exceeds response budget.');
    }
    const output = outputSchema.parse(report);
    return { output, responseBytes: Buffer.byteLength(JSON.stringify(output)), upstreamCostUsd: scope.upstreamCostUsd };
  },
});
