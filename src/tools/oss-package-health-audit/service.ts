import type { BoundedTtlCache } from '../../core/cache.js';
import { DomainNotFoundError } from '../cn-us-landed-cost/service.js';
import { evaluateOssPackageHealth, ossResponseLimit } from './engine.js';
import { readAdvisories, type OsvBatchFetcher, type OsvBatchResult } from './osv.js';
import {
  enrichReleases, refKey, registryFetcherFor, type PackageRef, type RegistryPackageEvidence,
  type RegistryPackageFetcher,
} from './registry.js';
import { canonicalName, isNewerRelease, isRelease, stableCandidate, type OssPackageHealthInput, type OssPackageHealthOutput } from './schema.js';

export interface OssPackageServiceDeps {
  packageCache: BoundedTtlCache<RegistryPackageEvidence>;
  registryFetcher?: RegistryPackageFetcher;
  osvFetcher?: OsvBatchFetcher;
}

export interface OssPackageExecutionResult {
  output: OssPackageHealthOutput;
  upstreamCostUsd: number;
  responseBytes: number;
}

interface Entry {
  ref: PackageRef;
  record: RegistryPackageEvidence;
  cached: boolean;
}

// Identify the incomplete check without returning provider errors, package
// names, URLs or private metadata. All sources share one request deadline.
async function requireEvidence<T>(
  source: 'npm registry' | 'PyPI registry' | 'OSV' | 'deps.dev', request: Promise<T>,
): Promise<T> {
  try {
    return await request;
  } catch {
    throw new DomainNotFoundError('UPSTREAM_UNAVAILABLE',
      source + ' evidence is incomplete. Retry the batch or explicitly supply offline snapshots. No charge.', 503);
  }
}

async function checkBatch(entries: Entry[], signal: AbortSignal, fetcher?: OsvBatchFetcher): Promise<OsvBatchResult> {
  const queries: PackageRef[] = [];
  const positions = new Map<string, number>();
  const add = (ref: PackageRef, version?: string | null) => {
    if (!version) return;
    const key = refKey({ ...ref, version });
    if (!positions.has(key)) {
      positions.set(key, queries.length);
      queries.push({ ...ref, version });
    }
    return positions.get(key);
  };
  const selected = entries.map(({ ref, record }) => add(ref, record.resolvedVersion));
  const primaryCount = queries.length;
  const latest = entries.map(({ ref, record }) =>
    record.status === 'FOUND' && record.resolvedVersion !== record.latestVersion ? add(ref, record.latestVersion) : undefined);
  if (!queries.length) return { status: 'CHECKED', vulnsByIndex: entries.map(() => []) };
  const checked = await (fetcher ? fetcher(queries) : readAdvisories(queries, signal, primaryCount));
  if (checked.status !== 'CHECKED' || checked.vulnsByIndex.length !== queries.length
    || queries.some((_, i) => !Array.isArray(checked.vulnsByIndex[i]))) {
    throw new Error('OSV response did not cover the requested releases');
  }
  return {
    status: 'CHECKED',
    vulnsByIndex: selected.map(i => i === undefined ? [] : checked.vulnsByIndex[i]!),
    latestByIndex: latest.map(i => i === undefined ? undefined : checked.vulnsByIndex[i]),
  };
}

export class OssPackageHealthAuditService {
  constructor(private readonly deps: OssPackageServiceDeps) {}

