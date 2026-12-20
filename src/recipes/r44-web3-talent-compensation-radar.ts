import { z } from 'zod';
import { createRecipeCallScope, RecipeUpstreamError } from '../core/monid-recipes.js';
import { safePublicFetch } from '../core/safe-http.js';
import {
  asArray,
  asRecord,
  assertMultiSourceQuorum,
  defineRecipe,
  parseAnyNumber,
  pickNumber,
  pickString,
  RecipeMetaSchema,
  RecipeSourceReceiptSchema,
  round2,
  truncateStr,
} from './types.js';

const CAP_USD = 0.09;
const MAX_PAYLOAD_BYTES = 4096;

const inputSchema = z.strictObject({
  company_slug: z.string().trim().toLowerCase().regex(/^[a-z0-9][a-z0-9-]{1,60}$/)
    .describe('Company URL slug for Web3.career and Wellfound job boards (e.g. "coinbase", "uniswap", "anthropic").'),
  role_query: z.string().trim().min(2).max(80)
    .describe('Target engineering or protocol role keyword for Built In US salary benchmarking (e.g. "Solidity Engineer", "Rust Systems Engineer").'),
  github_org: z.string().trim().regex(/^[A-Za-z0-9-]{1,40}$/).optional()
    .describe('Optional public GitHub organization slug to cross-check live open-source repository velocity.'),
  location: z.string().trim().min(2).max(60).optional()
    .describe('Optional US city filter for Built In job search (e.g. "New York", "San Francisco").'),
});

const outputSchema = z.object({
  verdict: z.enum([
    'AGGRESSIVE_FUNDED_HIRING',
    'HEALTHY_COMPETITIVE_BANDS',
    'BELOW_MARKET_OR_SLOW_HIRING',
    'HIRING_FREEZE_SIGNAL',
    'LIMITED_EVIDENCE',
  ]),
  company_slug: z.string(),
  role_query: z.string(),
  summary: z.string(),
  hiring_and_comp: z.object({
    web3_career_open_roles: z.number().int(),
    wellfound_open_roles: z.number().int(),
    builtin_benchmark_roles: z.number().int(),
    company_salary_samples: z.number().int(),
    benchmark_salary_samples: z.number().int(),
    benchmark_median_salary_usd: z.number().int().nullable(),
    median_salary_usd: z.number().int().nullable(),
    p25_salary_usd: z.number().int().nullable(),
    p75_salary_usd: z.number().int().nullable(),
    remote_role_share_pct: z.number().nullable(),
  }),
  org_engineering_health: z.object({
    surf_project_tracked: z.boolean(),
    surf_total_raise_usd: z.number().nullable(),
    github_public_repos: z.number().int().nullable(),
    github_followers: z.number().int().nullable(),
  }),
  sample_roles: z.array(z.string()).max(5),
  limitations: z.array(z.string()).max(6),
  sources: z.array(RecipeSourceReceiptSchema).max(8),
  meta: RecipeMetaSchema,
});

function extractSalaries(rows: Record<string, unknown>[]): number[] {
  const out: number[] = [];
  for (const r of rows) {
    const currency = pickString(r, ['currency', 'salary_currency']) ?? pickString(asRecord(r.compensation), ['currency']);
    if (currency && currency.toUpperCase() !== 'USD') continue;
    const directMin = pickNumber(r, ['salary_min', 'min_salary', 'compensation_min', 'minSalary']);
    const directMax = pickNumber(r, ['salary_max', 'max_salary', 'compensation_max', 'maxSalary']);
    if (directMin !== null && directMax !== null && directMin >= 40_000 && directMin <= directMax && directMax <= 900_000) {
      out.push(Math.round((directMin + directMax) / 2));
      continue;
    }
    const single = pickNumber(r, ['salary', 'compensation', 'annual_salary']);
    if (single !== null && single >= 40_000 && single <= 900_000) {
      out.push(Math.round(single));
      continue;
    }
    const compRec = asRecord(r.compensation) ?? asRecord(r.salary);
    if (compRec) {
      const cMin = pickNumber(compRec, ['min', 'minSalary', 'min_salary', 'low']);
      const cMax = pickNumber(compRec, ['max', 'maxSalary', 'max_salary', 'high']);
      if (cMin !== null && cMax !== null && cMin >= 40_000 && cMin <= cMax && cMax <= 900_000) {
        out.push(Math.round((cMin + cMax) / 2));
        continue;
      }
      const cSingle = pickNumber(compRec, ['amount', 'value', 'annual', 'base']);
      if (cSingle !== null && cSingle >= 40_000 && cSingle <= 900_000) {
        out.push(Math.round(cSingle));
        continue;
      }
    }
    const raw = pickString(r, ['salary', 'salary_range', 'compensation', 'compensation_text']);
    if (raw) {
      const matches = [...raw.matchAll(/\$?\s*(\d{2,3}(?:,\d{3})|\d{5,6}|\d{2,3}(?:\.\d+)?\s*[kK])\b/g)]
        .map((m) => parseAnyNumber(m[1]))
        .filter((v): v is number => v !== null && v >= 40_000 && v <= 900_000);
      if (matches.length > 0) {
        out.push(Math.round(matches.reduce((a, b) => a + b, 0) / matches.length));
      }
    }
  }
  return out.sort((a, b) => a - b);
}

