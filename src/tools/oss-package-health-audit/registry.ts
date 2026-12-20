import { z } from 'zod';
import { boundedArray } from '../../core/bounded-array.js';
import { readBoundedText } from '../../core/safe-http.js';
import { requireEvidence } from '../internal/evidence-csv.js';
import { NpmManifest, type Manifest } from './npm-project.js';
import { canonicalName, isDateOnly, isRelease, type OssEcosystem, type PackageAuditReport } from './schema.js';

export interface RegistryPackageEvidence {
  status: 'FOUND' | 'NOT_FOUND' | 'UNAVAILABLE';
  resolvedVersion?: string | null;
  latestVersion: string | null;
  license: string | null;
  latestLicense?: string | null;
  latestDeprecated?: boolean;
  latestRelease?: RegistryPackageEvidence;
  releasePublishedAt?: string;
  lastPublishedDate: string | null;
  deprecated: boolean;
  yanked?: boolean;
  maintainerCount: number | null;
  openssfScore: number | null;
  scorecardDate?: string;
  scorecardRepository?: string;
  repositoryLink?: PackageAuditReport['security']['repository_link'];
  checkedAt?: string;
  manifest?: Manifest;
  requiresPython?: string | null;
}

export type RegistryPackageFetcher = (
  ecosystem: OssEcosystem, name: string, version?: string,
) => Promise<RegistryPackageEvidence>;

export type PackageRef = { ecosystem: OssEcosystem; name: string; version?: string };

export function refKey({ ecosystem, name, version }: PackageRef): string {
  return ecosystem + ':' + canonicalName(ecosystem, name) + '@' + (version ?? 'latest');
}

// Origins and paths are fixed by the adapters. Never follow a redirect to registry-controlled input.
export async function readJson(
  url: string, signal: AbortSignal, options: { body?: object; registry?: boolean; maxBytes?: number } = {},
): Promise<unknown> {
  const { body, registry, maxBytes = 1024 * 1024 } = options;
  const result = await fetch(url, {
    signal, redirect: 'error',
    headers: {
      Accept: 'application/json', 'User-Agent': 'UnitCostLab-MetaAPI/1.4 (+https://api.unitcostlab.com)',
      ...(body && { 'Content-Type': 'application/json' }),
    },
    ...(body && { method: 'POST', body: JSON.stringify(body) }),
  });
  if (result.status !== 200 && !(registry && result.status === 404)) {
    await result.body?.cancel().catch(() => undefined);
    throw new Error('Source rejected request');
  }
  const { text, truncated } = await readBoundedText(result, maxBytes);
  if (truncated) throw new Error('Source response exceeded limit');
  const data: unknown = JSON.parse(text);
  if (result.status === 404) {
    // Official registries can return strings or objects. A gateway error page proves no absence.
    const message = typeof data === 'string' ? data : (data as { message?: unknown; error?: unknown })?.message
      ?? (data as { error?: unknown })?.error;
    if (typeof message === 'string' && /^(?:not found|version not found: .+)$/i.test(message)) return null;
    throw new Error('Unrecognized registry error');
  }
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('Invalid source response');
  return data;
}

const npmRelease = z.object({
  name: z.string(), version: z.string(),
  license: z.union([z.string(), z.object({ type: z.string() })]).nullish().catch(null),
  deprecated: z.union([z.string(), z.boolean()]).nullish(),
  maintainers: z.array(z.unknown()).optional(),
});
const pyRelease = z.object({
  info: z.object({
    name: z.string(), version: z.string(), yanked: z.boolean(),
    requires_python: z.string().trim().max(120).nullish(),
    license_expression: z.string().nullish(), license: z.string().nullish(),
    classifiers: z.array(z.string()).optional(),
  }),
  urls: z.array(z.object({ upload_time_iso_8601: z.string(), yanked: z.boolean().optional() })),
});

function pyLicense(info: z.infer<typeof pyRelease>['info']): string | null {
  if (info.license_expression?.trim()) return info.license_expression.trim();
  const license = info.license?.trim();
  if (license && !/^unknown$/i.test(license)) return license.length <= 120 ? license : null;
  const prefix = 'License :: OSI Approved :: ';
  const names = info.classifiers?.filter(c => c.startsWith(prefix));
  return names?.length === 1 ? names[0]!.slice(prefix.length) : null;
}

const empty: RegistryPackageEvidence = {
  status: 'UNAVAILABLE', latestVersion: null, resolvedVersion: null, license: null,
  lastPublishedDate: null, deprecated: false, maintainerCount: null, openssfScore: null,
};

function datePart(timestamp?: string): string | null {
  const date = timestamp?.slice(0, 10);
  return date && isDateOnly(date) ? date : null;
}

