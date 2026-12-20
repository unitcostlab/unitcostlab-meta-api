// Offline only. Keep the publications and all free text on the caller's machine.
import { createHash } from 'node:crypto';
import { SaxesParser } from 'saxes';
import { z } from 'zod';
import { boundedArray } from '../core/bounded-array.js';
import { canonicalizeComparisonUrl } from '../core/text-extract.js';
import { isValidIsoDate } from '../core/temporal-rules.js';
import { MonitorError, parse } from './contracts.js';
import { cutoffSource, familyId, feature, publicationId } from './patents-claims.js';
import { indexLeads, indexSources } from './patents-index.js';
import { paperText, paperVersions } from './patents-paper.js';

const instant = z.string().max(40).datetime({ offset: true }).refine(t => Number.isFinite(Date.parse(t)));
const text = z.string().min(1).max(512 * 1024);
const original = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('epo_xml'), xml: text, expected_id: publicationId.optional(),
    family_id: familyId.optional(), language: z.enum(['en', 'de', 'fr']).default('en') }),
  z.strictObject({ kind: z.literal('arxiv_notice'), announcement: z.string().min(1).max(65536).optional(),
    version_text: text, submitted_on: z.string().date().optional() }),
  z.strictObject({ kind: z.literal('arxiv_html'), html: text, expected_id: z.string().max(64).optional(),
    announcement: z.string().min(1).max(65536).optional() }),
  z.strictObject({ kind: z.literal('news_original'), url: z.string().max(384),
    datePublished: z.union([z.string().date(), instant]), dateModified: z.union([z.string().date(), instant]).optional(), articleBody: text }),
  z.strictObject({ kind: z.literal('patent_index'), publicationNumber: publicationId, publishedUtc: z.number().nullish() }),
]);
const downloaded = z.preprocess(value => {
  if (typeof value === 'string') return { kind: 'epo_xml', xml: value };
  if (value && typeof value === 'object' && !('kind' in value)) {
    if ('version_text' in value) return { kind: 'arxiv_notice', ...value };
    if ('html' in value) return { kind: 'arxiv_html', ...value };
    if ('articleBody' in value) return { kind: 'news_original', ...value };
    if ('xml' in value) return { kind: 'epo_xml', ...value };
  }
  return value;
}, original);
export const originalsBatch = z.strictObject({
  source: z.literal('public-originals'), observed_at: instant, topic: z.string().min(1).max(100),
  cutoff_on: z.string().date().optional(), cutoff_source: cutoffSource.optional(),
  required_features: boundedArray(feature, 8, 1),
  feature_terms: boundedArray(z.strictObject({ feature, phrases: boundedArray(z.string().trim().min(1).max(80), 5, 1) }), 8).optional(),
  indexes: indexSources.optional(),
  announcements: boundedArray(z.string().min(1).max(65536), 16, 1).optional(),
  records: boundedArray(downloaded, 32).default([]),
});

function check(valid: unknown, code: string): asserts valid {
  if (!valid) throw new MonitorError(400, code);
}
const normalized = (s: string) => s.normalize('NFKC').toLowerCase().replace(/\s+/gu, ' ').trim();
const digest = (value: unknown) => createHash('sha256').update(JSON.stringify(value)).digest('hex').slice(0, 24);
type Part = { number: number; text: string; parent?: number; blocked?: boolean };
const paragraphs = (s: string): Part[] => {
  const parts = s.split(/\r?\n[ \t]*\r?\n/u).map(normalized).filter(Boolean);
  check(parts.length <= 64, 'PARAGRAPH_LIMIT');
  return parts.map((text, i) => ({ number: i + 1, text }));
};

