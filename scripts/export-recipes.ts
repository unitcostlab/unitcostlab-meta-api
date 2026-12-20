#!/usr/bin/env tsx
// Generate docs and the recipe-only channel pack in the selected release directory.

import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { loadConfig, PROJECT_ROOT } from '../src/config.js';
import { RECIPE_INGREDIENTS, type RecipeIngredientSpec } from '../src/core/monid-recipes.js';
import {
  buildRecipesMonidManifest,
  buildRecipesOpenApiSpec,
  compileRecipeMcpDescription,
  recipeInputJsonSchema,
  RECIPES,
  type RecipeDefinition,
} from '../src/recipes/index.js';

import { PUBLIC_BASE, listing, buildMcpServerReadme, buildSkillMarkdown, cardFor, bundleCard } from './matrix/listings.js';
import { monidRecipeFiles } from './matrix/monid-recipes.js';
import { API_VERSION } from '../src/core/version.js';

function writeDeterministic(filePath: string, content: string): void {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, content, 'utf8');
}

function parameterRows(recipe: RecipeDefinition) {
  const schema = recipeInputJsonSchema(recipe);
  const required = new Set((schema.required ?? []) as string[]);
  const props = schema.properties as Record<string, { type?: string; description?: string }>;
  return Object.entries(props).map(([key, prop]) => {
    const desc = prop.description?.replaceAll('|', '\\|').replaceAll('\n', ' ') ?? '';
    return `| \`${key}\` | ${prop.type ?? 'union'} | ${required.has(key) ? 'yes' : 'no'} | ${desc} |`;
  });
}

function renderRecipeDoc(baseUrl: string, recipe: RecipeDefinition): string {
  const ingredientRows = [...recipe.requiredIngredients, ...recipe.optionalIngredients].map((id) => {
    const spec: RecipeIngredientSpec = RECIPE_INGREDIENTS[id];
    const role = recipe.requiredIngredients.includes(id) ? 'Required' : 'Optional';
    return `| \`${spec.id}\` | \`${spec.provider}:${spec.endpoint}\` | ${role} | \`$${spec.unitUsd}\` | \`${spec.lockedRoute ?? 'default'}\` | ${spec.summary} |`;
  });

  return [
    `# ${recipe.id}: ${recipe.title}`,
    '',
    '[Recipe index](./README.md) · [Supporting API reference](../tools/README.md)',
    '',
    `> **UnitCostLab Flagship Live-Data Recipe** · \`POST ${recipe.routePath}\` · MCP \`${recipe.mcpName}\` · **${recipe.creditsPerCall} credits (\`$${recipe.priceUsd.toFixed(2)}\`)** · Upstream Cost Cap \`$${recipe.upstreamCostCapUsd.toFixed(4)}\` · Errors (\`400/401/402/409/413/429/503\`) = **\`$0.00\`**`,
    '',
    '## Overview',
    '',
    compileRecipeMcpDescription(recipe, 'single'),
    '',
    `- **Domain**: ${recipe.domain}`,
    `- **Built For**: ${recipe.audience}`,
    `- **Latency Target**: ${recipe.latencyTarget}`,
    `- **Portal Page**: ${baseUrl}/recipes/${recipe.slug}`,
    `- **Dedicated Remote MCP**: \`${baseUrl}/mcp/recipes/${recipe.slug}\``,
    `- **Bundle Remote MCP**: \`${baseUrl}/mcp/recipes\``,
    `- **OpenAPI 3.1 Spec**: ${baseUrl}/openapi/recipes/${recipe.slug}.json`,
    '',
    '## Input Parameters',
    '',
    '| Field | Type | Required | Description |',
    '|---|---|---|---|',
    ...parameterRows(recipe),
    '',
    '## Monid Ingredients',
    '',
    'Delivery requires two independent external sources. Missing required evidence without a verified fallback returns HTTP 503 at zero charge. Check source receipts, coverage and decision limits before acting.',
    '',
    '| Ingredient ID | Provider Endpoint | Role | Unit USD | Locked Route | Purpose |',
    '|---|---|---|---:|---|---|',
    ...ingredientRows,
    '',
    '## Free Official Feeds & Local Engines',
    '',
    ...recipe.freeSources.map((s) => `- ${s}`),
    '',
    '## Example Request',
    '',
    '```bash',
    `curl -sS -X POST ${baseUrl}${recipe.routePath} \\`,
    '  -H "Authorization: Bearer $UNITCOSTLAB_API_KEY" \\',
    '  -H "Idempotency-Key: $(uuidgen)" \\',
    '  -H "Content-Type: application/json" \\',
    `  --data-raw '${JSON.stringify(recipe.inputExample).replaceAll("'", "'\\''")}'`,
    '```',
    '',
    '## Example Input',
    '',
    '```json',
    JSON.stringify(recipe.inputExample, null, 2),
    '```',
    '',
    '## Remote MCP Invocation',
    '',
    '```json',
    JSON.stringify(
      {
        jsonrpc: '2.0',
        id: 1,
        method: 'tools/call',
        params: {
          name: recipe.mcpName,
          arguments: recipe.inputExample,
        },
      },
      null,
      2,
    ),
    '```',
    '',
    '## Billing & Fail-Closed Contract',
    '',
    `- Valid HTTP 200 results debit **${recipe.creditsPerCall} credits** (\`$${recipe.priceUsd.toFixed(2)}\` list) or settle via x402 Base Mainnet USDC.`,
    `- Upstream Monid spend is hard-capped at **\`$${recipe.upstreamCostCapUsd.toFixed(4)}\`** per request (<= 25% of list price) with server-locked routes and TTL caching.`,
    '- Validation failures (`400`), auth failures (`401`/`402`), duplicate `Idempotency-Key` (`409`), rate limits (`429`), and unconfigured/unavailable upstream feeds (`503`) always charge **`$0.00`**.',
    '',
  ].join('\n');
}

