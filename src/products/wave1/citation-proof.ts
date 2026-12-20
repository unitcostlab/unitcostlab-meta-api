import { createHash } from 'node:crypto';
import { SaxesParser } from 'saxes';
import { z } from 'zod';
import { registryTime } from './citation-kyb-time.js';
import { doi, type CitationLinks } from './citation-links.js';

const instant = registryTime;
const sha = (text: string) => createHash('sha256').update(text).digest('hex');
const spaces = (text: string) => text.replace(/\s+/g, ' ').trim();
const canonicalTitle = (text: string) => spaces(text.normalize('NFC')).toLowerCase();
type Reference = { id: string; doi?: string; title?: string };
type Callout = { ids: string[]; paragraph?: string; quote?: string; background: boolean };
type Frame = { tag: string; text: string; paragraph?: string; start?: number; field?: string; background?: boolean };
const intro = /^(?:intro|introduction|background|背景|研究背景|前言|引言)$/i;
const substantive = /^(?:abstract|methods?|materials and methods|results?|discussion|conclusions?|摘要|方法|结果|讨论|结论)$/i;
const identifier = /^[A-Za-z0-9_.:-]{1,64}$/;
function invalid(message: string): never { throw new Error(message); }

// Read a single production article. Only stable IDs, digests and counts go
// back to the client. Never dereference DTDs, links or attached resources.
function parseProof(xml: string) {
  const parser = new SaxesParser();
  const stack: Frame[] = [];
  const refs = new Map<string, Reference>();
  const calls: Callout[] = [], text: string[] = [];
  const ids = new Map<string, string>();
  let ref: Reference | undefined, paragraphs = 0, elements = 0, xref = false;
  const fail = () => invalid('Invalid JATS article or unsupported markup.');
  parser.on('error', fail);
  parser.on('doctype', value => {
    if (!/^\s*article\s+PUBLIC\s+["'][^"'[\]]*JATS[^"'[\]]*["']\s+["'][^"'[\]]+["']\s*$/i.test(value)) fail();
  });
  parser.on('opentag', ({ name: tag, attributes: attrs }) => {
    if (++elements > 4000 || stack.length >= 40) invalid('JATS exceeds the 4,000 element or depth 40 limit.');
    if ((!stack.length && tag !== 'article') || tag === 'sub-article' || tag === 'response') fail();
    const node: Frame = { tag, text: '' };
    const a = attrs as Record<string, string>;
    if (tag === 'sec' && a['sec-type']) node.background = intro.test(a['sec-type']);
    if (tag === 'title' && stack.at(-1)?.tag === 'sec') node.field = 'section-title';
    if (tag === 'article-id' && stack.at(-1)?.tag === 'article-meta' && ['publisher-id', 'doi'].includes(a['pub-id-type'] ?? '')) {
      node.field = a['pub-id-type'];
    }
    if (tag === 'ref') {
      const id = a.id ?? '';
      if (ref || !identifier.test(id) || refs.has(id) || refs.size >= 100 || stack.at(-1)?.tag !== 'ref-list') {
        invalid('Provide at most 100 unambiguous JATS ref IDs in a ref-list.');
      }
      ref = { id };
      refs.set(id, ref);
    }
    if (ref && tag === 'pub-id' && a['pub-id-type']?.toLowerCase() === 'doi') node.field = 'ref-doi';
    if (ref && tag === 'ext-link') {
      const href = a['xlink:href'] ?? a.href;
      if (href && (/^https?:\/\/(?:dx\.)?doi\.org\//i.test(href) || a['ext-link-type'] === 'doi')) {
        const link = doi.safeParse(href);
        if (!link.success || ref.doi && ref.doi !== link.data) invalid('Conflicting DOI link in JATS ref.');
        ref.doi = link.data;
        node.field = 'doi-link';
      }
    }
    if (ref && tag === 'article-title') node.field = 'title';
    if (!ref && tag === 'p') {
      node.paragraph = a.id && identifier.test(a.id) ? a.id : 'p' + (paragraphs + 1);
      node.start = calls.length;
      paragraphs++;
    }
    if (!ref && tag === 'xref' && a['ref-type'] === 'bibr') {
      const group = (a.rid ?? '').trim().split(/\s+/);
      if (xref || group.length > 20 || !group.every(id => identifier.test(id)) || calls.length >= 250) {
        invalid('Provide at most 250 bibr callouts with 1–20 valid ref IDs each.');
      }
      const paragraph = stack.findLast(n => n.tag === 'p')?.paragraph;
      const background = stack.some(n => n.tag === 'body') &&
        stack.findLast(n => n.tag === 'sec' && n.background !== undefined)?.background === true &&
        !stack.some(n => n.background === false || ['abstract', 'disp-quote', 'table-wrap', 'fig'].includes(n.tag));
      calls.push({ ids: [...new Set(group)], paragraph, background });
      node.field = 'callout';
      xref = true;
      text.push(background ? ' [BACKGROUND] ' : ' [BIBR] ');
    }
    stack.push(node);
  });
  const append = (value: string) => {
    if (xref) return;
    for (const node of stack) {
      if (node.field || node.tag === 'p') node.text += value;
    }
    if (!ref && stack.some(n => ['body', 'abstract', 'article-title', 'back'].includes(n.tag)) &&
        !stack.some(n => n.tag === 'ref-list')) text.push(value);
  };
  parser.on('text', append);
  parser.on('cdata', append);
  parser.on('closetag', () => {
    const node = stack.pop()!;
    const value = spaces(node.text);
    if (node.field === 'section-title') {
      const section = stack.at(-1)!;
      if (substantive.test(value)) section.background = false;
      else if (intro.test(value) && section.background === undefined) section.background = true;
    }
    if (node.field === 'callout') xref = false;
    if (node.tag === 'ref') ref = undefined;
    if (node.field === 'doi-link' && ref) {
      const displayed = doi.safeParse(value);
      if (displayed.success && displayed.data !== ref.doi) invalid('Displayed DOI differs from the actual DOI link.');
    }
    if (node.field === 'ref-doi' && ref) {
      const parsed = doi.safeParse(value);
      if (!parsed.success || ref.doi && parsed.data !== ref.doi) invalid('Resolve missing, invalid or conflicting DOI fields in a JATS ref.');
      ref.doi = parsed.data;
    }
    if (node.field === 'title' && ref) {
      if (ref.title || value.length > 1000) invalid('Ambiguous JATS article title.');
      ref.title = value;
    }
    if (node.field === 'publisher-id' || node.field === 'doi') {
      if (!value || value.length > 160 || ids.has(node.field)) invalid('Ambiguous manuscript identity.');
      const articleId = node.field === 'doi' ? doi.safeParse(value).data : value;
      if (!articleId) invalid('Invalid manuscript DOI.');
      ids.set(node.field, articleId);
    }
    if (node.tag === 'p' && node.start !== undefined) {
      text.push(' [PARAGRAPH] ');
      // A newly introduced work can replace the sole source automatically
      // only for an explicit, complete quotation from an indexed abstract.
      if (calls.length === node.start + 1 && value.length >= 42 && value.length <= 600 &&
        ((value.startsWith('“') && value.endsWith('”')) || (value.startsWith('"') && value.endsWith('"')))) {
        calls[node.start]!.quote = spaces(value.slice(1, -1));
      }
    }
  });
  parser.write(xml).close();
  return { refs, calls, ids, digest: sha(xml), context: sha(spaces(text.join(''))) };
}

export const proofFiles = z.strictObject({
  jats_xml: z.string().min(1).max(96 * 1024),
  proof_at: instant, lock_at: instant,
  previous_jats_xml: z.string().min(1).max(96 * 1024).optional(), previous_proof_at: instant.optional(),
}).transform((raw, ctx) => {
  if (!!raw.previous_jats_xml !== !!raw.previous_proof_at) {
    ctx.addIssue({ code: 'custom', message: 'Pair previous_jats_xml with previous_proof_at.' });
    return z.NEVER;
  }
  try {
    const current = parseProof(raw.jats_xml);
    const prior = raw.previous_jats_xml ? parseProof(raw.previous_jats_xml) : undefined;
    const dois = new Set<string>();
    for (const proof of [current, prior]) {
      if (proof) for (const row of proof.refs.values()) if (row.doi) dois.add(row.doi);
    }
    if (!dois.size || dois.size > 100) invalid('Supply 1–100 distinct DOI references across both JATS proofs.');
    const quotations = new Set<string>();
    if (prior) for (const [i, call] of current.calls.entries()) {
      const id = current.refs.get(call.ids[0]!)?.doi;
      if (call.quote && call.ids.length === 1 && id && !prior.calls[i]?.ids.some(r => prior.refs.get(r)?.doi === id)) quotations.add(id);
    }
    const quotedReplacement = quotations.size === 1 ? [...quotations][0] : undefined;
    return { current, prior, dois: [...dois], quotedReplacement, proof_at: raw.proof_at, lock_at: raw.lock_at,
      previous_proof_at: raw.previous_proof_at };
  } catch (err) {
    ctx.addIssue({ code: 'custom', message: err instanceof Error && err.message.length < 110 ? err.message : 'Malformed JATS proof.' });
    return z.NEVER;
  }
}).describe('JATS article and optional prior version with matching timestamp. Use timezone-qualified proof_at, lock_at and registry observed_on. No raw text is sent to registries.');

const counts = z.object({
  references: z.number(), callouts: z.number(), replace_refs: z.number(), check_refs: z.number(),
  affected_callouts: z.number(), unsupported_callouts: z.number(), background_only: z.number(), sole_basis_lost: z.number(),
});
export const pressGate = z.object({
  action: z.enum(['CLEAR_CITATION_GATE', 'FIX_BACKGROUND_CITATIONS', 'HOLD_PUBLICATION', 'LOCK_PASSED_ESCALATE']),
  handoff_allowed: z.boolean().describe('Only this proof passes the citation gate, up to lock_at. Not a scientific review or publication instruction.'),
  proof_sha256: z.string(), previous_sha256: z.string().optional(), proof_at: instant, lock_at: instant,
  registry_at: instant.nullable(), recheck_not_before: instant, remaining_seconds: z.number().int(),
  current: counts, previous: counts.optional(), changed_refs: z.number().optional(), verified_replacements: z.number().optional(),
  reasons: z.array(z.string()), first_affected: z.object({
    callout: z.number(), paragraph: z.string().optional(), ref: z.string(), doi_index: z.number().nullable(),
    role: z.enum(['BACKGROUND', 'SUPPORT']),
  }).optional(),
});

export function pressDecision(files: z.infer<typeof proofFiles>, links: CitationLinks, index: Map<string, number>,
  hold: number[], exclude: number[], registryAt: string | undefined, now: number) {
  const { current, prior, proof_at, lock_at } = files;
  const lock = Date.parse(lock_at), created = Date.parse(proof_at);
  const earliest = Math.max(created, lock - 7 * 86_400_000);
  const reasons = new Set<string>();
  if (lock <= now) reasons.add('LOCK_PASSED');
  if (created > now || created >= lock) reasons.add('INVALID_PROOF_WINDOW');
  if (!registryAt) reasons.add('NEED_TIMESTAMPED_REGISTRIES');
  else {
    const observed = Date.parse(registryAt);
    if (observed < created) reasons.add('RECHECK_AFTER_REVISION');
    if (observed < earliest) reasons.add('EVIDENCE_DOES_NOT_COVER_LOCK');
    if (observed > now || observed >= lock) reasons.add('CHECK_OUTSIDE_WINDOW');
  }
  if (!current.ids.size) reasons.add('MISSING_ARTICLE_ID');
  if (prior) {
    if (Date.parse(files.previous_proof_at!) >= created) reasons.add('REVISION_ORDER_CONFLICT');
    if (!prior.ids.size || prior.ids.size !== current.ids.size ||
        [...prior.ids].some(([key, id]) => current.ids.get(key) !== id)) reasons.add('WRONG_MANUSCRIPT');
    if (current.context !== prior.context || current.calls.length !== prior.calls.length) reasons.add('REVIEW_CHANGED_CLAIMS');
  }

  let first: z.infer<typeof pressGate>['first_affected'];
  const blocked = new Set(hold), withdrawn = new Set(exclude);
  const evaluate = (proof: typeof current, active: boolean) => {
    const bad = new Set<string>();
    let replace = 0, affected = 0, unsupported = 0, background = 0, sole = 0;
    const referenced = new Set(proof.calls.flatMap(c => c.ids));
    const seen = new Set<string>();
    for (const row of proof.refs.values()) {
      const key = row.doi, i = key && index.get(key);
      const title = key && links.at(key).title;
      const mismatch = !title || !row.title || canonicalTitle(row.title) !== canonicalTitle(title);
      const duplicate = key && seen.has(key);
      if (key) seen.add(key);
      if (typeof i !== 'number' || blocked.has(i) || withdrawn.has(i) || mismatch || duplicate) bad.add(row.id);
      if (typeof i === 'number' && withdrawn.has(i)) replace++;
      if (!active) continue;
      if (!key) reasons.add('MISSING_REFERENCE_DOI');
      if (mismatch) reasons.add('VERIFY_REFERENCE_TITLE');
      if (duplicate) reasons.add('DUPLICATE_BIBLIOGRAPHY_DOI');
      if (!referenced.has(row.id)) reasons.add('UNLINKED_REFERENCE');
    }
    const clean = proof.calls.map((call, n) => {
      const works: string[] = [];
      let failed = false;
      for (const id of call.ids) {
        const row = proof.refs.get(id);
        if (!row || bad.has(id)) {
          failed = true;
          if (active && !row) reasons.add('DANGLING_CALLOUT');
          if (active && (!first || first.role === 'BACKGROUND' && !call.background)) first = {
            role: call.background ? 'BACKGROUND' : 'SUPPORT', callout: n + 1, paragraph: call.paragraph, ref: id, doi_index: row?.doi ? index.get(row.doi) ?? null : null };
        } else works.push(row.doi!);
      }
      if (failed) affected++;
      if (failed && call.background) background++;
      if (!works.length) {
        unsupported++;
        if (!call.background) sole++;
      }
      return works;
    });
    return { clean, counts: { references: proof.refs.size, callouts: proof.calls.length,
      replace_refs: replace, check_refs: bad.size - replace, affected_callouts: affected, unsupported_callouts: unsupported,
      background_only: background, sole_basis_lost: sole } };
  };
  const after = evaluate(current, true);
  if (!current.calls.length) reasons.add('NO_LINKED_CALLOUTS');
  if (after.counts.replace_refs) reasons.add('REMOVE_WITHDRAWN_SUPPORT');
  if (after.counts.check_refs) reasons.add('RESOLVE_REFERENCE_HOLDS');
  if (after.counts.sole_basis_lost) reasons.add('REPLACE_OR_WITHHOLD_CLAIMS');
  const before = prior && evaluate(prior, false);
  let changed = 0, verified = 0;
  if (prior && before) {
    const keys = new Set([...current.refs.keys(), ...prior.refs.keys()]);
    for (const id of keys) if (prior.refs.get(id)?.doi !== current.refs.get(id)?.doi) changed++;
    for (const [n, currentDois] of after.clean.entries()) {
      const previous = before.clean[n] ?? [];
      const call = current.calls[n]!;
      if (currentDois.some(d => previous.includes(d)) && currentDois.every(d => previous.includes(d))) continue;
      if (!currentDois.length) continue;
      const quote = call.quote;
      if (call.background && prior.calls[n]?.background && !quote) continue;
      if (quote && currentDois.length === 1 && links.at(currentDois[0]!).abstracts.has(quote)) verified++;
      else {
        reasons.add('SUBSTITUTE_SUPPORT_UNVERIFIED');
        first ??= { role: call.background ? 'BACKGROUND' : 'SUPPORT', callout: n + 1, paragraph: call.paragraph, ref: call.ids[0]!, doi_index: index.get(currentDois[0]!)! };
      }
    }
  }
  const backgroundFix = after.counts.background_only > 0 && after.counts.background_only === after.counts.affected_callouts &&
    reasons.size === 1 && reasons.has('REMOVE_WITHDRAWN_SUPPORT');
  return {
    action: lock <= now ? 'LOCK_PASSED_ESCALATE' : backgroundFix ? 'FIX_BACKGROUND_CITATIONS'
      : reasons.size ? 'HOLD_PUBLICATION' : 'CLEAR_CITATION_GATE',
    handoff_allowed: reasons.size === 0 && now < lock,
    remaining_seconds: Math.max(0, Math.floor((lock - now) / 1000)),
    proof_sha256: current.digest, previous_sha256: prior?.digest, proof_at, lock_at,
    registry_at: registryAt ?? null, recheck_not_before: new Date(earliest).toISOString(),
    current: after.counts, previous: before?.counts, ...(prior && { changed_refs: changed, verified_replacements: verified }),
    reasons: [...reasons], first_affected: first,
  };
}
