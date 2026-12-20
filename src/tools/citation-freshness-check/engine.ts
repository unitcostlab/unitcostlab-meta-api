import { extractPageEvidence, round2 } from '../../core/text-extract.js';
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
    if (denied.test(relation) || /^ *(?:(?:is|was) )?(?:wrong|incorrect|false|invalid)\b|^(?:有误|不正确)/.test(after)) {
      issue = 'FIGURE_NEGATED';
      return false;
    }
    if ((!change && historical.test(relation)) ||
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
  const figures = item.expected_quote || item.expected_numbers?.length ? normalizeFigures(text) : '';
  if (item.expected_quote) {
    if (contains(text, normalizeText(item.expected_quote)) ||
        contains(figures, normalizeFigures(item.expected_quote))) row.quote_match = 'FOUND';
    else if (!truncated) {
      row.quote_match = 'MISSING';
      flags.push('EXPECTED_QUOTE_MISSING');
    }
  }
  if (!truncated && (item.expected_numbers?.length || item.expected_figures?.length)) {
    row.missing_numbers = item.expected_numbers?.filter(token => !contains(figures, normalizeFigures(token))) ?? [];
    if (row.missing_numbers.length) flags.push('EXPECTED_NUMBERS_CHANGED');
    const scoped = item.expected_figures?.length ? normalizeFigures(visible, true) : '';
    item.expected_figures?.forEach((figure, index) => {
      const issue = figureIssue(scoped, figure.context, figure.value);
      if (!issue) return;
      row.failed_figure_indexes.push(index);
      if (issue !== 'FIGURE_CONTEXT_MISMATCH' && !flags.includes(issue)) flags.push(issue);
    });
    if (row.failed_figure_indexes.length) flags.push('FIGURE_CONTEXT_MISMATCH');
  }

  if (flags.includes('RETRACTED_OR_DEPRECATED_NOTICE') || row.quote_match === 'MISSING' || row.missing_numbers.length
    || row.failed_figure_indexes.length || flags.includes('TITLE_DRIFTED')) return finish('DRIFT_DETECTED', 'RECHECK_CLAIM');
  if (moved || newCanonical) return finish('DRIFT_DETECTED', 'VERIFY_DESTINATION');
  if (truncated || flags.includes('TITLE_UNAVAILABLE')) return finish('UNVERIFIED', 'PROVIDE_EVIDENCE');
  if (!item.claimed_title && !item.expected_quote && !item.expected_numbers?.length && !item.expected_figures?.length) flags.push('LINK_ONLY');
  return finish('VERIFIED_FRESH', 'KEEP');
}

const instructions: Record<Action, string> = {
  REPLACE_SOURCE: 'Replace broken or retracted sources first, then recheck remaining flagged claims.',
  RECHECK_CLAIM: 'Review changed facts and publication notices against the original evidence before citing.',
  VERIFY_DESTINATION: 'Verify the new destination and confirm it supports the same claim.',
  GET_ACCESS: 'Provide an authorized snapshot for access-restricted sources.',
  RETRY_FETCH: 'Retry temporary failures or supply complete snapshots.',
  PROVIDE_EVIDENCE: 'Supply complete content or the missing title and verify incomplete registry coverage.',
  KEEP: 'The supplied checks passed. LINK_ONLY confirms page access, not factual accuracy.',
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
  const action = order.length ? rows[order[0]!]!.action : 'KEEP';
  const overall = count('LINK_BROKEN') ? 'BROKEN_CITATIONS_DETECTED'
    : count('DRIFT_DETECTED') || action === 'REPLACE_SOURCE' || action === 'RECHECK_CLAIM' ? 'PARTIAL_STALE_CITATIONS'
    : count('VERIFIED_FRESH') === rows.length ? 'ALL_FRESH' : 'UNVERIFIED';
  return {
    meta: {
      rules_version: CITATION_FRESHNESS_RULES_VERSION, latency_ms: latencyMs,
      live_fetches_executed: liveFetchesExecuted, cache_hits: cacheHits, registry_requests: registryRequests,
    },
    overall_verdict: overall, decision: { action, priority_order: order }, next_action: instructions[action],
    summary: {
      total_citations: rows.length, verified_fresh: count('VERIFIED_FRESH'), drift_detected: count('DRIFT_DETECTED'),
      link_broken: count('LINK_BROKEN'), access_blocked: count('ACCESS_BLOCKED'), unverified: count('UNVERIFIED'),
    },
    results: rows,
  };
}
