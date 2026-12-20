import { eq as pypiEq, explain, gt as pypiGt, valid as validPython } from '@renovatebot/pep440';
import { eq as npmEq, gt as npmGt, prerelease, valid as validSemver } from 'semver';
import { z } from 'zod';
import { boundedArray } from '../../core/bounded-array.js';
import { checkedInput, timestamp } from '../internal/evidence-csv.js';
import { ReleaseChecksSchema, type checkRelease } from './release.js';
import { NpmLockInput, NpmManifestInput, type InstallCheck } from './npm-project.js';
import { importNpmEvidence } from './npm-evidence.js';

export const OSS_ECOSYSTEMS = ['npm', 'pypi'] as const;
export type OssEcosystem = (typeof OSS_ECOSYSTEMS)[number];

// Accept concrete releases only. A semver range or a dist-tag cannot bind an OSV result.
const NPM_VERSION = /^(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)(?:-[a-z\d-]+(?:\.[a-z\d-]+)*)?(?:\+[a-z\d-]+(?:\.[a-z\d-]+)*)?$/i;
const PYPI_VERSION = /^(?:\d+!)?\d+(?:\.\d+)*(?:(?:a|b|rc)\d+)?(?:\.post\d+)?(?:\.dev\d+)?(?:\+[a-z\d]+(?:\.[a-z\d]+)*)?$/i;

export function isRelease(ecosystem: OssEcosystem, version: string): boolean {
  return version.length <= 64 && (ecosystem === 'npm'
    ? NPM_VERSION.test(version) && !!validSemver(version)
    : PYPI_VERSION.test(version) && !!validPython(version));
}

export function isNewerRelease(ecosystem: OssEcosystem, candidate: string, installed: string): boolean {
  if (!isRelease(ecosystem, candidate) || !isRelease(ecosystem, installed)) return false;
  return ecosystem === 'npm' ? npmGt(candidate, installed) : pypiGt(candidate, installed);
}

// Only for comparing validated releases in a batch. Registry requests still
// use the exact requested spelling, including local and build metadata.
export function equivalentRelease(ecosystem: OssEcosystem, a: string, b: string): boolean {
  return ecosystem === 'npm' ? npmEq(a, b) : pypiEq(a, b);
}

export function stableCandidate(ecosystem: OssEcosystem, version: string): boolean {
  if (!isRelease(ecosystem, version)) return false;
  if (ecosystem === 'npm') return !prerelease(version);
  const info = explain(version);
  return !!info && !info.is_prerelease && !info.local;
}

export function canonicalName(ecosystem: OssEcosystem, name: string): string {
  // PyPA name normalization (PEP 503). Legacy npm names can be case-sensitive.
  return ecosystem === 'pypi' ? name.toLowerCase().replace(/[-_.]+/g, '-') : name;
}

export function isDateOnly(value: string): boolean {
  const ms = Date.parse(value);
  return Number.isFinite(ms) && new Date(ms).toISOString().slice(0, 10) === value;
}

export const ProvidedPackageMetadataSchema = z.object({
  checked_at: timestamp.optional().describe('Snapshot time. Required for project checks, maximum age 24 hours.'),
  npm_manifest: NpmManifestInput.optional().describe('Exact npm registry version document or package.json with name, version, engines and peers.'),
  requires_python: z.string().trim().max(120).nullable().optional().describe('PyPI info.requires_python, null for explicitly unrestricted.'),
  yanked: z.boolean().optional(),
  checked_version: z.string().trim().min(1).max(64).optional()
    .describe('Release covered by this snapshot. Set it to the pin if latest_version differs.'),
  latest_version: z.string().trim().min(1).max(64).optional(),
  license: z.string().trim().min(1).max(120).regex(/^[^\x00-\x1F\x7F]+$/).optional(),
  last_published_date: z
    .string()
    .trim()
    .max(40)
    .refine((s) => isDateOnly(s.slice(0, 10)) && (s.length === 10 || timestamp.safeParse(s).success),
      'Use a real YYYY-MM-DD or ISO timestamp')
    .optional(),
  deprecated: z.boolean().optional(),
  deprecation_message: z.string().trim().max(200).optional(),
  maintainer_count: z.number().int().min(0).max(500).optional(),
  openssf_score: z.number().finite().min(0).max(10).nullable().optional(),
  known_vulns: boundedArray(z.object({
    // JSON Schema serializes the pattern without JS RegExp flags.
    id: z.string().trim().max(64).regex(/^[A-Za-z0-9][A-Za-z0-9._:-]*$/),
    severity: z.enum(['CRITICAL', 'HIGH', 'MEDIUM', 'LOW', 'UNKNOWN']).default('UNKNOWN'),
    fixed_version: z.string().trim().min(1).max(64).optional(),
  }).strict(), 25).optional(),
}).strict();

