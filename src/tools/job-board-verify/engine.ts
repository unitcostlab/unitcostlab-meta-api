import { isValidIsoDate } from '../../core/temporal-rules.js';
import { assertHttpUrl, canonicalizeComparisonUrl, extractJsonLdObjects, round2, stripHtmlToText } from '../../core/text-extract.js';
import { applyApplicantArea, countryName, extractRemoteBoundaries, locationFit, parseApplicantArea } from './remote.js';
import type { AtsProvider, JobBoardVerifyInput, JobBoardVerifyOutput, OfficialJobRecord } from './schema.js';

export { extractRemoteBoundaries } from './remote.js';
export const JOB_BOARD_VERIFY_RULES_VERSION = '2026-12-job-board-verify-v1.2';

type Output = JobBoardVerifyOutput;
type Decision = Output['decision'];
type Action = Decision['action'];

const guidance: Record<Action, string> = {
  USE_OFFICIAL_LINK: 'Confirm the employer controls this board, then use the official link. Listing presence does not prove hiring intent.',
  VERIFY_ELIGIBILITY: 'Check location, attendance, work authorization and scheduling constraints with the employer before routing.',
  VERIFY_ROLE: 'Resolve the posting ID, employer, deadline or competing matches before routing anyone.',
  CHECK_SOURCE: 'Obtain a current official posting or complete board. Partial or third-party evidence cannot establish closure.',
  CHECK_REMOVAL: 'No matching open posting on the supplied complete board. Check for a renamed requisition before removing it.',
  SKIP_EXPIRED: 'The published application deadline passed. Check for a new posting before applying.',
  SKIP_LOCATION: 'The work location falls outside the published limits. Confirm any exception with the employer before applying.',
};

function normalized(text: string): string {
  return text.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}+#]+/gu, ' ').trim();
}

function companyKey(text: string): string {
  return normalized(text).replace(/(?:\s+(?:inc|corp|corporation|llc|ltd|limited|gmbh|plc|co))+$/, '');
}

function titleKey(text: string): string {
  // Preserve seniority, field and language. A contained substring is insufficient.
  return normalized(text)
    .replace(/\b(?:sr|snr)\b/g, 'senior').replace(/\bjr\b/g, 'junior')
    .replace(/\b(?:fully remote|remote|hybrid|on site)\b/g, ' ').replace(/\s+/g, ' ').trim();
}

function titleSimilarity(a: string, b: string): number {
  if (!a || !b) return 0;
  if (a === b) return 1;
  const first = new Set(a.split(' '));
  const second = new Set(b.split(' '));
  let common = 0;
  for (const token of first) if (second.has(token)) common++;
  return round2(common / (first.size + second.size - common));
}

// Apply URLs are evidence, never fetch targets. Do not route to credentials, private
// endpoints, non-web schemes, API metadata links or single-use token-bearing URLs.
export function applicationUrl(raw?: string, base?: string): string | undefined {
  if (!raw || raw.length > 600) return;
  try {
    const url = new URL(raw, base);
    if (url.href.length > 600 || url.hostname === 'api.smartrecruiters.com') return;
    if ([...url.searchParams.keys()].some(key => /^(?:token|access_token|email|password|signature|auth|key|secret|api_key)$/i.test(key))) return;
    return assertHttpUrl(url.href);
  } catch {
    return;
  }
}

export function postingUrlId(raw?: string): string | undefined {
  const link = applicationUrl(raw);
  if (!link) return;
  const url = new URL(link);
  const parts = url.pathname.split('/').filter(Boolean);
  if (/^(?:boards|job-boards)\.greenhouse\.io$/.test(url.hostname)) {
    return parts[1] === 'jobs' ? parts[2] : url.searchParams.get('gh_jid') ?? undefined;
  }
  if (/^(?:jobs(?:\.eu)?\.lever\.co|jobs\.ashbyhq\.com)$/.test(url.hostname)) return parts[1];
  if (url.hostname === 'jobs.smartrecruiters.com') return parts[1]?.split('-')[0];
  return url.searchParams.get('gh_jid') ?? undefined;
}

