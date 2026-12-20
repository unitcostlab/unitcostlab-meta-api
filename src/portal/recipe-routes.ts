import type { Env, Hono } from 'hono';
import { webGeo, webMarkdown } from '../../workbench_kit/index.mjs';
import { RECIPE_INGREDIENTS, recipeSourcePolicy, type RecipeIngredientSpec } from '../core/monid-recipes.js';
import type { AppRuntime } from '../core/runtime.js';
import {
  buildRecipesCatalogResponse,
  compileRecipeMcpDescription,
  getRecipeBySlug,
  recipeInputJsonSchema,
  RECIPES,
  type RecipeDefinition,
} from '../recipes/index.js';
import { getStudioToolCatalog } from '../core/catalog.js';
import { recipeText, sourceState } from './locales/recipes.js';
import { messages, pagePath, pageLocale, type Locale } from './locales/index.js';
import { recipeNav, recipeRows, renderShell } from './render.js';

const { escHtml, escAttr, renderJsonLdScript } = webGeo;

type Respond = (html: string, locale: Locale, cache: string, headers?: Record<string, string>) => Response;

export function recipeWebMcpTools() {
  return RECIPES.map((recipe) => ({
    name: recipe.mcpName,
    description: `Paid on success · ${recipe.creditsPerCall} credits ($${recipe.priceUsd.toFixed(2)}). ${compileRecipeMcpDescription(recipe, 'bundle')}`,
    endpoint: recipe.routePath,
    method: 'POST' as const,
    readOnly: true,
    inputSchema: recipeInputJsonSchema(recipe),
  }));
}

const range = `${RECIPES[0]!.id}–${RECIPES.at(-1)!.id}`;

export function renderRecipesLlmsSection() {
  return {
    heading: `Flagship Live-Data Recipes (${range})`,
    items: [
      {
        title: `All ${RECIPES.length} Live-Data Recipes & Sources`,
        url: '/recipes',
        description:
          'Multi-source decision APIs fusing live Monid endpoints + free official government/web feeds + domain math (HTTP 400/503 = $0.00). Check live_ready in /v1/recipes for required source configuration; curated Remote MCP at /mcp/recipes.',
      },
      {
        title: 'Recipes OpenAPI 3.1 Specification',
        url: '/openapi/recipes.json',
        description: `OpenAPI 3.1 contract for ${RECIPES.length} live-data recipes (${range}).`,
      },
      {
        title: 'Recipes Monid Connector Manifest',
        url: '/monid-recipes-connector.json',
        description: 'Monid connector manifest with locked upstream routes, per-call caps, and charge_on_200_only billing.',
      },
      ...RECIPES.map((recipe) => ({
        title: `${recipe.id} ${recipe.title}`,
        url: `/recipes/${recipe.slug}`,
        description: `POST ${recipe.routePath} (${recipe.creditsPerCall} cr / $${recipe.priceUsd.toFixed(2)}) · MCP: ${recipe.mcpName} (/mcp/recipes/${recipe.slug}) · ${recipe.discoverability.llmsRoutingTask}`,
      })),
    ],
  };
}

export function renderRecipesMarkdownSummary(origin: string, recipes: readonly RecipeDefinition[] = RECIPES): string {
  const policy = recipeSourcePolicy();
  return [
    `## Flagship Live-Data Recipes (${recipes.length})`,
    '',
    `Curated Remote MCP: \`${origin}/mcp/recipes\` · Free JSON Catalog: \`${origin}/v1/recipes\` · OpenAPI: \`${origin}/openapi/recipes.json\`.`,
    'Supply one identifier and optional constraints. Each recipe compares sources using fixed rules. Configuration is not a live probe. Validation and upstream 503 errors always cost `$0.00`.',
    '',
    ...recipes.map(
      (r) =>
        `- **${r.id} ${r.title}** — \`POST ${r.routePath}\` · MCP \`${r.mcpName}\` (\`${r.creditsPerCall} cr / $${r.priceUsd.toFixed(2)}\`, upstream cap \`$${r.upstreamCostCapUsd}\`) · ${sourceState(r, policy, "en").label} · Page: ${origin}/recipes/${r.slug}`,
    ),
    '',
  ].join('\n');
}

