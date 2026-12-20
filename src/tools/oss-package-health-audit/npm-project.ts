import { validRange as validPythonRange, satisfies as matchesPython } from '@renovatebot/pep440';
import { satisfies, validRange, valid } from 'semver';
import { z } from 'zod';
import type { OssPackageHealthInput } from './schema.js';
import type { RegistryPackageEvidence } from './registry.js';

const name = z.string().max(160).regex(/^(@[A-Za-z0-9][A-Za-z0-9._-]*\/)?[A-Za-z0-9][A-Za-z0-9._-]*$/);
const version = z.string().max(64).refine(s => !!valid(s) && /^\d/.test(s), 'Expected an exact npm version.');
const constraint = z.string().trim().min(1).max(120);
function entries<T extends z.ZodTypeAny>(value: T, max: number, key = name) {
  return z.preprocess((input, ctx) => {
    if (input && typeof input === 'object' && Object.keys(input).length > max) {
      ctx.addIssue({ code: 'custom', message: 'Too many entries. Maximum ' + max, fatal: true });
      return z.NEVER;
    }
    return input;
  }, z.record(key, value));
}

const peerInfo = {
  engines: z.object({ node: constraint.optional() }).optional(),
  peerDependencies: entries(constraint, 32).optional(),
  peerDependenciesMeta: entries(z.object({ optional: z.boolean().optional() }), 32).optional(),
};
export const NpmManifest = z.object({
  name, version, ...peerInfo,
  license: z.union([constraint, z.object({ type: constraint })]).nullish(),
  deprecated: z.union([z.string().max(1000), z.boolean()]).nullish(),
  dist: z.object({ integrity: z.string().max(256).optional() }).optional(),
});
export type Manifest = z.output<typeof NpmManifest>;

const entry = z.object({
  name: name.optional(), version: z.string().max(64).optional(), link: z.boolean().optional(),
  integrity: z.string().max(256).optional(), resolved: z.string().max(512).optional(),
  ...peerInfo,
});
const root = entry.extend({
  dependencies: entries(constraint, 64).optional(), devDependencies: entries(constraint, 64).optional(),
  optionalDependencies: entries(constraint, 64).optional(),
});
const lockfile = z.object({
  lockfileVersion: z.number().int().min(2).max(3),
  packages: entries(z.unknown(), 128, z.string().max(512)),
}).transform(({ packages }, ctx) => {
  const project = root.safeParse(packages['']);
  if (!project.success) {
    ctx.addIssue({ code: 'custom', path: ['packages', ''], message: 'Expected the package-lock root with dependencies.' });
    return z.NEVER;
  }
  const direct = new Map<string, string>();
  for (const deps of [project.data.dependencies, project.data.devDependencies, project.data.optionalDependencies]) {
    for (const [key, range] of Object.entries(deps ?? {})) {
      if (direct.has(key) && direct.get(key) !== range) {
        ctx.addIssue({ code: 'custom', path: ['packages', ''], message: 'Conflicting direct dependency ranges.' });
      }
      direct.set(key, range);
    }
  }
  const installed = new Map<string, z.output<typeof entry>>();
  for (const [key, value] of Object.entries(packages)) {
    if (!key || key.indexOf('/node_modules/') >= 0) continue;
    const id = key.slice('node_modules/'.length);
    const parsed = entry.safeParse(value);
    if (!key.startsWith('node_modules/') || !name.safeParse(id).success || !parsed.success ||
        parsed.data.link || !version.safeParse(parsed.data.version).success || (parsed.data.name && parsed.data.name !== id)) {
      ctx.addIssue({ code: 'custom', path: ['packages', key], message: 'Expected a concrete top-level npm release. No aliases or links.' });
      continue;
    }
    installed.set(id, parsed.data);
  }
  if (!direct.size) ctx.addIssue({ code: 'custom', message: 'Missing direct dependency ranges.' });
  return { direct, installed, engines: project.data.engines, peers: project.data.peerDependencies };
});

// Keep the raw document shape in the transport and parse it just once at the gate.
export const NpmLockInput = z.record(z.unknown()).pipe(lockfile);
export const NpmManifestInput = z.record(z.unknown()).pipe(NpmManifest);

type Problem = { check: string; required?: string; actual?: string };
export type InstallCheck = {
  status: 'COMPATIBLE' | 'INCOMPATIBLE' | 'INCOMPLETE';
  locked_version?: string;
  problems: Problem[];
  omitted?: number;
};

