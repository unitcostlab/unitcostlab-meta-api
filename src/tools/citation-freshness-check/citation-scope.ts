import { Parser } from 'htmlparser2';
import { canonicalizeComparisonUrl, extractPageEvidence } from '../../core/text-extract.js';
import type { CitationCheckItemInput } from './schema.js';

function destination(raw: string) {
  const url = URL.parse(raw);
  const base = canonicalizeComparisonUrl(raw)?.canonicalUrl;
  return base && url ? base + url.hash : null;
}

// The draft is evidence, never a fetch list. Reject ambiguous bindings instead of
// attributing an arbitrary sentence to the first matching link.
export function bindDraft(input: { draft_markdown?: string; citations: CitationCheckItemInput[] }) {
  const draft = input.draft_markdown;
  if (!draft) return;
  const links = new Map<string, { quote: string; ref: string }>();
  let line = 0;
  for (const text of draft.split(/\r?\n/)) {
    line++;
    for (const match of text.matchAll(/(?<!!)\[([^\[\]]{4,800})\]\((https?:\/\/[^\s()]{1,600})\)/gi)) {
      const key = destination(match[2]!);
      const quote = match[1]!.trim();
      if (!key || links.has(key) || links.size >= 10 || quote.length < 4) return;
      links.set(key, { quote, ref: 'L' + line + ':' + (match.index + 1) });
    }
  }
  if (links.size !== input.citations.length || links.size !== (draft.match(/\]\(/g) ?? []).length) return;
  const items: CitationCheckItemInput[] = [];
  for (const item of input.citations) {
    const key = destination(item.url);
    const link = key && links.get(key);
    if (!link || (item.expected_quote && item.expected_quote !== link.quote)) return;
    items.push({ ...item, sentence_ref: item.sentence_ref ?? link.ref, expected_quote: link.quote });
    links.delete(key);
  }
  return items;
}

// Return only the named element or the section headed by a named heading.
// Hidden ancestors and duplicate anchors cannot supply positive evidence.
export function citationFragment(html: string, hash: string): string | undefined {
  let id: string;
  try { id = decodeURIComponent(hash.slice(1)); } catch { return; }
  let start = -1, end = -1, count = 0, depth = 0, hidden = 0, level = 0;
  const parser = new Parser({
    onopentag(tag, attrs) {
      if (hidden || /^(?:script|style|head|noscript|template|del|s|strike|nav|footer|header|svg|iframe|textarea)$/.test(tag) ||
          Object.hasOwn(attrs, 'hidden') || attrs['aria-hidden'] === 'true' ||
          /(?:display\s*:\s*none|visibility\s*:\s*(?:hidden|collapse))/i.test(attrs.style ?? '')) hidden++;
      const heading = /^h[1-6]$/.test(tag) ? Number(tag[1]) : 0;
      if (level && heading && heading <= level && end < 0) end = parser.startIndex;
      if (attrs.id === id || (tag === 'a' && attrs.name === id)) {
        count++;
        if (!hidden) { start = parser.startIndex; level = heading; }
      }
      if (start >= 0 && end < 0) depth++;
    },
    onclosetag() {
      if (hidden) hidden--;
      if (start >= 0 && end < 0 && --depth === 0 && !level) end = parser.endIndex + 1;
    },
  });
  parser.end(html);
  if (count !== 1 || start < 0) return;
  return extractPageEvidence(html.slice(start, end === -1 ? undefined : end), {
    stripChrome: true, preserveTableRows: true, maxScripts: 0, maxChars: 60_001,
  }).text || undefined;
}
