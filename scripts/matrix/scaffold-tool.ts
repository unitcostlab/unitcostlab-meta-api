#!/usr/bin/env tsx
/**
 * UnitCostLab Matrix SKU Scaffolder
 *
 * Generates a ready-to-wire stateless Meta-API skeleton under src/tools/<slug>/
 * and a starter test suite under tests/<slug>.test.ts following the 4-shell contract
 * (REST + Remote MCP + x402 + Apify PPE with $0.01 fine-grained credits).
 *
 * Usage:
 *   npx tsx scripts/matrix/scaffold-tool.ts <slug> --mcp <mcp_name> --price 0.05 --group devops-software --title "..."
 */

import fs from 'node:fs';
import path from 'node:path';

interface CliOptions {
  slug: string;
  mcpName: string;
  priceUsd: number;
  creditsPerCall: number;
  group: 'trade-sourcing' | 'compliance-legal' | 'devops-software' | 'ecommerce-intel';
  title: string;
  domain: string;
  dryRun: boolean;
}

function toPascalCase(slug: string): string {
  return slug
    .split('-')
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join('');
}

function toScreamingSnake(slug: string): string {
  return slug.replace(/-/g, '_').toUpperCase();
}

function parseArgs(argv: string[]): CliOptions {
  const args = argv.slice(2);
  const slug = args[0];
  if (!slug || slug.startsWith('--') || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
    throw new Error(
      'Usage: npx tsx scripts/matrix/scaffold-tool.ts <kebab-slug> [--mcp snake_name] [--price 0.05] [--group trade-sourcing|compliance-legal|devops-software|ecommerce-intel] [--title "..."] [--domain "..."] [--dry-run]',
    );
  }

  let mcpName = slug.replace(/-/g, '_');
  let priceUsd = 0.05;
  let group: CliOptions['group'] = 'devops-software';
  let title = `${toPascalCase(slug)} Auditor`;
  let domain = 'Automated Agent Verification';
  let dryRun = false;

  for (let i = 1; i < args.length; i += 1) {
    const flag = args[i];
    const next = args[i + 1];
    if (flag === '--mcp' && next) {
      mcpName = next;
      i += 1;
    } else if (flag === '--price' && next) {
      priceUsd = Number(next);
      i += 1;
    } else if (flag === '--group' && next) {
      if (
        next === 'trade-sourcing' ||
        next === 'compliance-legal' ||
        next === 'devops-software' ||
        next === 'ecommerce-intel'
      ) {
        group = next;
      } else {
        throw new Error(`Invalid --group: ${next}`);
      }
      i += 1;
    } else if (flag === '--title' && next) {
      title = next;
      i += 1;
    } else if (flag === '--domain' && next) {
      domain = next;
      i += 1;
    } else if (flag === '--dry-run') {
      dryRun = true;
    }
  }

  if (!Number.isFinite(priceUsd) || priceUsd < 0.01 || priceUsd > 5) {
    throw new Error(`--price must be between 0.01 and 5.00 USD (got ${priceUsd})`);
  }

  const creditsPerCall = Math.max(1, Math.round(priceUsd * 100));
  return {
    slug,
    mcpName,
    priceUsd: Number((creditsPerCall / 100).toFixed(2)),
    creditsPerCall,
    group,
    title,
    domain,
    dryRun,
  };
}

