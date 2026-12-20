import { Parser } from 'htmlparser2';
import { isValidIsoDate } from '../../core/temporal-rules.js';
import { DomainNotFoundError } from '../cn-us-landed-cost/service.js';
import { BOARD_LIMIT, parseBoard, parseDetail } from './boards.js';
import { evaluateJobBoardVerification, extractJobsFromCareersHtml, postingBoard, postingUrlId } from './engine.js';
import { extractRemoteBoundaries, locationFit } from './remote.js';
import { OfficialJobRecordSchema, type JobBoardVerifyInput as Input, type JobBoardVerifyOutput as Output, type OfficialJobRecord } from './schema.js';

const DAY = 86400000;
function reject(code: string, message: string): never {
  throw new DomainNotFoundError(code, message, 400);
}

function intake(html: string | undefined, url: string) {
  if (!html) return 'UNKNOWN';
  let inert = 0, form = false, submit = false;
  const details: boolean[] = [];
  let collapsed = 0, expandable = false;
  function recordControl() {
    if (collapsed) expandable = true;
    else submit = true;
  }
  let button: string | undefined;
  const applies = (text: string) => /^(?:submit (?:my |your )?application|apply(?: now| for this (?:job|role|position))?)$/i
    .test(text.trim().replace(/\s+/g, ' '));
  // A public control is only evidence of the captured interface. Never submit
  // a form or count a newsletter, another posting, or hidden markup as intake.
  const parser = new Parser({
    onopentag(tag, attrs) {
      if (inert || ['template', 'noscript', 'iframe', 'svg', 'textarea'].includes(tag) ||
          'hidden' in attrs || 'disabled' in attrs || 'inert' in attrs || tag === 'dialog' && !('open' in attrs) ||
          attrs['aria-disabled']?.trim().toLowerCase() === 'true' || attrs['aria-hidden']?.trim().toLowerCase() === 'true' ||
          /(?:display\s*:\s*none|visibility\s*:\s*(?:hidden|collapse)|content-visibility\s*:\s*hidden)/i.test(attrs.style ?? '')) {
        inert++;
        return;
      }
      if (tag === 'details') {
        const closed = !('open' in attrs);
        details.push(closed);
        if (closed) collapsed++;
      }
      if (tag === 'form') form = attrs.method?.toLowerCase() === 'post' &&
        URL.parse(attrs.action || url, url)?.href === url;
      if (form && attrs.type?.toLowerCase() === 'submit' && !attrs.form && !attrs.formaction && !attrs.formmethod) {
        if (tag === 'button') button = '';
        if (tag === 'input' && applies(attrs.value ?? '')) recordControl();
      }
    },
    ontext(value) {
      if (!inert && button !== undefined) button += value.slice(0, Math.max(0, 100 - button.length));
    },
    onclosetag(tag) {
      if (inert) inert--;
      else if (tag === 'details') {
        if (details.pop()) collapsed--;
      }
      else if (tag === 'button' && button !== undefined) {
        if (applies(button)) recordControl();
        button = undefined;
      }
      else if (tag === 'form') form = false;
    },
  });
  parser.end(html);
  return submit ? 'VISIBLE' : expandable ? 'COLLAPSED' : 'UNKNOWN';
}

