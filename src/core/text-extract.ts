import { Parser } from 'htmlparser2';
import { normalizePublicDomain, UnsafeTargetError } from './safe-http.js';

const NAMED_ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  ndash: '-',
  mdash: '-',
  euro: '€',
  pound: '£',
  yen: '¥',
  copy: '',
  reg: '',
  trade: '',
};

export function decodeHtmlEntities(input: string): string {
  return input.replace(/&(#x[0-9a-f]{1,6}|#[0-9]{1,7}|[a-z]{2,8});/gi, (match, code: string) => {
    const lower = code.toLowerCase();
    if (lower in NAMED_ENTITIES) return NAMED_ENTITIES[lower]!;
    if (lower.startsWith('#x')) {
      const cp = Number.parseInt(lower.slice(2), 16);
      if (Number.isFinite(cp) && cp >= 32 && cp <= 0x10ffff) {
        return String.fromCodePoint(cp);
      }
      return match;
    }
    if (lower.startsWith('#')) {
      const cp = Number.parseInt(lower.slice(1), 10);
      if (Number.isFinite(cp) && cp >= 32 && cp <= 0x10ffff) {
        return String.fromCodePoint(cp);
      }
      return match;
    }
    return match;
  });
}

const BLOCK = new Set(['address', 'article', 'aside', 'blockquote', 'br', 'dd', 'div', 'dl', 'dt', 'footer',
  'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'header', 'hr', 'li', 'main', 'nav', 'ol', 'p', 'section', 'table',
  'td', 'th', 'tr', 'ul']);
const INERT = new Set(['template', 'noscript', 'svg', 'iframe', 'style', 'textarea']);
const EXCLUDED_TEXT = new Set(['script', 'head', 'title', 'del', 's', 'strike']);
const CHROME = new Set(['nav', 'footer', 'header']);

function appendJsonLd(raw: string, dest: Record<string, unknown>[]): void {
  let parsed: unknown;
  try { parsed = JSON.parse(raw); } catch { return; }
  // Keep traversal bounded even for deeply nested graphs and large arrays of nulls.
  const queue: unknown[] = Array.isArray(parsed) ? parsed.slice(0, 120) : [parsed];
  for (let i = 0; i < queue.length && dest.length < 40; i += 1) {
    const item = queue[i];
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
    const rec = item as Record<string, unknown>;
    const graph = rec['@graph'];
    if (Array.isArray(graph)) queue.push(...graph.slice(0, 120 - queue.length));
    else if (graph && typeof graph === 'object' && queue.length < 120) queue.push(graph);
    dest.push(rec);
  }
}

type PageOptions = { stripChrome?: boolean; maxChars?: number; baseUrl?: string; maxScripts?: number; preserveTableRows?: boolean };

// Parse once, without constructing a DOM. Structured markup in <head> is evidence
// but its price, the tab title and old/hidden prices are not visible body copy.
export function extractPageEvidence(html: string, options: PageOptions = {}) {
  const limit = options.maxChars ?? 60_000;
  const scriptLimit = Math.min(12, options.maxScripts ?? 12);
  const jsonLd: Record<string, unknown>[] = [];
  const parts: string[] = [];
  let length = 0;
  let title = '';
  let collectingTitle = false;
  let canonicalUrl: string | null = null;
  let scripts = 0;
  let script: string | null = null;
  let inertDepth = 0;
  let excludedDepth = 0;
  let inRow = false;
  const add = (value: string) => {
    if (length >= limit * 4) return;
    parts.push(value);
    length += value.length;
  };
  const separate = (tag: string) => {
    if (BLOCK.has(tag)) add(options.preserveTableRows && (tag === 'td' || tag === 'th') ? ' ' : '\n');
  };

  const parser = new Parser({
    onopentag(tag, attrs) {
      if (inertDepth || INERT.has(tag) || Object.hasOwn(attrs, 'hidden') ||
          /(?:^|;)\s*(?:display\s*:\s*none|visibility\s*:\s*(?:hidden|collapse))\s*(?:!important\s*)?(?:;|$)/i.test(attrs.style ?? '')) {
        inertDepth += 1;
        return;
      }
      if (tag === 'title' && !title) collectingTitle = true;
      if (tag === 'link' && !canonicalUrl && attrs.rel?.toLowerCase().split(/\s+/).includes('canonical') &&
          attrs.href && attrs.href.length <= 1000) {
        try {
          const u = new URL(attrs.href, options.baseUrl);
          if (/^https?:$/.test(u.protocol) && !u.username && !u.password) canonicalUrl = u.href;
        } catch { /* Invalid links carry no canonical evidence. */ }
      }
      if (tag === 'script' && scripts < scriptLimit && jsonLd.length < 40 &&
          /^\s*application\/ld\+json\s*(?:;|$)/i.test(attrs.type ?? '')) {
        script = '';
        scripts += 1;
      }
      if (excludedDepth || EXCLUDED_TEXT.has(tag) || (options.stripChrome && CHROME.has(tag))) {
        excludedDepth += 1;
      } else {
        if (options.preserveTableRows && tag === 'tr') inRow = true;
        separate(tag);
      }
    },
    ontext(value) {
      if (inertDepth) return;
      if (script !== null) script = script.length + value.length <= 100_000 ? script + value : null;
      if (collectingTitle && title.length < 300) title += value.slice(0, 300 - title.length);
      if (!excludedDepth) add(inRow && !value.trim() ? ' ' : value);
    },
    onclosetag(tag, implied) {
      if (inertDepth) { inertDepth -= 1; return; }
      if (tag === 'title') collectingTitle = false;
      if (tag === 'script' && script !== null) {
        if (!implied) appendJsonLd(script, jsonLd);
        script = null;
      }
      if (excludedDepth) {
        excludedDepth -= 1;
        if (!excludedDepth) add(' ');
      } else if (tag !== 'br') {
        if (tag === 'tr') inRow = false;
        separate(tag);
      }
    },
  });
  parser.end(html.slice(0, 512 * 1024));
  const text = parts.join('').replace(/\r\n?/g, '\n').replace(/[^\S\n]+/gu, ' ')
    .replace(/ *\n[ \n]*/g, '\n').trim().slice(0, limit);
  return { text, title: title.replace(/\s+/g, ' ').trim() || null, canonicalUrl, jsonLd };
}

