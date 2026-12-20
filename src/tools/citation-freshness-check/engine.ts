import { canonicalizeComparisonUrl, extractPageEvidence, round2 } from '../../core/text-extract.js';
import { citationFragment } from './citation-scope.js';
import type { CitationCheckItemInput, CitationCheckResultRow, CitationFreshnessOutput, DoiCheck } from './schema.js';

export const CITATION_FRESHNESS_RULES_VERSION = '2026-12-citation-freshness-v2.1';

function normalizeText(text: string, keepLines = false): string {
  return text.normalize('NFKC').toLowerCase()
    .replace(/[“”„‟]/g, '"').replace(/[‘’\x60]/g, "'").replace(/−/g, '-')
    .replace(/\r\n?|[\u2028\u2029]/g, '\n').replace(keepLines ? /[^\S\n]+/g : /\s+/g, ' ').trim();
}

// Keep units, currency and signs. Only remove unambiguous grouping and decimal padding.
function normalizeFigures(text: string, keepLines = false): string {
  return normalizeText(text, keepLines)
    .replace(/(?<![\d.,])\d{1,3}(?:,\d{3})+(?!\d|,\d)/g, n => n.replaceAll(',', ''))
    .replace(/(?<![a-z\d.])\d{1,30}\.\d{1,20}(?!\d|\.\d)/g, (n, index, source: string) =>
      /\b(?:version|release|revision|build|api) $/.test(source.slice(Math.max(0, index - 16), index))
        ? n : n.replace(/0+$/, '').replace(/\.$/, ''))
    .replace(/([$€£¥]) (?=\d)/g, '$1').replace(/(?<=\d) (?=[%‰])/g, '')
    .replace(/(?<=\d)(?=(?:kg|mg|g|ml|l|lb|oz|cm|km|mm|gb|mb|tb|rpm)\b)/g, ' ')
    .replace(/(?<!\d)([+-]) (?=[\d$€£¥])/g, '$1');
}

const word = /[\p{Script=Latin}\p{Script=Cyrillic}\p{Script=Greek}\d_]/u;
function* matches(text: string, token: string): Generator<number> {
  if (!token) return;
  for (let start = text.indexOf(token); start !== -1; start = text.indexOf(token, start + 1)) {
    const end = start + token.length;
    const before = text[start - 1] ?? '';
    const after = text[end] ?? '';
    if (word.test(token[0]!) && word.test(before)) continue;
    if (word.test(token.at(-1)!) && word.test(after)) continue;
    if (token.startsWith('$') && /\b(?:us|c|ca|a|au|nz|hk|sg|s|nt|mx|r|tw|usd|cad|aud|nzd|hkd|sgd|mxn) ?$/.test(text.slice(Math.max(0, start - 6), start))) continue;
    if (/^[\d$€£¥]/.test(token) && (/[+-]/.test(before) || (/[.,]/.test(before) && /\d/.test(text[start - 2] ?? '')))) continue;
    if (/\d$/.test(token) && (/[‰%]/.test(after) || (/[.,]/.test(after) && /\d/.test(text[end + 1] ?? '')))) continue;
    yield start;
  }
}

function contains(text: string, token: string): boolean {
  return !matches(text, token).next().done;
}