function publication(input: Input, out: Output, job: OfficialJobRecord | undefined, captured: number, now: number) {
  const flight = input.placement!;
  const result: NonNullable<Output['decision']['placement']> = {
    status: 'HOLD', allowed: [], excluded: [], unresolved: [], stop_at: null, recheck_at: null,
    captured_at: new Date(captured).toISOString(),
    ...(flight.budget_cents !== undefined && { max_spend_cents: 0, held_cents: flight.budget_cents }),
  };
  out.decision.placement = result;
  const hold = (reason: string) => {
    out.decision.reasons.push(reason);
    out.drift_flags.push(reason);
    if (out.decision.action === 'USE_OFFICIAL_LINK') out.decision.action = 'VERIFY_ROLE';
    out.next_action = 'Withhold paid distribution. Resolve ' + reason + ' for this posting and repeat the check.';
  };
  const start = Date.parse(flight.starts_at), end = Date.parse(flight.ends_at);
  const expires = captured + DAY;
  if (start < now || start >= expires) return hold('REFRESH_AT_PLACEMENT_START');
  if (out.decision.action === 'SKIP_EXPIRED' || out.drift_flags.includes('APPLICATION_PAGE_CLOSED')) {
    result.status = 'BLOCK';
    out.next_action = 'Do not distribute the listing. Recheck the official application channel for a reopened posting.';
    return;
  }
  if (!out.meta.board_complete || !job || !out.matched_official_job || out.decision.match_basis !== 'JOB_ID' ||
      !postingBoard(job.apply_url) || !out.matched_official_job.canonical_apply_url ||
      out.drift_flags.includes('CANONICAL_APPLY_URL_DIFFERS')) return hold('VERIFY_BOARD_AND_APPLICATION_LINK');
  if (!job.updated_at || !isValidIsoDate(job.updated_at.slice(0, 10)) ||
      !/^\d{4}-\d\d-\d\dT\d\d:\d\d(?::\d\d(?:\.\d{1,9})?)?(?:Z|[+-]\d\d:?\d\d)$/.test(job.updated_at) ||
      !Number.isFinite(Date.parse(job.updated_at)) || Date.parse(job.updated_at) > captured)
    return hold('VERIFY_POSTING_VERSION');
  if (!input.company_name && !job.employer_name) return hold('VERIFY_EMPLOYER');
  const channel = intake(input.official_page_html, job.apply_url!);
  if (channel === 'COLLAPSED') {
    hold('EXPAND_APPLICATION_DETAILS');
    out.next_action = 'Expand the application section, capture the open form for this posting and recheck before booking.';
    return;
  }
  if (channel !== 'VISIBLE') return hold('CHECK_APPLICATION_FORM');
  if (!job.valid_through || job.valid_through.length === 10) return hold('NEED_EXACT_CLOSE_INSTANT');
  const cutoff = Date.parse(job.valid_through);
  if (!Number.isFinite(cutoff)) return hold('NEED_EXACT_CLOSE_INSTANT');
  const stop = Math.min(end, cutoff);
  result.stop_at = new Date(stop).toISOString();
  if (stop <= start) {
    result.status = 'BLOCK';
    out.decision.action = 'VERIFY_ROLE';
    out.decision.reasons.push('CLOSES_BEFORE_PLACEMENT');
    out.next_action = 'Do not book this interval. It starts at or after the application cutoff.';
    return;
  }
  const profile = out.remote_boundaries;
  if (!job.description_text || !profile.work_mode.startsWith('REMOTE_') ||
      profile.work_authorization_required || profile.timezone_constraints.length)
    return hold('CHECK_REMOTE_REQUIREMENTS');
  const location = extractRemoteBoundaries('', job.location);
  const body = extractRemoteBoundaries(job.description_text);
  if (location.allowed_countries.length && body.allowed_countries.length &&
    !body.allowed_countries.some(c => location.allowed_countries.includes(c))) return hold('WORK_COUNTRY_CONFLICT');
  for (const region of flight.regions) {
    const [country, state] = region.split('-');
    const area = { ...input, applicant_country: country, applicant_us_state: state };
    // The location and the full text both constrain the target. Their union
    // would admit e.g. a US-only posting with a two-state restriction.
    const fit = locationFit(area, profile);
    if (fit === 'UNKNOWN') result.unresolved.push(region);
    else if (fit === 'OUTSIDE_LISTED_AREA' ||
      [location, body].some(p => locationFit(area, p) === 'OUTSIDE_LISTED_AREA')) result.excluded.push(region);
    else result.allowed.push(region);
  }
  if (result.unresolved.length) return hold('RESOLVE_WORK_REGIONS');
  if (!result.allowed.length) {
    result.status = 'BLOCK';
    out.decision.action = 'SKIP_LOCATION';
    out.decision.reasons.push('NO_ELIGIBLE_PLACEMENT_REGION');
    out.next_action = 'Exclude all requested regions from paid distribution of this role.';
    return;
  }
  result.recheck_at = stop > expires ? new Date(expires).toISOString() : null;
  const limited = stop < end || result.excluded.length > 0 || result.recheck_at !== null ||
    out.drift_flags.includes('REMOTE_SCOPE_NARROWER_ON_OFFICIAL_BOARD');
  result.status = limited ? 'RESTRICT' : 'RELEASE';
  if (flight.budget_cents !== undefined) {
    // A cap for the revised flight, never a transfer of excluded funds.
    // Round down once after intersecting the eligible time and regions.
    const share = BigInt(flight.budget_cents) * BigInt(result.allowed.length) * BigInt(Math.min(stop, expires) - start);
    result.max_spend_cents = Number(share / (BigInt(flight.regions.length) * BigInt(end - start)));
    result.held_cents = flight.budget_cents - result.max_spend_cents;
  }
  out.decision.action = limited ? 'VERIFY_ELIGIBILITY' : 'USE_OFFICIAL_LINK';
  out.decision.reasons = limited ? [...out.drift_flags, 'LIMIT_PAID_PLACEMENT'] : ['POSTING_AND_REGION_MATCH'];
  out.next_action = limited
    ? 'Limit remote copy and targeting to allowed regions. Stop at the earlier of stop_at and recheck_at, then reverify.'
    : 'Use the official link in the listed regions until stop_at. A visible form does not prove successful submission or hiring intent.';
}