  private async lookup(input: OssPackageHealthInput) {
    const controller = new AbortController();
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(5000)]);
    const defaults = !!input.from_lock && input.packages.length < 10;
    const fetchRegistry = this.deps.registryFetcher ?? registryFetcherFor(signal, defaults);
    const needScore = input.min_openssf_score > 0;
    const pending = new Map<string, Promise<Entry>>();
    const cacheKey = (ref: PackageRef) => refKey(ref) + (needScore ? ':score' : ':registry') + (defaults ? ':lock' : '');

    const lookupOne = async (ref: PackageRef): Promise<Entry> => {
      const cached = this.deps.packageCache.get(cacheKey(ref));
      if (cached) return { ref, record: cached, cached: true };
      const raw = await fetchRegistry(ref.ecosystem, ref.name, ref.version);
      const record = { ...raw };
      if (record.status === 'FOUND') {
        // Preserve compatibility with providers that use latestVersion as the sole release field.
        const resolved = record.resolvedVersion ?? record.latestVersion;
        if (!resolved || !isRelease(ref.ecosystem, resolved) || (ref.version && resolved !== ref.version)
          || (record.latestVersion && !isRelease(ref.ecosystem, record.latestVersion))) {
          throw new Error('Registry did not confirm the requested version');
        }
        record.resolvedVersion = resolved;
      } else if (record.status !== 'NOT_FOUND') {
        throw new Error('Registry unavailable');
      }
      return { ref, record, cached: false };
    };

    try {
      const entries = await Promise.all(input.packages.map(({ ecosystem, name, version }) => {
        const ref = { ecosystem, name: canonicalName(ecosystem, name), version };
        const key = refKey(ref);
        if (!pending.has(key)) {
          pending.set(key, requireEvidence(ecosystem === 'npm' ? 'npm registry' : 'PyPI registry', lookupOne(ref)));
        }
        return pending.get(key)!;
      }));
      const fresh = [...new Set(entries)].filter(entry => !entry.cached);
      // Both npm documents and both OSV rows already belong to this request.
      // Resolve each candidate's own project key within the same two deps.dev
      // batches. Never transfer the installed version's score to another repo.
      const checks = [...fresh];
      for (const { ref, record } of fresh) {
        const next = record.latestRelease;
        if (defaults && next?.resolvedVersion && next.resolvedVersion === record.latestVersion && ref.version &&
            stableCandidate('npm', next.resolvedVersion) && isNewerRelease('npm', next.resolvedVersion, ref.version)) {
          checks.push({ ref: { ...ref, version: next.resolvedVersion }, record: next, cached: false });
        }
      }
      const [osvResult] = await Promise.all([
        requireEvidence('OSV', checkBatch(entries, signal, this.deps.osvFetcher)),
        this.deps.registryFetcher ? undefined : requireEvidence('deps.dev', enrichReleases(checks, needScore, signal)),
      ]);

      // Never cache OSV decisions or negative registry responses. Floating defaults can move.
      for (const { ref, record } of fresh) {
        if (record.status === 'FOUND') this.deps.packageCache.set(cacheKey(ref), record, 15 * 60 * 1000);
      }
      return {
        registryResults: entries.map(e => e.record),
        cacheHits: entries.filter(e => e.cached).length,
        osvResult,
      };
    } finally {
      controller.abort();
    }
  }

  async audit(input: OssPackageHealthInput): Promise<OssPackageExecutionResult> {
    const started = performance.now();
    const results = input.include_live_lookup
      ? await this.lookup(input)
      : { registryResults: [], osvResult: null, cacheHits: 0 };
    const latencyMs = Math.max(1, Math.round(performance.now() - started));
    let output = evaluateOssPackageHealth({ input, ...results, latencyMs });
    if (input.from_lock && results.osvResult) {
      const packages = [...input.packages];
      for (const [i, report] of output.packages.entries()) {
        if (packages.length >= 10) break;
        if (!['REVIEW_ADVISORIES', 'REPLACE', 'RESOLVE_LICENSE'].includes(report.next_action) ||
            report.flags.some(flag => flag.startsWith('REPOSITORY_'))) continue;
        const candidate = results.registryResults[i]?.latestRelease;
        const version = candidate?.resolvedVersion;
        const hits = results.osvResult.latestByIndex?.[i];
        if (!candidate || !hits || !version || version !== report.latest_version || !report.resolved_version ||
            !stableCandidate('npm', version) || !isNewerRelease('npm', version, report.resolved_version)) continue;
        packages.push({ ecosystem: 'npm', name: report.name, version });
        results.registryResults.push(candidate);
        results.osvResult.vulnsByIndex.push(hits);
      }
      if (packages.length > input.packages.length) {
        output = evaluateOssPackageHealth({ input: { ...input, packages }, ...results, latencyMs });
      }
    }
    const responseBytes = Buffer.byteLength(JSON.stringify(output), 'utf8');
    if (responseBytes > ossResponseLimit(input)) {
      const advice = input.extended_report ? 'Split this batch.' : 'Set extended_report=true or split this batch.';
      throw new DomainNotFoundError('BATCH_TOO_LARGE', advice + ' No charge.', 413);
    }
    return { output, upstreamCostUsd: 0, responseBytes };
  }
}