function comparisonUrl(url?: string) {
  const valid = applicationUrl(url);
  return valid ? canonicalizeComparisonUrl(valid)?.canonicalUrl : undefined;
}

// The documented snapshot accepts gh-123 for a numeric Greenhouse posting.
// Strip that namespace only on a confirmed Greenhouse link. Other providers'
// identifiers and arbitrary requisition prefixes are opaque.
function postingIdKey(id: string, url?: string) {
  if (!/^gh-\d+$/i.test(id) || !url) return id;
  const host = URL.parse(url)?.hostname;
  return host === 'boards.greenhouse.io' || host === 'job-boards.greenhouse.io' ? id.slice(3) : id;
}

// Posting IDs are scoped to an ATS account. A user-provided URL may narrow the
// provider list, but is never used as a fetch target or as a source of slugs.
const atsHosts = new Map<string, Exclude<AtsProvider, 'auto' | 'careers_page'>>([
  ['boards.greenhouse.io', 'greenhouse'], ['job-boards.greenhouse.io', 'greenhouse'],
  ['jobs.lever.co', 'lever'], ['jobs.eu.lever.co', 'lever'],
  ['jobs.ashbyhq.com', 'ashby'], ['jobs.smartrecruiters.com', 'smartrecruiters'],
]);
export function postingBoard(raw?: string) {
  if (!raw || !postingUrlId(raw)) return;
  const url = new URL(raw);
  const provider = atsHosts.get(url.hostname);
  const token = url.pathname.split('/')[1]?.toLowerCase();
  if (!provider || !token) return;
  return { provider, token, eu: url.hostname === 'jobs.eu.lever.co' };
}

function differentBoard(claimed?: string, official?: string) {
  const a = postingBoard(claimed);
  const b = postingBoard(official);
  return Boolean(a && b && (a.provider !== b.provider || a.token !== b.token || a.eu !== b.eu));
}

function samePlace(a: string, b: string) {
  const first = normalized(a);
  const second = normalized(b);
  if (!first || !second) return false;
  // Match a city to a qualified address, while keeping Portland, OR distinct
  // from Portland, ME. Multiple city matches remain ambiguous.
  return first === second || first === normalized(b.split(',')[0]!) || second === normalized(a.split(',')[0]!);
}

function deadline(job: OfficialJobRecord, input: JobBoardVerifyInput, now: Date): 'CURRENT' | 'EXPIRED' | 'UNKNOWN' {
  const raw = job.valid_through;
  if (raw === undefined) return 'CURRENT';
  const date = input.as_of_date ?? now.toISOString().slice(0, 10);
  if (isValidIsoDate(raw)) return raw < date ? 'EXPIRED' : 'CURRENT';
  if (!isValidIsoDate(raw.slice(0, 10)) || !/^\d{4}-\d\d-\d\dT\d\d:\d\d(?::\d\d(?:\.\d{1,9})?)?(?:Z|[+-]\d\d:?\d\d)$/.test(raw)) return 'UNKNOWN';
  const instant = Date.parse(raw);
  if (!Number.isFinite(instant)) return 'UNKNOWN';
  if (input.as_of_date) {
    const cutoff = new Date(instant).toISOString().slice(0, 10);
    if (cutoff === date) return 'UNKNOWN';
    return cutoff < date ? 'EXPIRED' : 'CURRENT';
  }
  return instant <= now.getTime() ? 'EXPIRED' : 'CURRENT';
}

function applicationsClosed(body?: string) {
  return !!body && /\b(?:(?:not|no longer) accepting (?:new )?applications|applications? (?:are |is |have )?(?:now |been )?closed|(?:role|job|position) (?:is |has been )?(?:closed|filled|no longer available))\b/i.test(body.replace(/\s+/g, ' '));
}