export function readGreenhouseBoard(json: string) {
  try {
    const data = JSON.parse(json);
    if (!Array.isArray(data?.jobs) || data.jobs.length > BOARD_LIMIT ||
        data.jobs.some((row: {content?: unknown}) => typeof row?.content === 'string' && row.content.length > 12000))
      throw new Error('Board exceeds limits');
    return { ...parseBoard('greenhouse', data), total: data.meta?.total as unknown };
  } catch {
    reject('INVALID_BOARD', 'Use a public Greenhouse jobs response up to 200 postings and 12000 characters of content per posting.');
  }
}

export function verifyGreenhouse(input: Input, liveBoard?: ReturnType<typeof readGreenhouseBoard>): Output {
  const raw = input.greenhouse!;
  const now = raw.as_of_at ? Date.parse(raw.as_of_at) : Date.now();
  const captured = Date.parse(raw.captured_at);
  if (captured > now || now - captured >= DAY) reject('STALE_BOARD', 'Supply a board captured in the preceding 24 hours.');
  const board = liveBoard ?? readGreenhouseBoard(raw.board_json);
  const jobs = board.jobs;
  const target = input.claimed_job_id?.replace(/^gh-(?=\d+$)/i, '') ?? postingUrlId(input.claimed_apply_url);
  const i = jobs.findIndex(j => j.job_id === target);
  if (raw.detail_json) {
    if (!target || i < 0) reject('UNMATCHED_DETAIL', 'Match the detail to an ID on this board.');
    let detail: OfficialJobRecord;
    try {
      const value = JSON.parse(raw.detail_json);
      if (typeof value?.content === 'string' && value.content.length > 12000) throw new Error('Detail too large');
      detail = parseDetail('greenhouse', value, target);
    } catch { reject('INVALID_DETAIL', 'Check detail posting ID, active status, title and 12000-character content limit.'); }
    const listed = jobs[i]!;
    if (!listed.updated_at || !detail.updated_at || Date.parse(listed.updated_at) !== Date.parse(detail.updated_at) ||
      listed.title !== detail.title || listed.location !== detail.location ||
      ['valid_through', 'apply_url', 'employer_name', 'description_text'].some(k => {
        const key = k as keyof OfficialJobRecord;
        return listed[key] !== undefined && detail[key] !== undefined && listed[key] !== detail[key];
      })) reject('POSTING_VERSION_CONFLICT', 'Refresh the list and detail for the same timestamp, location, URL and deadline.');
    jobs[i] = { ...listed, ...Object.fromEntries(Object.entries(detail).filter(([, v]) => v !== undefined)) };
  }
  if (input.official_page_html) {
    const pages = extractJobsFromCareersHtml(input.official_page_html);
    const page = pages[0], role = jobs[i];
    if (pages.length !== 1 || !page || !role || !role.apply_url || page.apply_url !== role.apply_url ||
        postingUrlId(page.apply_url) !== target || page.job_id && page.job_id !== target || page.title !== role.title ||
        page.employer_name && (role.employer_name ?? input.company_name) && page.employer_name !== (role.employer_name ?? input.company_name))
      reject('POSTING_PAGE_CONFLICT', 'Use the single official JobPosting for this posting ID, title, employer and exact board URL.');
    // datePosted is a publication date. Only dateModified or the identical
    // full description can bind this deadline to the version on the board.
    if (page.modified !== undefined
      ? !role.updated_at || Date.parse(page.modified) !== Date.parse(role.updated_at)
      : !page.description_text || page.description_text !== role.description_text)
      reject('POSTING_VERSION_CONFLICT', 'Check the JobPosting modification time or include the matching job description.');
    if (page.employer_name && !role.employer_name) role.employer_name = page.employer_name;
    if (page.valid_through !== undefined) {
      const deadline = OfficialJobRecordSchema.shape.valid_through.safeParse(page.valid_through);
      if (!deadline.success || !deadline.data || !Number.isFinite(Date.parse(deadline.data)))
        reject('INVALID_CLOSE_TIME', 'Supply a JobPosting with an ISO validThrough date or instant.');
      const close = deadline.data.length === 10 ? deadline.data : new Date(deadline.data).toISOString();
      if (role.valid_through !== undefined && role.valid_through !== close)
        reject('POSTING_VERSION_CONFLICT', 'Public job page and board closing times disagree.');
      role.valid_through = close;
    }
  }
  const complete = board.boardComplete && board.total === jobs.length && jobs.length > 0 &&
    jobs.every(j => postingBoard(j.apply_url)?.token === input.ats_board_token?.toLowerCase());
  const role = jobs[i];
  const scope = { ...input, claimed_title: input.claimed_title ?? role?.title, company_name: input.company_name ?? role?.employer_name };
  const out = evaluateJobBoardVerification({
    input: scope, officialJobs: jobs, verificationSource: liveBoard ? 'greenhouse_api' : 'offline_snapshot',
    boardComplete: complete, cacheHit: false, latencyMs: 0,
  });
  if (input.placement) publication(scope, out, role, captured, now);
  return out;
}
