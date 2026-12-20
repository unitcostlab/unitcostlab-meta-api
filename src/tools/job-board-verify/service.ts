import type { BoundedTtlCache } from '../../core/cache.js';
import { normalizePublicDomain, safePublicFetch, UnsafeTargetError, type SafeFetchResult } from '../../core/safe-http.js';
import { assertHttpUrl } from '../../core/text-extract.js';
import { DomainNotFoundError } from '../cn-us-landed-cost/service.js';
import { boardUrl, detailUrl, parseBoard, parseDetail, type Provider } from './boards.js';
import { evaluateJobBoardVerification, extractJobsFromCareersHtml, postingBoard, postingUrlId } from './engine.js';
import { readGreenhouseBoard, verifyGreenhouse } from './greenhouse-placement.js';
import type { JobBoardVerifyInput, JobBoardVerifyOutput, OfficialJobRecord } from './schema.js';

export type AtsBoardFetcher = (url: string) => Promise<SafeFetchResult>;

export interface CachedAtsBoard {
  source: JobBoardVerifyOutput['meta']['verification_source'];
  jobs: OfficialJobRecord[];
  boardComplete: boolean;
}

export interface JobBoardVerifyServiceDeps {
  fetcher?: AtsBoardFetcher;
  cache?: BoundedTtlCache<CachedAtsBoard>;
}

export interface JobBoardVerifyExecutionResult {
  output: JobBoardVerifyOutput;
  upstreamCostUsd: number;
  responseBytes: number;
}

interface LoadedBoard {
  board: CachedAtsBoard;
  cacheHit: boolean;
  provider?: Provider;
}

const providers: Provider[] = ['greenhouse', 'lever', 'ashby', 'smartrecruiters'];
const source: Record<Provider, CachedAtsBoard['source']> = {
  greenhouse: 'greenhouse_api', lever: 'lever_api', ashby: 'ashby_api', smartrecruiters: 'smartrecruiters_api',
};

function unavailable(message: string) {
  return new DomainNotFoundError('UPSTREAM_UNAVAILABLE', message, 503);
}

export class JobBoardVerifyService {
  private readonly fetcher: AtsBoardFetcher;
  private readonly placementFetcher: AtsBoardFetcher;
  private readonly cache?: BoundedTtlCache<CachedAtsBoard>;

  constructor(deps: JobBoardVerifyServiceDeps = {}) {
    this.placementFetcher = deps.fetcher ?? (url => safePublicFetch(url, {
      timeoutMs: 3500, maxBytes: 384 * 1024, maxRedirects: 0,
      headers: { Accept: 'application/json, text/html', 'Cache-Control': 'no-cache' },
    }));
    this.fetcher = deps.fetcher ?? (url => {
      const host = new URL(url).hostname;
      // Ashby and Lever include all descriptions per board. The derived cache has
      // a tighter limit below, so large bodies only live for one bounded request.
      const inline = host === 'api.ashbyhq.com' || host === 'api.lever.co';
      return safePublicFetch(url, {
        timeoutMs: 4200, maxBytes: inline ? 3 * 1024 * 1024 : 384 * 1024, maxRedirects: 2,
        allowRedirect: (from, to) => normalizePublicDomain(from.hostname) === normalizePublicDomain(to.hostname),
        headers: { Accept: 'application/json, text/html;q=0.8' },
      });
    });
    this.cache = deps.cache;
  }