function asArray(value: unknown) {
  return Array.isArray(value) ? value : value === undefined || value === null ? [] : [value];
}

function valueText(value: unknown, max: number) {
  return typeof value === 'string' ? value.trim().slice(0, max) || undefined : undefined;
}

interface PostingEvidence extends OfficialJobRecord {
  applicantArea?: ReturnType<typeof parseApplicantArea>;
  modified?: string;
}
export function extractJobsFromCareersHtml(html: string, pageUrl?: string): PostingEvidence[] {
  const jobs: PostingEvidence[] = [];
  for (const obj of extractJsonLdObjects(html)) {
    if (!asArray(obj['@type']).some(type => typeof type === 'string' && /(?:^|\/)JobPosting$/i.test(type))) continue;
    const title = valueText(obj.title, 200);
    if (!title) continue;
    const segments = asArray(obj.jobLocationType).slice(0, 8).filter(t => typeof t === 'string');
    const applicantArea = parseApplicantArea(asArray(obj.applicantLocationRequirements), segments.join(' | '));
    for (const loc of asArray(obj.jobLocation).slice(0, 15)) {
      const addr = loc?.address;
      if (!addr) continue;
      const code = typeof addr.addressCountry === 'string' ? addr.addressCountry : addr.addressCountry?.name;
      const country = typeof code === 'string' ? countryName(code) ?? code : undefined;
      const segment = [addr.addressLocality, addr.addressRegion, country].filter(s => typeof s === 'string').join(', ');
      if (segment) segments.push(segment);
    }
    const issuer = asArray(obj.hiringOrganization)[0];
    const id = asArray(obj.identifier)[0];
    const identifier = typeof id === 'object' ? id?.value : id;
    const valid = obj.validThrough;
    jobs.push({
      job_id: typeof identifier === 'number' ? String(identifier) : valueText(identifier, 120),
      title, location: segments.join(' | ').slice(0, 240) || undefined, ...(applicantArea && { applicantArea }),
      employer_name: valueText(typeof issuer === 'string' ? issuer : issuer?.name, 160),
      apply_url: applicationUrl(valueText(obj.url, 601), pageUrl),
      description_text: typeof obj.description === 'string' ? stripHtmlToText(obj.description, { maxChars: 18_000 }) : undefined,
      updated_at: valueText(obj.datePosted, 40),
      ...(obj.dateModified != null && { modified: valueText(obj.dateModified, 40) ?? '' }),
      valid_through: valid == null ? undefined : valueText(valid, 40) ?? '',
    });
  }
  if (jobs.length === 1 && !jobs[0]!.apply_url) jobs[0]!.apply_url = applicationUrl(pageUrl);
  return jobs;
}

function compareBoards(input: JobBoardVerifyInput, current: OfficialJobRecord[], complete: boolean): Output['board_changes'] {
  const before = input.previous_board!;
  const empty = { added: null, removed: null, net_postings: null, location_changes: [], location_unknown: 0 };
  if (!before.same_employer_and_scope || !before.complete || !complete) return { ...empty, status: 'INCOMPLETE' };
  const migration = new Map(before.reissued?.map(p => [p.previous_id, p.current_id]));
  let conflict = migration.size !== (before.reissued?.length ?? 0);
  const index = (jobs: OfficialJobRecord[], prior: boolean) => {
    const records = new Map<string, OfficialJobRecord>();
    for (const job of jobs) {
      if (!job.job_id || (job.employer_name && companyKey(job.employer_name) !== companyKey(input.company_name ?? ''))) {
        conflict = true;
        continue;
      }
      const id = prior ? migration.get(job.job_id) ?? job.job_id : job.job_id;
      const previous = records.get(id);
      if (previous && (previous.job_id !== job.job_id || titleKey(previous.title) !== titleKey(job.title) ||
          normalized(previous.location ?? '') !== normalized(job.location ?? ''))) conflict = true;
      records.set(id, job);
    }
    return records;
  };
  const a = index(before.jobs, true), b = index(current, false);
  for (const [oldId, id] of migration) {
    if (a.get(id)?.job_id !== oldId || !b.has(id) || (oldId !== id && b.has(oldId))) conflict = true;
  }
  if (conflict) return { ...empty, status: 'IDENTITY_CONFLICT' };
  const location_changes = [];
  let location_unknown = 0, shared = 0;
  for (const [job_id, job] of b) {
    const prior = a.get(job_id);
    if (!prior) continue;
    shared++;
    if (!prior.location || !job.location) location_unknown++;
    else if (normalized(prior.location) !== normalized(job.location)) {
      location_changes.push({ job_id, from: prior.location, to: job.location });
    }
  }
  return { status: 'COMPARABLE', added: b.size - shared, removed: a.size - shared,
    net_postings: b.size - a.size, location_changes, location_unknown };
}

