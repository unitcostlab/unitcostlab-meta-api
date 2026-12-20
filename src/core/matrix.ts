import type { MatrixGroupId, StudioToolCatalogEntry as Tool } from './catalog.js';
import { dataCollection, dataExample, offers } from './data-products.js';
import { RECIPES, type RecipeDefinition } from '../recipes/index.js';

// Only published data products have numeric IDs. Never recycle a retired ID.
export const releaseIds: ReadonlySet<string> = new Set(offers.keys());
export const priorityIds = releaseIds;
export const layerById = new Map([...releaseIds].map(id => [id, 'OFFICIAL_DATA_BASE'] as const));

export function originalId(index: number) {
  const id = '#' + index;
  if (!releaseIds.has(id)) throw new Error('Unknown synchronous index ' + index);
  return id;
}

export const inStudio = (t: Tool) => releaseIds.has('#' + t.index);
export function mcpRoute(t: Tool) {
  if (!inStudio(t)) throw new Error('Unknown data tool ' + t.slug);
  return '/mcp/' + t.slug;
}

const domainGroups: Record<string, MatrixGroupId> = {
  trade: 'trade-sourcing',
  compliance: 'compliance-legal',
  growth: 'ecommerce-intel',
  devops: 'devops-software',
};
const featured = new Set([1, 3, 4, 11, 13]);

export function buildMcpCollections(tools: readonly Tool[]) {
  const collections = new Map<string, { title: string; names: Set<string> }>();
  const add = (path: string, title: string, members: readonly Tool[]) => {
    if (members.length) collections.set(path, { title, names: new Set(members.map(t => t.mcpName)) });
  };
  const data = tools.filter(inStudio);
  add(dataCollection, 'Official data lookups', data);
  add('/mcp/featured', 'Featured data lookups', data.filter(t => featured.has(t.index)));
  for (const [path, group] of Object.entries(domainGroups)) {
    add('/mcp/pack/' + path, path, data.filter(t => t.matrixGroup === group));
  }
  return collections;
}

export function publicMatrix(
  tools: readonly Tool[],
  collections: ReturnType<typeof buildMcpCollections>,
  recipes: readonly RecipeDefinition[] = RECIPES,
) {
  const hasData = collections.has(dataCollection);
  const data = tools.filter(inStudio);
  return {
    studio: '/mcp',
    ...(recipes.length > 0 && { recipes_collection: '/mcp/recipes' }),
    ...(hasData && { data_collection: dataCollection }),
    ...(recipes.length || hasData ? { recommended: recipes.length ? '/mcp/recipes' : dataCollection } : {}),
    studio_tools: [...recipes.map(r => r.mcpName), ...data.map(t => t.mcpName)],
    recipes: recipes.map(r => ({
      id: r.id,
      slug: r.slug,
      tool: r.mcpName,
      rest: r.routePath,
      mcp: '/mcp/recipes/' + r.slug,
      credits: r.creditsPerCall,
      price_usd: r.priceUsd,
      upstream_cost_cap_usd: r.upstreamCostCapUsd,
      required_ingredients: [...r.requiredIngredients],
    })),
    collections: Array.from(collections, ([path, { title, names }]) => ({ path, title, tools: [...names] })),
    tools: data.map(t => {
      const id = originalId(t.index);
      return {
        id, slug: t.slug, tool: t.mcpName, rest: t.routePath, mcp: mcpRoute(t),
        credits: t.creditsPerCall, priority: priorityIds.has(id),
        data: { ...offers.get(id)!, example: dataExample(id) },
        layer: layerById.get(id),
        ...(id === '#13' && { scenarios: [{ id: 'A10', input: 'seat_review' }] }),
      };
    }),
  };
}
