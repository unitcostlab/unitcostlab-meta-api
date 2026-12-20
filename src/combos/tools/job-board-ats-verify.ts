import { z } from 'zod';
import { ComboUpstreamError, measureJsonBytes, roundNum } from '../orchestrator.js';
import type { ComboToolModule } from '../types.js';

const AggregatedPostingSchema = z.object({
  id: z.string().max(120).optional(),
  title: z.string().min(2).max(200),
  company: z.string().min(1).max(120).optional(),
  location: z.string().max(120).optional(),
  source_board: z.string().max(60).optional(),
});

const InputBaseSchema = z.object({
  ats_provider: z.enum(['greenhouse', 'lever', 'ashby']).describe('Employer official ATS platform'),
  board_token: z
    .string()
    .regex(/^[a-z0-9._-]{2,80}$/i, 'Board token must be alphanumeric with . _ - only (e.g. "airbnb", "cloudflare", "linear")')
    .describe('Employer public ATS board slug/token'),
  aggregated_postings: z
    .array(AggregatedPostingSchema)
    .min(1)
    .max(50)
    .optional()
    .describe('Aggregated job board postings to verify against the live official ATS'),
  monid_job_query: z
    .object({
      keywords: z.string().min(2).max(120),
      location: z.string().max(100).optional(),
    })
    .optional()
    .describe('Optional live Monid litescrape:/linkedin/jobs query if aggregated_postings is omitted (requires Monid gateway)'),
});

const InputSchema = InputBaseSchema.superRefine((val, ctx) => {
  if (!val.aggregated_postings && !val.monid_job_query) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: 'Provide aggregated_postings (zero upstream cost) or monid_job_query.',
    });
  }
});

interface OfficialJob {
  id: string;
  title: string;
  location: string;
  url: string | null;
  tokens: Set<string>;
}

const TITLE_STOPWORDS = new Set(['senior', 'sr', 'jr', 'junior', 'staff', 'lead', 'principal', 'the', 'and', 'for', 'of', 'in', 'at', 'to', 'a', 'an', 'ii', 'iii', 'iv']);

function tokenizeRole(text: string): Set<string> {
  return new Set(
    text
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, ' ')
      .split(' ')
      .filter((t) => t.length >= 2 && !TITLE_STOPWORDS.has(t)),
  );
}

function jaccardSet(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let shared = 0;
  for (const t of a) if (b.has(t)) shared += 1;
  return shared / (a.size + b.size - shared);
}

function parseAtsJobs(provider: 'greenhouse' | 'lever' | 'ashby', data: unknown): OfficialJob[] {
  if (provider === 'greenhouse') {
    const jobs = ((data as { jobs?: Array<Record<string, unknown>> })?.jobs ?? []);
    return jobs.map((j) => {
      const title = String(j.title ?? '');
      const loc = String((j.location as { name?: string } | undefined)?.name ?? '');
      return {
        id: String(j.id ?? ''),
        title,
        location: loc,
        url: typeof j.absolute_url === 'string' ? j.absolute_url : null,
        tokens: tokenizeRole(title),
      };
    });
  }
  if (provider === 'lever') {
    const jobs = Array.isArray(data) ? (data as Array<Record<string, unknown>>) : [];
    return jobs.map((j) => {
      const title = String(j.text ?? '');
      const cats = (j.categories as { location?: string } | undefined) ?? {};
      return {
        id: String(j.id ?? ''),
        title,
        location: String(cats.location ?? ''),
        url: typeof j.hostedUrl === 'string' ? j.hostedUrl : null,
        tokens: tokenizeRole(title),
      };
    });
  }
  // ashby
  const jobs = ((data as { jobs?: Array<Record<string, unknown>> })?.jobs ?? []);
  return jobs.map((j) => {
    const title = String(j.title ?? '');
    return {
      id: String(j.id ?? ''),
      title,
      location: String(j.location ?? ''),
      url: typeof j.jobUrl === 'string' ? j.jobUrl : null,
      tokens: tokenizeRole(title),
    };
  });
}

