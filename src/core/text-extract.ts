import { UnsafeTargetError } from './safe-http.js';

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

function stripBlockTag(html: string, tagName: string): string {
  const lowerTag = tagName.toLowerCase();
  const openToken = `<${lowerTag}`;
  const closeToken = `</${lowerTag}`;
  const lower = html.toLowerCase();
  const out: string[] = [];
  let cursor = 0;

  while (cursor < html.length) {
    const start = lower.indexOf(openToken, cursor);
    if (start === -1) {
      out.push(html.slice(cursor));
      break;
    }
    const boundary = lower[start + openToken.length];
    if (boundary && !/[\s>/]/.test(boundary)) {
      out.push(html.slice(cursor, start + openToken.length));
      cursor = start + openToken.length;
      continue;
    }
    out.push(html.slice(cursor, start));
    const closeStart = lower.indexOf(closeToken, start + openToken.length);
    if (closeStart === -1) {
      break;
    }
    const closeEnd = lower.indexOf('>', closeStart + closeToken.length);
    cursor = closeEnd === -1 ? html.length : closeEnd + 1;
  }

  return out.join(' ');
}

export function stripHtmlToText(
  html: string,
  options: { stripChrome?: boolean; maxChars?: number } = {},
): string {
  const maxChars = options.maxChars ?? 60_000;
  let working = html.slice(0, Math.max(maxChars * 4, 240_000));
  // Strip HTML comments linearly
  let cIdx = working.indexOf('<!--');
  if (cIdx !== -1) {
    const parts: string[] = [];
    let pos = 0;
    while (cIdx !== -1) {
      parts.push(working.slice(pos, cIdx));
      const end = working.indexOf('-->', cIdx + 4);
      if (end === -1) {
        pos = working.length;
        break;
      }
      pos = end + 3;
      cIdx = working.indexOf('<!--', pos);
    }
    if (pos < working.length) parts.push(working.slice(pos));
    working = parts.join(' ');
  }

  for (const tag of ['script', 'style', 'noscript', 'svg', 'template']) {
    working = stripBlockTag(working, tag);
  }
  if (options.stripChrome) {
    for (const tag of ['nav', 'footer', 'header']) {
      working = stripBlockTag(working, tag);
    }
  }

  // Insert line breaks around block tags so pricing tiers/hours keep row structure
  working = working.replace(/<\/?(?:div|p|li|tr|td|th|section|article|h[1-6]|br|hr|dt|dd)\b[^>]*>/gi, '\n');
  working = working.replace(/<[^>]{1,500}>/g, ' ');
  working = decodeHtmlEntities(working);
  working = working
    .replace(/\r\n?/g, '\n')
    .replace(/[ \t\f\v]+/g, ' ')
    .replace(/\n[ \t]+/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  return working.slice(0, maxChars);
}

export function extractHtmlTitle(html: string): string | null {
  const lower = html.toLowerCase();
  const start = lower.indexOf('<title');
  if (start === -1) return null;
  const openEnd = lower.indexOf('>', start);
  if (openEnd === -1) return null;
  const close = lower.indexOf('</title>', openEnd + 1);
  if (close === -1) return null;
  const raw = decodeHtmlEntities(html.slice(openEnd + 1, close)).replace(/\s+/g, ' ').trim();
  return raw ? raw.slice(0, 300) : null;
}

export function extractCanonicalUrl(html: string, baseUrl?: string): string | null {
  const headSlice = html.slice(0, 32_768);
  const linkTags = headSlice.match(/<link\b[^>]{1,600}>/gi) ?? [];
  for (const tag of linkTags) {
    if (!/\brel\s*=\s*["']?canonical["']?/i.test(tag)) continue;
    const hrefMatch = tag.match(/\bhref\s*=\s*(?:"([^"]{1,1000})"|'([^']{1,1000})'|([^\s"'>]{1,1000}))/i);
    const rawHref = hrefMatch?.[1] ?? hrefMatch?.[2] ?? hrefMatch?.[3];
    if (!rawHref) continue;
    try {
      const resolved = baseUrl ? new URL(rawHref, baseUrl) : new URL(rawHref);
      if (resolved.protocol === 'http:' || resolved.protocol === 'https:') {
        return resolved.href;
      }
    } catch {
      return null;
    }
  }
  return null;
}

export function extractJsonLdObjects(html: string, maxScripts = 12): Array<Record<string, unknown>> {
  const results: Array<Record<string, unknown>> = [];
  const lower = html.toLowerCase();
  let cursor = 0;
  let found = 0;

  while (found < maxScripts) {
    const start = lower.indexOf('<script', cursor);
    if (start === -1) break;
    const openEnd = lower.indexOf('>', start);
    if (openEnd === -1) break;
    const openTag = lower.slice(start, openEnd + 1);
    const close = lower.indexOf('</script>', openEnd + 1);
    if (close === -1) break;
    cursor = close + 9;

    if (!openTag.includes('application/ld+json')) continue;
    found += 1;
    const rawJson = html.slice(openEnd + 1, close).trim();
    if (!rawJson || rawJson.length > 100_000) continue;
    try {
      const parsed = JSON.parse(rawJson) as unknown;
      const queue: unknown[] = Array.isArray(parsed) ? [...parsed] : [parsed];
      while (queue.length > 0 && results.length < 40) {
        const item = queue.shift();
        if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
        const rec = item as Record<string, unknown>;
        if (Array.isArray(rec['@graph'])) {
          queue.push(...rec['@graph']);
        }
        results.push(rec);
      }
    } catch {
      // Ignore malformed JSON-LD blocks without crashing request
    }
  }

  return results;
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
  'ref',
  'ref_src',
  's',
  'si',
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
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    const host = parsed.hostname.toLowerCase().replace(/^www\./, '').replace(/\.$/, '');
    if (!host) return null;

    const strippedParams: string[] = [];
    const keptEntries: Array<[string, string]> = [];
    for (const [k, v] of parsed.searchParams.entries()) {
      const lk = k.toLowerCase();
      if (TRACKING_PARAMS.has(lk) || lk.startsWith('utm_')) {
        strippedParams.push(k);
      } else {
        keptEntries.push([k, v]);
      }
    }
    keptEntries.sort(([aKey, aVal], [bKey, bVal]) =>
      aKey === bKey ? aVal.localeCompare(bVal) : aKey.localeCompare(bKey),
    );

    const search = keptEntries.length > 0
      ? `?${keptEntries.map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`).join('&')}`
      : '';
    let pathname = parsed.pathname.replace(/\/{2,}/g, '/');
    if (pathname.length > 1 && pathname.endsWith('/')) {
      pathname = pathname.slice(0, -1);
    }
    return {
      canonicalUrl: `https://${host}${pathname}${search}`,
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
  return parsed.href;
}

export function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export function round4(n: number): number {
  return Math.round(n * 10000) / 10000;
}