export const OssPackageQuerySchema = z.object({
  ecosystem: z.enum(OSS_ECOSYSTEMS),
  name: z
    .string()
    .trim()
    .min(1)
    .max(160)
    .regex(/^(@[A-Za-z0-9][A-Za-z0-9._-]*\/)?[A-Za-z0-9][A-Za-z0-9._-]*$/, {
      message: 'Package name contains unsupported characters',
    }),
  version: z.string().trim().min(1).max(64).optional().describe('Exact npm SemVer or normalized PyPI release. Omit to resolve the registry default before OSV.'),
  provided_metadata: ProvidedPackageMetadataSchema.optional(),
}).strict().superRefine((pkg, ctx) => {
  if (pkg.ecosystem === 'pypi' && (pkg.name.includes('/') || !/[a-z0-9]$/i.test(pkg.name))) {
    ctx.addIssue({ code: 'custom', path: ['name'], message: 'Expected an unscoped PyPI distribution name' });
  }
  const meta = pkg.provided_metadata;
  if (meta?.npm_manifest && (pkg.ecosystem !== 'npm' || meta.npm_manifest.name !== pkg.name ||
      meta.npm_manifest.version !== (pkg.version ?? meta.checked_version ?? meta.latest_version))) {
    ctx.addIssue({ code: 'custom', path: ['provided_metadata', 'npm_manifest'], message: 'Manifest identity must match the requested release.' });
  }
  if (meta?.requires_python !== undefined && pkg.ecosystem !== 'pypi') {
    ctx.addIssue({ code: 'custom', path: ['provided_metadata', 'requires_python'], message: 'Requires a PyPI release.' });
  }
  if ([pkg.version, meta?.checked_version, meta?.latest_version, ...(meta?.known_vulns ?? []).map(v => v.fixed_version)]
    .some(v => v !== undefined && !isRelease(pkg.ecosystem, v))) {
    ctx.addIssue({ code: 'custom', path: ['version'], message: 'Use exact releases, not ranges or tags' });
  }
  if (pkg.version && meta?.checked_version && pkg.version !== meta.checked_version) {
    ctx.addIssue({ code: 'custom', path: ['provided_metadata', 'checked_version'], message: 'Snapshot does not cover the requested release' });
  }
  if (meta?.known_vulns && new Set(meta.known_vulns.map(v => v.id)).size !== meta.known_vulns.length) {
    ctx.addIssue({ code: 'custom', path: ['provided_metadata', 'known_vulns'], message: 'Duplicate advisory ID' });
  }
});

export const OssPackageHealthInputBaseSchema = z.object({
  release_checks: ReleaseChecksSchema.optional().describe('Supplement the package gate with caller-provided release evidence. Package indexes are zero-based.'),
  packages: boundedArray(OssPackageQuerySchema, 10, 1).optional().describe('Up to ten exact releases. Omit for explicit live npm lock checks to screen registry defaults for blocked pins in remaining slots.'),
  npm_lock: z.record(z.unknown()).optional().describe('Raw package-lock.json v2 or v3, up to 128 paths. Supply node_version and explicitly opt in or out of live lookup. Public npm only, omit all secrets. Test one direct replacement at a time.'),
  npm_evidence: z.record(z.unknown()).optional().describe('Offline with npm_lock, omit packages. One small public npm packument (registry, registry_at), paired OSV querybatch (osv_request, osv_response, osv_at), optional deps_dev {checked_at,versionbatch,projectbatch}. Include the locked version. Times use ISO offsets. No tokens.'),
  node_version: z.string().max(64).refine(s => isRelease('npm', s)).optional(),
  python_version: z.string().max(64).refine(s => isRelease('pypi', s)).optional(),
  allow_copyleft: z.boolean().default(false),
  max_stale_days: z.number().int().min(30).max(3650).default(730),
  min_openssf_score: z.number().finite().min(0).max(10).default(4.5),
  include_live_lookup: z.boolean().optional().describe('Defaults to true. Set false for caller snapshots only. Never submit private names for live checks.'),
  extended_report: z.boolean().default(false).describe('Allow up to 16 KiB for a large batch. The default is 6 KiB. Unrepresentable reports return 413 without a charge.'),
  live_lookup: z.boolean().optional().describe('Legacy alias for include_live_lookup.'),
  license_policy: z.literal('commercial_permissive_only').optional().describe('Legacy alias for allow_copyleft=false.'),
}).strict();