function renderRecipesDirectoryMarkdown(origin: string): string {
  const policy = recipeSourcePolicy();
  return [
    `# UnitCostLab Flagship Live-Data Recipes (${range})`,
    '',
    `Multi-source live-data decision APIs combining verified Monid ingredients, free official feeds, and deterministic domain math.`,
    `- Live Monid Runner Configured: \`${String(policy.configured)}\``,
    `- Remote MCP Bundle: \`${origin}/mcp/recipes\``,
    `- Free JSON Catalog: \`${origin}/v1/recipes\``,
    `- OpenAPI 3.1 Spec: \`${origin}/openapi/recipes.json\``,
    `- Monid Connector: \`${origin}/monid-recipes-connector.json\``,
    '- Billing Contract: Charged strictly on HTTP 200 at the listed rate; HTTP `400/401/402/409/413/429/503` = `$0.00`.',
    '',
    ...RECIPES.flatMap((recipe) => [
      `## ${recipe.id}: ${recipe.title}`,
      `- Page: ${origin}/recipes/${recipe.slug}`,
      `- Configuration: ${sourceState(recipe, policy, 'en').label}`,
      `- REST: \`POST ${origin}${recipe.routePath}\` (${recipe.creditsPerCall} credits / $${recipe.priceUsd.toFixed(2)})`,
      `- MCP: \`${recipe.mcpName}\` via \`POST ${origin}/mcp/recipes/${recipe.slug}\``,
      `- Monid Ingredients: ${[...recipe.requiredIngredients, ...recipe.optionalIngredients].map((id) => `\`${id}\``).join(', ')}`,
      `- Free Official / Public Feeds: ${recipe.freeSources.join(', ')}`,
      `- Upstream Cost Cap: \`$${recipe.upstreamCostCapUsd}\``,
      `- Summary: ${recipe.description}`,
      '',
    ]),
  ].join('\n');
}

function renderRecipeDetailMarkdown(origin: string, recipe: RecipeDefinition): string {
  const policy = recipeSourcePolicy();
  const ingredientLines = [...recipe.requiredIngredients, ...recipe.optionalIngredients].map((id) => {
    const spec: RecipeIngredientSpec = RECIPE_INGREDIENTS[id];
    const reqTag = recipe.requiredIngredients.includes(id) ? 'required' : 'optional';
    return `- \`${spec.id}\` (\`${spec.provider}:${spec.endpoint}\`, ${reqTag}, ${policy.enabled[id] ? 'enabled' : 'disabled'}, $${spec.unitUsd}/call${spec.lockedRoute ? `, locked route: \`${spec.lockedRoute}\`` : ''}) — ${spec.summary}`;
  });
  return [
    `# ${recipe.id}: ${recipe.title}`,
    '',
    `- Configuration: ${sourceState(recipe, policy, 'en').label}. No live lookup was run.`,
    `- Canonical Page: ${origin}/recipes/${recipe.slug}`,
    `- REST Endpoint: \`POST ${origin}${recipe.routePath}\``,
    `- Dedicated MCP Endpoint: \`POST ${origin}/mcp/recipes/${recipe.slug}\` (tool: \`${recipe.mcpName}\`)`,
    `- Bundle MCP Endpoint: \`POST ${origin}/mcp/recipes\``,
    `- OpenAPI 3.1 Spec: ${origin}/openapi/recipes/${recipe.slug}.json`,
    `- Price: ${recipe.creditsPerCall} credits ($${recipe.priceUsd.toFixed(2)} list) · Upstream Cost Cap: $${recipe.upstreamCostCapUsd}`,
    `- Latency Target: ${recipe.latencyTarget}`,
    '- Zero-Charge Contract: `HTTP 400 / 401 / 402 / 409 / 413 / 429 / 503 = $0.00`.',
    '',
    '## Decision Value',
    '',
    compileRecipeMcpDescription(recipe, 'single'),
    '',
    '## Live Monid Ingredients',
    '',
    ...ingredientLines,
    '',
    '## Free Official & Local Engines',
    '',
    ...recipe.freeSources.map((s) => `- ${s}`),
    '',
    '## Example Request (`POST ' + recipe.routePath + '`)',
    '',
    '```json',
    JSON.stringify(recipe.inputExample, null, 2),
    '```',
    '',
  ].join('\n');
}

function renderRecipesDirectoryHtml(origin: string, locale: Locale, count: number, showMonitors: boolean): string {
  const msg = messages(locale);
  const policy = recipeSourcePolicy();
  const ready = RECIPES.filter(r => sourceState(r, policy, locale).configured).length;
  return `<section class="guide" data-subject="recipes-directory">
    <header class="guide-header">
      <h1>${msg('flagship')}</h1>
      <p>${msg('recipeLead')}</p>
    </header>
    ${recipeNav(locale, count, showMonitors, 'recipes')}
    <div class="guide-columns">
      <aside class="guide-nav recipe-sources">
        <h2>${msg('sourceCount', ready, RECIPES.length)}</h2>
        <p class="guide-note">${msg('sourceNote')}</p>
        <div class="guide-links">
          <a href="/v1/recipes">JSON</a>
          <a href="/openapi/recipes.json">OpenAPI 3.1</a>
          <a href="/monid-recipes-connector.json">${msg('manifest')}</a>
        </div>
        <p class="guide-note">Remote MCP · <code>${escHtml(origin)}/mcp/recipes</code></p>
      </aside>
      ${recipeRows(RECIPES, locale)}
    </div>
  </section>`;
}

