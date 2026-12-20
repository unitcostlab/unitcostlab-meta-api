import { Parser } from 'htmlparser2';
import { MonitorError, parse } from './contracts.js';
import { arxivId } from './patents-claims.js';

export function paperVersions(text: string) {
  return [...new Set([...text.matchAll(/^[ \t]*arxiv:[ \t]*([\w./-]{1,64}v[1-9]\d{0,7})\b/gim)].map(m => m[1]!.toLowerCase()))];
}

// Read one LaTeXML document, never author metadata, navigation, references,
// scripts or linked text. Reject a redirect page or an unspecified version.
export function paperText(html: string, expected?: string) {
  const versions = new Set<string>();
  const identities = new Set<string>();
  const blocks: string[] = [];
  let tags = 0, depth = 0, article = 0, head = 0, paragraph = 0, skip = 0, documents = 0;
  let line = '', uncertain = false;
  const parser = new Parser({
    onopentag(name, a) {
      if (++depth > 48 || ++tags > 12000) throw new MonitorError(413, 'ARXIV_HTML_LIMIT');
      if (skip) return;
      if (['script', 'style', 'template', 'noscript', 'nav', 'aside', 'footer', 'math', 'svg', 'figure'].includes(name) ||
        a.hidden !== undefined || a['aria-hidden'] === 'true' || /\bltx_bibliography\b/.test(a.class ?? '')) {
        if (paragraph) uncertain = true;
        skip = depth;
        return;
      }
      if (name === 'head') head = depth;
      if (head && name === 'link' && a.rel === 'canonical') {
        const id = /^(?:https:\/\/arxiv\.org)?\/(?:html|abs)\/([a-z0-9./-]+)$/i.exec(a.href ?? '')?.[1];
        if (!id) throw new MonitorError(400, 'ARXIV_HTML_ID_REQUIRED');
        identities.add(parse(arxivId, id));
      }
      if (head && name === 'base' && a.href && /\/html\//i.test(a.href)) {
        const id = /^(?:https:\/\/arxiv\.org)?\/html\/([a-z0-9./-]+?)\/?$/i.exec(a.href)?.[1];
        if (!id) throw new MonitorError(400, 'ARXIV_HTML_ID_REQUIRED');
        identities.add(parse(arxivId, id));
      }
      if (head && name === 'meta' && ['citation_arxiv_id', 'arxiv-id'].includes(a.name ?? '')) {
        identities.add(parse(arxivId, a.content));
      }
      if (name === 'article' && /\bltx_document\b/.test(a.class ?? '')) {
        article = depth;
        documents++;
      }
      if (article && name === 'p' && /\bltx_p\b/.test(a.class ?? '')) {
        paragraph = depth;
        line = '';
        uncertain = false;
      }
    },
    ontext(text) {
      if (paragraph && !skip) line += text;
    },
    onclosetag(_name, implied) {
      if (paragraph === depth) {
        if (blocks.length >= 63) throw new MonitorError(413, 'PARAGRAPH_LIMIT');
        blocks.push(uncertain || implied ? '[unverified]' : line.trim().replace(/\s+/gu, ' '));
        paragraph = 0;
      }
      if (article === depth) {
        if (implied) throw new MonitorError(400, 'INCOMPLETE_ARXIV_HTML');
        article = 0;
      }
      if (skip === depth) skip = 0;
      if (head === depth) head = 0;
      depth--;
    },
  });
  parser.end(html);
  for (const id of identities) if (/v\d+$/.test(id)) versions.add(id);
  if (!versions.size) throw new MonitorError(400, 'ARXIV_HTML_ID_REQUIRED');
  const reference = [...versions][0]!;
  if (versions.size !== 1 || (expected && reference !== expected) ||
      [...identities].some(id => id !== reference && id !== reference.replace(/v\d+$/, ''))) {
    throw new MonitorError(400, 'ARXIV_VERSION_MISMATCH');
  }
  if (documents !== 1 || !blocks.some(Boolean)) throw new MonitorError(400, 'INCOMPLETE_ARXIV_HTML');
  return { reference, blocks };
}