async function readRelease(
  { ecosystem, name, version }: PackageRef, signal: AbortSignal,
): Promise<RegistryPackageEvidence> {
  const pkg = encodeURIComponent(name);
  const pin = version && encodeURIComponent(version);
  const url = ecosystem === 'npm'
    ? 'https://registry.npmjs.org/' + pkg + '/' + (pin ?? 'latest')
    : 'https://pypi.org/pypi/' + pkg + (pin ? '/' + pin : '') + '/json';
  const data = await readJson(url, signal, {
    registry: true,
    maxBytes: ecosystem === 'pypi' && !version ? 4 * 1024 * 1024 : 768 * 1024,
  });
  if (data === null) return { ...empty, status: 'NOT_FOUND' };

  const npm = ecosystem === 'npm' ? npmRelease.parse(data) : null;
  const py = npm ? null : pyRelease.parse(data);
  const meta = npm ?? py!.info;
  if (canonicalName(ecosystem, meta.name) !== name || !isRelease(ecosystem, meta.version)
    || (version !== undefined && meta.version !== version)) {
    throw new Error('Registry response identity mismatch');
  }
  const yanked = py ? py.info.yanked || (py.urls.length > 0 && py.urls.every(f => f.yanked)) : false;
  const license = npm
    ? typeof npm.license === 'string' ? npm.license : npm.license?.type
    : pyLicense(py!.info);
  // A later wheel added to an existing release is not a new release.
  let published: string | null = null;
  for (const file of py?.urls ?? []) {
    const date = datePart(file.upload_time_iso_8601);
    if (date && (!published || date < published)) published = date;
  }
  return {
    ...empty, status: 'FOUND', resolvedVersion: meta.version, license: license && license.length <= 120 ? license : null,
    deprecated: yanked || Boolean(npm?.deprecated), yanked,
    ...(npm && { manifest: NpmManifest.safeParse(data).data }),
    ...(py && { requiresPython: py.info.requires_python }),
    lastPublishedDate: published, maintainerCount: npm?.maintainers?.length ?? null,
  };
}

// One in-flight table per request. Two pins of the same name share their default release lookup.
export function registryFetcherFor(signal: AbortSignal, screenDefaults = false): RegistryPackageFetcher {
  const requests = new Map<string, Promise<RegistryPackageEvidence>>();
  function release(ref: PackageRef) {
    const key = refKey(ref);
    if (!requests.has(key)) requests.set(key, readRelease(ref, signal));
    return requests.get(key)!;
  }
  return async (ecosystem, rawName, version) => {
    const name = canonicalName(ecosystem, rawName);
    try {
      const [selected, latest] = await Promise.all([
        release({ ecosystem, name, version }), release({ ecosystem, name }),
      ]);
      if (version && selected.status === 'NOT_FOUND' && latest.resolvedVersion === version) return { ...empty };
      const checkedAt = new Date().toISOString();
      return {
        ...selected,
        ...(screenDefaults && ecosystem === 'npm' && latest.manifest && latest.resolvedVersion !== version && {
          latestRelease: { ...latest, latestVersion: latest.resolvedVersion!, checkedAt },
        }),
        latestVersion: latest.resolvedVersion ?? null,
        latestLicense: latest.license,
        latestDeprecated: latest.deprecated,
        lastPublishedDate: latest.lastPublishedDate,
        checkedAt,
      };
    } catch {
      return { ...empty };
    }
  };
}

export const defaultRegistryPackageFetcher: RegistryPackageFetcher = (ecosystem, name, version) =>
  registryFetcherFor(AbortSignal.timeout(4000))(ecosystem, name, version);

const versionKey = z.object({ system: z.enum(['NPM', 'PYPI']), name: z.string(), version: z.string() });
const versions = z.object({
  nextPageToken: z.literal('').optional(),
  responses: boundedArray(z.object({
    request: z.object({ versionKey }),
    version: z.object({
      versionKey, publishedAt: z.string().optional(),
      relatedProjects: z.array(z.object({
        relationType: z.string().optional(), relationProvenance: z.string().optional(),
        projectKey: z.object({ id: z.string().max(512) }).optional(),
      })).optional(),
    }).nullish(),
  }), 20),
});
const projectKey = z.object({ id: z.string() });
const projects = z.object({
  nextPageToken: z.literal('').optional(),
  responses: boundedArray(z.object({
    request: z.object({ projectKey }),
    project: z.object({
      projectKey, scorecard: z.object({
        overallScore: z.number().finite().min(0).max(10), date: z.string().optional(),
      }).nullish(),
    }).nullish(),
  }), 20),
});

function depsKey(key: z.infer<typeof versionKey>) {
  return refKey({ ecosystem: key.system === 'NPM' ? 'npm' : 'pypi', name: key.name, version: key.version });
}