// Full posting IDs and application URLs must never be cut mid-value. Preserve
// both input row indexes for every oversized location change, even after reissues.
function fitReport(out: Output, input: JobBoardVerifyInput): Output {
  const size = (value: unknown) => Buffer.byteLength(JSON.stringify(value));
  const changes = out.board_changes;
  const rows = changes?.location_changes ?? [];
  if (changes) changes.location_changes = [];
  while (out.closest_open_roles.length && size(out) > 3072) out.closest_open_roles.pop();
  if (!changes || !rows.length) return out;
  const remaining = 12 * 1024 - 32 - size(out);
  const costs = rows.map(row => size(row) + 1);
  if (costs.reduce((sum, n) => sum + n, 0) <= remaining) {
    changes.location_changes = rows;
    return out;
  }
  const migration = new Map(input.previous_board!.reissued?.map(pair => [pair.previous_id, pair.current_id]));
  const previous = new Map(input.previous_board!.jobs.map((job, i) => [migration.get(job.job_id!) ?? job.job_id!, i]));
  const current = new Map(input.official_jobs_snapshot!.map((job, i) => [job.job_id!, i]));
  const indices = rows.map(({ job_id }): [number, number] => [previous.get(job_id)!, current.get(job_id)!]);
  let budget = remaining - size({ omitted_location_changes: rows.length, omitted_location_change_indexes: indices });
  let keep = 0;
  for (const cost of costs) {
    const delta = cost - size(indices[keep]);
    if (delta > budget) break;
    budget -= delta;
    keep++;
  }
  changes.location_changes = rows.slice(0, keep);
  changes.omitted_location_changes = rows.length - keep;
  changes.omitted_location_change_indexes = indices.slice(keep);
  return out;
}

