import type { AppPlatform, LockfileFormat, SdkEntryInput } from './schema.js';

export const MAX_PACKAGES = 500;
type Format = Exclude<LockfileFormat, 'auto'> | 'structured_array';
export interface Dependency {
  name: string;
  version: string | null;
  platform: AppPlatform;
  format: Format;
  revision?: string;
  unresolved: boolean;
}

export interface NormalizedSdkMap {
  format: string;
  entries: Map<string, Dependency>;
  non_release_count: number;
}

export class InputIssue extends Error {}
export function expectInput(ok: unknown, message: string): asserts ok {
  if (!ok) throw new InputIssue(message);
}

export function record(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

export function readObject(text: string, message: string): Record<string, unknown> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new InputIssue(message);
  }
  expectInput(record(parsed), message);
  return parsed;
}

export function keyOf(name: string): string {
  // Subspec, npm scope and Maven group are all part of the identity.
  return name.trim().toLowerCase();
}

const identifier = /^(?:@[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+|[A-Za-z0-9_][A-Za-z0-9_+.-]*(?::[A-Za-z0-9_+.-]+|(?:\/[A-Za-z0-9_+.-]+){1,4})?)$/;
const pin = /^v?\d+(?:\.\d+){0,3}(?:[-+][\w.-]+)?(?:\+[\w.-]+)?$/;
const semver = /^v?(\d{1,9}(?:\.\d{1,9}){0,3})$/;
const coordinate = /^([\w.-]+:[\w.-]+):([\w.+-]+)$/;
const invalidGraph = 'Invalid dependency graph. Supply complete release pins or structured SDKs.';
const invalidJSON = 'Invalid JSON dependency file. Expected Package.resolved pins or package.json dependencies.';

export function classifyVersion(before: Dependency, after: Dependency) {
  if (before.version === after.version && before.revision === after.revision && before.platform === after.platform) return 'EXISTING_ACTIVE';
  const a = semver.exec(before.version ?? '')?.[1]?.split('.').map(Number);
  const b = semver.exec(after.version ?? '')?.[1]?.split('.').map(Number);
  if (a && b) {
    for (let i = 0; i < Math.max(a.length, b.length); i++) {
      const difference = (b[i] ?? 0) - (a[i] ?? 0);
      if (difference > 0) return 'UPGRADED';
      if (difference < 0) return 'DOWNGRADED';
    }
  }
  return 'CHANGED';
}

export function parseDependencies(
  array: SdkEntryInput[] | undefined,
  raw: string | undefined,
  hint: LockfileFormat,
  platform: AppPlatform,
): NormalizedSdkMap {
  const entries = new Map<string, Dependency>();
  let skipped = 0;
  let format: Format | 'auto' = hint;
  const add = (name: unknown, version: unknown, source: Format, target?: AppPlatform, revision?: string) => {
    expectInput(typeof name === 'string' && name.length <= 160 && !name.includes('..') && identifier.test(name), invalidGraph);
    expectInput(version == null || typeof version === 'string', invalidGraph);
    const native = name.includes(':') || source === 'gradle' ? 'android'
      : source === 'podfile_lock' || source === 'package_resolved' ? 'ios' : undefined;
    expectInput(!native || !target || native === target, 'The SDK platform conflicts with the dependency format.');
    const id = keyOf(name);
    const old = entries.get(id);
    const scope = native ?? target ?? old?.platform ?? platform;
    expectInput(platform === 'cross_platform' || platform === scope, 'The dependency is incompatible with the selected platform.');
    // A git URL or a local path can contain credentials. Never serialize one as a pin.
    const value = version?.trim();
    const safe = value && value.length <= 64 && /^[\w^~+*<>=|. -]+$/.test(value) ? value : null;
    const candidate: Dependency = {
      name, version: safe, platform: scope, format: source, revision,
      unresolved: !safe || (!pin.test(safe) && !(revision && /^[a-f0-9]{7,64}$/i.test(revision))),
    };
    if (old) {
      expectInput(old.platform === scope && (!old.version || !safe || old.version === safe) &&
        (!old.revision || !revision || old.revision === revision), 'Conflicting SDK versions or platforms. Supply one release variant.');
      if (!old.version && safe) entries.set(id, { ...old, version: safe, unresolved: candidate.unresolved });
      return;
    }
    expectInput(entries.size < MAX_PACKAGES, 'More than 500 release packages. Supply a narrower release graph.');
    entries.set(id, candidate);
  };

  if (raw !== undefined) {
    const text = raw.trim();
    expectInput(text, invalidGraph);
    const json = text.startsWith('{') ? readObject(text, invalidJSON) : null;
    if (format === 'auto') {
      if (json) format = ('pins' in json || (record(json.object) && 'pins' in json.object)) ? 'package_resolved' : 'package_json';
      else if (/^PODS:/m.test(text)) format = 'podfile_lock';
      else if (/^packages:/m.test(text)) format = 'pubspec_lock';
      else format = 'gradle';
    }
    if (format === 'package_resolved') {
      const pins = json?.pins ?? (record(json?.object) ? json.object.pins : undefined);
      expectInput(Array.isArray(pins), invalidJSON);
      for (const item of pins) {
        expectInput(record(item) && record(item.state), invalidJSON);
        const { version, revision } = item.state;
        expectInput(revision == null || (typeof revision === 'string' && /^[a-f0-9]{7,64}$/i.test(revision)), invalidJSON);
        expectInput((typeof version === 'string' && version.trim()) || revision, invalidJSON);
        add(item.identity ?? item.package, version ?? revision, format, 'ios', revision ?? undefined);
      }
    } else if (format === 'package_json') {
      expectInput(json && !('lockfileVersion' in json) &&
        ('dependencies' in json || 'optionalDependencies' in json || 'devDependencies' in json), invalidJSON);
      for (const bucket of ['dependencies', 'optionalDependencies', 'devDependencies']) {
        if (!(bucket in json)) continue;
        const deps = json[bucket];
        expectInput(record(deps), invalidJSON);
        for (const [name, version] of Object.entries(deps)) {
          expectInput(typeof version === 'string' && version.trim(), invalidJSON);
          if (bucket === 'devDependencies') skipped++;
          else add(name, version, format);
        }
      }
    } else if (format === 'podfile_lock') {
      let pods = false;
      let found = false;
      for (const line of text.split(/\r?\n/)) {
        if (/^PODS:\s*(?:\[\])?\s*$/.test(line)) {
          pods = found = true;
          continue;
        }
        if (!pods || !line.trim() || /^\s*#/.test(line)) continue;
        if (/^[A-Z][A-Z0-9 _-]+:/.test(line)) break;
        if (/^ {4}/.test(line)) continue;
        const pod = /^  - ["']?([^\s("']+)\s+\(([^)]+)\)["']?:?\s*$/.exec(line);
        expectInput(pod && pod[2]?.trim(), invalidGraph);
        add(pod[1], pod[2], format);
      }
      expectInput(found && (entries.size || /^PODS:\s*\[\]/m.test(text)), invalidGraph);
    } else if (format === 'pubspec_lock') {
      let packages = false;
      let name: string | undefined;
      let dev = false;
      for (const line of text.split(/\r?\n/)) {
        if (/^packages:\s*(?:\{\})?\s*$/.test(line)) { packages = true; continue; }
        if (!packages || !line.trim() || /^\s*#/.test(line)) continue;
        if (/^\S/.test(line)) break;
        const pkg = /^  ([\w.-]+):\s*$/.exec(line);
        if (pkg) {
          expectInput(!name, invalidGraph);
          name = pkg[1];
          dev = false;
        } else if (/^    dependency:\s*["']?direct dev/.test(line)) {
          dev = true;
        } else if (/^    version:/.test(line)) {
          const version = /^    version:\s*["']?([^\s"']+)["']?\s*$/.exec(line);
          expectInput(name && version, invalidGraph);
          if (dev) skipped++;
          else add(name, version[1], format);
          name = undefined;
        } else {
          expectInput(/^    /.test(line), invalidGraph);
        }
      }
      expectInput(packages && !name && (entries.size || skipped || /^packages:\s*\{\}/m.test(text)), invalidGraph);
    } else {
      // One selected Gradle dependency lock or a list of literal release coordinates.
      let valid = false;
      for (const line of text.split(/\r?\n/).map((v) => v.trim())) {
        if (!line || line.startsWith('#') || line.startsWith('//')) continue;
        if (line.startsWith('empty=')) { valid = true; continue; }
        const declaration = /^([\w]+)\s*\(?["']([^"']+)["']\)?\s*;?$/.exec(line);
        const [spec, configurations] = line.split('=');
        const parts = coordinate.exec(declaration?.[2] ?? spec ?? '');
        expectInput(parts && !line.includes('=='), invalidGraph);
        valid = true;
        const variants = (declaration?.[1] ?? configurations)?.split(',');
        if (variants?.every((v) => /debug|test|lint|compileOnly|annotationProcessor|kapt|ksp/i.test(v))) skipped++;
        else add(parts[1], parts[2], format);
      }
      expectInput(valid, invalidGraph);
    }
  }

  for (const item of array ?? []) add(item.name, item.version, 'structured_array', item.platform);
  return {
    format: raw === undefined ? (array ? 'structured_array' : 'none') : format + (array?.length ? '+structured_array' : ''),
    entries,
    non_release_count: skipped,
  };
}