export const OssPackageHealthInputSchema = OssPackageHealthInputBaseSchema.transform((value, ctx) => checkedInput(ctx, () => {
  const { live_lookup, license_policy, npm_lock: raw, npm_evidence, packages: requested, ...rest } = value;
  const lock = raw && NpmLockInput.safeParse(raw);
  if (lock && !lock.success) {
    for (const issue of lock.error.issues) ctx.addIssue({ ...issue, path: ['npm_lock', ...issue.path] });
    return z.NEVER;
  }
  const npm_lock = lock?.data;
  if (npm_lock && rest.include_live_lookup === undefined && live_lookup === undefined) {
    ctx.addIssue({ code: 'custom', path: ['include_live_lookup'], message: 'Explicitly choose whether to query public registries for lockfile names.' });
  }
  if (npm_evidence && (!npm_lock || (rest.include_live_lookup ?? live_lookup) !== false || requested)) {
    ctx.addIssue({ code: 'custom', path: ['npm_evidence'], message: 'Supply npm_lock and explicitly turn off live lookup. Omit packages.' });
    return z.NEVER;
  }
  const imported = npm_evidence && npm_lock && importNpmEvidence(npm_evidence, npm_lock);
  const packages = requested ?? imported?.packages.map(pkg => OssPackageQuerySchema.parse(pkg)) ?? [];
  if (!requested && npm_lock && (rest.include_live_lookup ?? live_lookup) === true) {
    for (const name of npm_lock.direct.keys()) {
      const version = npm_lock.installed.get(name)?.version;
      if (!version || packages.length >= 10) {
        ctx.addIssue({ code: 'custom', path: ['npm_lock'], message: 'Provide 1–10 direct packages with installed lock entries.' });
        return z.NEVER;
      }
      packages.push({ ecosystem: 'npm', name, version });
    }
  }
  if (!packages.length) {
    ctx.addIssue({ code: 'custom', path: ['packages'], message: 'Supply exact releases or an npm lockfile with explicit live lookup.' });
    return z.NEVER;
  }
  if (npm_lock && !packages.some(p => p.ecosystem === 'npm')) {
    ctx.addIssue({ code: 'custom', path: ['npm_lock'], message: 'Provide a direct npm package.' });
  }
  if (npm_lock) packages.forEach((pkg, i) => {
    if (pkg.ecosystem !== 'npm' || pkg.version) return;
    const locked = npm_lock.installed.get(pkg.name)?.version;
    const binding = pkg.provided_metadata?.checked_version ?? pkg.provided_metadata?.npm_manifest?.version;
    if (!locked || binding && binding !== locked) {
      ctx.addIssue({ code: 'custom', path: ['packages', i, 'version'], message: 'Supply the exact candidate version or use the installed lock entry.' });
    } else pkg.version = locked;
  });
  const indices = [...(rest.release_checks?.repositories ?? []).map(r => r.package_index), rest.release_checks?.attention?.package_index];
  const repos = rest.release_checks?.repositories ?? [];
  if (new Set(repos.map(r => r.package_index)).size !== repos.length) {
    ctx.addIssue({ code: 'custom', path: ['release_checks', 'repositories'], message: 'Conflicting or duplicate package references.' });
  }
  if (indices.some(i => i !== undefined && i >= packages.length))
    ctx.addIssue({ code: 'custom', path: ['release_checks'], message: 'A package index is not in this batch.' });
  const include_live_lookup = rest.include_live_lookup ?? live_lookup ?? true;
  if (live_lookup !== undefined && live_lookup !== include_live_lookup) {
    ctx.addIssue({ code: 'custom', path: ['live_lookup'], message: 'Conflicting lookup modes' });
  }
  if (license_policy && rest.allow_copyleft) {
    ctx.addIssue({ code: 'custom', path: ['license_policy'], message: 'Conflicting license policies' });
  }
  if (!include_live_lookup) packages.forEach((pkg, i) => {
    if (!pkg.provided_metadata || !Object.keys(pkg.provided_metadata).length) {
      ctx.addIssue({ code: 'custom', path: ['packages', i, 'provided_metadata'], message: 'Supply package evidence for offline checks' });
    }
  });
  return { ...rest, packages, npm_lock, include_live_lookup,
    ...(!requested && !imported && { from_lock: true }), ...(imported?.projects && { supplied_projects: imported.projects }) };
}));

export type OssPackageHealthInput = z.infer<typeof OssPackageHealthInputSchema>;

