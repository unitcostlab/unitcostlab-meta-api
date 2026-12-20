#!/usr/bin/env node
// Run after matrix:export-apify. Produces local private source archives only.
// Each Actor gets its own .actor directory at archive root and the same code.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFileSync, globSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../', import.meta.url));
const generated = resolve(process.env.UNITCOSTLAB_RELEASE_DIR || root);
if (process.argv.length !== 3) throw Error('Usage: node ops/apify-matrix/package.mjs <new-directory>');
const output = resolve(process.argv[2]);
const listings = JSON.parse(readFileSync(join(generated, 'ops/apify-matrix/store-listings.json'), 'utf8'));
const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
const version = pkg.version.split('.').slice(0, 2).join('.');
const assets = ['actor.json', 'README.md', 'dataset_schema.json', 'input_schema.json',
  'output_schema.json', 'pay_per_event.json', 'web_server_openapi.json'];
const shared = ['Dockerfile', 'package.json', 'package-lock.json', 'tsconfig.json', 'workbench_kit/index.mjs',
  'workbench_kit/package.json', ...globSync(['src/**/*.ts', 'types/**/*.ts', 'rules/*.json',
    'workbench_kit/vendor/*/*.tgz'], { cwd: root }).sort()];
const hashes = {};
function copy(source, target) {
  if (!lstatSync(source).isFile()) throw Error('Expected a regular build input: ' + source);
  mkdirSync(dirname(target), { recursive: true });
  copyFileSync(source, target);
}

if (new Set(listings.map(item => item.name)).size !== 6) throw Error('Expected six distinct Actor listings');
mkdirSync(output, { mode: 0o700 });
const stage = mkdtempSync(join(tmpdir(), 'ucl-actor-'));
try {
  for (const file of shared) copy(join(root, file), join(stage, file));
  for (const { name, actor_dir } of listings) {
    if (!/^unitcostlab-[a-z0-9-]+$/.test(name) ||
        !/^(?:ops\/apify-matrix\/(?:official|thin-shells\/[a-z-]+)\/)?\.actor$/.test(actor_dir)) {
      throw Error('Invalid Actor manifest');
    }
    const dir = join(generated, actor_dir);
    const actor = JSON.parse(readFileSync(join(dir, 'actor.json'), 'utf8'));
    if (actor.name !== name || actor.version !== version) throw Error('Stale Actor export: ' + name);
    for (const file of assets) copy(join(dir, file), join(stage, '.actor', file));
    const archive = name + '.zip';
    execFileSync('zip', ['-Xq', join(output, archive), '-@'], {
      cwd: stage, input: [...shared, ...assets.map(file => '.actor/' + file)].join('\n') + '\n', timeout: 60_000,
    });
    hashes[archive] = createHash('sha256').update(readFileSync(join(output, archive))).digest('hex');
  }
  writeFileSync(join(output, 'sha256.json'), JSON.stringify(hashes, null, 2) + '\n');
  console.log('Prepared ' + listings.length + ' private Actor source archives in ' + output);
} finally {
  rmSync(stage, { recursive: true, force: true });
}