function main(): void {
  const config = loadConfig({ publicBaseUrl: PUBLIC_BASE });
  const root = path.resolve(process.env.UNITCOSTLAB_RELEASE_DIR ?? PROJECT_ROOT);
  const distRoot = path.join(root, 'ops/distribution/recipes');
  const docs = path.join(root, 'docs/recipes');
  const native = process.argv.includes('--native-monid');
  const json = (file: string, data: unknown) => writeDeterministic(path.join(distRoot, file), JSON.stringify(data, null, 2) + '\n');
  if (RECIPES.length < 12 || new Set(RECIPES.map(r => r.slug)).size !== RECIPES.length || process.env.UNITCOSTLAB_ENABLED_TOOLS) {
    throw new Error('Expected at least 12 distinct recipes without Actor filters');
  }

  let hasDeno = false;
  if (native) {
    try {
      execFileSync('deno', ['--version'], { timeout: 5000, stdio: 'ignore' });
      hasDeno = true;
    } catch {
      hasDeno = false;
    }
  }
  if (root !== PROJECT_ROOT) {
    for (const file of ['PR_README.md', 'openspec', 'connectors/unitcostlab/provider.ts', 'connectors/unitcostlab/fixtures',
      'connectors/unitcostlab/endpoints/cn-us-landed-cost']) {
      fs.cpSync(path.join(PROJECT_ROOT, 'monid-connector', file), path.join(root, 'monid-connector', file), { recursive: true });
    }
  }
  writeDeterministic(path.join(docs, 'README.md'), [
    `# UnitCostLab · ${RECIPES.length} live-data recipes`,
    '',
    `[Supporting API reference](../tools/README.md) · [Recipe MCP](${PUBLIC_BASE}/mcp/recipes) · [OpenAPI](${PUBLIC_BASE}/openapi/recipes.json)`,
    '',
    'Each request uses one identifier and optional filters. A valid result costs the listed price. Missing required sources and other errors cost $0.00. Verify deployment and source availability before use.',
    '',
    '| ID | Recipe | Minimum input | Price |',
    '|---|---|---|---:|',
    ...RECIPES.map(r => `| ${r.id} | [${r.title.replaceAll('|', '\\|')}](./${r.slug}.md) | ${r.discoverability.minimumInput.replaceAll('|', '\\|')} | $${r.priceUsd.toFixed(2)} |`),
    '',
  ].join('\n'));
  const nativePaths: string[] = [];
  for (const recipe of RECIPES) {
    const tool = listing(recipe);
    const endpoint = path.join('monid-connector/connectors/unitcostlab/endpoints', recipe.slug);
    if (native) {
      for (const [file, text] of Object.entries(monidRecipeFiles(recipe))) {
        const target = path.join(root, endpoint, file);
        writeDeterministic(target, text);
        nativePaths.push(target);
      }
    } else if (root !== PROJECT_ROOT) {
      fs.cpSync(path.join(PROJECT_ROOT, endpoint), path.join(root, endpoint), { recursive: true });
    }
    const single = buildRecipesOpenApiSpec(config, recipe.slug);
    writeDeterministic(path.join(docs, recipe.slug + '.md'), renderRecipeDoc(PUBLIC_BASE, recipe));
    json('openapi/' + recipe.slug + '.json', single);
    json('mcp-registry/' + recipe.slug + '/server.json', cardFor(tool));
    writeDeterministic(path.join(distRoot, 'skills', 'unitcostlab-' + recipe.slug, 'SKILL.md'), buildSkillMarkdown(tool));
    writeDeterministic(path.join(distRoot, 'mcp-servers', recipe.slug, 'README.md'), buildMcpServerReadme(tool, single));
  }
  // Native sources are checked in. Format with Deno when available locally.
  if (native && hasDeno) {
    execFileSync('deno', ['fmt', '--no-config', '--indent-width', '4', ...nativePaths], { timeout: 30000 });
  }
  json('server.json', bundleCard(RECIPES));
  json('openapi/recipes-bundle.json', buildRecipesOpenApiSpec(config));
  json('manifest.json', buildRecipesMonidManifest(config));
  console.log('Exported', RECIPES.length, 'recipes to', docs, 'and', distRoot);
}

main();
