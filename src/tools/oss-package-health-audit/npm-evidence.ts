import { z } from 'zod';
import { boundedArray } from '../../core/bounded-array.js';
import { requireEvidence, timestamp } from '../internal/evidence-csv.js';
import { NpmManifest, type NpmLockInput } from './npm-project.js';
import { distinctFindings, parseQueryBatch } from './osv.js';
import { suppliedProjects } from './registry.js';

const key = z.string().min(1).max(160);
const query = z.strictObject({
  package: z.strictObject({ ecosystem: z.literal('npm'), name: key }), version: key,
});
const document = z.record(z.unknown());
const bundle = z.strictObject({
  registry_at: timestamp,
  registry: z.object({
    name: key, 'dist-tags': z.object({ latest: key }), versions: document, time: document,
  }),
  osv_at: timestamp, osv_request: z.strictObject({ queries: boundedArray(query, 10, 1) }),
  osv_response: document,
  deps_dev: z.strictObject({ checked_at: timestamp, versionbatch: document, projectbatch: document }).optional(),
});
const manifest = NpmManifest.extend({ maintainers: boundedArray(z.unknown(), 500).optional() });

// OSV querybatch rows have no package ID of their own. Keep the original
// request order and require the installed version in the same comparison.
export function importNpmEvidence(raw: unknown, lock: z.output<typeof NpmLockInput>) {
  const { registry_at, registry, osv_at, osv_request, osv_response, deps_dev } = bundle.parse(raw);
  const name = registry.name;
  const installed = lock.installed.get(name)?.version;
  const path = 'npm_evidence';
  const refs = osv_request.queries.map(q => ({ ...q.package, version: q.version }));
  requireEvidence(installed && lock.direct.has(name) && refs.some(ref => ref.version === installed) &&
    refs.every(ref => ref.name === name) && new Set(refs.map(ref => ref.version)).size === refs.length, path,
  'Use distinct versions of one locked direct package, including its installed version.');
  const times = [registry_at, osv_at, ...(deps_dev ? [deps_dev.checked_at] : [])].map(s => Date.parse(s));
  requireEvidence(Math.max(...times) <= Date.now(), path, 'Evidence cannot come from the future.');
  const oldest = Math.min(...times);
  const checked_at = new Date(oldest).toISOString();
  const projects = deps_dev && suppliedProjects(refs, deps_dev.versionbatch, deps_dev.projectbatch);
  const findings = parseQueryBatch(refs, osv_response, Date.parse(osv_at));
  const packages = refs.map(({ ecosystem, version }, index) => {
    const row = manifest.parse(registry.versions[version]);
    const published = timestamp.parse(registry.time[version]);
    const project = projects?.[index];
    requireEvidence(row.name === name && row.version === version && Date.parse(published) <= oldest, path,
      'Registry version, manifest or publication time conflicts with this query.');
    if (project?.releasePublishedAt) {
      const at = timestamp.parse(project.releasePublishedAt);
      requireEvidence(Date.parse(at) <= oldest, path, 'Project data refers to a later publication.');
    }
    const { maintainers, ...npm_manifest } = row;
    return { ecosystem, name, version, provided_metadata: {
      checked_version: version, latest_version: registry['dist-tags'].latest, checked_at,
      npm_manifest, deprecated: !!row.deprecated, last_published_date: published,
      maintainer_count: maintainers?.length, openssf_score: project?.openssfScore,
      known_vulns: distinctFindings(findings[index]!).map(v => ({
        id: v.id, severity: v.severity, fixed_version: v.fixedVersion,
      })),
    } };
  });
  return { packages, projects };
}
