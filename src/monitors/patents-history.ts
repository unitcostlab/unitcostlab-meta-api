// Local, read-only retrieval. Dates and links never come from scripts,
// snippets, filing metadata, or a different item on the same result page.
import { Parser } from 'htmlparser2';
import { isValidIsoDate } from '../core/temporal-rules.js';
import { safePublicFetch } from '../core/safe-http.js';
import { MonitorError } from './contracts.js';
import { announcementUrl } from './patents-claims.js';

type Network = Pick<NonNullable<Parameters<typeof safePublicFetch>[1]>, 'lookupFn' | 'fetchImpl'>;
type Field = { text: string; href?: string };
type Item = Map<string, Field>;

async function get(url: string, network?: Network) {
  const response = await safePublicFetch(url, {
    lookupFn: network?.lookupFn, fetchImpl: network?.fetchImpl, maxBytes: 512 * 1024,
    maxRedirects: 0, timeoutMs: 12_000, headers: { Accept: 'text/html' },
  }).catch(() => { throw new MonitorError(503, 'PUBLICATION_LOOKUP_UNAVAILABLE'); });
  if (response.truncated) throw new MonitorError(413, 'SOURCE_TOO_LARGE');
  if (response.status !== 200 || response.finalUrl !== url || !/^text\/html(?:\s*;|$)/i.test(response.contentType) ||
      response.bodyText.includes('\ufffd')) throw new MonitorError(503, 'PUBLICATION_LOOKUP_UNAVAILABLE');
  return response.bodyText;
}

function metadata(html: string, mode: 'ep' | 'arxiv', consume: (item: Item) => void) {
  const item: Item = new Map();
  let depth = 0, tags = 0, root = 0, skip = 0, title = 0, field = 0, label = 0;
  let current: Field | undefined, text = '', ambiguous = false;
  const parser = new Parser({
    onopentag(name, a) {
      if (++depth > 48 || ++tags > 16000) throw new MonitorError(413, 'METADATA_LIMIT');
      if (skip) return;
      if (['script', 'style', 'template', 'noscript'].includes(name) || a.hidden !== undefined || a['aria-hidden'] === 'true') {
        skip = depth;
        return;
      }
      const classes = (a.class ?? '').split(/\s+/);
      const container = mode === 'ep' ? name === 'dl' : name === 'li' && classes.includes('arxiv-result');
      if (container) {
        if (root) { skip = depth; return; }
        root = depth;
        item.clear();
        ambiguous = false;
      }
      if (!root) return;
      let key: string | undefined;
      if (mode === 'ep' && name === 'dd' && ['publicationDate', 'publicationNumber'].includes(a.itemprop ?? '')) key = a.itemprop;
      if (mode === 'arxiv') {
        if (name === 'p' && classes.includes('list-title')) title = depth;
        if (title && name === 'a' && a.href && /\/abs\//.test(a.href)) key = 'article';
        if (name === 'p' && classes.includes('is-size-7')) key = 'history';
        if (current && name === 'span') { label = depth; text = ''; }
      }
      if (!key) return;
      if (field || (key !== 'history' && item.has(key))) ambiguous = true;
      field = depth;
      current = { text: '', href: a.href };
      item.set(key, current);
    },
    ontext(s) {
      if (skip || !current) return;
      if (label) text += s;
      current.text += s;
    },
    onclosetag(_name, implied) {
      if (label === depth) {
        if (current && current === item.get('history') && text.trim().toLowerCase() === 'originally announced') {
          if (item.has('original')) ambiguous = true;
          item.set('original', current);
          current.text = '';
        }
        label = 0;
      }
      if (field === depth) { field = 0; current = undefined; }
      if (title === depth) title = 0;
      if (root === depth) {
        if (!implied && !ambiguous) consume(item);
        root = 0;
      }
      if (skip === depth) skip = 0;
      depth--;
    },
  });
  parser.end(html);
}

// The public index is only a routing hint to the official EP publication
// server. The caller must still verify the exact number, kind and date there.
export async function epDateHint(id: string, network?: Network) {
  if (!/^EP\d{7,8}[AB]\d$/.test(id)) throw new MonitorError(400, 'EP_DATE_LOOKUP_FAILED');
  const html = await get('https://patents.google.com/patent/' + id + '/en', network);
  const found = new Set<string>();
  metadata(html, 'ep', row => {
    const number = row.get('publicationNumber')?.text.replace(/[\s-]/g, '').toUpperCase();
    const day = row.get('publicationDate')?.text.trim();
    if (number === id && day && isValidIsoDate(day)) found.add(day);
  });
  if (found.size !== 1) throw new MonitorError(400, 'EP_DATE_LOOKUP_FAILED');
  return [...found][0]!;
}

export async function firstAnnouncementMonth(reference: string, network?: Network) {
  const base = reference.replace(/v1$/, '');
  if (base === reference) throw new MonitorError(400, 'ARXIV_VERSION_MISMATCH');
  const found = new Set<string>();
  const names = 'january february march april may june july august september october november december'.split(' ');
  metadata(await get(announcementUrl(reference), network), 'arxiv', row => {
    const title = row.get('article');
    const target = /^(?:https:\/\/arxiv\.org)?\/abs\/([a-z0-9./-]+)$/i.exec(title?.href ?? '')?.[1]?.toLowerCase();
    if (!target || (target !== base && target !== reference) ||
      title?.text.trim().toLowerCase().replace(/^arxiv:\s*/, '') !== target) return;
    const stamp = /^([a-z]+)\s+(\d{4})\.?$/i.exec(row.get('original')?.text.trim() ?? '');
    if (!stamp) return;
    const month = 1 + names.indexOf(stamp[1]!.toLowerCase());
    if (month) found.add(stamp[2] + '-' + String(month).padStart(2, '0'));
  });
  if (found.size > 1) throw new MonitorError(400, 'CONFLICTING_ANNOUNCEMENT');
  return [...found][0];
}
