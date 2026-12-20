import { MATRIX_GROUP_LABELS, type StudioToolCatalogEntry } from '../../src/core/catalog.js';
import {
  compileMcpDescription, compileRegistryListing, compileSkillFrontmatterDescription,
} from '../../src/core/discoverability.js';
import { API_VERSION } from '../../src/core/version.js';
import {
  compileRecipeMcpDescription, compileRecipeSkillFrontmatterDescription, type RecipeDefinition,
} from '../../src/recipes/index.js';

export const PUBLIC_BASE = 'https://api.unitcostlab.com';
export const REPO_URL = 'https://github.com/unitcostlab/unitcostlab-meta-api';

// Use the canonical compiler for each family. R01 and #1 must remain distinct.
export function listing(tool: StudioToolCatalogEntry | RecipeDefinition) {
  const isRecipe = 'discoverability' in tool;
  const id = isRecipe ? tool.id : '#' + tool.index;
  const docFolder = isRecipe ? 'recipes' : 'tools';
  const endpoint = (isRecipe ? 'recipes/' : '') + tool.slug;
  return {
    ...tool,
    id,
    index: isRecipe ? tool.id : tool.index,
    tier: isRecipe ? 'recipe' : 'official',
    docFolder,
    endpoint,
    openWorldHint: isRecipe || tool.openWorldHint,
    scenarios: isRecipe ? [] : tool.scenarios,
    registry: isRecipe ? {
      title: tool.discoverability.registryTitle, description: tool.discoverability.registryDescription,
    } : compileRegistryListing(tool),
    single: isRecipe ? compileRecipeMcpDescription(tool, 'single') : compileMcpDescription(tool, 'single'),
    studio: isRecipe ? compileRecipeMcpDescription(tool, 'bundle') : compileMcpDescription(tool, 'studio'),
    frontmatter: isRecipe ? compileRecipeSkillFrontmatterDescription(tool) : compileSkillFrontmatterDescription(tool),
  };
}

export type Listing = ReturnType<typeof listing>;

export function registryCard(slug: string, title: string, description: string, websiteUrl: string, url: string) {
  if (!/^[a-z0-9-]+$/.test(slug) || !title || title.length > 100 || !description || description.length > 100) {
    throw new Error('Invalid Official MCP Registry card: ' + slug);
  }
  return {
    $schema: 'https://static.modelcontextprotocol.io/schemas/2025-12-11/server.schema.json',
    name: 'com.unitcostlab.api/' + slug, title, description, websiteUrl,
    repository: { url: REPO_URL, source: 'github' },
    version: API_VERSION,
    remotes: [{
      type: 'streamable-http', url,
      headers: [{
        name: 'Authorization', description: 'Bearer prepaid key from https://api.unitcostlab.com/pricing. Required for calls.',
        isRequired: false, isSecret: true,
      }],
    }],
  };
}

export function cardFor(tool: Listing) {
  return registryCard(tool.slug, tool.registry.title, tool.registry.description,
    PUBLIC_BASE + '/' + tool.docFolder + '/' + tool.slug, PUBLIC_BASE + '/mcp/' + tool.endpoint);
}

export function bundleCard(recipes: readonly RecipeDefinition[]) {
  const prices = recipes.map(r => r.priceUsd);
  return registryCard('live-data-recipes', 'Live Data Recipes for Product, Company & Market Research | UnitCostLab',
    `Check ${recipes.length} live data recipes from one ID. $${Math.min(...prices).toFixed(2)}–$${Math.max(...prices).toFixed(2)}/call, $0 on errors.`,
    PUBLIC_BASE + '/recipes', PUBLIC_BASE + '/mcp/recipes');
}


export function buildSkillMarkdown(tool: Listing): string {
  const restUrl = `${PUBLIC_BASE}${tool.routePath}`;
  const mcpUrl = `${PUBLIC_BASE}/mcp/${tool.endpoint}`;
  const openapiUrl = `${PUBLIC_BASE}/openapi/${tool.endpoint}.json`;
  const pageUrl = `${PUBLIC_BASE}/${tool.docFolder}/${tool.slug}`;
  const sampleJson = JSON.stringify(tool.inputExample, null, 2);
  const singleDesc = tool.single;
  const frontmatterDesc = tool.frontmatter;

  return `---
name: unitcostlab-${tool.slug}
description: ${JSON.stringify(frontmatterDesc)}
homepage: ${pageUrl}
metadata:
  author: UnitCostLab
  version: "${API_VERSION}"
  category: ${tool.matrixGroup}
  pricing_usd: "${tool.priceUsd.toFixed(2)}"
  mcp_url: ${mcpUrl}
  openapi_url: ${openapiUrl}
---

# ${tool.title}

${singleDesc}

- **Audience**: ${tool.audience}
- **Domain**: ${tool.domain}
- **Pricing**: ${tool.creditsPerCall} credits (\`$${tool.priceUsd.toFixed(2)}\` per successful HTTP 200 delivery; strictly \`$0\` on 400/401/402/409/429/503)
- **Latency Target**: ${tool.latencyTarget}
- **Live Tool Page**: ${pageUrl}
- **OpenAPI 3.1**: ${openapiUrl}

## Option 1 — Remote MCP (Streamable HTTP)

Connect any MCP client (Claude, ChatGPT, Cursor, VS Code, Cline, Windsurf) directly to the dedicated single-tool server:

\`\`\`json
{
  "mcpServers": {
    "unitcostlab-${tool.slug}": {
      "url": "${mcpUrl}",
      "headers": {
        "Authorization": "Bearer \${UNITCOSTLAB_API_KEY}"
      }
    }
  }
}
\`\`\`

- MCP Tool Name: \`${tool.mcpName}\`
- Annotations: \`readOnlyHint: true\`, \`destructiveHint: false\`, \`idempotentHint: true\`
- OAuth 2.1 Discovery: \`${PUBLIC_BASE}/.well-known/oauth-protected-resource/mcp/${tool.endpoint}\`

## Option 2 — REST API (Prepaid Key or x402 Base Mainnet USDC)

- **Prepaid API key**: obtain \`ama_live_...\` at ${PUBLIC_BASE}/pricing
- **Autonomous x402 payment**: send unpaid \`POST\` to receive HTTP \`402 Payment Required\` with Base Mainnet USDC (\`eip155:8453\`) exact price and Bazaar discovery metadata, then retry with signed \`PAYMENT-SIGNATURE\`.

\`\`\`bash
curl -sS -X POST "${restUrl}" \\
  -H "Content-Type: application/json" \\
  -H "Authorization: Bearer \${UNITCOSTLAB_API_KEY}" \\
  -H "Idempotency-Key: $(uuidgen)" \\
  -d '${JSON.stringify(tool.inputExample).replaceAll("'", "'\\''")}'
\`\`\`

### Example Input JSON

\`\`\`json
${sampleJson}
\`\`\`

## Error & Retry Semantics

- \`400 VALIDATION_ERROR\`: malformed payload — fix input before retrying (\`$0\` charged).
- \`402 PAYMENT_REQUIRED\`: either top up credits or settle via x402 Base USDC.
- \`409 DUPLICATE_IDEMPOTENCY_KEY\`: key already billed — use a fresh \`Idempotency-Key\` for a new calculation.
- \`503 UPSTREAM_UNAVAILABLE\`: upstream source unavailable — safe to retry with backoff (\`$0\` charged).
`;
}