function renderRecipeDetailHtml(origin: string, recipe: RecipeDefinition, locale: Locale): string {
  const msg = messages(locale);
  const policy = recipeSourcePolicy();
  const state = sourceState(recipe, policy, locale);
  const copy = recipeText(recipe, locale);
  const ingredientRows = [...recipe.requiredIngredients, ...recipe.optionalIngredients].map(id => {
    const spec: RecipeIngredientSpec = RECIPE_INGREDIENTS[id];
    return `<tr>
      <td data-label="${msg('sourceColumn')}"><code>${escHtml(id)}</code><br>${escHtml(spec.provider + ':' + spec.endpoint)}</td>
      <td data-label="${msg('sourceRole')}">${msg(recipe.requiredIngredients.includes(id) ? 'requiredSource' : 'optionalSource')}</td>
      <td data-label="${msg('sourceStatus')}">${msg(policy.enabled[id] ? 'sourceOn' : 'sourceDisabled')}</td>
      <td data-label="${msg('sourceFee')}">$${spec.unitUsd}</td>
      <td data-label="${msg('sourceRoute')}">${escHtml(spec.lockedRoute ?? '—')}</td>
    </tr>`;
  }).join('');
  const curl = [
    `curl -sS -X POST ${origin}${recipe.routePath} \\`,
    '  -H "Authorization: Bearer ${UNITCOSTLAB_API_KEY:?Set UNITCOSTLAB_API_KEY}" \\',
    '  -H "Idempotency-Key: ${UNITCOSTLAB_REQUEST_ID:?Set a unique ID per operation}" \\',
    '  -H "Content-Type: application/json" \\',
    `  --data-raw '${JSON.stringify(recipe.inputExample).replaceAll("'", "'\\''")}'`,
  ].join('\n');
  return `<section class="guide" data-subject="recipe-${escAttr(recipe.slug)}">
    <header class="guide-header">
      <h1>${recipe.id} · ${escHtml(copy.name)}</h1>
      <p>${escHtml(copy.task)}</p>
      <p>${msg('recipePrice', recipe.creditsPerCall, recipe.priceUsd.toFixed(2).replace('.', locale === 'de' ? ',' : '.'))}</p>
      <div class="guide-actions">
        <a class="btn-primary" href="${escAttr(pagePath('/?sample=' + recipe.id, locale))}">${msg('recipePreview')}</a>
        <a href="${escAttr(pagePath('/recipes', locale))}">${msg('flagship')}</a>
        <a href="${escAttr(pagePath('/pricing#endpoint-rates', locale))}">${msg('pricing')}</a>
      </div>
    </header>
    <div class="guide-columns">
      <aside class="guide-nav recipe-sources">
        <h2>${state.label}</h2>
        <p class="guide-note">${msg('sourceNote')}</p>
        <p>${msg('sourceCap')} · $${recipe.upstreamCostCapUsd}</p>
        <div class="guide-links"><a href="/openapi/recipes/${escAttr(recipe.slug)}.json">OpenAPI 3.1</a></div>
      </aside>
      <div>
        <section class="guide-section">
          <h2>${msg('integration')}</h2>
          <p><code>POST ${escHtml(origin + recipe.routePath)}</code></p>
          <p>${msg('mcp')} · <code>${escHtml(recipe.mcpName)}</code></p>
          <p><code>${escHtml(origin)}/mcp/recipes/${escHtml(recipe.slug)}</code></p>
          <p><code>${escHtml(origin)}/mcp/recipes</code></p>
          <details class="api-examples"><summary>${msg('requestJson')} · cURL</summary>
            <pre><code>${escHtml(JSON.stringify(recipe.inputExample, null, 2))}</code></pre>
            <pre><code>${escHtml(curl)}</code></pre>
          </details>
          <details class="api-examples"><summary>MCP · EN</summary>
            <p lang="en">${escHtml(compileRecipeMcpDescription(recipe, 'single'))}</p>
          </details>
        </section>
        <section class="guide-section">
          <h2>Monid</h2>
          <div class="table-wrap"><table class="ledger-table">
            <thead><tr>${(['sourceColumn', 'sourceRole', 'sourceStatus', 'sourceFee', 'sourceRoute'] as const).map(key => `<th>${msg(key)}</th>`).join('')}</tr></thead>
            <tbody>${ingredientRows}</tbody>
          </table></div>
          <h3>${msg('otherSources')}</h3>
          <p lang="en">${escHtml(recipe.freeSources.join(' · '))}</p>
        </section>
      </div>
    </div>
  </section>`;
}

