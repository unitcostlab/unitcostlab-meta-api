#!/usr/bin/env tsx
/**
 * UnitCostLab Recipe Factory Scaffold (ADR-0016).
 * Reads ops/recipe-factory/blueprint.json and scaffolds a type-safe flagship recipe module
 * plus discoverability & eval checklist so Waves 2-4 scale with zero boilerplate drift.
 *
 * Usage:
 *   npm run recipes:scaffold -- R20
 *   npm run recipes:scaffold -- --list
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

interface BlueprintRecipe {
  id: string;
  wave: number;
  status: string;
  tier: string;
  slug: string;
  mcpName: string;
  title: string;
  matrixGroup: 'trade-sourcing' | 'compliance-legal' | 'devops-software' | 'ecommerce-intel';
  domain: string;
  creditsPerCall: number;
  upstreamCostCapUsd: number;
  monidEndpoints: string[];
  freeSources: string[];
}

interface BlueprintFile {
  recipes: BlueprintRecipe[];
}

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const BLUEPRINT_PATH = path.join(ROOT, 'ops/recipe-factory/blueprint.json');

function loadBlueprint(): BlueprintFile {
  return JSON.parse(fs.readFileSync(BLUEPRINT_PATH, 'utf8')) as BlueprintFile;
}

function toCamelExport(id: string): string {
  return id.toLowerCase();
}

function buildRecipeTemplate(entry: BlueprintRecipe): string {
  const exportName = toCamelExport(entry.id);
  const priceUsd = (entry.creditsPerCall * 0.01).toFixed(2);
  const regTitle = `${entry.title.slice(0, 84)} | UnitCostLab`;
  return `import { z } from 'zod';
import { createRecipeCallScope, RecipeUpstreamError } from '../core/monid-recipes.js';
import { defineRecipe, RecipeMetaSchema, RecipeSourceReceiptSchema } from './types.js';

const CAP_USD = ${entry.upstreamCostCapUsd};
const MAX_PAYLOAD_BYTES = 4096;

const inputSchema = z.strictObject({
  query: z.string().trim().min(2).max(160)
    .describe('Primary entity identifier, ticker, domain, VIN, or target query to audit.'),
});

const outputSchema = z.object({
  verdict: z.enum(['STRONG_SIGNAL', 'MIXED_SIGNAL', 'RISK_FLAGGED', 'LIMITED_EVIDENCE']),
  subject: z.string(),
  summary: z.string(),
  findings: z.array(z.string()).max(6),
  limitations: z.array(z.string()).max(6),
  sources: z.array(RecipeSourceReceiptSchema).max(10),
  meta: RecipeMetaSchema,
});

export const ${exportName} = defineRecipe({
  id: '${entry.id}',
  slug: '${entry.slug}',
  mcpName: '${entry.mcpName}',
  shortLabel: '${entry.title.slice(0, 32)}',
  title: '${entry.title}',
  domain: '${entry.domain}',
  audience: 'Analysts, operators, and autonomous decision agents',
  matrixGroup: '${entry.matrixGroup}',
  creditsPerCall: ${entry.creditsPerCall},
  upstreamCostCapUsd: CAP_USD,
  latencyTarget: '3–12s live multi-source',
  maxPayloadBytes: MAX_PAYLOAD_BYTES,
  tags: ['recipes', '${entry.tier}', '${entry.matrixGroup}'],
  // TODO: Replace with live monid_inspect verified ingredient IDs from src/core/monid-recipes.ts
  // Planned Monid endpoints: ${entry.monidEndpoints.join(', ')}
  requiredIngredients: [],
  optionalIngredients: [],
  freeSources: ${JSON.stringify(entry.freeSources)},
  description: '${entry.title} combining orthogonal live Monid sources and deterministic scoring.',
  inputExample: { query: 'example-target' },
  inputSchema,
  outputSchema,
  discoverability: {
    slug: '${entry.slug}',
    mcpName: '${entry.mcpName}',
    useWhen: 'Use when auditing ${entry.title.toLowerCase()} across orthogonal live external data sources.',
    minimumInput: 'Requires a concrete target identifier (query).',
    valueAndOutput: 'Fuses live multi-source signals into a cross-verified verdict with evidence receipts.',
    scopeBoundary: 'Not for general educational explanations or offline-only calculations.',
    llmsRoutingTask: '${entry.title}',
    registryTitle: '${regTitle}',
    registryDescription: '${entry.title.slice(0, 65)} — $${priceUsd}/call ($0 on errors).',
  },
  async execute(runtime, input) {
    if (!runtime.recipeRunner) {
      throw new RecipeUpstreamError('Monid recipe runner is not configured.');
    }
    const startedAt = Date.now();
    const scope = createRecipeCallScope({
      runner: runtime.recipeRunner,
      cache: runtime.recipeCache,
      maxUpstreamCostUsd: CAP_USD,
    });

    // TODO: Dispatch required + optional scope.callMonid(...) calls in parallel and compute cross-source verdict.
    const output = outputSchema.parse({
      verdict: 'LIMITED_EVIDENCE',
      subject: input.query,
      summary: 'Scaffold placeholder — wire verified Monid ingredients before registering.',
      findings: [],
      limitations: ['Scaffold not yet wired to live ingredients.'],
      sources: scope.receipts,
      meta: {
        recipe_id: '${entry.id}',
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
`;
}

function main(): void {
  const args = process.argv.slice(2);
  const blueprint = loadBlueprint();

  if (args.length === 0 || args.includes('--list')) {
    console.log('UnitCostLab Recipe Factory Blueprint (ADR-0016):');
    for (const r of blueprint.recipes) {
      const price = `$${(r.creditsPerCall * 0.01).toFixed(2)}`;
      console.log(`  ${r.id} [Wave ${r.wave} · ${r.status.padEnd(12)} · ${r.tier.padEnd(9)} · ${price.padStart(5)}] ${r.slug}`);
    }
    return;
  }

  const targetId = args[0]!.toUpperCase();
  const entry = blueprint.recipes.find((r) => r.id.toUpperCase() === targetId);
  if (!entry) {
    console.error(`Unknown recipe ID "${targetId}". Run with --list to see R13-R50.`);
    process.exit(1);
  }

  const outFile = path.join(ROOT, 'src/recipes', `${entry.id.toLowerCase()}-${entry.slug}.ts`);
  if (fs.existsSync(outFile) && !args.includes('--force')) {
    console.error(`File already exists: ${outFile} (pass --force to overwrite)`);
    process.exit(1);
  }

  fs.writeFileSync(outFile, buildRecipeTemplate(entry), 'utf8');
  console.log(`Scaffolded ${entry.id} (${entry.slug}) -> ${path.relative(ROOT, outFile)}`);
  console.log('\nNext steps:');
  console.log(`  1. Run $0.00 read-only monid_inspect on: ${entry.monidEndpoints.join(', ')}`);
  console.log('  2. Register verified ingredients in src/core/monid-recipes.ts (with maxLimit & p95 timeoutMs)');
  console.log(`  3. Implement cross-source chemistry in ${path.relative(ROOT, outFile)}`);
  console.log('  4. Register export in src/recipes/index.ts & add 5 eval cases in evals/{recipes,tool}-selection-eval.json');
  console.log('  5. Run: npm run recipes:export && npm run docs:tools && npm run matrix:export-distribution && npm run matrix:export-apify && npm run verify:release');
}

main();
