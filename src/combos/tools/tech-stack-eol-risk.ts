import { z } from 'zod';
import { ComboUpstreamError, measureJsonBytes } from '../orchestrator.js';
import type { ComboToolModule } from '../types.js';

const RuntimeItemSchema = z.object({
  product: z
    .string()
    .regex(/^[a-z0-9._-]+$/i, 'Product slug must match endoflife.date slug (e.g. nodejs, python, postgresql, ubuntu)')
    .describe('endoflife.date product slug'),
  cycle: z
    .string()
    .min(1)
    .max(32)
    .describe('Major/minor version cycle (e.g. "18", "3.9", "14", "22.04")'),
});

const PackageItemSchema = z.object({
  ecosystem: z.enum(['npm', 'pypi']),
  name: z.string().min(1).max(120),
});

const InputBaseSchema = z.object({
  runtimes: z
    .array(RuntimeItemSchema)
    .min(1)
    .max(8)
    .describe('List of 1-8 runtimes/frameworks/OS versions to audit against endoflife.date'),
  packages: z
    .array(PackageItemSchema)
    .max(6)
    .optional()
    .describe('Optional npm or PyPI packages to check for deprecation or yanked status'),
  warning_window_days: z
    .number()
    .int()
    .min(30)
    .max(730)
    .default(180)
    .describe('Flag UPCOMING_EOL if security EOL falls within this many days'),
});

interface EolCycleRecord {
  cycle: string | number;
  releaseDate?: string;
  eol?: string | boolean;
  latest?: string;
  lts?: string | boolean;
  support?: string | boolean;
}

function normalizeCyclePrefix(cycle: string): string {
  return cycle.trim().replace(/^v/i, '');
}

function matchCycle(records: EolCycleRecord[], requested: string): EolCycleRecord | undefined {
  const norm = normalizeCyclePrefix(requested);
  const exact = records.find((r) => String(r.cycle).toLowerCase() === norm.toLowerCase());
  if (exact) return exact;
  // Match major.minor prefix (e.g. "3.9.18" -> "3.9", "18.20.1" -> "18")
  const parts = norm.split('.');
  if (parts.length >= 2) {
    const majMin = `${parts[0]}.${parts[1]}`;
    const byMajMin = records.find((r) => String(r.cycle) === majMin);
    if (byMajMin) return byMajMin;
  }
  if (parts[0]) {
    return records.find((r) => String(r.cycle) === parts[0]);
  }
  return undefined;
}