export interface PackageAuditReport {
  ecosystem: OssEcosystem;
  name: string;
  requested_version: string | null;
  resolved_version: string | null;
  latest_version: string | null;
  registry_status: 'FOUND' | 'NOT_FOUND' | 'PROVIDED_ONLY' | 'UNAVAILABLE';
  verdict: 'APPROVED' | 'REVIEW_REQUIRED' | 'BLOCK_RECOMMENDED' | 'UNVERIFIED';
  risk_level: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  next_action: 'PIN' | 'VERIFY_PACKAGE' | 'VERIFY_VERSION' | 'REPLACE' | 'TEST_LATEST' | 'TEST_VERSION' |
    'REVIEW_ADVISORIES' | 'RESOLVE_LICENSE' | 'COMPLETE_EVIDENCE' | 'REVIEW_MAINTENANCE';
  upgrade_path?: { target_version: string; package_index: number };
  install_check?: InstallCheck;
  license: {
    spdx_or_raw: string | null;
    tier:
      | 'PERMISSIVE'
      | 'WEAK_COPYLEFT'
      | 'STRONG_COPYLEFT'
      | 'AGPL_OR_SOURCE_AVAILABLE'
      | 'UNKNOWN_NEEDS_REVIEW';
    commercial_safe: boolean;
    selected_expression?: string;
  };
  maintenance: {
    last_published_date: string | null;
    days_since_publish: number | null;
    is_stale: boolean;
    deprecated: boolean;
    maintainer_count: number | null;
    bus_factor_risk: boolean;
    yanked?: true;
  };
  security: {
    osv_status: 'CHECKED' | 'PROVIDED' | 'UNAVAILABLE' | 'SKIPPED';
    vuln_count: number;
    source_advisory_count?: number;
    critical_or_high_count: number;
    top_vuln_ids: string[];
    openssf_score: number | null;
    scorecard_date?: string;
    scorecard_repository?: string;
    repository_link?: 'UNVERIFIED_METADATA' | 'SLSA_ATTESTATION' | 'PYPI_PUBLISH_ATTESTATION';
    unknown_severity_count?: number;
    latest_vuln_count?: number;
    known_fixes?: Record<string, string>;
  };
  flags: string[];
}

export interface OssPackageHealthOutput {
  release_checks?: ReturnType<typeof checkRelease>;
  meta: {
    schema_version: '1.0';
    rules_version: string;
    live_lookup_enabled: boolean;
    cache_hits: number;
    latency_ms: number;
    checked_at?: string;
    oldest_registry_at?: string;
    advisory_preview_limit?: number;
  };
  overall_verdict: 'APPROVED' | 'REVIEW_REQUIRED' | 'BLOCK_RECOMMENDED' | 'UNVERIFIED';
  summary: {
    total_packages: number;
    approved: number;
    review_required: number;
    blocked: number;
    unverified: number;
    total_vulns_found: number;
    copyleft_violations: number;
  };
  packages: PackageAuditReport[];
  action_checklist: string[];
  disclaimer: string;
}

export const OSS_PACKAGE_HEALTH_SEO_METADATA = {
  mcpName: 'audit_oss_package_health',
  routePath: '/v1/oss-package-health-audit',
  slug: 'oss-package-health-audit',
  creditsPerCall: 4,
  priceUsd: 0.04,
  title: 'npm & PyPI Package Security (OSV), License & Health Gate',
  description:
    'Audit 1–10 direct npm or PyPI releases before installation. Check exact versions against OSV, SPDX license policy, deprecation, withdrawals, maintenance and OpenSSF Scorecard via deps.dev. Include candidate versions to find the nearest approved stable upgrade in this batch. Read resolved_version and next_action. Test compatibility before pinning. Set include_live_lookup=false for offline metadata. Excludes transitive dependencies.',
  tags: [
    'oss-security',
    'osv-vulnerabilities',
    'cve-check',
    'license-compliance',
    'spdx-license',
    'slopsquatting',
    'npm-audit',
    'pypi-audit',
    'openssf-scorecard',
    'software-supply-chain',
    'coding-agent-guardrail',
  ],
  inputExample: {
    allow_copyleft: false,
    max_stale_days: 730,
    include_live_lookup: false,
    packages: [
      {
        ecosystem: 'npm',
        name: 'synthetic-schema-demo',
        version: '3.24.2',
        provided_metadata: {
          latest_version: '3.24.2',
          license: 'MIT',
          last_published_date: '2026-02-10',
          deprecated: false,
          maintainer_count: 4,
          openssf_score: 7.4,
          known_vulns: [],
        },
      },
      {
        ecosystem: 'npm',
        name: 'synthetic-legacy-pdf-demo',
        version: '1.0.2',
        provided_metadata: {
          latest_version: '1.0.2',
          license: 'AGPL-3.0-only',
          last_published_date: '2022-04-15',
          deprecated: true,
          maintainer_count: 1,
          openssf_score: 3.1,
          known_vulns: [{ id: 'GHSA-demo-9912', severity: 'HIGH', fixed_version: '2.0.0' }],
        },
      },
    ],
  },
} as const;