  // No shared cache, caller URL, board-provided redirect or form submission.
  // Only the public slug and posting number leave the process. The list and
  // detail bracket the page capture, so a revision during capture stops release.
  private async livePlacement(input: JobBoardVerifyInput): Promise<JobBoardVerifyOutput> {
    const token = input.ats_board_token;
    const id = input.claimed_job_id?.replace(/^gh-/i, '');
    if (!input.include_live_lookup || input.ats_provider !== 'greenhouse' ||
        !token || !/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,79}$/.test(token) || !id || !/^[1-9]\d{0,31}$/.test(id))
      throw new DomainNotFoundError('INVALID_PLACEMENT', 'Use an official Greenhouse board token and public numeric job ID.', 400);
    const started = Date.now();
    const capture = async (url: string, type: 'text/html' | 'application/json', limit: number) => {
      const res = await this.placementFetcher(url);
      if (!res.ok || res.status !== 200 || res.truncated || res.finalUrl !== url ||
          res.contentType.split(';')[0]!.trim().toLowerCase() !== type || !res.bodyText.trim() ||
          res.bodyText.length > limit || Buffer.byteLength(res.bodyText) > 384 * 1024 ||
          Date.now() < started || Date.now() - started > 15000)
        throw unavailable('Refresh the official board, page and posting in one complete capture.');
      return res.bodyText;
    };
    try {
      const board_json = await capture(boardUrl('greenhouse', token), 'application/json', 120000);
      const board = readGreenhouseBoard(board_json);
      const role = board.jobs.find(job => job.job_id === id);
      const page = ['job-boards.greenhouse.io', 'boards.greenhouse.io']
        .map(host => 'https://' + host + '/' + token + '/jobs/' + id)
        .find(url => url === role?.apply_url);
      let official_page_html: string | undefined, detail_json: string | undefined;
      if (page && board.boardComplete && board.total === board.jobs.length && role?.updated_at &&
          Date.parse(role.updated_at) <= started && board.jobs.every(j => postingBoard(j.apply_url)?.token === token.toLowerCase())) {
        official_page_html = await capture(page, 'text/html', 120000);
        detail_json = await capture(detailUrl('greenhouse', token, id)!, 'application/json', 60000);
      }
      return verifyGreenhouse({ ...input, official_page_html, greenhouse: {
        captured_at: new Date(started).toISOString(), as_of_at: new Date().toISOString(), board_json, detail_json,
      } }, board);
    } catch (err) {
      if (err instanceof DomainNotFoundError) {
        if (err.httpStatus === 503) throw err;
        throw new DomainNotFoundError(err.code, err.message, 503);
      }
      throw unavailable('Greenhouse placement capture failed. Retry or supply authorized snapshots.');
    }
  }

  private async read(url: string, label: string) {
    try {
      const res = await this.fetcher(url);
      if (res.status === 404) return null;
      if (!res.ok || res.truncated || res.status === 206) {
        throw unavailable(label + ' returned a failed or truncated response (HTTP ' + res.status + '). Supply an official snapshot.');
      }
      return res;
    } catch (err) {
      if (err instanceof UnsafeTargetError) throw new DomainNotFoundError(err.code, err.message, 400);
      if (err instanceof DomainNotFoundError) throw err;
      throw unavailable(label + ' request failed.');
    }
  }

  private async fetchAtsBoard(provider: Provider, token: string): Promise<LoadedBoard | null> {
    const key = 'ats:' + provider + ':' + token;
    const cached = this.cache?.get(key);
    if (cached) return { board: cached, cacheHit: true, provider };
    const res = await this.read(boardUrl(provider, token), provider);
    if (!res) return null;
    let board: CachedAtsBoard;
    try {
      board = { source: source[provider], ...parseBoard(provider, JSON.parse(res.bodyText)) };
    } catch {
      throw unavailable('Unrecognized ' + provider + ' board. Supply an official snapshot.');
    }
    if (res.bodyText.length <= 192 * 1024) this.cache?.set(key, board);
    return { board, cacheHit: false, provider };
  }

  private async fetchCareers(raw: string): Promise<LoadedBoard> {
    let url: string;
    try {
      url = assertHttpUrl(raw, 'company_careers_url');
    } catch (err) {
      if (err instanceof UnsafeTargetError) throw new DomainNotFoundError(err.code, err.message, 400);
      throw err;
    }
    const res = await this.read(url, 'Careers page');
    if (!res) throw new DomainNotFoundError('UNKNOWN_CAREERS_PAGE', 'The supplied careers URL returned 404.', 400);
    const jobs = extractJobsFromCareersHtml(res.bodyText, res.finalUrl);
    if (!jobs.length) throw unavailable('No readable JobPosting on the careers page. Provide a public posting or snapshot.');
    return { board: { source: 'careers_jsonld', jobs, boardComplete: false }, cacheHit: false };
  }

  private async withDetail(loaded: LoadedBoard, token: string, selected: string): Promise<LoadedBoard> {
    const { provider, board } = loaded;
    if (!provider) return loaded;
    const url = detailUrl(provider, token, selected);
    const original = board.jobs.find(j => j.job_id === selected);
    if (!url || (!original && board.boardComplete) ||
      (original?.description_text && (provider === 'greenhouse' || original.apply_url))) return loaded;
    const cacheKey = 'ats-detail:' + url;
    const cached = this.cache?.get(cacheKey)?.jobs[0];
    const cacheHit = loaded.cacheHit && Boolean(cached);
    let detail = cached;
    if (!detail) {
      const res = await this.read(url, provider + ' posting');
      if (!res && !original) return loaded;
      if (!res) throw unavailable('The selected posting disappeared during verification. Refresh the official board.');
      try {
        detail = parseDetail(provider, JSON.parse(res.bodyText), selected);
      } catch {
        throw unavailable('Cannot confirm the selected posting against the official detail record.');
      }
    }
    if (original && (detail.title !== original.title ||
      (original.updated_at && detail.updated_at && original.updated_at !== detail.updated_at &&
        Date.parse(original.updated_at) !== Date.parse(detail.updated_at)) ||
      (original.valid_through !== undefined && detail.valid_through !== undefined && original.valid_through !== detail.valid_through) ||
      (original.apply_url && detail.apply_url && provider === 'greenhouse' && original.apply_url !== detail.apply_url) ||
      (original.location && detail.location && original.location.toLowerCase() !== detail.location.toLowerCase()))) {
      throw unavailable('Posting changed during verification. Refresh the official board.');
    }
    if (!cached) this.cache?.set(cacheKey, { source: board.source, jobs: [detail], boardComplete: false });
    if (!original) return { provider, board: { ...board, jobs: [...board.jobs, detail] }, cacheHit };
    const merged = { ...original, ...Object.fromEntries(Object.entries(detail).filter(([, value]) => value !== undefined)) };
    return { provider, board: { ...board, jobs: board.jobs.map(j => j === original ? merged : j) }, cacheHit };
  }

  async verify(input: JobBoardVerifyInput): Promise<JobBoardVerifyExecutionResult> {
    const start = Date.now();
    const evaluate = ({ board, cacheHit }: LoadedBoard, sourceConflict = false) => evaluateJobBoardVerification({
      input, officialJobs: board.jobs, verificationSource: board.source, boardComplete: board.boardComplete,
      cacheHit, latencyMs: 0, sourceConflict,
    });
    const wrap = (output: JobBoardVerifyOutput) => {
      output.meta.latency_ms = Math.max(0, Date.now() - start);
      return { output, upstreamCostUsd: 0, responseBytes: Buffer.byteLength(JSON.stringify(output)) };
    };
    if (input.greenhouse) return wrap(verifyGreenhouse(input));
    if (input.placement) return wrap(await this.livePlacement(input));
    if (input.official_jobs_snapshot) {
      return wrap(evaluate({ board: { jobs: input.official_jobs_snapshot, source: 'offline_snapshot',
        boardComplete: input.official_board_complete }, cacheHit: false }));
    }
    if (input.official_page_html) {
      const jobs = extractJobsFromCareersHtml(input.official_page_html, input.company_careers_url);
      if (!jobs.length && !input.listing_excerpt?.trim()) {
        throw new DomainNotFoundError('NO_JOB_POSTING', 'Supply a readable JobPosting or structured snapshot.', 400);
      }
      if (jobs.length) return wrap(evaluate({ board: { jobs, source: 'offline_html', boardComplete: false }, cacheHit: false }));
    } else if (input.include_live_lookup) {
      const token = input.ats_board_token;
      if (token && input.ats_provider !== 'careers_page') {
        const hint = postingBoard(input.claimed_apply_url);
        const provider = input.ats_provider !== 'auto' ? input.ats_provider :
          hint && !hint.eu && hint.token === token.toLowerCase() ? hint.provider : undefined;
        const wanted = provider ? [provider] : providers;
        const results = await Promise.allSettled(wanted.map(provider => this.fetchAtsBoard(provider, token)));
        const boards = results.flatMap(result => result.status === 'fulfilled' && result.value ? [result.value] : []);
        const failed = results.find(result => result.status === 'rejected');
        const candidates = boards.map(loaded => ({ loaded, out: evaluate(loaded) }));
        const matched = candidates.filter(item => item.out.matched_official_job);
        const selected = matched[0] ?? candidates.find(item => item.out.decision.action === 'SKIP_EXPIRED') ??
          candidates.find(item => item.loaded.board.jobs.length > 0) ?? candidates[0];
        // A token can belong to different employers at different providers.
        // Never use the first provider's negative result to rule out the others.
        if (selected && matched.length === 1) {
          // An unrelated outage cannot invalidate a complete, ID-bound
          // posting on the requested board. A title alone needs all boards.
          const confirmedPosting = (out: JobBoardVerifyOutput) => {
            const job = out.matched_official_job;
            const board = postingBoard(job?.canonical_apply_url ?? undefined);
            return out.meta.board_complete && out.decision.match_basis === 'JOB_ID' && job?.job_id &&
              board && board.provider === selected.loaded.provider && board.token === token.toLowerCase();
          };
          if (failed && !confirmedPosting(selected.out)) {
            if (input.company_careers_url) return wrap(evaluate(await this.fetchCareers(input.company_careers_url)));
            throw failed.reason;
          }
          const id = selected.out.matched_official_job?.job_id;
          if (!id) return wrap(selected.out);
          const enriched = await this.withDetail(selected.loaded, token, id);
          const verified = enriched === selected.loaded ? selected.out : evaluate(enriched);
          if (failed) {
            if (!confirmedPosting(verified)) throw failed.reason;
            verified.drift_flags.push('OTHER_ATS_UNAVAILABLE');
          }
          return wrap(verified);
        }
        // A partial first page is not a reason to crawl the whole board. When
        // a specific posting was named, resolve only that ID on the same ATS.
        const requestedId = input.claimed_job_id ?? postingUrlId(input.claimed_apply_url);
        if (provider && requestedId && selected && !selected.loaded.board.boardComplete &&
          !selected.loaded.board.jobs.some(job => job.job_id === requestedId)) {
          const enriched = await this.withDetail(selected.loaded, token, requestedId);
          if (enriched !== selected.loaded) return wrap(evaluate(enriched));
        }
        if (input.company_careers_url) return wrap(evaluate(await this.fetchCareers(input.company_careers_url)));
        if (matched.length > 1 && selected) return wrap(evaluate(selected.loaded, true));
        if (failed) throw failed.reason;
        if (selected) {
          if (!provider && selected.out.verdict === 'NOT_FOUND_ON_VERIFIED_BOARD') {
            return wrap(evaluate({ ...selected.loaded, board: { ...selected.loaded.board, boardComplete: false } }));
          }
          return wrap(selected.out);
        }
        if (!input.listing_excerpt?.trim()) throw new DomainNotFoundError('UNKNOWN_ATS_BOARD', 'No public board found for this token.', 400);
      } else if (input.company_careers_url) {
        return wrap(evaluate(await this.fetchCareers(input.company_careers_url)));
      }
    }
    return wrap(evaluate({ board: { source: 'listing_only', jobs: [], boardComplete: false }, cacheHit: false }));
  }
}