export function buildMcpServerReadme(
  tool: Listing,
  singleSpec: Record<string, unknown>,
): string {
  const restUrl = `${PUBLIC_BASE}${tool.routePath}`;
  const mcpUrl = `${PUBLIC_BASE}/mcp/${tool.endpoint}`;
  const openapiUrl = `${PUBLIC_BASE}/openapi/${tool.endpoint}.json`;
  const oauthUrl = `${PUBLIC_BASE}/.well-known/oauth-protected-resource/mcp/${tool.endpoint}`;
  const groupTitle = MATRIX_GROUP_LABELS[tool.matrixGroup].title;
  const singleDesc = tool.single;
  const paths = (singleSpec.paths ?? {}) as Record<
    string,
    { post?: { requestBody?: { content?: { 'application/json'?: { schema?: { required?: string[]; properties?: Record<string, { type?: string; description?: string }> } } } } } }
  >;
  const inputSchema = paths[tool.routePath]?.post?.requestBody?.content?.['application/json']?.schema;
  const props = inputSchema?.properties ?? {};
  const requiredSet = new Set(inputSchema?.required ?? []);
  const paramLines = Object.entries(props)
    .map(([key, prop]) => {
      const req = requiredSet.has(key) ? ' *(required)*' : '';
      const desc = prop.description ? ` — ${prop.description}` : '';
      return `- \`${key}\`${req}${desc}`;
    })
    .join('\n');

  return `# UnitCostLab — ${tool.title} (Remote MCP Server)

${singleDesc}

${tool.registry.description}

- **MCP Tool Name**: \`${tool.mcpName}\`
- **Remote Streamable HTTP MCP Endpoint**: \`${mcpUrl}\`
- **REST Endpoint**: \`POST ${restUrl}\`
- **OpenAPI 3.1 Spec**: \`${openapiUrl}\`
- **OAuth 2.1 Discovery (RFC 9728)**: \`${oauthUrl}\`
- **Category**: ${groupTitle} (\`${tool.domain}\`)
- **Pricing**: $${tool.priceUsd.toFixed(2)} / call (${tool.creditsPerCall} credits) — prepaid API key or pay-per-call Base USDC via x402 (\`eip155:8453\`); strictly \`$0.00\` on \`400/401/402/409/413/429/503\` errors.

## Quick Connect (Claude Desktop / Cursor / Cline / Windsurf)

\`\`\`json
{
  "mcpServers": {
    "unitcostlab-${tool.slug}": {
      "url": "${mcpUrl}",
      "headers": {
        "Authorization": "Bearer ama_live_REPLACE_ME"
      }
    }
  }
}
\`\`\`

Or connect via OAuth 2.1 dynamic client registration (RFC 9728 + RFC 7591 + PKCE S256) directly from Claude Connectors / ChatGPT Apps.

## Input Parameters

${paramLines || '_See OpenAPI specification for full request schema._'}

## Get an API Key

- Instant prepaid keys (Starter $10 / Growth $49 / Scale $199, zero monthly fee): ${PUBLIC_BASE}/pricing
- Autonomous pay-per-call with Base USDC via x402 (\`402 Payment Required\` -> \`PAYMENT-SIGNATURE\`).

## Sample Request (REST)

\`\`\`bash
curl -X POST ${restUrl} \\
  -H "Authorization: Bearer YOUR_UNITCOSTLAB_API_KEY" \\
  -H "Content-Type: application/json" \\
  -d '${JSON.stringify(tool.inputExample).replaceAll("'", "'\\''")}'
\`\`\`

## Links

- Documentation & Playground: ${PUBLIC_BASE}/docs
- Tool Overview: ${PUBLIC_BASE}/${tool.docFolder}/${tool.slug}
- Standalone Doc Page: ${REPO_URL}/blob/main/docs/${tool.docFolder}/${tool.slug}.md
- Main Repository: ${REPO_URL}
- Agent Skill (\`SKILL.md\`): ${REPO_URL}/tree/main/skills/unitcostlab-${tool.slug}
`;
}
