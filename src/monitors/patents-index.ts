// Local index responses nominate documents. Only an independently dated
// original can supply matching features or an effective publication date.
import { SaxesParser } from 'saxes';
import { z } from 'zod';
import { boundedArray } from '../core/bounded-array.js';
import { canonicalizeComparisonUrl } from '../core/text-extract.js';
import { MonitorError, parse } from './contracts.js';
import { arxivId, publicationId } from './patents-claims.js';
import { projectCapture } from './source-projections.js';

export const indexSources = boundedArray(z.discriminatedUnion('source', [
  z.strictObject({ source: z.enum(['litescrape-patents', 'serpapi-patents', 'anyapi-patents']), response: z.unknown() }),
  z.strictObject({ source: z.literal('arxiv-atom'), xml: z.string().min(1).max(262_144) }),
  z.strictObject({ source: z.literal('newsapi'), response: z.object({
    status: z.literal('ok'), error: z.never().nullish(),
    articles: boundedArray(z.object({ url: z.string().max(384) }), 32),
  }) }),
]), 6, 1);

type Lead = { kind: 'patent' | 'arxiv' | 'news'; reference: string; indexed_on?: string; submitted_at?: string };
function atomLeads(xml: string): Lead[] {
  const parser = new SaxesParser({ xmlns: true });
  const leads: Lead[] = [];
  const stack: string[] = [];
  let count = 0, id = '', published = '';
  const bad = (): never => { throw new MonitorError(400, 'INVALID_ARXIV_INDEX'); };
  parser.on('doctype', bad);
  parser.on('opentag', ({ local, uri }) => {
    if (++count > 5000 || stack.length >= 32) bad();
    const name = uri === 'http://www.w3.org/2005/Atom' ? local : '';
    if (!stack.length && name !== 'feed') bad();
    if (stack.length === 1 && name === 'entry') {
      if (leads.length >= 32) bad();
      id = published = '';
    }
    stack.push(name);
  });
  parser.on('text', s => {
    if (stack.length !== 3 || stack[1] !== 'entry') return;
    if (stack[2] === 'id') id += s;
    if (stack[2] === 'published') published += s;
  });
  parser.on('closetag', () => {
    if (stack.length === 2 && stack[1] === 'entry') {
      const token = /^https?:\/\/arxiv\.org\/abs\/([a-z0-9./-]+v[1-9]\d*)$/iu.exec(id.trim())?.[1];
      const stamp = published.trim();
      if (!token || (stamp && (!z.string().datetime({ offset: true }).safeParse(stamp).success ||
        !Number.isFinite(Date.parse(stamp))))) bad();
      leads.push({ kind: 'arxiv', reference: parse(arxivId, token),
        ...(stamp && { submitted_at: new Date(stamp).toISOString() }) });
    }
    stack.pop();
  });
  try { parser.write(xml).close(); } catch { bad(); }
  return leads;
}

export function indexLeads(sources: z.output<typeof indexSources>, observed_at: string, topic: string) {
  const leads = new Map<string, Lead>();
  function add(row: Lead) {
    const key = row.kind + ':' + row.reference;
    const old = leads.get(key);
    if (old && ((row.indexed_on && old.indexed_on && row.indexed_on !== old.indexed_on) ||
      (row.submitted_at && old.submitted_at && row.submitted_at !== old.submitted_at))) {
      throw new MonitorError(400, 'CONFLICTING_INDEX_DATES');
    }
    leads.set(key, { ...old, ...row });
    if (leads.size > 32) throw new MonitorError(413, 'INDEX_LIMIT');
  }
  for (const source of sources) {
    if (source.source === 'arxiv-atom') {
      for (const paper of atomLeads(source.xml)) add(paper);
    } else if (source.source === 'newsapi') {
      for (const article of source.response.articles) {
        const page = canonicalizeComparisonUrl(article.url);
        if (!page || page.canonicalUrl.includes('?')) throw new MonitorError(400, 'UNSAFE_ARTICLE_INDEX');
        add({ kind: 'news', reference: page.canonicalUrl });
      }
    } else {
      const projected = projectCapture({ ...source, observed_at, topic });
      const rows = projected.input.samples[0]!.records as { publicationNumber: string; publishedUtc?: number | null }[];
      for (const row of rows) add({ kind: 'patent', reference: parse(publicationId, row.publicationNumber),
        ...(row.publishedUtc != null && { indexed_on: new Date(row.publishedUtc * 1000).toISOString().slice(0, 10) }) });
    }
  }
  if (!leads.size) throw new MonitorError(400, 'EMPTY_SEARCH_RESULTS');
  return [...leads.values()];
}