// Accept a new amount across an intervening old amount only for explicit changes.
const changedTo = /^(?:(?:has )?(?:increased|decreased|rose|fallen|fell|risen|changed|moved|went|dropped|raised|reduced) from |was |从|由|原为|原价)?[$€£¥]?[+-]?[\d,.]{1,24}(?:[%‰元]| [a-z]{1,4})? *(?:→|->|=>|,? *(?:is )?now|涨至|降至|调至|变为|升至|增至|改为|to)$/;
const denied = /\b(?:not|never|no longer|neither|instead of|isn't|aren't|doesn't|didn't|wasn't)\b|≠|并非|不是|不再|没有|未达到/;
const historical = /\b(?:was|were|used to|previously|formerly|previous|old|originally|prior)\b|原价|此前|曾为|过去|原为/;
const qualifier = /\b(?:from|starts? at|starting at|up to|under|over|at (?:least|most)|more than|less than|around|approximately|about|between|nearly)\b|[<>≤≥≈~]|最高|最低|大约|不足|超过|不到|至多|至少/;
const nextAmount = /^ *(?:[:=]|is|costs?|was|为)? *[+-]?[$€£¥]?\d/;
const rebuttalBefore = /(?:\b(?:false|incorrect|untrue|wrong|invalid|misleading|outdated|myth|debunked|retracted)(?: claim| statement| information)?(?: that| to (?:say|claim) that)?|错误说法|不实说法|谣言)[: "'(–—-]*$/;
const historicalHeading = /(?:\b(?:historical|archived?|expired|superseded|obsolete|legacy|outdated|former|old|previous)(?: (?:prices?|pricing|rates?|fees?|plans?|offers?|version|terms|information|figures?))?|历史价格|旧版|已失效|已作废|过期报价)[.。: "'(–—-]*$/;
const rebuttalAfter = /^(?:(?:this|that|it|the above)(?: (?:claim|statement|price|figure|offer|information|quote))? )?(?:(?:is|was|has been) )?(?:(?:wrong|false|incorrect|outdated|invalid|untrue|misleading|retracted|withdrawn|superseded|obsolete|expired|no longer|not (?:true|correct|valid|current|accurate))\b|correction:|(?:此说法|此价格|这句话|该报价|以上说法)?(?:已过期|已失效|已作废|有误|不正确|错误|不实))/;
const corrected = (suffix: string) => rebuttalAfter.test(suffix.replace(/^["'\s()\[\]」』,–—:.!?;。！？；]+/, ''));

function figureIssue(text: string, context: string, value: string): string | undefined {
  const label = normalizeFigures(context);
  const amount = normalizeFigures(value);
  const positions = matches(text, amount);
  let right = positions.next();
  let left: number | undefined;
  let issue = 'FIGURE_CONTEXT_MISMATCH';
  const linked = (at: number, pos: number) => {
    const reverse = pos < at;
    const a = reverse ? pos + amount.length : at + label.length;
    const b = reverse ? at : pos;
    if (a > b || b - a > 160) return false;
    const gap = text.slice(a, b);
    if (gap.includes('\n')) return false;
    const between = gap.trim().replace(/^: */, '');
    const change = !reverse && changedTo.test(between) && (!between.endsWith('to') || between.includes(' from '));
    if (!change && /[.!?;:,。！？；，\d]|\b(?:but|while|versus|whereas|vs|and|or)\b/.test(between)) return false;
    // In "Basic $29 Enterprise $49" the preceding value belongs to Basic.
    if (reverse && nextAmount.test(text.slice(at + label.length, at + label.length + 32))) return false;

    const before = text.slice(Math.max(0, pos - 32), pos);
    const after = text.slice(pos + amount.length, pos + amount.length + 52);
    if ((/^[+-]?\d/.test(amount) && /(?:[$€£¥]|\b(?:usd|cad|aud|gbp|eur|jpy|cny|inr|hkd|nzd)) ?$/.test(before)) ||
        (/^[+-]?[\d,.]+$/.test(amount) && /^(?: ?(?:kg|mg|g|ml|l|lb|oz|cm|km|mm|gb|mb|tb|rpm|usd|cad|aud|eur|gbp)\b|元|美元|公斤|克)/.test(after))) {
      issue = 'FIGURE_UNIT_MISMATCH';
      return false;
    }
    const relation = reverse ? before.split(/[.!?;:,。！？；，\n]/).at(-1)! + ' ' + between : between;
    const prefix = text.slice(Math.max(0, Math.min(at, pos) - 80), Math.min(at, pos));
    if (denied.test(relation) || rebuttalBefore.test(prefix) || corrected(after)) {
      issue = 'FIGURE_NEGATED';
      return false;
    }
    if (historicalHeading.test(prefix) || (!change && historical.test(relation)) ||
        /^ *(?:(?:→|->|=>|涨至|降至|调至|变为|升至|增至|改为|,? *(?:is )?now) *[+-]?[$€£¥]?\d|\((?:old|previous)\b)/.test(after)) {
      issue = 'FIGURE_SUPERSEDED';
      return false;
    }
    if ((!change && qualifier.test(relation)) || /^ *(?:(?:[-–—~]|to|至) *[$€£¥]?\d|or more\b|and up\b|起)/.test(after)) {
      issue = 'FIGURE_QUALIFIED';
      return false;
    }
    return true;
  };
  for (const at of matches(text, label)) {
    while (!right.done && right.value < at) {
      left = right.value;
      right = positions.next();
    }
    if (left !== undefined && linked(at, left)) return;
    if (!right.done && linked(at, right.value)) return;
    if (right.done) break;
  }
  return issue;
}

function titleJaccard(a: string, b: string): number {
  const tokens = (title: string) => new Set(normalizeText(title).replace(/(\p{Script=Han})/gu, ' $1 ').match(/[\p{L}\p{N}]+/gu) ?? []);
  const lhs = tokens(a);
  const rhs = tokens(b);
  if (!lhs.size || !rhs.size) return 0;
  let common = 0;
  for (const token of lhs) if (rhs.has(token)) common++;
  return round2(common / (lhs.size + rhs.size - common));
}

// Only infer simple literal label/value claims. Never infer a number from
// dates, ranges, or a second metric in the same sentence.
const amountPattern = /^[+-]?(?:[£$€¥]\d{1,14}(?:\.\d{1,8})?|\d{1,14}(?:\.\d{1,8})?(?:[%‰元]| (?:kg|mg|gb|mb|rpm|usd|eur)\b))(?!\d|[.,]\d)/;
const priceVerb = /^(?:[:=]\s*)?(?:(?:is|costs?|now|为|现价|售价)\s*){0,2}/;
function quoteFigure(quote: string) {
  const normalized = normalizeFigures(quote);
  const start = normalized.search(/[£$€¥\d]/);
  if (start < 2 || start > 110) return;
  const value = normalized.slice(start).match(amountPattern)?.[0];
  if (!value || /\d/.test(normalized.slice(start + value.length))) return;
  const prefix = normalized.slice(0, start).trim();
  if (denied.test(prefix) || qualifier.test(prefix) || historical.test(prefix)) return;
  const context = prefix.replace(/(?:[ :=]+(?:is|costs?|now)|[:=为]|售价|现价)\s*$/, '').trim();
  if (context.length >= 2 && context.length <= 100) return { value, context };
}

function competingFigure(scoped: string, context: string, expected: string) {
  const label = normalizeFigures(context);
  const value = normalizeFigures(expected);
  if (value.match(amountPattern)?.[0] !== value) return;
  let other: string | undefined, position = 0;
  for (const i of matches(scoped, label)) {
    const prefix = scoped.slice(Math.max(0, i - 60), i).split(/[.!?;。；\n]/).at(-1)!;
    if (historical.test(prefix) || denied.test(prefix)) continue;
    const tail = scoped.slice(i + label.length, i + label.length + 100);
    const rest = tail.replace(/^\s*/, '').replace(priceVerb, '');
    const candidate = rest.match(amountPattern)?.[0];
    if (!candidate || candidate === value || candidate === other || figureIssue(label + ' ' + rest, label, candidate)) continue;
    if (other && candidate !== other) return { ambiguous: true } as const;
    other = candidate;
    position = i;
  }
  if (other) return { observed: other, source_line: scoped.slice(0, position).split('\n').length };
}

function hostnameOf(url: string | null): string | null {
  if (!url) return null;
  try {
    return new URL(url).hostname.toLowerCase().replace(/^www\./, '');
  } catch {
    return null;
  }
}

export interface EvaluatedCitationEvidence {
  item: CitationCheckItemInput;
  id: string;
  sourceMode: 'offline_snapshot' | 'live_fetch';
  httpStatus: number | null;
  finalUrl: string | null;
  bodyText: string | null;
  isHtml: boolean;
  fetchFailed?: boolean;
  truncated?: boolean;
  unsupported?: boolean;
  timeProblem?: string;
  observedAt?: number;
  dated?: boolean;
  legacyInventory?: boolean;
  doiCheck?: DoiCheck;
}

type Action = CitationCheckResultRow['action'];
const priority: Record<Action, number> = {
  REPLACE_SOURCE: 0, RECHECK_CLAIM: 1, VERIFY_DESTINATION: 2, GET_ACCESS: 3,
  RETRY_FETCH: 4, PROVIDE_EVIDENCE: 5, KEEP: 6,
};

function retractionNotice(title: string, text: string): boolean {
  return /^(?:\s*(?:retracted|deprecated|withdrawn|archived)\s*[:—–-]|\s*\[(?:retracted|deprecated|withdrawn)\])/i.test(title)
    || /^(?:retracted|deprecated|withdrawn|archived)\s*[:—–-]/i.test(text)
    || /^(?:notice|warning): [^.!?]{0,72}\b(?:tier|endpoint|version|plan) (?:is |was )?(?:deprecated|withdrawn)\b/i.test(text)
    || /\b(?:this|the)\s+(?:article|page|study|document|paper|tier|api|endpoint|version)\s+(?:(?:was|is|has been|has now been)\s+)?(?:retracted|deprecated|superseded|archived|withdrawn|no longer (?:maintained|supported))\b/i.test(text)
    || /(?:本(?:文|论文|研究|页面|接口)(?:已被|现已|已)(?:撤稿|撤回|弃用|废弃)|^\s*\[已撤稿\])/.test(text);
}

export function evaluateCitationRow(ev: EvaluatedCitationEvidence): CitationCheckResultRow {
  const { item, id, sourceMode, httpStatus, finalUrl, bodyText, isHtml, doiCheck } = ev;
  const flags: string[] = [];
  const row: CitationCheckResultRow = {
    id, url: item.url, final_url: finalUrl, canonical_url: null, source_mode: sourceMode,
    ...(sourceMode === 'live_fetch' && ev.observedAt !== undefined && { observed_at_utc: new Date(ev.observedAt).toISOString() }),
    http_status: httpStatus, status: 'UNVERIFIED', action: 'PROVIDE_EVIDENCE',
    ...(item.sentence_ref && { sentence_ref: item.sentence_ref }),
    title_observed: null, title_similarity: null, quote_match: 'NOT_CHECKED',
    missing_numbers: [], failed_figure_indexes: [], flags, ...(doiCheck && { doi_check: doiCheck }),
  };
  const finish = (status: CitationCheckResultRow['status'], action: Action, flag?: string) => {
    if (flag) flags.push(flag);
    if (doiCheck) {
      flags.push('DOI_' + doiCheck.result);
      const mark = doiCheck.result;
      if (mark === 'RETRACTED' || mark === 'VERIFY_RETRACTION' || mark === 'REVIEW_UPDATE') {
        if (status === 'VERIFIED_FRESH') status = 'DRIFT_DETECTED';
        if (mark === 'RETRACTED' || action === 'REPLACE_SOURCE') action = 'REPLACE_SOURCE';
        else action = 'RECHECK_CLAIM';
      } else if (mark === 'INCOMPLETE' && status === 'VERIFIED_FRESH') {
        status = 'UNVERIFIED';
        action = [doiCheck.crossref, doiCheck.europe_pmc].includes('UNAVAILABLE') ? 'RETRY_FETCH' : 'PROVIDE_EVIDENCE';
      }
    }
    row.status = status;
    row.action = action;
    return row;
  };

  if (ev.timeProblem) return finish('UNVERIFIED', 'PROVIDE_EVIDENCE', ev.timeProblem);
  if (ev.fetchFailed) return finish('UNVERIFIED', 'RETRY_FETCH', 'FETCH_ERROR');
  if (httpStatus === 404 || httpStatus === 410) return finish('LINK_BROKEN', 'REPLACE_SOURCE', 'HTTP_' + httpStatus + '_NOT_FOUND');
  if (httpStatus === 401 || httpStatus === 402 || httpStatus === 403 || httpStatus === 451) {
    return finish('ACCESS_BLOCKED', 'GET_ACCESS', 'HTTP_' + httpStatus + '_ACCESS_RESTRICTED');
  }
  if (httpStatus === null) return finish('UNVERIFIED', 'PROVIDE_EVIDENCE', 'NO_SNAPSHOT');
  if (httpStatus >= 300 && httpStatus < 400) return finish('UNVERIFIED', 'VERIFY_DESTINATION', 'UNRESOLVED_REDIRECT');
  if (httpStatus >= 400 || httpStatus < 200) return finish('UNVERIFIED', 'RETRY_FETCH', 'HTTP_' + httpStatus + '_UPSTREAM_ERROR');
  if (ev.unsupported) return finish('UNVERIFIED', 'PROVIDE_EVIDENCE', 'UNSUPPORTED_CONTENT_TYPE');

  const body = bodyText ?? '';
  const page = isHtml ? extractPageEvidence(body, { baseUrl: finalUrl ?? item.url, stripChrome: true, preserveTableRows: !!item.expected_figures?.length, maxChars: 60_001, maxScripts: 0 }) : null;
  row.title_observed = page?.title ?? null;
  row.canonical_url = page?.canonicalUrl ?? null;
  const title = row.title_observed ?? '';
  const visible = page?.text ?? body;
  const text = normalizeText(visible.slice(0, 60_000));
  const truncated = ev.truncated || httpStatus === 206 || visible.length > 60_000;
  const host = hostnameOf(item.url);
  const moved = host && finalUrl && host !== hostnameOf(finalUrl);
  const newCanonical = host && row.canonical_url && host !== hostnameOf(row.canonical_url);
  if (moved) flags.push('DOMAIN_REDIRECTED');
  if (newCanonical) flags.push('CANONICAL_CROSS_DOMAIN');
  const target = canonicalizeComparisonUrl(item.url)?.canonicalUrl;
  const changedPath = [finalUrl, row.canonical_url].some(url => url && canonicalizeComparisonUrl(url)?.canonicalUrl !== target);
  if (!target || (!moved && !newCanonical && changedPath)) flags.push('DESTINATION_MISMATCH');

  const soft404 = /^(?:error\s*)?(?:404(?:\s*[-|:—]?\s*(?:page )?not found)?|page not found|this page (?:does not|doesn't) exist|页面不存在|找不到该页面)(?:[.!?。|—-]|$|\s[-|—])/i;
  if (soft404.test(title) || (text.length < 1500 && soft404.test(text))) {
    return finish('LINK_BROKEN', 'REPLACE_SOURCE', 'SOFT_404');
  }
  if (/(?:^|[.!?…\n]\s{0,40})(?:please )?(?:subscribe to (?:read|continue)|(?:sign|log) in to (?:read|continue)|subscribers? only (?:article|content))\b|\bonly available to subscribers\b|(?:订阅|登录)后(?:继续)?阅读/i.test(visible)) {
    return finish('ACCESS_BLOCKED', 'GET_ACCESS', 'POSSIBLE_PAYWALL_TRUNCATION');
  }
  if (/^(?:just a moment|access denied|security check|verify you are human)/i.test(title)
    || /^(?:verify (?:you are|you're) (?:a )?human|checking your browser|please enable cookies and javascript)/i.test(text)) {
    return finish('ACCESS_BLOCKED', 'GET_ACCESS', 'ACCESS_CHALLENGE');
  }
  if (retractionNotice(title, text)) flags.push('RETRACTED_OR_DEPRECATED_NOTICE');
  if (!text || /^(?:loading[.…]*|please enable javascript(?: to continue)?\.?)$/i.test(text)) {
    return flags.includes('RETRACTED_OR_DEPRECATED_NOTICE')
      ? finish('DRIFT_DETECTED', 'RECHECK_CLAIM') : finish('UNVERIFIED', 'PROVIDE_EVIDENCE', 'NO_VISIBLE_CONTENT');
  }

  if (item.claimed_title) {
    if (title) {
      row.title_similarity = titleJaccard(item.claimed_title, title);
      if (row.title_similarity < 0.45) flags.push('TITLE_DRIFTED');
    } else {
      flags.push('TITLE_UNAVAILABLE');
    }
  }
  if (truncated) flags.push('INCOMPLETE_BODY');
  const anchored = Boolean(item.expected_quote || item.expected_figures?.length);
  const fragment = anchored && URL.parse(item.url)?.hash;
  const selected = fragment ? (isHtml && citationFragment(body, fragment)) : visible;
  if (!selected) return finish('UNVERIFIED', 'VERIFY_DESTINATION', 'FRAGMENT_MISSING_OR_AMBIGUOUS');
  const content = fragment ? normalizeText(selected) : text;
  const figures = item.expected_quote || item.expected_numbers?.length ? normalizeFigures(content) : '';
  if (item.expected_quote) {
    const quote = normalizeFigures(item.expected_quote);
    // The first occurrence may be the headline of a correction. A second
    // disputed copy in the same passage still blocks editorial release.
    const inspect = (body: string, token: string) => {
      for (const at of matches(body, token)) {
        row.quote_match = 'FOUND';
        const before = body.slice(Math.max(0, at - 80), at);
        const prefix = before.split(/[.!?;。；]/).at(-1)!;
        // Keep the immediate correction across a sentence boundary, without
        // treating an unrelated later sentence as a denial of the quote.
        const suffix = body.slice(at + token.length, at + token.length + 80);
        if (denied.test(prefix) || historical.test(prefix) || historicalHeading.test(before) ||
            rebuttalBefore.test(prefix) || corrected(suffix)) {
          flags.push('QUOTE_DISPUTED');
          break;
        }
      }
    };
    inspect(figures, quote);
    if (row.quote_match !== 'FOUND') inspect(content, normalizeText(item.expected_quote));
    if (row.quote_match !== 'FOUND' && !truncated) {
      row.quote_match = 'MISSING';
      flags.push('EXPECTED_QUOTE_MISSING');
    }
  }
  const inferred = !item.expected_figures?.length && item.expected_quote && quoteFigure(item.expected_quote);
  const checks = inferred ? [inferred] : item.expected_figures ?? [];
  if (!truncated && (item.expected_numbers?.length || checks.length)) {
    row.missing_numbers = item.expected_numbers?.filter(token => !contains(figures, normalizeFigures(token))) ?? [];
    if (row.missing_numbers.length) flags.push('EXPECTED_NUMBERS_CHANGED');
    const scoped = checks.length ? normalizeFigures(selected, true) : '';
    checks.forEach((figure, index) => {
      const issue = figureIssue(scoped, figure.context, figure.value);
      const other = competingFigure(scoped, figure.context, figure.value);
      if (!issue && !other) return;
      if (other && (!issue || 'ambiguous' in other)) {
        if (!flags.includes('CONFLICTING_FIGURES')) flags.push('CONFLICTING_FIGURES');
      } else if (other && !row.figure_change && 'observed' in other && !changedPath) {
        row.figure_change = { basis: inferred ? 'expected_quote' : 'expected_figures',
          index, observed: other.observed, source_line: other.source_line };
      }
      if (inferred) flags.push('QUOTED_FIGURE_MISMATCH');
      else row.failed_figure_indexes.push(index);
      if (issue && issue !== 'FIGURE_CONTEXT_MISMATCH' && !flags.includes(issue)) flags.push(issue);
    });
    if (row.failed_figure_indexes.length) flags.push('FIGURE_CONTEXT_MISMATCH');
  }

  if (flags.includes('RETRACTED_OR_DEPRECATED_NOTICE') || flags.includes('QUOTE_DISPUTED') || flags.includes('QUOTED_FIGURE_MISMATCH')
    || row.quote_match === 'MISSING' || row.missing_numbers.length
    || row.failed_figure_indexes.length || flags.includes('TITLE_DRIFTED')) return finish('DRIFT_DETECTED', 'RECHECK_CLAIM');
  if (moved || newCanonical || flags.includes('DESTINATION_MISMATCH')) return finish('DRIFT_DETECTED', 'VERIFY_DESTINATION');
  if (truncated || flags.includes('TITLE_UNAVAILABLE')) return finish('UNVERIFIED', 'PROVIDE_EVIDENCE');
  if (!anchored) {
    if (!item.claimed_title && !item.expected_numbers?.length)
      return finish('UNVERIFIED', ev.legacyInventory ? 'KEEP' : 'PROVIDE_EVIDENCE', 'LINK_ONLY');
    flags.push('PAGE_MATCH_ONLY');
    if (item.captured_at || item.sentence_ref) return finish('UNVERIFIED', 'PROVIDE_EVIDENCE');
  }
  if (!item.captured_at && !ev.dated) flags.push('UNDATED_SNAPSHOT');
  return finish('VERIFIED_FRESH', 'KEEP');
}

const instructions: Record<Action, string> = {
  REPLACE_SOURCE: 'Replace broken or retracted sources first, then recheck remaining flagged claims.',
  RECHECK_CLAIM: 'Review changed facts and publication notices against the original evidence before citing.',
  VERIFY_DESTINATION: 'Verify the new destination and confirm it supports the same claim.',
  GET_ACCESS: 'Provide an authorized snapshot for access-restricted sources.',
  RETRY_FETCH: 'Retry temporary failures or supply complete snapshots.',
  PROVIDE_EVIDENCE: 'Supply the original quote or labelled figure and a complete dated source for each held claim.',
  KEEP: 'The requested page checks passed. Check publication before reusing literal citations. Factual accuracy is outside this check.',
};

export function summarizeCitations(params: {
  rows: CitationCheckResultRow[];
  liveFetchesExecuted: number;
  cacheHits: number;
  registryRequests: number;
  latencyMs: number;
}): CitationFreshnessOutput {
  const { rows, liveFetchesExecuted, cacheHits, registryRequests, latencyMs } = params;
  const count = (status: CitationCheckResultRow['status']) => rows.filter(r => r.status === status).length;
  const order = rows.map((_, i) => i).filter(i => rows[i]!.action !== 'KEEP')
    .sort((a, b) => priority[rows[a]!.action] - priority[rows[b]!.action]);
  const unscoped = rows.flatMap((r, i) => r.flags.some(f => f === 'LINK_ONLY' || f === 'PAGE_MATCH_ONLY') ? [i] : []);
  const undated = rows.flatMap((r, i) => r.flags.some(f => f === 'UNDATED_SNAPSHOT' || f === 'MISSING_CAPTURE_TIME') ? [i] : []);
  const blocked = rows.flatMap((r, i) => r.status !== 'VERIFIED_FRESH' || unscoped.includes(i) || undated.includes(i) ? [i] : []);
  const links = rows.filter(r => r.flags.includes('LINK_ONLY') && r.action === 'KEEP').length;
  const action = order.length ? rows[order[0]!]!.action : links ? 'PROVIDE_EVIDENCE' : 'KEEP';
  const overall = count('LINK_BROKEN') ? 'BROKEN_CITATIONS_DETECTED'
    : count('DRIFT_DETECTED') || action === 'REPLACE_SOURCE' || action === 'RECHECK_CLAIM' ? 'PARTIAL_STALE_CITATIONS'
    : count('VERIFIED_FRESH') === rows.length ? 'ALL_FRESH' : 'UNVERIFIED';
  return {
    meta: {
      rules_version: CITATION_FRESHNESS_RULES_VERSION, latency_ms: latencyMs,
      live_fetches_executed: liveFetchesExecuted, cache_hits: cacheHits, registry_requests: registryRequests,
    },
    publication: { action: blocked.length ? 'HOLD' : 'TEXT_MATCHED_AS_OF', blocked_indexes: blocked,
      unscoped_indexes: unscoped, undated_indexes: undated },
    overall_verdict: overall, decision: { action, priority_order: order }, next_action: instructions[action],
    summary: {
      // Legacy counts include successful link checks. The publication gate
      // always requires a dated, scoped match, independent of KEEP on a URL.
      total_citations: rows.length, verified_fresh: count('VERIFIED_FRESH') + links, drift_detected: count('DRIFT_DETECTED'),
      link_broken: count('LINK_BROKEN'), access_blocked: count('ACCESS_BLOCKED'), unverified: count('UNVERIFIED') - links,
      ...(links && { link_only: links }),
    },
    results: rows,
  };
}