export function stripHtmlToText(html: string, options: { stripChrome?: boolean; maxChars?: number } = {}): string {
  return extractPageEvidence(html, { ...options, maxScripts: 0 }).text;
}

export function extractHtmlTitle(html: string): string | null {
  return extractPageEvidence(html, { maxChars: 0, maxScripts: 0 }).title;
}

export function extractCanonicalUrl(html: string, baseUrl?: string): string | null {
  return extractPageEvidence(html, { baseUrl, maxChars: 0, maxScripts: 0 }).canonicalUrl;
}

export function extractJsonLdObjects(html: string, maxScripts = 12): Record<string, unknown>[] {
  return extractPageEvidence(html, { maxChars: 0, maxScripts }).jsonLd;
}

const TRACKING_PARAMS = new Set([
  'utm_source',
  'utm_medium',
  'utm_campaign',
  'utm_term',
  'utm_content',
  'utm_id',
  'utm_reader',
  'gclid',
  'gbraid',
  'wbraid',
  'fbclid',
  'msclkid',
  'mc_cid',
  'mc_eid',
  'igshid',
  'mkt_tok',
  'yclid',
  '_hsenc',
  '_hsmi',
  'ref_src',
  'srsltid',
]);

export function canonicalizeComparisonUrl(raw: string): {
  canonicalUrl: string;
  host: string;
  path: string;
  strippedParams: string[];
} | null {
  try {
    const parsed = new URL(raw.trim());
    if (!/^https?:$/.test(parsed.protocol) || parsed.username || parsed.password) return null;
    let host = parsed.hostname.toLowerCase().replace(/^www\./, '').replace(/\.$/, '');
    if (!host) return null;

    // Only remove ambiguous keys in the services where they are share metadata.
    // E.g. WordPress ?s= and catalog ?ref= often select entirely different content.
    const youtube = ['youtu.be', 'youtube.com', 'm.youtube.com'].includes(host);
    const social = ['x.com', 'twitter.com', 'mobile.twitter.com'].includes(host);
    if (social) host = 'x.com';
    const video = !parsed.port && youtube && (host === 'youtu.be'
      ? parsed.pathname.split('/')[1]
      : parsed.pathname.match(/^\/(?:shorts|embed)\/([\w-]+)\/?$/)?.[1] ??
        (parsed.pathname === '/watch' ? parsed.searchParams.get('v') : null));
    if (video) host = 'youtube.com';
    const tweet = !parsed.port && social && parsed.pathname.match(/^\/[^/]+\/status\/(\d+)\/?$/)?.[1];
    const strippedParams: string[] = [];
    const keptEntries: Array<[string, string]> = [];
    for (const [k, v] of parsed.searchParams.entries()) {
      const lk = k.toLowerCase();
      if (TRACKING_PARAMS.has(lk) || lk.startsWith('utm_') ||
          (youtube && ['si', 'feature'].includes(lk)) || (social && ['s', 't'].includes(lk))) {
        strippedParams.push(k);
      } else if (!video || !['v', 't', 'start'].includes(k)) {
        keptEntries.push([k, v]);
      }
    }
    if (video) keptEntries.push(['v', video]);
    // Stable for repeated keys, whose order may carry meaning.
    keptEntries.sort(([a], [b]) => a === b ? 0 : a < b ? -1 : 1);

    const search = keptEntries.length > 0
      ? `?${keptEntries.map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`).join('&')}`
      : '';
    let pathname = video ? '/watch' : tweet ? `/i/status/${tweet}` : parsed.pathname;
    if (pathname.length > 1 && pathname.endsWith('/')) {
      pathname = pathname.slice(0, -1);
    }
    return {
      canonicalUrl: `https://${host}${parsed.port ? ':' + parsed.port : ''}${pathname}${search}`,
      host,
      path: pathname || '/',
      strippedParams,
    };
  } catch {
    return null;
  }
}

export function assertHttpUrl(raw: string, label = 'url'): string {
  let parsed: URL;
  try {
    parsed = new URL(raw.trim());
  } catch {
    throw new UnsafeTargetError(`Invalid ${label}: must be a valid http(s) URL.`);
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new UnsafeTargetError(`Unsupported protocol in ${label}: ${parsed.protocol}`);
  }
  if (parsed.username || parsed.password) {
    throw new UnsafeTargetError(`Credentials are not allowed in ${label}.`);
  }
  if (parsed.port && parsed.port !== '80' && parsed.port !== '443') {
    throw new UnsafeTargetError(`Non-standard port in ${label} is blocked by SSRF policy.`);
  }
  if (!normalizePublicDomain(`${parsed.protocol}//${parsed.hostname}`)) {
    throw new UnsafeTargetError(`Target host "${parsed.hostname}" in ${label} is blocked by SSRF policy.`);
  }
  return parsed.href;
}

export function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export function round4(n: number): number {
  return Math.round(n * 10000) / 10000;
}