// At most two batch requests for all uncached releases. Bind to returned keys, never array position.
// The score describes the reported source repository. It cannot attest the installed artifact.
export async function enrichReleases(
  entries: Array<{ ref: PackageRef; record: RegistryPackageEvidence }>, needScore: boolean, signal: AbortSignal,
) {
  const wanted = new Map<string, z.infer<typeof versionKey>>();
  for (const { ref, record } of entries) {
    if (record.status !== 'FOUND') continue;
    for (const version of [needScore && record.resolvedVersion, !record.lastPublishedDate && record.latestVersion]) {
      if (!version) continue;
      wanted.set(refKey({ ...ref, version }), {
        system: ref.ecosystem === 'npm' ? 'NPM' : 'PYPI', name: ref.name, version,
      });
    }
  }
  if (!wanted.size) return;
  const rows = versions.parse(await readJson('https://api.deps.dev/v3alpha/versionbatch', signal, {
    body: { requests: Array.from(wanted.values(), versionKey => ({ versionKey })) },
  }));
  const byProject = bindVersions(rows, wanted, entries, needScore);
  if (!byProject.size) return;
  const scores = projects.parse(await readJson('https://api.deps.dev/v3alpha/projectbatch', signal, {
    body: { requests: Array.from(byProject.keys(), id => ({ projectKey: { id } })) },
  }));
  bindScores(byProject, scores);
}

function bindVersions(rows: z.output<typeof versions>, wanted: ReadonlyMap<string, unknown>,
  entries: Array<{ ref: PackageRef; record: RegistryPackageEvidence }>, needScore: boolean) {
  const byKey = new Map<string, typeof rows.responses[number]['version']>();
  for (const { request, version } of rows.responses) {
    const key = depsKey(request.versionKey);
    requireEvidence(wanted.has(key) && !byKey.has(key) && (!version || key === depsKey(version.versionKey)),
      'versionbatch', 'Unexpected deps.dev release');
    byKey.set(key, version);
  }
  requireEvidence(byKey.size === wanted.size, 'versionbatch', 'Incomplete deps.dev releases');

  const byProject = new Map<string, RegistryPackageEvidence[]>();
  for (const { ref, record } of entries) {
    if (!record.resolvedVersion) continue;
    record.releasePublishedAt = byKey.get(refKey({ ...ref, version: record.resolvedVersion }))?.publishedAt;
    if (record.latestVersion && !record.lastPublishedDate) {
      record.lastPublishedDate = datePart(byKey.get(refKey({ ...ref, version: record.latestVersion }))?.publishedAt);
    }
    if (!needScore) continue;
    const repos = byKey.get(refKey({ ...ref, version: record.resolvedVersion }))?.relatedProjects
      ?.filter(p => p.relationType === 'SOURCE_REPO' && p.projectKey?.id) ?? [];
    const attested = repos.filter(p => p.relationProvenance === 'SLSA_ATTESTATION'
      || (ref.ecosystem === 'pypi' && p.relationProvenance === 'PYPI_PUBLISH_ATTESTATION'));
    const candidates = attested.length ? attested : repos;
    const id = candidates[0]?.projectKey?.id;
    if (!id || id.length > 160 || candidates.some(p => p.projectKey?.id !== id)) continue;
    record.scorecardRepository = id;
    record.repositoryLink = !attested.length ? 'UNVERIFIED_METADATA'
      : attested[0]?.relationProvenance === 'SLSA_ATTESTATION' ? 'SLSA_ATTESTATION' : 'PYPI_PUBLISH_ATTESTATION';
    if (!byProject.has(id)) byProject.set(id, []);
    byProject.get(id)!.push(record);
  }
  return byProject;
}

function bindScores(byProject: Map<string, RegistryPackageEvidence[]>, scores: z.output<typeof projects>) {
  for (const { request, project } of scores.responses) {
    const id = request.projectKey.id;
    const matching = byProject.get(id);
    requireEvidence(matching && (!project || id === project.projectKey.id), 'projectbatch', 'Unexpected deps.dev project');
    byProject.delete(id);
    if (!project?.scorecard) continue;
    for (const record of matching) {
      record.openssfScore = project.scorecard.overallScore;
      record.scorecardDate = datePart(project.scorecard.date) ?? undefined;
    }
  }
  requireEvidence(!byProject.size, 'projectbatch', 'Incomplete deps.dev projects');
}

// Reuse the exact same release and repository bindings on supplied
// responses. These are never put into the registry cache or called live.
export function suppliedProjects(refs: PackageRef[], versionbatch: unknown, projectbatch: unknown) {
  const entries = refs.map(ref => ({ ref,
    record: { ...empty, resolvedVersion: ref.version } as RegistryPackageEvidence,
  }));
  const byProject = bindVersions(versions.parse(versionbatch), new Map(refs.map(ref => [refKey(ref), ref])), entries, true);
  bindScores(byProject, projects.parse(projectbatch));
  return entries.map(({ record }) => record);
}