export function evaluateJobBoardVerification(params: {
  input: JobBoardVerifyInput;
  officialJobs: PostingEvidence[];
  verificationSource: Output['meta']['verification_source'];
  boardComplete: boolean;
  cacheHit: boolean;
  latencyMs: number;
  sourceConflict?: boolean;
}): Output {
  const { input, officialJobs, verificationSource, cacheHit, latencyMs } = params;
  const now = input.greenhouse?.as_of_at ? new Date(input.greenhouse.as_of_at) : new Date();
  const asOf = input.as_of_date ?? now.toISOString().slice(0, 10);
  const key = titleKey(input.claimed_title ?? '');
  const desiredUrl = comparisonUrl(input.claimed_apply_url);
  const urlId = postingUrlId(input.claimed_apply_url);
  const id = input.claimed_job_id ?? urlId;
  const rated = officialJobs.map(job => {
    const title = titleKey(job.title);
    const linkId = postingUrlId(job.apply_url);
    return {
      job, score: titleSimilarity(key, title), exact: Boolean(key && title === key),
      id: job.job_id ?? linkId, linkId,
      idConflict: Boolean(job.job_id && linkId && postingIdKey(job.job_id, job.apply_url) !== linkId),
      employerMismatch: Boolean(job.employer_name && input.company_name && companyKey(input.company_name) !== companyKey(job.employer_name)),
      expires: deadline(job, input, now),
    };
  }).sort((a, b) => b.score - a.score);
  const employerConflict = rated.some(r => r.employerMismatch);
  const scopeMismatch = (url?: string) => {
    const board = postingBoard(url);
    const provider = input.greenhouse ? 'greenhouse' : input.ats_provider;
    return Boolean(board && (input.ats_board_token && board.token !== input.ats_board_token.toLowerCase() ||
      provider !== 'auto' && provider !== 'careers_page' && board.provider !== provider));
  };
  const wrongBoard = scopeMismatch(input.claimed_apply_url) || rated.some(r => scopeMismatch(r.job.apply_url));
  // A list read directly from the requested public ATS still documents the
  // advertised work area even if it points at a different application board.
  // Never cross that boundary with an ID, link, or permission to route.
  const liveTitleOnly = wrongBoard && verificationSource.endsWith('_api') && !id && !input.claimed_apply_url;
  const ids = rated.flatMap(r => r.id ? [postingIdKey(r.id, r.job.apply_url)] : []);
  const complete = params.boardComplete && !params.sourceConflict && !wrongBoard && !employerConflict &&
    new Set(ids).size === ids.length && !rated.some(r => r.idConflict);
  const roles = rated.filter(r => !r.employerMismatch && !r.idConflict);
  const sameUrl = desiredUrl ? roles.filter(r => comparisonUrl(r.job.apply_url) === desiredUrl) : [];
  const byId = id ? roles.filter(r => r.id === id || (r.linkId && postingIdKey(id, r.job.apply_url) === r.linkId)) : [];
  const byTitle = roles.filter(r => r.exact);
  const flags: string[] = [];
  let basis: Decision['match_basis'] = 'NONE';
  let selected: typeof rated[number] | undefined;
  if (params.sourceConflict) flags.push('MULTIPLE_ATS_BOARDS');
  else if (wrongBoard && !liveTitleOnly) flags.push('ATS_BOARD_MISMATCH');
  else if (employerConflict && (!roles.length || rated.some(r => r.employerMismatch && (r.exact || (id && r.id === id))))) {
    flags.push('EMPLOYER_MISMATCH');
  } else if (input.claimed_job_id && urlId && postingIdKey(input.claimed_job_id, input.claimed_apply_url) !== urlId) {
    flags.push('CLAIM_ID_URL_CONFLICT');
  } else if (rated.some(r => r.idConflict && (id ? r.id === id || r.linkId === postingIdKey(id, r.job.apply_url) : r.exact))) {
    flags.push('OFFICIAL_ID_URL_CONFLICT');
  } else if (id) {
    if (byId.length === 1) {
      selected = byId[0];
      basis = 'JOB_ID';
      if (!selected!.exact) flags.push('JOB_ID_TITLE_MISMATCH');
      if (sameUrl.length && !sameUrl.includes(selected!)) flags.push('CLAIM_ID_URL_CONFLICT');
    } else if (byId.length > 1) {
      basis = 'AMBIGUOUS';
      flags.push('DUPLICATE_JOB_ID');
    } else if (byTitle.length || roles.some(r => !r.id)) {
      flags.push('JOB_ID_NOT_CORROBORATED');
    }
  } else if (sameUrl.length === 1) {
    selected = sameUrl[0];
    basis = 'APPLY_URL';
    if (!selected!.exact) flags.push('APPLY_URL_TITLE_MISMATCH');
  } else if (byTitle.length) {
    const location = input.claimed_location;
    const sameLocation = location ? byTitle.filter(r => samePlace(location, r.job.location ?? '')) : [];
    if (sameLocation.length === 1) {
      selected = sameLocation[0];
      basis = 'TITLE_AND_LOCATION';
    } else if (byTitle.length === 1 && location && byTitle[0]!.job.location &&
      !/\b(?:remote|hybrid|worldwide|anywhere|telecommute)\b/i.test(location + ' ' + byTitle[0]!.job.location)) {
      flags.push('TITLE_LOCATION_MISMATCH');
    } else if (byTitle.length === 1) {
      selected = byTitle[0];
      basis = 'UNIQUE_TITLE';
    } else {
      basis = 'AMBIGUOUS';
      flags.push('MULTIPLE_POSSIBLE_POSTINGS');
    }
  } else if (roles.some(r => r.score >= 0.5)) flags.push('TITLE_SIMILARITY_ONLY');

  if (differentBoard(input.claimed_apply_url, selected?.job.apply_url)) flags.push('ATS_BOARD_MISMATCH');
  const expiry = selected?.expires;
  if (expiry === 'EXPIRED') flags.push('APPLICATION_DEADLINE_PASSED');
  if (expiry === 'UNKNOWN') flags.push('APPLICATION_DEADLINE_UNCERTAIN');
  if (applicationsClosed(selected?.job.description_text) || (selected && input.greenhouse && input.official_page_html &&
    applicationsClosed(stripHtmlToText(input.official_page_html, { maxChars: input.official_page_html.length }))))
    flags.push('APPLICATION_PAGE_CLOSED');
  const matched = flags.length === 0 ? selected?.job : undefined;
  const boundaries = matched ? extractRemoteBoundaries([matched.title, matched.description_text].join('\n'),
    matched.applicantArea?.mode ?? matched.location)
    : verificationSource === 'listing_only' ? extractRemoteBoundaries([input.claimed_title, input.listing_excerpt].join('\n'), input.claimed_location)
    : extractRemoteBoundaries('');
  const areaIssue = matched?.applicantArea && applyApplicantArea(boundaries, matched.applicantArea);
  const fit = locationFit(input, matched && !areaIssue ? boundaries : undefined);
  const url = wrongBoard ? undefined : applicationUrl(matched?.apply_url);
  let action: Action;
  let verdict: Output['verdict'] = 'UNCONFIRMED_SOURCE';
  let status: Output['listing_status'] = 'UNCONFIRMED';
  if (matched) {
    const mode = boundaries.work_mode;
    const remoteClaim = input.claimed_remote_scope.startsWith('remote_');
    const globalClaim = input.claimed_remote_scope === 'remote_worldwide' || /\b(?:worldwide|anywhere)\b/i.test(input.claimed_location ?? '');
    const narrower = globalClaim && mode !== 'UNSPECIFIED' && mode !== 'REMOTE_GLOBAL';
    const office = (remoteClaim || globalClaim) && (mode === 'HYBRID' || mode === 'ONSITE');
    if (areaIssue) flags.push(areaIssue);
    if (narrower) flags.push('REMOTE_SCOPE_NARROWER_ON_OFFICIAL_BOARD');
    if (office) flags.push('CLAIMED_REMOTE_BUT_OFFICIAL_HYBRID_OR_ONSITE');
    if (globalClaim && narrower && input.claimed_location) flags.push('CLAIMED_WORLDWIDE_CONFLICTS_WITH_OFFICIAL_LOCATION');
    if (boundaries.excluded_us_states.length) flags.push('STATE_EXCLUSIONS_PRESENT');
    if (boundaries.excluded_countries.length) flags.push('COUNTRY_EXCLUSIONS_PRESENT');
    if (boundaries.work_authorization_required) flags.push('WORK_AUTHORIZATION_REQUIRED');
    if (boundaries.timezone_constraints.length) flags.push('CHECK_TIMEZONE_OVERLAP');
    if ((remoteClaim || globalClaim) && mode === 'UNSPECIFIED') flags.push('REMOTE_SCOPE_UNSPECIFIED');
    if (input.claimed_apply_url && url && desiredUrl !== comparisonUrl(url)) flags.push('CANONICAL_APPLY_URL_DIFFERS');
    if (!url) flags.push('NO_VERIFIED_APPLICATION_LINK');
    if (fit === 'OUTSIDE_LISTED_AREA') flags.push('WORK_LOCATION_OUTSIDE_LIMITS');
    if (fit === 'UNKNOWN') flags.push('WORK_LOCATION_UNVERIFIED');
    verdict = narrower || office ? 'ACTIVE_WITH_SCOPE_DRIFT' : 'CONFIRMED_ACTIVE_MATCH';
    status = 'ACTIVE_CONFIRMED';
    if (fit === 'OUTSIDE_LISTED_AREA') action = 'SKIP_LOCATION';
    else if (narrower || office || areaIssue || fit === 'UNKNOWN' || boundaries.work_authorization_required ||
      boundaries.timezone_constraints.length || flags.includes('REMOTE_SCOPE_UNSPECIFIED') ||
      (fit === 'NOT_REQUESTED' && mode.includes('RESTRICTED'))) action = 'VERIFY_ELIGIBILITY';
    else if (!url || flags.includes('CANONICAL_APPLY_URL_DIFFERS')) action = 'VERIFY_ROLE';
    else action = 'USE_OFFICIAL_LINK';
  } else if (flags.length === 1 && expiry === 'EXPIRED') action = 'SKIP_EXPIRED';
  else if (flags.length) action = 'VERIFY_ROLE';
  else if (complete) {
    action = 'CHECK_REMOVAL';
    verdict = 'NOT_FOUND_ON_VERIFIED_BOARD';
    status = 'NOT_PRESENT_ON_VERIFIED_BOARD';
    flags.push('ROLE_NOT_PRESENT_ON_OFFICIAL_BOARD');
  } else {
    flags.push('OFFICIAL_BOARD_NOT_CONFIRMED');
    action = 'CHECK_SOURCE';
  }
  if (liveTitleOnly) {
    flags.unshift('ATS_BOARD_MISMATCH');
    action = 'VERIFY_ROLE';
    status = 'UNCONFIRMED';
    if (verdict !== 'ACTIVE_WITH_SCOPE_DRIFT') verdict = 'UNCONFIRMED_SOURCE';
  }
  const alternatives = params.sourceConflict || wrongBoard ? [] : roles
    .filter(r => r.expires === 'CURRENT' && r !== selected && r.score > 0 && !applicationsClosed(r.job.description_text))
    .slice(0, 3).map(({ job, score }) => ({
      title: job.title, location: job.location ?? null, apply_url: applicationUrl(job.apply_url) ?? null, match_score: score,
    }));
  return fitReport({
    meta: {
      rules_version: JOB_BOARD_VERIFY_RULES_VERSION, latency_ms: latencyMs, verification_source: verificationSource,
      board_complete: complete, official_jobs_scanned: officialJobs.length, cache_hit: cacheHit,
    },
    decision: {
      action, match_basis: basis, location_fit: fit, as_of_date: asOf,
      valid_through: selected?.job.valid_through || null, reasons: flags.length ? [...flags] : ['UNIQUE_OFFICIAL_MATCH'],
    },
    verdict, listing_status: status, next_action: guidance[action],
    ...(input.previous_board && { board_changes: compareBoards(input, officialJobs, complete) }),
    matched_official_job: matched && !wrongBoard ? {
      job_id: matched.job_id ?? null, title: matched.title, location: matched.location ?? null,
      canonical_apply_url: url ?? null, match_score: selected!.score, updated_at: matched.updated_at ?? null,
    } : null,
    remote_boundaries: boundaries, drift_flags: flags, closest_open_roles: alternatives,
  }, input);
}