export function registerRecipePages<E extends Env>(
  app: Hono<E>,
  runtime: AppRuntime,
  origin: string,
  respond: Respond,
  showMonitors: boolean,
): void {
  const count = getStudioToolCatalog(runtime.config).length;
  app.get('/recipes', (c) => {
    if (c.req.query('format') === 'json') {
      c.header('Cache-Control', 'no-cache');
      return c.json(buildRecipesCatalogResponse(runtime.config));
    }
    const locale = pageLocale(c.req.query('lang'));
    const title = messages(locale)('flagship') + ' · UnitCostLab';
    const description = messages(locale)('recipeDescription', RECIPES.length, count);
    const jsonLdScript = renderJsonLdScript([
      {
        '@context': 'https://schema.org',
        '@type': 'CollectionPage',
        url: origin + pagePath('/recipes', locale),
        name: title,
        description,
        inLanguage: locale,
      },
    ]);
    const html = renderShell({
      runtime, showMonitors,
      locale,
      title,
      description,
      canonicalPath: '/recipes',
      activeNav: 'tools',
      switchPath: '/recipes',
      jsonLdScript,
      mainHtml: renderRecipesDirectoryHtml(origin, locale, count, showMonitors),
    });
    return webMarkdown.negotiate(c.req.raw, respond(html, locale, 'no-cache'), {
      isPublic: true,
      markdown: () => renderRecipesDirectoryMarkdown(origin),
    });
  });

  app.get('/recipes/:slug', (c) => {
    const slug = c.req.param('slug').trim().toLowerCase();
    const recipe = getRecipeBySlug(slug);
    if (!recipe) {
      c.header('Cache-Control', 'no-store');
      return c.text('Recipe not found. Browse /recipes for all flagship live-data recipes.', 404);
    }
    if (c.req.query('format') === 'json') {
      c.header('Cache-Control', 'no-cache');
      return c.json({
        charged: false,
        live_ready: sourceState(recipe, recipeSourcePolicy(), 'en').configured,
        id: recipe.id,
        slug: recipe.slug,
        mcp_name: recipe.mcpName,
        title: recipe.title,
        credits_per_call: recipe.creditsPerCall,
        price_usd: recipe.priceUsd,
        upstream_cost_cap_usd: recipe.upstreamCostCapUsd,
        rest: { method: 'POST', url: `${origin}${recipe.routePath}`, body: recipe.inputExample },
        mcp: { url: `${origin}/mcp/recipes/${recipe.slug}`, tool: recipe.mcpName },
        openapi: `${origin}/openapi/recipes/${recipe.slug}.json`,
      });
    }
    const locale = pageLocale(c.req.query('lang'));
    const copy = recipeText(recipe, locale);
    const title = `${recipe.id} ${copy.name} API · UnitCostLab`;
    const regDesc = recipe.discoverability.registryDescription.trim();
    const metaDesc = locale !== 'en' ? copy.task :
      regDesc.length >= 120
        ? regDesc.slice(0, 158)
        : `${regDesc} Powered by live Monid ingredients, free official feeds, and strict $0 error billing.`.slice(0, 158);
    const jsonLdScript = renderJsonLdScript([
      {
        '@context': 'https://schema.org',
        '@type': 'WebApplication',
        url: origin + pagePath('/recipes/' + recipe.slug, locale),
        name: copy.name,
        description: metaDesc,
        inLanguage: locale,
        applicationCategory: 'BusinessApplication',
        operatingSystem: 'Web',
        offers: {
          '@type': 'Offer',
          priceCurrency: 'USD',
          price: recipe.priceUsd.toFixed(2),
        },
      },
    ]);
    const html = renderShell({
      runtime, showMonitors,
      locale,
      title,
      description: metaDesc,
      canonicalPath: `/recipes/${recipe.slug}`,
      activeNav: 'tools',
      switchPath: `/recipes/${recipe.slug}`,
      jsonLdScript,
      mainHtml: renderRecipeDetailHtml(origin, recipe, locale),
    });
    return webMarkdown.negotiate(c.req.raw, respond(html, locale, 'no-cache'), {
      isPublic: true,
      markdown: () => renderRecipeDetailMarkdown(origin, recipe),
    });
  });
}
