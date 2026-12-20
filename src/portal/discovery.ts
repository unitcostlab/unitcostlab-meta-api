import type { MatrixScenarioPreset, StudioToolCatalogEntry } from '../core/catalog.js';
import { getCanonicalLlmsRoutingTask } from '../core/discoverability.js';

export const PORTAL_VERSION = '1.6.0';

// Task wording is editorial. URLs, MCP names, rates and coverage come from the catalog.
const ROUTING_TASKS: Record<string, string> = {
  'cn-us-landed-cost': 'China/HK -> US landed cost, HTSUS 2026 tariffs, Sec 301/232, CBP fees, AD/CVD or carrier comparison',
  'max-fob-reverse-calc': 'Reverse-calculate max factory FOB or rank supplier MOQ quotes from a US retail price & target margin',
  'packaging-fee-cliff': 'Check Amazon FBA 2026 / UPS / FedEx carton size tiers, dimensional surcharges & mm-trim savings',
  'us-compliance-guard': 'Screen US product listing claims, CPSC eFiling, CPC certificate triggers & model/GTIN recalls',
  'china-supplier-audit': 'Screen Chinese suppliers, payees, owners or 18-digit USCCs against DHS UFLPA, OFAC SDN & BIS',
  'cert-lab-verify': 'Forensically verify FDA 510(k)/recalls, UL certificate scope, FCC IDs & CPSC test-lab accreditation',
  'us-job-posting-compliance': 'Audit US job posts across 18 state/local pay transparency laws & catch ATS-to-board drift',
  'job-board-verify': 'Check the job ID, deadline and remote work limits against the employer’s official posting',
  'promo-price-compliance': 'Compute EU Omnibus 30-day prior lowest price, max legal discount & UK DMCC / US FTC promo rules',
  'ad-landing-drift': 'Check price, stock and promo claims for the advertised SKU before pausing or revising an ad',
  'app-sdk-privacy-diff': 'Diff iOS/Android/Flutter/RN lockfiles for Apple PrivacyInfo.xcprivacy, ATT & Play Data Safety',
  'oss-package-health-audit': 'Audit exact npm/PyPI package versions for OSV CVEs, SPDX copyleft policy & deps.dev health',
  'entity-domain-consistency': 'Detect B2B BEC/payee swaps, free webmail, sanctions & newly registered RDAP/DNS domains',
  'shopify-catalog-diff': 'Diff Shopify storefront snapshots/URLs for SKU launches, in-stock price cuts, promos & stockouts',
  'saas-pricing-diff': 'Compare renewal costs at the same usage and find the discount needed to stay on budget',
  'unit-price-normalize': 'Compare landed unit prices and find the cheapest whole packs for the quantity you need',
  'citation-freshness-check': 'Prioritize repairs for broken links, changed claims and retracted sources across 1–10 citations',
  'local-hours-holiday-check': 'Check whether a visit fits between opening and closing times, breaks and holiday exceptions',
  'serp-intent-overlap': 'Group keywords by search results and flag conflicting rankings before merging pages',
  'cross-platform-topic-echo': 'Filter reposts and spot recurring topics that need more independent observations',
  'wholesale-1688-moq-margin-room': 'Compare 1688 MOQ tiers, purchase ceilings and break-even sales after fees and returns',
  'return-vs-rewrite-triage': 'Match returns to the original listing and route issues to copy review or quality checks',
  'academic-citation-integrity': 'Check DOI retraction signals and group linked preprints, papers and clinical trial reports',
  'local-review-inflection': 'Compare recent and lifetime branch ratings and flag complaints across multiple locations',
  'eu-global-entity-kyb-graph': 'Review LEI and VAT evidence, company relationships and potential sanctions matches',
  'app-market-review-triage': 'Compare low ratings, complaints and feature gaps across app releases, regions and platforms',
  'tutorial-faq-gap-falsifier': 'Check whether a second search resolves a suspected gap in tutorials, FAQs or spare parts',
  'brand-channel-price-gap': 'Compare prices and stock for the same variant across brand sites and retail channels',
  'oss-major-upgrade-risk': 'Check target versions against release records and group recurring migration errors',
  'place-dedupe-increment': 'Identify repeat place IDs and possible moves before paying to enrich a new batch of records',
  'customs-bol-budget-probe': 'Find candidate HTS codes and estimate the cost of narrowing a bill of lading search',
  'ai-site-readiness-audit': 'Check DNS, robots.txt, llms.txt, sitemaps and JSON-LD for issues affecting AI crawlers',
  'collectible-bid-grading-suite': 'Use realized sales to estimate net bids, grading costs and blind-box recovery after fees',
  'overseas-pain-to-sourcing-brief': 'Turn buyer reports into sourcing requirements and measurable checks for product samples',
  'vehicle-recall-complaint-roi': 'Review model-year recalls, complaint timing and the payback period for an EV premium',
  'food-allergen-recall-qa': 'Check food listings for missing allergens and compare GTIN and lot codes to recall records',
  'music-catalog-split-audit': 'Check music catalog records for artist mix-ups and split releases across platforms',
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