function readEpo(file: Extract<z.output<typeof original>, { kind: 'epo_xml' }>) {
  const parser = new SaxesParser();
  const stack: string[] = [];
  const numbers = new Set<number>();
  const aliases = new Map<string, number>();
  const parts: Part[] = [];
  const dates: Record<string, string> = {};
  const identifiers: Record<string, string> = {};
  let tags = 0, active = false, insideText = 0, languages = 0;
  let publication: Record<string, string> | undefined;
  let current: Part | undefined;
  let refs: string[] = [];
  parser.on('doctype', d => {
    check(/^\s*ep-patent-document\s+SYSTEM\s+["']ep-patent-document[\w.-]*\.dtd["']\s*$/iu.test(d), 'UNSUPPORTED_EP_DTD');
  });
  parser.on('opentag', ({ name, attributes: a }) => {
    check(++tags <= 12000 && stack.length < 48, 'XML_LIMIT');
    if (!stack.length) {
      check(name === 'ep-patent-document' && a.country === 'EP' && /^\d{7,8}$/.test(a['doc-number'] ?? '') &&
        /^[AB]\d$/.test(a.kind ?? '') && /^\d{8}$/.test(a['date-publ'] ?? ''), 'MISSING_EP_PUBLICATION');
      publication = { country: 'EP', 'doc-number': a['doc-number']!, kind: a.kind!, 'date-publ': a['date-publ']! };
    } else if (name === 'claims') {
      check(stack.length === 1, 'MISPLACED_CLAIMS');
      active = (a.lang ?? '').toLowerCase() === file.language;
      if (active) check(++languages === 1, 'DUPLICATE_CLAIMS_LANGUAGE');
    } else if (active && name === 'claim') {
      check(stack.at(-1) === 'claims' && !current && /^\d{1,5}$/.test(a.num ?? ''), 'INVALID_CLAIM_NUMBER');
      const number = Number(a.num);
      check(number > 0 && number <= 9999 && !numbers.has(number) && numbers.size < 64, 'INVALID_CLAIM_SET');
      numbers.add(number);
      if (a.id) {
        check(!aliases.has(a.id), 'DUPLICATE_CLAIM_ID');
        aliases.set(a.id, number);
      }
      current = { number, text: '' };
      refs = [];
    } else if (current && name === 'claim-text') {
      insideText++;
      current.text += ' ';
    } else if (current && name === 'claim-ref') {
      if (a.idref) refs.push(a.idref);
      else current.blocked = true;
    }
    stack.push(name);
  });
  function append(s: string) {
    if (current && insideText) current.text += s;
    const tag = stack.at(-2);
    if (tag && ['B140', 'B220', 'B320'].includes(tag) && stack.at(-1) === 'date') {
      check(stack[1] === 'SDOBI', 'MISPLACED_EP_DATE');
      dates[tag] = (dates[tag] ?? '') + s.trim();
    }
    if (tag && ['B110', 'B130', 'B190'].includes(tag) && ['dnum', 'kind', 'country'].includes(stack.at(-1)!)) {
      identifiers[tag] = (identifiers[tag] ?? '') + s.replace(/\s+/gu, '');
    }
  }
  parser.on('text', append);
  parser.on('cdata', append);
  parser.on('closetag', ({ name }) => {
    if (current && name === 'claim-text') insideText--;
    if (current && name === 'claim') {
      const line = current.text = normalized(current.text);
      const labels = [...line.matchAll(/\b(?:claim|anspruch|revendication)\s+(\d+)\b/gu)];
      const parent = refs.length === 1 ? aliases.get(refs[0]!) : undefined;
      // Mark every ambiguous or dangling dependency as unverified. A bare
      // textual "claim 1" never joins two independent claims by itself.
      if (refs.length || labels.length || /\b(?:claims|preceding claim|ansprüche|revendications)\b/u.test(line)) {
        if (parent && parent < current.number && labels.length === 1 && Number(labels[0]![1]) === parent &&
            !/\b(?:any|either|or|claims|oder|ou)\b|\d\s*[-–,]\s*\d/u.test(line)) current.parent = parent;
        else current.blocked = true;
      }
      if (!line) current.blocked = true;
      parts.push(current);
      current = undefined;
    }
    if (name === 'claims') active = false;
    stack.pop();
  });
  try { parser.write(file.xml).close(); }
  catch (error) {
    if (error instanceof MonitorError) throw error;
    throw new MonitorError(400, 'INVALID_EP_XML');
  }
  check(publication && parts.length && languages === 1, 'MISSING_CLAIMS_OR_LANGUAGE');
  const reference = 'EP' + publication['doc-number'] + publication.kind;
  check((!file.expected_id || reference === file.expected_id) &&
    (!identifiers.B110 || identifiers.B110 === publication['doc-number']) &&
    (!identifiers.B130 || identifiers.B130 === publication.kind) && (!identifiers.B190 || identifiers.B190 === 'EP'),
  'EP_PUBLICATION_MISMATCH');
  const date = publication['date-publ']!;
  check(!dates.B140 || dates.B140 === date, 'EP_PUBLICATION_DATE_CONFLICT');
  const published_on = date.slice(0, 4) + '-' + date.slice(4, 6) + '-' + date.slice(6);
  check(isValidIsoDate(published_on), 'INVALID_EP_PUBLICATION_DATE');
  return { reference, published_on, parts, record: { kind: 'epo', publication, family_id: file.family_id, B220: dates.B220,
    B320: dates.B320?.length === 8 ? dates.B320 : undefined } };
}

function readArxiv(file: Extract<z.output<typeof original>, { kind: 'arxiv_notice' | 'arxiv_html' }>, notices: Map<string, string>) {
  const html = file.kind === 'arxiv_html' ? paperText(file.html, file.expected_id) : undefined;
  const versions = file.kind === 'arxiv_notice' ? paperVersions(file.version_text) : [html!.reference];
  check(versions.length === 1, 'REQUIRE_ONE_ARXIV_VERSION');
  const reference = versions[0]!;
  let published_at: string | undefined;
  const announcement = file.announcement ?? notices.get(reference);
  if (announcement) {
    check(!notices.has(reference) || notices.get(reference) === announcement, 'CONFLICTING_ANNOUNCEMENT');
    const versions = paperVersions(announcement);
    check(versions.length === 1 && versions[0] === reference, 'ARXIV_VERSION_MISMATCH');
    const header = announcement.split(/\r?\n\r?\n/u, 1)[0]!;
    const stamps = [...header.matchAll(/^Date:[ \t]*([^\r\n]+)$/gim)];
    const stamp = stamps[0]?.[1]?.trim();
    const parts = stamp?.match(/^(?:[A-Za-z]{3}, )?(\d{1,2}) ([A-Za-z]{3}) (\d{4}) (?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d (?:[+-](?:0\d|1[0-4])[0-5]\d|GMT)$/u);
    const month = 'jan feb mar apr may jun jul aug sep oct nov dec'.split(' ').indexOf(parts?.[2]?.toLowerCase() ?? '') + 1;
    check(stamps.length === 1 && stamp && parts && isValidIsoDate(parts[3] + '-' + String(month).padStart(2, '0') +
      '-' + parts[1]!.padStart(2, '0')) && Number.isFinite(Date.parse(stamp)), 'ARXIV_NOTICE_DATE_REQUIRED');
    published_at = new Date(stamp).toISOString();
  }
  const published_on = published_at?.slice(0, 10) ?? null;
  const parts = file.kind === 'arxiv_notice' ? paragraphs(file.version_text)
    : html!.blocks.map((text, i) => ({ number: i + 1, text: normalized(text) }));
  return { reference, published_on, parts,
    record: { kind: 'arxiv', arxiv_id: reference, published_on, published_at,
      ...(file.kind === 'arxiv_html' && { body_format: 'html' }),
      submitted_on: file.kind === 'arxiv_notice' ? file.submitted_on : undefined } };
}

// A date label carries no clock. Only real instants have UTC equivalents.
function publicDate(value: string) {
  const at = value.length > 10 ? new Date(value).toISOString() : undefined;
  return { day: at?.slice(0, 10) ?? value, at };
}

function readNews(file: Extract<z.output<typeof original>, { kind: 'news_original' }>) {
  const reference = canonicalizeComparisonUrl(file.url)?.canonicalUrl;
  check(reference, 'INVALID_ARTICLE');
  const { day: published_on, at: published_at } = publicDate(file.datePublished);
  const update = file.dateModified ? publicDate(file.dateModified) : undefined;
  const revised = update && (published_on !== update.day || published_at !== update.at);
  return { reference, published_on, parts: revised ? [] : paragraphs(file.articleBody),
    record: { kind: 'news', url: file.url, published_on, published_at, updated_on: update?.day, updated_at: update?.at } };
}

function locate(text: string, term: string) {
  for (let i = text.indexOf(term); i !== -1; i = text.indexOf(term, i + term.length)) {
    if (/[a-z0-9]/u.test(term[0]!) && /[a-z0-9]/u.test(text[i - 1] ?? '')) continue;
    if (/[a-z0-9]/u.test(term.at(-1)!) && /[a-z0-9]/u.test(text[i + term.length] ?? '')) continue;
    return i;
  }
  return -1;
}

// Read the relationships *between* the literal hits. A reference can
// introduce a dependent claim, and each following noun must be a component
// in the same affirmative list. Unknown predicates or trailing clauses go
// to manual review, even when every search term appears verbatim.
function affirmativeList(text: string, spans: [number, number][]) {
  if (!spans.length) return true;
  const ordered = spans.toSorted(([a], [b]) => a - b);
  const article = /(?:^| )(?:a|an|the|ein|eine|einen|un|une|le|la)$/u;
  const connector = /^(?:(?:that |which )?(?:further )?(?:comprising|comprises|including|includes|containing|contains|having|has|using|uses|incorporates|incorporating|with|equipped with)|mit|umfassend|avec|comprenant|包括|包含|具有|配备)$/u;
  const component = /^(?:housing|module|loop|controller|unit|element|circuit|system|device|component|mechanism|assembly|signal|sensor|array|layer|interface|means|模块|单元|装置|回路)$/u;
  const subject = /^(?:(?:a |an |the )?(?:device|apparatus|system|method|assembly|mechanism|controller|circuit|module|composition|process)(?: (?:of|according to) claim \d{1,5})?,? |(?:die |eine )?vorrichtung(?: nach anspruch \d{1,5})? |(?:le |un )?dispositif(?: selon la revendication \d{1,5})? |(?:一种|该)?(?:装置|系统|设备|方法))/u;
  const before = text.slice(0, ordered[0]![0]).trim().replace(/^\d{1,5}\. /u, '').replace(article, '').trim();
  if (before && before !== '一种' && !connector.test(before.replace(subject, ''))) return false;
  for (let i = 0; i < ordered.length; i++) {
    // Ignore only numeric drawing labels. Keep offsets in the unmodified text.
    let rest = text.slice(ordered[i]![1], ordered[i + 1]?.[0]).replace(/\(\d{1,5}[a-z]?\)/gu, '').trim();
    if (i === ordered.length - 1) {
      rest = rest.replace(/[.。;；]$/u, '').trim();
      return !rest || component.test(rest);
    }
    rest = rest.replace(article, '').trim();
    const noun = rest.split(/[ ,;，、]/u, 1)[0]!;
    if (component.test(noun)) rest = rest.slice(noun.length).trim();
    if (/^(?:[,;，、]|and|und|et|和|与|以及)$/u.test(rest)) continue;
    rest = rest.replace(/^[,;，、]\s*/u, '').replace(/^and /u, '');
    if (!connector.test(rest) && rest !== 'and') return false;
  }
  return false;
}

export function projectOriginals(value: unknown) {
  const { observed_at, topic, cutoff_source, cutoff_on, required_features: required, records, feature_terms, indexes, announcements } = parse(originalsBatch, value);
  const leads = indexes ? indexLeads(indexes, observed_at, topic) : undefined;
  check(records.length || leads, 'MISSING_ORIGINALS_OR_INDEX');
  const notices = new Map<string, string>();
  for (const message of announcements ?? []) {
    const ids = paperVersions(message);
    check(ids.length === 1, 'REQUIRE_ONE_ARXIV_VERSION');
    const id = ids[0]!;
    check(!notices.has(id) || notices.get(id) === message, 'CONFLICTING_ANNOUNCEMENT');
    notices.set(id, message);
  }
  let cutoff = cutoff_on;
  let foundTarget = false;
  const terms = new Map(feature_terms?.map(row => [row.feature, row.phrases.map(normalized)]));
  check(terms.size === (feature_terms?.length ?? 0) && new Set(required).size === required.length &&
    [...terms.keys()].every(k => required.includes(k)), 'INVALID_FEATURE_QUERY');
  const query = required.map(key => ({ key, alternatives: terms.get(key) ?? [normalized(key)] }));
  const profile = digest(query);
  function unit({ number, text, parent, blocked }: Part) {
    const hits: [string, number][] = [];
    const spans: [number, number][] = [];
    const ambiguous = /\b(?:no|without|not|neither|excluding|or|optionally|optional|unlike|absent|lacks?|prior art|kein\w*|ohne|nicht|oder|sans|aucun|ou)\b|不含|没有|无需|可选|或者/u.test(text);
    if (!blocked && !ambiguous) {
      for (const { key, alternatives } of query) {
        for (const term of alternatives) {
          const offset = locate(text, term);
          if (offset < 0 || spans.some(([a, b]) => offset < b && a < offset + term.length)) continue;
          spans.push([offset, offset + term.length]);
          hits.push([key, offset]);
          break;
        }
      }
    }
    const uncertain = !!blocked || ambiguous || !affirmativeList(text, spans);
    return { number, parent, blocked: uncertain, hits: uncertain ? [] : hits };
  }
  const projected = records.map(file => {
    if (file.kind === 'patent_index') return file;
    const doc = file.kind === 'epo_xml' ? readEpo(file) : file.kind === 'news_original' ? readNews(file) : readArxiv(file, notices);
    if (cutoff_source && doc.reference === cutoff_source.publication_id && 'publication' in doc.record) {
      const digits = cutoff_source.basis === 'filing' ? doc.record.B220 : doc.record.publication['date-publ'];
      check(digits && /^\d{8}$/.test(digits), 'MISSING_EP_CUTOFF_DATE');
      const day = digits.slice(0, 4) + '-' + digits.slice(4, 6) + '-' + digits.slice(6);
      check(isValidIsoDate(day) && (!cutoff || cutoff === day), 'EP_CUTOFF_CONFLICT');
      cutoff = day;
      foundTarget = true;
    }
    return { ...doc.record, extraction: { reference: doc.reference, published_on: doc.published_on, required, profile,
      body_id: digest(doc.parts), units: doc.parts.map(unit) } };
  });
  check(cutoff && (!cutoff_source || foundTarget), 'MISSING_CUTOFF_SOURCE');
  return { topic, cutoff_on: cutoff, ...(cutoff_source && { cutoff_source }), required_features: required,
    samples: [{ observed_at: new Date(observed_at).toISOString(), records: projected, ...(leads && { leads }) }] };
}