export const jobBoardAtsVerifyTool: ComboToolModule<z.infer<typeof InputSchema>> = {
  slug: 'job-board-ats-verify',
  routePath: '/v1/combos/job-board-ats-verify',
  mcpName: 'job_board_ats_verify',
  title: 'Job Board Ghost-Job Reality Check vs. Official Employer ATS',
  titleZh: '招聘聚合幽灵岗核验（直连雇主官方 Greenhouse/Lever/Ashby ATS）',
  group: 'jobs-hr-intel',
  breadth: 'BROAD',
  operator: 'R1_TRUTH_VS_CLAIM',
  entityKey: 'job_posting',
  creditsPerCall: 5,
  priceUsd: 0.05,
  upstreamCostCapUsd: 0.008,
  latencyTarget: '500-2200ms',
  openWorldHint: true,
  description:
    'Fetches live official job openings from Greenhouse, Lever, or Ashby public ATS APIs and reconciles aggregated board postings (caller-supplied or via Monid) into POSSIBLE_MATCH, AMBIGUOUS, or UNCONFIRMED to filter stale ghost jobs.',
  cognitiveGap:
    'Third-party job boards frequently keep expired or renamed requisitions listed weeks after the employer closed them on their official ATS.',
  sourcesSummary: ['Greenhouse / Lever / Ashby Official Public ATS ($0)', 'Optional Monid litescrape:/linkedin/jobs ($0.00015)'],
  tags: ['jobs', 'ghost-job', 'ats', 'greenhouse', 'lever', 'ashby', 'recruiting'],
  searchKeywords: ['jobs', 'ghost job', 'stale', 'linkedin', 'greenhouse', 'lever', 'ashby', 'ats', '招聘', '幽灵岗', '官网', '岗位'],
  inputBaseSchema: InputBaseSchema,
  inputSchema: InputSchema,
  inputExample: {
    ats_provider: 'greenhouse',
    board_token: 'airbnb',
    aggregated_postings: [
      { title: 'Software Engineer', location: 'San Francisco', source_board: 'linkedin' },
      { title: 'Chief Lunar Agriculture Officer', location: 'Moon', source_board: 'indeed' },
    ],
  },
  outputExample: {
    ats_provider: 'greenhouse',
    board_token: 'airbnb',
    official_openings_count: 180,
    matched_count: 1,
    unconfirmed_count: 1,
  },
  scenarios: [
    {
      taskSlug: 'verify-aggregated-jobs-against-greenhouse-ats',
      title: 'Verify whether aggregated job board listings are still live on employer Greenhouse ATS',
      searchIntentQuery: 'check if job posting is a ghost job against official Greenhouse ATS',
      summary: 'Reconciles third-party job listings against live Greenhouse, Lever, or Ashby boards without fabricating closures.',
      payload: {
        ats_provider: 'greenhouse',
        board_token: 'airbnb',
        aggregated_postings: [
          { title: 'Software Engineer', location: 'San Francisco', source_board: 'linkedin' },
          { title: 'Chief Lunar Agriculture Officer', location: 'Moon', source_board: 'indeed' },
        ],
      },
    },
  ],
  async execute(input, ctx) {
    const token = input.board_token.trim();
    const atsUrl =
      input.ats_provider === 'greenhouse'
        ? `https://boards-api.greenhouse.io/v1/boards/${encodeURIComponent(token)}/jobs`
        : input.ats_provider === 'lever'
          ? `https://api.lever.co/v0/postings/${encodeURIComponent(token)}?mode=json`
          : `https://api.ashbyhq.com/posting-api/job-board/${encodeURIComponent(token)}`;

    const guard = ctx.createCostGuard(this.upstreamCostCapUsd, this.priceUsd);
    const atsRes = await ctx.fetchJson(atsUrl, {
      cacheKey: `combo:ats:${input.ats_provider}:${token.toLowerCase()}`,
      cacheTtlMs: 30 * 60 * 1000,
      maxBytes: 2_000_000,
    });

    if (!atsRes.ok) {
      throw new ComboUpstreamError(
        'OFFICIAL_ATS_UNAVAILABLE',
        `Official ${input.ats_provider} board "${token}" failed (${atsRes.error ?? atsRes.status}). Zero charge applied.`,
      );
    }

    const officialJobs = parseAtsJobs(input.ats_provider, atsRes.data);
    let postings = input.aggregated_postings ?? [];

    if (postings.length === 0 && input.monid_job_query) {
      if (!ctx.runMonid) {
        throw new ComboUpstreamError(
          'MONID_GATEWAY_NOT_CONFIGURED',
          'monid_job_query requires MONID_API_KEY, or pass aggregated_postings directly ($0 upstream). Zero charge applied.',
        );
      }
      const mRes = await ctx.runMonid(
        {
          provider: 'litescrape',
          endpoint: '/linkedin/jobs',
          input: {
            q: input.monid_job_query.keywords,
            location: input.monid_job_query.location ?? '',
          },
          maxCostUsd: 0.001,
          tag: 'job_board_ats_verify',
        },
        guard,
      );
      if (!mRes.ok) {
        throw new ComboUpstreamError('MONID_JOBS_FETCH_FAILED', mRes.error ?? 'Monid LinkedIn jobs call failed.');
      }
      const nested = (mRes.output as { data?: { items?: unknown[] } })?.data?.items;
      const rawJobs = Array.isArray(nested) ? nested : Array.isArray(mRes.output)
        ? mRes.output
        : ((mRes.output as { jobs?: unknown[]; results?: unknown[] })?.jobs ??
            (mRes.output as { results?: unknown[] })?.results ??
            []);
      postings = (rawJobs as Array<Record<string, unknown>>).slice(0, 30).map((r, i) => ({
        id: String(r.id ?? i),
        title: String(r.title ?? r.jobTitle ?? ''),
        company: typeof r.company === 'string' ? r.company : undefined,
        location: typeof r.location === 'string' ? r.location : undefined,
        source_board: 'linkedin_via_monid',
      })).filter((p) => p.title.length >= 2);
      if (!postings.length) throw new ComboUpstreamError('MONID_JOBS_NO_DATA', 'No usable job records in upstream response.');
    }

    const reconciled = postings.map((posting) => {
      const pTokens = tokenizeRole(posting.title);
      const locLower = (posting.location ?? '').toLowerCase().trim();
      const locCity = locLower.split(',')[0]?.trim() ?? '';

      let best: { job: OfficialJob; score: number; locBonus: boolean } | null = null;
      let secondScore = 0;

      for (const oj of officialJobs) {
        const exactTitle = oj.title.trim().toLowerCase() === posting.title.trim().toLowerCase();
        const jac = exactTitle ? 1.0 : jaccardSet(pTokens, oj.tokens);
        const locMatch = Boolean(locCity && oj.location.toLowerCase().includes(locCity));
        const score = exactTitle ? 1.0 : Math.min(0.99, jac + (locMatch ? 0.12 : 0));
        if (!best || score > best.score) {
          if (best) secondScore = best.score;
          best = { job: oj, score, locBonus: locMatch };
        } else if (score > secondScore) {
          secondScore = score;
        }
      }

      let status: 'POSSIBLE_MATCH' | 'AMBIGUOUS' | 'UNCONFIRMED';
      if (best && best.score >= 0.72) {
        status = 'POSSIBLE_MATCH';
      } else if (best && best.score >= 0.45) {
        status = 'AMBIGUOUS';
      } else {
        status = 'UNCONFIRMED';
      }

      return {
        aggregated_title: posting.title,
        aggregated_location: posting.location ?? null,
        source_board: posting.source_board ?? null,
        status,
        match_score: best ? roundNum(best.score, 2) : 0,
        best_official_match:
          best && best.score >= 0.45
            ? {
                official_id: best.job.id,
                official_title: best.job.title,
                official_location: best.job.location,
                official_url: best.job.url,
                location_aligned: best.locBonus,
              }
            : null,
      };
    });

    const matchedCount = reconciled.filter((r) => r.status === 'POSSIBLE_MATCH').length;
    const ambiguousCount = reconciled.filter((r) => r.status === 'AMBIGUOUS').length;
    const unconfirmedCount = reconciled.filter((r) => r.status === 'UNCONFIRMED').length;

    const output = {
      ats_provider: input.ats_provider,
      board_token: token,
      official_openings_count: officialJobs.length,
      postings_checked: reconciled.length,
      matched_count: matchedCount,
      ambiguous_count: ambiguousCount,
      unconfirmed_count: unconfirmedCount,
      unconfirmed_rate_pct: reconciled.length > 0 ? roundNum((unconfirmedCount / reconciled.length) * 100, 1) : 0,
      results: reconciled,
      refusal_boundary:
        'UNCONFIRMED means no close match was found on this public ATS board snapshot—it never certifies a requisition is legally closed (employers may host roles on regional sub-boards or internal links). Zero candidate PII.',
      meta: {
        operator: 'R1_TRUTH_VS_CLAIM',
        upstream_cost_usd: guard.totalSpentUsd,
        evaluated_at: ctx.nowIso(),
      },
    };

    return {
      output,
      upstreamCostUsd: guard.totalSpentUsd,
      responseBytes: measureJsonBytes(output),
    };
  },
};