export const techStackEolRiskTool: ComboToolModule<z.infer<typeof InputBaseSchema>> = {
  slug: 'tech-stack-eol-risk',
  routePath: '/v1/combos/tech-stack-eol-risk',
  mcpName: 'tech_stack_eol_risk',
  title: 'Runtime & Dependency End-of-Life (EOL) & Tutorial Freshness Audit',
  titleZh: '技术栈与老教程运行时 EOL 生命周期过时风险审计',
  group: 'dev-research-ops',
  breadth: 'BROAD',
  operator: 'R7_TEMPORAL_LIFECYCLE',
  entityKey: 'oss_package',
  creditsPerCall: 4,
  priceUsd: 0.04,
  upstreamCostCapUsd: 0.005,
  latencyTarget: '300-1500ms',
  openWorldHint: true,
  description:
    'Audits up to 8 runtimes/databases/OS cycles (e.g. nodejs, python, postgresql, ubuntu, react) against official endoflife.date schedules plus optional npm/PyPI registry deprecation metadata to surface hidden End-of-Life security cutoffs.',
  cognitiveGap:
    'AI-generated Dockerfiles, tutorials, and legacy repos routinely pin runtimes whose security patches quietly ended months ago.',
  sourcesSummary: ['endoflife.date Public API ($0)', 'npm Registry API ($0)', 'PyPI JSON API ($0)'],
  tags: ['eol', 'endoflife', 'devsecops', 'runtime', 'nodejs', 'python', 'upgrade'],
  searchKeywords: ['eol', 'endoflife', 'nodejs', 'python', 'postgres', 'ubuntu', 'runtime', 'deprecated', 'tutorial', '生命周期', '过时', '停止维护'],
  inputBaseSchema: InputBaseSchema,
  inputSchema: InputBaseSchema,
  inputExample: {
    runtimes: [
      { product: 'nodejs', cycle: '18' },
      { product: 'python', cycle: '3.9' },
      { product: 'nodejs', cycle: '22' },
    ],
    packages: [{ ecosystem: 'npm', name: 'request' }],
    warning_window_days: 180,
  },
  outputExample: {
    overall_verdict: 'CRITICAL_EOL_DETECTED',
    critical_eol_count: 2,
    upcoming_eol_count: 0,
  },
  scenarios: [
    {
      taskSlug: 'audit-docker-runtime-eol-risk',
      title: 'Check Node.js, Python & PostgreSQL versions for past or upcoming End-of-Life',
      searchIntentQuery: 'check runtime versions for end of life EOL security cutoff',
      summary: 'Flags expired or soon-to-expire runtimes and deprecated npm/PyPI packages before deploying or copying tutorials.',
      payload: {
        runtimes: [
          { product: 'nodejs', cycle: '18' },
          { product: 'python', cycle: '3.9' },
          { product: 'nodejs', cycle: '22' },
        ],
        packages: [{ ecosystem: 'npm', name: 'request' }],
      },
    },
  ],
  async execute(input, ctx) {
    const nowMs = Date.parse(ctx.nowIso());
    const uniqueProducts = Array.from(new Set(input.runtimes.map((r) => r.product.toLowerCase())));

    const productResponses = await Promise.all(
      uniqueProducts.map(async (prod) => {
        const res = await ctx.fetchJson(`https://endoflife.date/api/${encodeURIComponent(prod)}.json`, {
          cacheKey: `combo:eol:${prod}`,
          cacheTtlMs: 12 * 60 * 60 * 1000,
        });
        return { prod, res };
      }),
    );

    const anyReachable = productResponses.some((p) => p.res.ok || p.res.status === 404);
    if (!anyReachable) {
      throw new ComboUpstreamError('ENDOFLIFE_API_UNAVAILABLE', 'endoflife.date API did not respond. Zero charge applied.');
    }

    const eolByProduct = new Map<string, EolCycleRecord[]>();
    for (const { prod, res } of productResponses) {
      if (res.ok && Array.isArray(res.data)) {
        eolByProduct.set(prod, res.data as EolCycleRecord[]);
      }
    }

    const runtimeAudits = input.runtimes.map((item) => {
      const prod = item.product.toLowerCase();
      const cycles = eolByProduct.get(prod);
      if (!cycles) {
        return {
          product: prod,
          requested_cycle: item.cycle,
          status: 'UNKNOWN_PRODUCT' as const,
          eol_date: null,
          days_until_eol: null,
          latest_patch_in_cycle: null,
          recommended_active_cycle: null,
        };
      }

      const activeRecommendation = cycles.find((c) => {
        if (c.eol === false) return true;
        if (typeof c.eol === 'string') {
          const t = Date.parse(c.eol);
          return Number.isFinite(t) && t > nowMs;
        }
        return false;
      });

      const matched = matchCycle(cycles, item.cycle);
      if (!matched) {
        return {
          product: prod,
          requested_cycle: item.cycle,
          status: 'UNKNOWN_CYCLE' as const,
          eol_date: null,
          days_until_eol: null,
          latest_patch_in_cycle: null,
          recommended_active_cycle: activeRecommendation ? String(activeRecommendation.cycle) : null,
        };
      }

      let status: 'CRITICAL_EOL' | 'UPCOMING_EOL' | 'SUPPORTED';
      let daysUntilEol: number | null = null;
      let eolDateStr: string | null = null;

      if (matched.eol === true) {
        status = 'CRITICAL_EOL';
      } else if (matched.eol === false || matched.eol === undefined) {
        status = 'SUPPORTED';
      } else {
        eolDateStr = matched.eol;
        const eolMs = Date.parse(matched.eol);
        if (Number.isFinite(eolMs)) {
          daysUntilEol = Math.floor((eolMs - nowMs) / (24 * 60 * 60 * 1000));
          if (daysUntilEol < 0) status = 'CRITICAL_EOL';
          else if (daysUntilEol <= input.warning_window_days) status = 'UPCOMING_EOL';
          else status = 'SUPPORTED';
        } else {
          status = 'SUPPORTED';
        }
      }

      return {
        product: prod,
        requested_cycle: item.cycle,
        matched_cycle: String(matched.cycle),
        status,
        eol_date: eolDateStr,
        days_until_eol: daysUntilEol,
        latest_patch_in_cycle: matched.latest ?? null,
        is_lts: Boolean(matched.lts),
        recommended_active_cycle: activeRecommendation ? String(activeRecommendation.cycle) : null,
      };
    });

    const packageAudits = await Promise.all(
      (input.packages ?? []).map(async (pkg) => {
        if (pkg.ecosystem === 'npm') {
          const res = await ctx.fetchJson(`https://registry.npmjs.org/${encodeURIComponent(pkg.name)}/latest`, {
            cacheKey: `combo:npm:latest:${pkg.name}`,
            cacheTtlMs: 6 * 60 * 60 * 1000,
          });
          if (!res.ok) {
            return { ecosystem: 'npm', name: pkg.name, status: res.status === 404 ? 'NOT_FOUND' : 'UNAVAILABLE', latest_version: null, deprecated_notice: null };
          }
          const d = res.data as { version?: string; deprecated?: string };
          return {
            ecosystem: 'npm',
            name: pkg.name,
            status: d.deprecated ? 'DEPRECATED' : 'ACTIVE',
            latest_version: d.version ?? null,
            deprecated_notice: d.deprecated ? String(d.deprecated).slice(0, 200) : null,
          };
        }
        const res = await ctx.fetchJson(`https://pypi.org/pypi/${encodeURIComponent(pkg.name)}/json`, {
          cacheKey: `combo:pypi:${pkg.name.toLowerCase()}`,
          cacheTtlMs: 6 * 60 * 60 * 1000,
          maxBytes: 1_500_000,
        });
        if (!res.ok) {
          return { ecosystem: 'pypi', name: pkg.name, status: res.status === 404 ? 'NOT_FOUND' : 'UNAVAILABLE', latest_version: null, deprecated_notice: null };
        }
        const info = (res.data as { info?: { version?: string; yanked?: boolean; yanked_reason?: string; classifiers?: string[] } })?.info;
        const inactiveClassifier = (info?.classifiers ?? []).find((c) => /inactive|deprecated/i.test(c));
        return {
          ecosystem: 'pypi',
          name: pkg.name,
          status: info?.yanked || inactiveClassifier ? 'DEPRECATED_OR_INACTIVE' : 'ACTIVE',
          latest_version: info?.version ?? null,
          deprecated_notice: info?.yanked_reason || inactiveClassifier || null,
        };
      }),
    );

    const criticalCount = runtimeAudits.filter((r) => r.status === 'CRITICAL_EOL').length;
    const upcomingCount = runtimeAudits.filter((r) => r.status === 'UPCOMING_EOL').length;
    const deprecatedPkgCount = packageAudits.filter((p) => p.status === 'DEPRECATED' || p.status === 'DEPRECATED_OR_INACTIVE').length;

    const overallVerdict =
      criticalCount > 0 || deprecatedPkgCount > 0
        ? 'CRITICAL_EOL_OR_DEPRECATED_DETECTED'
        : upcomingCount > 0
          ? 'UPCOMING_EOL_PLAN_UPGRADE'
          : runtimeAudits.every((r) => r.status === 'SUPPORTED')
            ? 'ALL_CHECKED_RUNTIMES_SUPPORTED'
            : 'PARTIAL_UNKNOWN_VERIFY_MANUALLY';

    const output = {
      overall_verdict: overallVerdict,
      critical_eol_count: criticalCount,
      upcoming_eol_count: upcomingCount,
      deprecated_package_count: deprecatedPkgCount,
      warning_window_days: input.warning_window_days,
      runtimes: runtimeAudits,
      packages: packageAudits,
      refusal_boundary:
        'Unlisted internal forks or custom backports return UNKNOWN_PRODUCT/UNKNOWN_CYCLE rather than assuming supported. Does not audit individual transitive CVEs.',
      meta: {
        operator: 'R7_TEMPORAL_LIFECYCLE',
        upstream_cost_usd: 0,
        evaluated_at: ctx.nowIso(),
      },
    };

    return {
      output,
      upstreamCostUsd: 0,
      responseBytes: measureJsonBytes(output),
    };
  },
};