export function checkInstall(
  input: OssPackageHealthInput, index: number, release: string | null, reg: RegistryPackageEvidence | undefined,
  invalidTime: boolean,
): InstallCheck | undefined {
  const pkg = input.packages[index]!;
  const snapshot = input.include_live_lookup ? undefined : pkg.provided_metadata;
  const manifest = reg?.manifest ?? snapshot?.npm_manifest;
  const problems: Problem[] = [];
  let incomplete = false;
  const gap = (check: string) => { incomplete = true; problems.push({ check }); };
  if (invalidTime) gap('CHECK_RELEASE_TIMESTAMP');
  const compare = (check: string, range: string, actual: string | undefined) => {
    if (!validRange(range)) return gap(check + '.unsupported_range');
    if (!actual) {
      incomplete = true;
      problems.push({ check, required: range });
    } else if (!satisfies(actual, range)) problems.push({ check, required: range, actual });
  };
  const lock = input.npm_lock;
  let locked: string | undefined;
  if (pkg.ecosystem === 'pypi') {
    const python = input.python_version;
    const spec = reg ? reg.requiresPython : snapshot?.requires_python;
    if (!python && snapshot?.requires_python === undefined) return;
    if (spec === undefined || (!input.include_live_lookup && snapshot?.yanked === undefined)) gap('PYPI_RELEASE_METADATA');
    if (spec && !validPythonRange(spec)) gap('requires_python.unsupported_range');
    else if (spec && (!python || !matchesPython(python, spec))) {
      if (!python) incomplete = true;
      problems.push({ check: 'requires_python', required: spec, ...(python && { actual: python }) });
    }
  } else {
    if (!lock && !input.node_version && !snapshot?.npm_manifest) return;
    const installed = lock?.installed.get(pkg.name);
    locked = installed?.version;
    if (!manifest) gap('RELEASE_MANIFEST');
    if (lock) {
      if (!input.node_version) gap('NODE_VERSION');
      const range = lock.direct.get(pkg.name);
      if (!range || !locked) gap('DIRECT_LOCK_ENTRY');
      else {
        compare('root.dependencies', range, release ?? undefined);
        const rootPeer = lock.peers?.[pkg.name];
        if (typeof rootPeer === 'string') compare('root.peerDependencies', rootPeer, release ?? undefined);
        if (release === locked) {
          // A requirement from another release cannot constrain a proposed
          // replacement, but two primary records for the same pin must agree.
          const verify = (check: string, rule: string, declared: string | undefined, actual?: string) => {
            if (!declared || validRange(rule) !== validRange(declared)) gap(check + '.manifest_conflict');
            compare(check, rule, actual);
          };
          if (installed?.engines?.node) verify('lock.engines.node', installed.engines.node, manifest?.engines?.node, input.node_version);
          for (const [key, rule] of Object.entries(installed?.peerDependencies ?? {})) {
            const optional = installed?.peerDependenciesMeta?.[key]?.optional === true;
            if (optional !== (manifest?.peerDependenciesMeta?.[key]?.optional === true)) gap('lock.peerDependenciesMeta.' + key);
            if (optional && !lock.installed.has(key) && manifest?.peerDependencies?.[key] === rule) continue;
            verify('lock.peerDependencies.' + key, rule, manifest?.peerDependencies?.[key], lock.installed.get(key)?.version);
          }
          if (installed?.integrity && installed.integrity !== manifest?.dist?.integrity) gap('LOCK_INTEGRITY');
          const file = installed?.resolved;
          if (file && file !== 'https://registry.npmjs.org/' + pkg.name + '/-/' + pkg.name.split('/').pop() + '-' + locked + '.tgz') {
            gap('LOCK_REGISTRY_OR_TARBALL');
          }
        }
      }
      if (lock.engines?.node) compare('root.engines.node', lock.engines.node, input.node_version);
      for (const [key, peer] of lock.installed) {
        const required = peer.peerDependencies?.[pkg.name];
        if (key !== pkg.name && typeof required === 'string') compare(key + '.peerDependencies', required, release ?? undefined);
      }
    }
    if (manifest?.engines?.node) compare('engines.node', manifest.engines.node, input.node_version);
    for (const [key, required] of Object.entries(manifest?.peerDependencies ?? {})) {
      const peer = lock?.installed.get(key);
      if (!peer && lock && manifest?.peerDependenciesMeta?.[key]?.optional) continue;
      compare('peerDependencies.' + key, required, peer?.version);
    }
  }
  return {
    status: incomplete ? 'INCOMPLETE' : problems.length ? 'INCOMPATIBLE' : 'COMPATIBLE',
    ...(locked && { locked_version: locked }), problems: problems.slice(0, 3),
    ...(problems.length > 3 && { omitted: problems.length - 3 }),
  };
}