export const r44 = defineRecipe({
  id: 'R44',
  slug: 'web3-talent-compensation-radar',
  mcpName: 'scan_web3_talent_comp_radar',
  shortLabel: 'Web3/AI Comp Radar',
  title: 'Web3 & AI Engineering Compensation & Hiring Health Radar',
  domain: 'Web3 & AI Technical Talent Intelligence',
  audience: 'Engineering leaders, technical recruiters, and senior Web3/AI job candidates',
  matrixGroup: 'devops-software',
  creditsPerCall: 45,
  upstreamCostCapUsd: CAP_USD,
  latencyTarget: '4–16s live Web3.career × Wellfound × Built In × Surf × GitHub',
  maxPayloadBytes: MAX_PAYLOAD_BYTES,
  tags: ['recipes', 'pro', 'web3', 'talent', 'compensation', 'wellfound', 'builtin', 'surf'],
  requiredIngredients: ['web3_career_company_jobs', 'wellfound_company_jobs', 'builtin_search_jobs', 'surf_project_detail'],
  optionalIngredients: [],
  freeSources: ['GitHub Public Organization API'],
  description: 'Benchmarks Web3 and AI engineering roles by fusing Web3.career and Wellfound company openings, Built In US salary bands, Surf funding/project health and GitHub org activity.',
  inputExample: {
    company_slug: 'coinbase',
    role_query: 'Rust Engineer',
    github_org: 'coinbase',
  },
  inputSchema,
  outputSchema,
  discoverability: {
    slug: 'web3-talent-compensation-radar',
    mcpName: 'scan_web3_talent_comp_radar',
    useWhen: 'Use when benchmarking Web3 or AI engineering salary bands, remote mix and hiring velocity for a specific startup or protocol.',
    minimumInput: 'Requires company_slug and role_query (optional github_org, location).',
    valueAndOutput: 'Reports Web3.career and Wellfound employer pay separately from Built In market benchmarks.',
    scopeBoundary: 'Not for broad general-enterprise Glassdoor culture reviews or executive background checks.',
    llmsRoutingTask: 'Benchmark Web3 and AI engineering salaries and hiring velocity across Web3.career, Wellfound, Built In, Surf and GitHub',
    registryTitle: 'Web3 & AI Engineering Comp & Hiring Radar | UnitCostLab',
    registryDescription: 'Web3.career × Wellfound × Built In × Surf × GitHub engineering comp radar — $0.45/call.',
  },
  async execute(runtime, input) {
    if (!runtime.recipeRunner) {
      throw new RecipeUpstreamError('Monid recipe runner is not configured.');
    }
    const startedAt = Date.now();
    const fetcher = runtime.recipePublicFetcher ?? safePublicFetch;
    const scope = createRecipeCallScope({
      runner: runtime.recipeRunner,
      cache: runtime.recipeCache,
      maxUpstreamCostUsd: CAP_USD,
    });

    const ghOrg = input.github_org ?? input.company_slug;
    const ghPromise = fetcher(`https://api.github.com/orgs/${encodeURIComponent(ghOrg)}`, {
      timeoutMs: 4000,
      headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'UnitCostLab' },
    })
      .then((res) => {
        if (!res.ok) return null;
        const parsed = asRecord(JSON.parse(res.bodyText));
        if (!parsed || res.truncated || pickNumber(parsed, ['public_repos', 'followers']) === null) return null;
        if (typeof parsed.login === 'string' && parsed.login.toLowerCase() !== ghOrg.toLowerCase()) return null;
        scope.recordSource({ source: 'github:public_org_api', kind: 'official_live', status: 'OK', cost_usd: 0, fetched_at: new Date().toISOString() });
        return {
          repos: pickNumber(parsed, ['public_repos']),
          followers: pickNumber(parsed, ['followers']),
        };
      })
      .catch(() => null);

    const [w3Res, wfRes, biRes, surfRes, ghInfo] = await Promise.all([
      scope.callMonid('web3_career_company_jobs', { company_slug: input.company_slug, page: 1 }, { required: false }),
      scope.callMonid('wellfound_company_jobs', { company_slug: input.company_slug }, { required: false }),
      scope.callMonid(
        'builtin_search_jobs',
        { query: input.role_query, ...(input.location ? { location: input.location } : {}), page: 1 },
        { required: false },
      ),
      scope.callMonid('surf_project_detail', { q: input.company_slug }, { required: false }),
      ghPromise,
    ]);

    if (!w3Res && !wfRes && !biRes && !surfRes) {
      throw new RecipeUpstreamError('All live Web3.career, Wellfound, Built In and Surf talent feeds failed ($0.00 charged).');
    }
    assertMultiSourceQuorum(scope, 2, 'R44 web3-talent-compensation-radar');

    const toRows = (val: unknown): Record<string, unknown>[] => {
      const rec = asRecord(val);
      const inner = asRecord(rec?.data);
      return asArray(
        inner?.jobs ?? inner?.listings ?? inner?.results ?? rec?.jobs ?? rec?.listings ?? rec?.results ?? rec?.data ?? val,
      )
        .map(asRecord)
        .filter((r): r is Record<string, unknown> => Boolean(r));
    };

    const normalize = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');
    const matchesCompany = (row: Record<string, unknown>) => {
      const name = pickString(row, ['company_slug', 'company', 'company_name', 'employer'])
        ?? pickString(asRecord(row.company), ['slug', 'name']);
      return !name || normalize(name) === normalize(input.company_slug);
    };
    const w3Rows = toRows(w3Res?.value).filter(matchesCompany);
    const wfRows = toRows(wfRes?.value).filter(matchesCompany);
    const biRows = toRows(biRes?.value);
    const allJobRows = [...w3Rows, ...wfRows];
    const salaries = extractSalaries(allJobRows);
    const benchmark = extractSalaries(biRows);

    const pickPct = (sorted: number[], p: number): number | null => {
      if (!sorted.length) return null;
      const idx = (sorted.length - 1) * p;
      const lower = sorted[Math.floor(idx)]!;
      return Math.round(lower + (sorted[Math.ceil(idx)]! - lower) * (idx - Math.floor(idx)));
    };
    const medSal = pickPct(salaries, 0.5);
    const p25Sal = pickPct(salaries, 0.25);
    const p75Sal = pickPct(salaries, 0.75);

    const remoteMatches = allJobRows.filter((r) => {
      if (r.remote === true || r.is_remote === true) return true;
      const locNames = asArray(r.locationNames).map(String).join(' ');
      const txt = `${pickString(r, ['location', 'work_type', 'remote', 'title']) ?? ''} ${locNames}`;
      return /\b(remote|anywhere|distributed)\b/i.test(txt);
    }).length;
    const remoteShare = allJobRows.length > 0 ? round2((remoteMatches / allJobRows.length) * 100) : null;

    const project = asRecord(asRecord(surfRes?.value)?.data) ?? asRecord(surfRes?.value);
    const identity = pickString(project, ['project_slug', 'slug', 'project_name', 'name']);
    const sObj = identity && normalize(identity) === normalize(input.company_slug) ? project : null;
    const surfTracked = Boolean(
      sObj && (pickString(sObj, ['name', 'slug', 'id', 'project_name', 'project_slug', 'project_id']) || Object.keys(sObj).length > 1),
    );
    const surfRaise = pickNumber(sObj, ['total_raise', 'total_funding_usd', 'funding_total_usd', 'funding_usd'])
      ?? pickNumber(asRecord(sObj?.funding), ['total_raise', 'total_raised', 'total_funding_usd'])
      ?? pickNumber(asRecord(sObj?.fundraising), ['total_raise', 'total_raised']);

    const companyRoles = w3Rows.length + wfRows.length;
    let verdict: z.infer<typeof outputSchema>['verdict'] = 'HEALTHY_COMPETITIVE_BANDS';
    if (allJobRows.length === 0) {
      verdict = 'LIMITED_EVIDENCE';
    } else if (salaries.length === 0) {
      verdict = 'LIMITED_EVIDENCE';
    } else if (companyRoles >= 8 && ((medSal ?? 0) >= 165_000 || (surfRaise ?? 0) >= 20_000_000)) {
      verdict = 'AGGRESSIVE_FUNDED_HIRING';
    } else if (medSal !== null && medSal < 130_000) {
      verdict = 'BELOW_MARKET_OR_SLOW_HIRING';
    }

    const sampleRoles = [...w3Rows.slice(0, 2), ...wfRows.slice(0, 3)]
      .map((r) => pickString(r, ['title', 'role', 'position', 'name']))
      .filter((t): t is string => Boolean(t))
      .slice(0, 5)
      .map((t) => truncateStr(t, 80));

    const limitations: string[] = [];
    if (allJobRows.length === 0) {
      limitations.push('Zero target-company job listings. Market samples cannot establish company pay or a hiring freeze.');
    } else if (salaries.length === 0) {
      limitations.push('Zero disclosed USD salary samples found across sampled job listings; compensation competitiveness cannot be certified (equity/token grants excluded).');
    }
    if (!ghInfo) limitations.push(`GitHub public org "${ghOrg}" returned no public profile; pass explicit github_org if different from slug.`);

    const summary = truncateStr(
      `${input.company_slug} / "${input.role_query}": ${verdict}. Roles: Web3.career=${w3Rows.length}, Wellfound=${wfRows.length}, BuiltIn=${biRows.length}; median pay=${medSal ? `$${medSal.toLocaleString()}` : 'n/a'}, remote=${remoteShare ?? 'n/a'}%.`,
      360,
    );

    const output = outputSchema.parse({
      verdict,
      company_slug: input.company_slug,
      role_query: input.role_query,
      summary,
      hiring_and_comp: {
        web3_career_open_roles: w3Rows.length,
        wellfound_open_roles: wfRows.length,
        builtin_benchmark_roles: biRows.length,
        company_salary_samples: salaries.length,
        benchmark_salary_samples: benchmark.length,
        benchmark_median_salary_usd: pickPct(benchmark, 0.5),
        median_salary_usd: medSal,
        p25_salary_usd: p25Sal,
        p75_salary_usd: p75Sal,
        remote_role_share_pct: remoteShare,
      },
      org_engineering_health: {
        surf_project_tracked: surfTracked,
        surf_total_raise_usd: surfRaise !== null ? round2(surfRaise) : null,
        github_public_repos: ghInfo?.repos !== null && ghInfo?.repos !== undefined ? Math.round(ghInfo.repos) : null,
        github_followers: ghInfo?.followers !== null && ghInfo?.followers !== undefined ? Math.round(ghInfo.followers) : null,
      },
      sample_roles: sampleRoles,
      limitations: limitations.slice(0, 6),
      sources: scope.receipts.slice(0, 8),
      meta: {
        recipe_id: 'R44',
        schema_version: '1.0',
        generated_at: new Date().toISOString(),
        latency_ms: Math.max(0, Date.now() - startedAt),
        upstream_cost_usd: scope.upstreamCostUsd,
        upstream_cost_cap_usd: CAP_USD,
        cache_hits: scope.cacheHits,
        sources_succeeded: scope.receipts.filter((r) => r.status === 'OK' || r.status === 'CACHED').length,
        sources_total: scope.receipts.length,
      },
    });

    return {
      output,
      upstreamCostUsd: scope.upstreamCostUsd,
      responseBytes: Buffer.byteLength(JSON.stringify(output), 'utf8'),
    };
  },
});