function buildFiles(opts: CliOptions): Map<string, string> {
  const pascal = toPascalCase(opts.slug);
  const upper = toScreamingSnake(opts.slug);
  const files = new Map<string, string>();

  files.set(
    `src/tools/${opts.slug}/schema.ts`,
    `import { z } from 'zod';

export const ${pascal}InputBaseSchema = z.object({
  subject: z.string().trim().min(2).max(200).describe('Primary subject identifier or payload text to evaluate.'),
  strict_mode: z.boolean().default(true).describe('Set true to enforce strict rule checks and return REVIEW_REQUIRED on warnings.'),
});

export const ${pascal}InputSchema = ${pascal}InputBaseSchema;

export type ${pascal}Input = z.infer<typeof ${pascal}InputSchema>;

export interface ${pascal}Output {
  meta: {
    schema_version: '1.0';
    rules_version: string;
    latency_ms: number;
  };
  verdict: 'PASS' | 'REVIEW_REQUIRED';
  findings: Array<{ code: string; severity: 'INFO' | 'MEDIUM' | 'HIGH'; summary: string }>;
  disclaimer: string;
}

export const ${upper}_SEO_METADATA = {
  mcpName: '${opts.mcpName}',
  routePath: '/v1/${opts.slug}',
  slug: '${opts.slug}',
  creditsPerCall: ${opts.creditsPerCall},
  priceUsd: ${opts.priceUsd},
  title: '${opts.title.replace(/'/g, "\\'")}',
  description:
    'Deterministic stateless Meta-API for ${opts.title.replace(/'/g, "\\'")}. Returns structured JSON verdicts with strict 400/503=$0 zero-charge guarantees.',
  tags: ['${opts.slug}', '${opts.group}', 'unitcostlab'],
  inputExample: {
    subject: 'sample-input',
    strict_mode: true,
  },
} as const;
`,
  );

  files.set(
    `src/tools/${opts.slug}/engine.ts`,
    `import type { ${pascal}Input, ${pascal}Output } from './schema.js';

export const ${upper}_RULES_VERSION = '2026-${opts.slug}-v1';

export function evaluate${pascal}(input: ${pascal}Input): ${pascal}Output {
  const started = performance.now();
  const findings: ${pascal}Output['findings'] = [];

  if (input.strict_mode && input.subject.length < 4) {
    findings.push({
      code: 'SHORT_SUBJECT_REVIEW',
      severity: 'MEDIUM',
      summary: 'Subject identifier is shorter than 4 characters under strict_mode.',
    });
  }

  return {
    meta: {
      schema_version: '1.0',
      rules_version: ${upper}_RULES_VERSION,
      latency_ms: Math.max(1, Math.round(performance.now() - started)),
    },
    verdict: findings.length > 0 ? 'REVIEW_REQUIRED' : 'PASS',
    findings,
    disclaimer: 'Deterministic rule-based analysis; verify high-stakes actions with primary records.',
  };
}
`,
  );

  files.set(
    `src/tools/${opts.slug}/service.ts`,
    `import { evaluate${pascal} } from './engine.js';
import type { ${pascal}Input, ${pascal}Output } from './schema.js';

export interface ${pascal}ExecutionResult {
  output: ${pascal}Output;
  upstreamCostUsd: number;
  responseBytes: number;
}

export class ${pascal}Service {
  evaluate(input: ${pascal}Input): ${pascal}ExecutionResult {
    const output = evaluate${pascal}(input);
    const responseBytes = Buffer.byteLength(JSON.stringify(output), 'utf8');
    return {
      output,
      upstreamCostUsd: 0,
      responseBytes,
    };
  }
}
`,
  );

  files.set(
    `tests/${opts.slug}.test.ts`,
    `import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { evaluate${pascal} } from '../src/tools/${opts.slug}/engine.js';
import { ${pascal}InputSchema, ${upper}_SEO_METADATA } from '../src/tools/${opts.slug}/schema.js';

describe('${opts.title.replace(/'/g, "\\'")}', () => {
  it('evaluates sample input deterministically', () => {
    const parsed = ${pascal}InputSchema.parse(${upper}_SEO_METADATA.inputExample);
    const out = evaluate${pascal}(parsed);
    assert.equal(out.verdict, 'PASS');
  });
});
`,
  );

  return files;
}

function main() {
  const opts = parseArgs(process.argv);
  const root = process.cwd();
  const files = buildFiles(opts);

  for (const [relPath, content] of files) {
    const absPath = path.join(root, relPath);
    if (fs.existsSync(absPath) && !opts.dryRun) {
      throw new Error(`Refusing to overwrite existing file: ${relPath}`);
    }
    if (opts.dryRun) {
      console.log(`[dry-run] would write ${relPath} (${content.length} bytes)`);
    } else {
      fs.mkdirSync(path.dirname(absPath), { recursive: true });
      fs.writeFileSync(absPath, content, 'utf8');
      console.log(`created ${relPath}`);
    }
  }

  console.log('\nNext wiring steps (mandatory per docs/TOOL_DISCOVERABILITY_SPEC.md):');
  console.log(`1. Register ${toPascalCase(opts.slug)}Service in src/core/runtime.ts`);
  console.log(`2. Add ${opts.slug} entry in src/core/catalog.ts (group: ${opts.group}, ${opts.creditsPerCall} credits / $${opts.priceUsd.toFixed(2)})`);
  console.log(`3. Wire route/schema in src/shells/{monid-connector,x402-middleware,mcp-server,http-server,apify-entry}.ts`);
  console.log(`4. Add canonical discoverability entry in src/core/discoverability-data.ts (useWhen, minimumInput, valueAndOutput, scopeBoundary, studioRouting, llmsRoutingTask, registryTitle <= 100, registryDescription <= 100, paramDescriptions)`);
  console.log(`5. Add 4 golden selection cases (direct, colloquial, confusable, negative) in evals/tool-selection-eval.json`);
  console.log(`6. Add a zero-IO preset in src/portal/presets.ts, then export & verify:`);
  console.log('   npm run matrix:export-apify && npm run matrix:export-distribution && npm run docs:tools && npm test && npm run eval:selection');
}

main();
