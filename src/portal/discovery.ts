import { API_VERSION } from '../core/version.js';
import type { MatrixScenarioPreset, StudioToolCatalogEntry } from '../core/catalog.js';
import { getCanonicalLlmsRoutingTask } from '../core/discoverability.js';
import type { RecipeDefinition } from '../recipes/index.js';

export const PORTAL_VERSION = API_VERSION;

/** The primary remote's advertised tool list must match its tools/list response. */
export function buildMcpServerCard(
  origin: string,
  recipes: readonly RecipeDefinition[],
  official: readonly StudioToolCatalogEntry[],
) {
  const primary = recipes.length ? '/mcp/recipes' : official.length ? '/mcp/pack/data' : '/mcp';
  const endpoint = origin + primary;
  const paths = [primary];
  if (primary !== '/mcp') paths.push('/mcp');
  if (recipes.length && official.length) paths.push('/mcp/pack/data');
  return {
    serverInfo: {
      name: recipes.length === 1 ? 'unitcostlab-recipe-' + recipes[0]!.slug
        : recipes.length ? 'unitcostlab-recipes-studio'
          : official.length ? 'unitcostlab-pack-data' : 'agent-meta-api-studio',
      version: API_VERSION,
    },
    description: recipes.length
      ? 'UnitCostLab multi-source decision recipes. Supply an identifier and check source coverage. HTTP 503 costs $0.00.'
      : 'UnitCostLab official data tools. Check source coverage before calling. HTTP 503 costs $0.00.',
    recommended: primary,
    endpoint,
    transport: { type: 'streamable-http', url: endpoint },
    remotes: paths.map(path => ({ type: 'streamable-http', url: origin + path })),
    capabilities: { tools: {} },
    tools: (recipes.length ? recipes : official).map(tool => ({
      name: tool.mcpName, title: tool.title, credits_per_call: tool.creditsPerCall, price_usd: tool.priceUsd,
    })),
    mcp_index: origin + '/mcp-index.json',
    openapi: origin + '/openapi/live-data.json',
  };
}

// Task wording is editorial. URLs, MCP names, rates and coverage come from the catalog.
const ROUTING_TASKS: Record<string, string> = {
  'cn-us-landed-cost': 'China/HK -> US landed cost, HTSUS 2026 tariffs, Sec 301/232, CBP fees, AD/CVD or carrier comparison',
  'us-compliance-guard': 'Screen US product listing claims, CPSC eFiling, CPC certificate triggers & model/GTIN recalls',
  'china-supplier-audit': 'Screen Chinese suppliers, payees, owners or 18-digit USCCs against DHS UFLPA, OFAC SDN & BIS',
  'cert-lab-verify': 'Forensically verify FDA 510(k)/recalls, UL certificate scope, FCC IDs & CPSC test-lab accreditation',
  'job-board-verify': 'Check the job ID, deadline and remote work limits against the employer’s official posting',
  'oss-package-health-audit': 'Audit exact npm/PyPI package versions for OSV CVEs, SPDX copyleft policy & deps.dev health',
  'entity-domain-consistency': 'Detect B2B BEC/payee swaps, free webmail, sanctions & newly registered RDAP/DNS domains',
  'shopify-catalog-diff': 'Diff Shopify storefront snapshots/URLs for SKU launches, in-stock price cuts, promos & stockouts',
  'saas-pricing-diff': 'Compare renewal costs at the same usage and find the discount needed to stay on budget',
  'citation-freshness-check': 'Prioritize repairs for broken links, changed claims and retracted sources across 1–10 citations',
  'local-hours-holiday-check': 'Check whether a visit fits between opening and closing times, breaks and holiday exceptions',
  'academic-citation-integrity': 'Check DOI retraction signals and group linked preprints, papers and clinical trial reports',
  'eu-global-entity-kyb-graph': 'Review LEI and VAT evidence, company relationships and potential sanctions matches',
  'app-market-review-triage': 'Compare low ratings, complaints and feature gaps across app releases, regions and platforms',
  'ai-site-readiness-audit': 'Check DNS, robots.txt, llms.txt, sitemaps and JSON-LD for issues affecting AI crawlers',
  'outdoor-event-weather-guard': 'Check weather alerts against the location and time of a planned outdoor event',
};

export function routingTask(tool: StudioToolCatalogEntry): string {
  return getCanonicalLlmsRoutingTask(tool) ?? ROUTING_TASKS[tool.slug] ?? tool.title;
}

export function scenarioCount(catalog: readonly StudioToolCatalogEntry[]): number {
  return catalog.reduce((sum, tool) => sum + tool.scenarios.length, 0);
}

export function scenarioInput(tool: StudioToolCatalogEntry, scenario: MatrixScenarioPreset) {
  // Match the public task exporter. A standalone snapshot replaces the entire example.
  return scenario.payload ?? { ...tool.inputExample, ...scenario.inputOverride };
}

export function scenarioUrl(scenario: MatrixScenarioPreset, json = false) {
  return '/?scenario=' + encodeURIComponent(scenario.taskSlug) + (json ? '&format=json' : '');
}

export function mcpRequest(tool: StudioToolCatalogEntry, input: Record<string, unknown>) {
  return {
    jsonrpc: '2.0', id: tool.index, method: 'tools/call',
    params: { name: tool.mcpName, arguments: input },
  };
}

export function curlBody(input: Record<string, unknown>): string {
  return JSON.stringify(input).replaceAll("'", "'\\''");
}
