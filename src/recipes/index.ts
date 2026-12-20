import type { AppConfig } from '../config.js';
import { API_VERSION } from '../core/version.js';
import { CREDIT_UNIT_USD } from '../core/credits.js';
import { RECIPE_INGREDIENTS, recipeSourcePolicy, type RecipeIngredientSpec } from '../core/monid-recipes.js';
import { r01AmazonAsinProfitCompliance } from './r01-amazon-asin-profit-compliance.js';
import { r02CompanyLiveDueDiligence } from './r02-company-live-due-diligence.js';
import { r03CompetitorAdAndLandingIntel } from './r03-competitor-ad-and-landing-intel.js';
import { r04GeoAiSearchVisibility } from './r04-geo-ai-search-visibility.js';
import { r05CollectibleLiveMarketBid } from './r05-collectible-live-market-bid.js';
import { r06 } from './r06-app-release-review-triage.js';
import { r07 } from './r07-saas-renewal-churn-intel.js';
import { r08 } from './r08-sec-insider-filings-audit.js';
import { r09 } from './r09-retail-channel-arbitrage.js';
import { r10 } from './r10-local-storefront-reputation.js';
import { r11 } from './r11-patent-prior-art-landscape.js';
import { r12 } from './r12-hiring-funding-velocity.js';
import { r13 } from './r13-us-str-vs-ltr-property-underwrite.js';
import { r14 } from './r14-us-equity-altdata-divergence.js';
import { r15 } from './r15-prediction-market-alpha-audit.js';
import { r16 } from './r16-cn-to-global-product-arbitrage.js';
import { r17 } from './r17-creator-sponsorship-roi-audit.js';
import { r18 } from './r18-b2b-account-attack-brief.js';
import { r19 } from './r19-domain-acquisition-risk-audit.js';
import { r20 } from './r20-used-car-true-value-recall-audit.js';
import { r21 } from './r21-cre-retail-site-selection-score.js';
import { r22 } from './r22-employer-offer-truth-audit.js';
import { r23 } from './r23-llm-model-cost-quality-router.js';
import { r24 } from './r24-hedge-fund-activist-13d-radar.js';
import { r25 } from './r25-defi-protocol-real-yield-audit.js';
import { r26 } from './r26-agency-vendor-credibility-audit.js';
import { r27 } from './r27-multi-model-brand-share-of-voice.js';
import { r28 } from './r28-startup-breakout-vc-diligence.js';
import { r29 } from './r29-ipo-s1-market-readiness-brief.js';
import { r30 } from './r30-us-neighborhood-relocation-cost-index.js';
import { r31 } from './r31-douyin-live-trend-to-tiktok-shop.js';
import { r32 } from './r32-youtube-sponsored-ad-saturation.js';
import { r33 } from './r33-brand-counterfeit-channel-leak.js';
import { r34 } from './r34-tiktok-viral-sound-product-velocity.js';
import { r35 } from './r35-xiaohongshu-seeding-roi-audit.js';
import { r36 } from './r36-shopify-dtc-brand-xray.js';
import { r37 } from './r37-saas-category-switching-matrix.js';
import { r38 } from './r38-china-factory-export-truth-deep.js';
import { r39 } from './r39-travel-hotel-pricing-parity-audit.js';
import { r40 } from './r40-seo-content-moat-keyword-gap.js';
import { r41 } from './r41-b2b-decision-maker-verify-pack.js';
import { r42 } from './r42-us-statute-industry-compliance-brief.js';
import { r43 } from './r43-us-address-business-fraud-shield.js';
import { r44 } from './r44-web3-talent-compensation-radar.js';
import { r45 } from './r45-vc-fund-dry-powder-thesis-radar.js';
import { r46 } from './r46-auto-fleet-lease-vs-buy-tco.js';
import { r47 } from './r47-crypto-narrative-mindshare-vs-tvl.js';
import { r48 } from './r48-enterprise-cyber-supplychain-exposure.js';
import { r49 } from './r49-podcast-newsletter-sponsor-fit.js';
import { r50 } from './r50-global-commodity-freight-weather-risk.js';
import {
  recipeInputJsonSchema,
  recipeOutputJsonSchema,
  type RecipeDefinition,
} from './types.js';

export type { RecipeDefinition, RecipeExecutionSummary } from './types.js';
export { recipeInputJsonSchema, recipeOutputJsonSchema } from './types.js';
export {
  r01AmazonAsinProfitCompliance,
  r02CompanyLiveDueDiligence,
  r03CompetitorAdAndLandingIntel,
  r04GeoAiSearchVisibility,
  r05CollectibleLiveMarketBid,
  r06,
  r07,
  r08,
  r09,
  r10,
  r11,
  r12,
  r13,
  r14,
  r15,
  r16,
  r17,
  r18,
  r19,
  r20,
  r21,
  r22,
  r23,
  r24,
  r25,
  r26,
  r27,
  r28,
  r29,
  r30,
  r31,
  r32,
  r33,
  r34,
  r35,
  r36,
  r37,
  r38,
  r39,
  r40,
  r41,
  r42,
  r43,
  r44,
  r45,
  r46,
  r47,
  r48,
  r49,
  r50,
};

export const RECIPES: readonly RecipeDefinition[] = [
  r01AmazonAsinProfitCompliance,
  r02CompanyLiveDueDiligence,
  r03CompetitorAdAndLandingIntel,
  r04GeoAiSearchVisibility,
  r05CollectibleLiveMarketBid,
  r06,
  r07,
  r08,
  r09,
  r10,
  r11,
  r12,
  r13,
  r14,
  r15,
  r16,
  r17,
  r18,
  r19,
  r20,
  r21,
  r22,
  r23,
  r24,
  r25,
  r26,
  r27,
  r28,
  r29,
  r30,
  r31,
  r32,
  r33,
  r34,
  r35,
  r36,
  r37,
  r38,
  r39,
  r40,
  r41,
  r42,
  r43,
  r44,
  r45,
  r46,
  r47,
  r48,
  r49,
  r50,
];

export const RECIPE_BY_SLUG = new Map<string, RecipeDefinition>(
  RECIPES.map((r) => [r.slug, r]),
);

export const RECIPE_BY_MCP_NAME = new Map<string, RecipeDefinition>(
  RECIPES.map((r) => [r.mcpName, r]),
);

export function getRecipeBySlug(slug: string): RecipeDefinition | undefined {
  return RECIPE_BY_SLUG.get(slug);
}

/**
 * Compiles discoverability-compliant MCP descriptions for flagship live-data recipes.
 * - `bundle` (/mcp/recipes): includes sibling routing ONLY for mounted recipe tool names.
 * - `single` (/mcp/recipes/:slug & standalone SKILL.md): strictly omits unmounted sibling names.
 */
export function compileRecipeMcpDescription(
  recipe: RecipeDefinition,
  mode: 'bundle' | 'single',
  mounted?: ReadonlySet<string>,
): string {
  const spec = recipe.discoverability;
  const priceTag = `$${recipe.priceUsd.toFixed(2)}/call ($0 on errors).`;
  const parts = [
    spec.useWhen,
    spec.minimumInput,
    spec.valueAndOutput,
    priceTag,
    spec.scopeBoundary,
  ];
  if (mode === 'bundle' && spec.studioRouting) {
    const allowed = mounted ?? new Set(RECIPES.map((r) => r.mcpName));
    const clauses = spec.studioRouting
      .split(/;\s+/)
      .filter((clause) =>
        (clause.match(/\b[a-z][a-z0-9]*_[a-z0-9_]+\b/g) ?? []).every((name) => allowed.has(name)),
      );
    if (clauses.length) {
      const route = clauses.join('; ').replace(/^for /, 'For ');
      parts.push(route.endsWith('.') ? route : `${route}.`);
    }
  }
  return parts.join(' ').replace(/\s+/g, ' ').trim();
}

export function compileRecipeSkillFrontmatterDescription(recipe: RecipeDefinition): string {
  return `${recipe.title} — ${compileRecipeMcpDescription(recipe, 'single')}`;
}

export function compileRecipeMcpInstructions(
  recipes: readonly RecipeDefinition[],
  singleRecipe?: RecipeDefinition,
): string {
  if (singleRecipe) {
    const spec = singleRecipe.discoverability;
    const price = `$${singleRecipe.priceUsd.toFixed(2)}`;
    return [
      `UnitCostLab single-recipe live-data MCP server (${singleRecipe.mcpName}).`,
      spec.useWhen,
      `Before calling, verify the user provided minimum inputs (${spec.minimumInput}); ask a brief clarifying question rather than fabricating IDs, domains, or queries.`,
      `Pricing: ${singleRecipe.creditsPerCall} credits (${price}) per valid result; $0.00 on 400/401/402/409/413/429/503 errors.`,
      `Do not call for general explanations or out-of-scope requests. Boundary: ${spec.scopeBoundary}`,
    ].join(' ');
  }

  const prices = recipes.map((r) => r.priceUsd);
  const range = `$${Math.min(...prices).toFixed(2)}–$${Math.max(...prices).toFixed(2)}`;
  return [
    `UnitCostLab Flagship Live-Data Recipes MCP (${recipes.length} read-only multi-source decision APIs).`,
    'Each recipe checks one subject across sources and returns a compact report with evidence and limitations.',
    'Ask the user for concrete identifiers (ASIN, domain, brand, query, or collectible SKU) rather than guessing.',
    `Pricing: ${range} per valid result; validation, authorization, and upstream 503 errors cost $0.00.`,
    ...recipes.map((r) => `- ${r.mcpName} — ${r.discoverability.llmsRoutingTask} ($${r.priceUsd.toFixed(2)}/call)`),
  ].join('\n');
}

export function buildRecipesOpenApiSpec(config: AppConfig, singleSlug?: string): Record<string, unknown> {
  const selected = singleSlug ? RECIPES.filter((r) => r.slug === singleSlug) : RECIPES;
  const single = singleSlug ? selected[0] : undefined;
  const paths: Record<string, unknown> = {};

  for (const recipe of selected) {
    const input = recipeInputJsonSchema(recipe);
    if (config.x402.enabled) {
      // Discovery clients can build a valid minimal request from individual fields.
      const properties = input.properties as Record<string, Record<string, unknown>>;
      for (const [key, example] of Object.entries(recipe.inputExample)) {
        if (properties[key]) properties[key] = { ...properties[key], example };
      }
      // The JSON Schema converter cannot infer these cross-field Zod refinements.
      if (recipe.id === 'R02') input.anyOf = [{ required: ['domain'] }, { required: ['company_name'] }];
      if (recipe.id === 'R08') input.oneOf = [{ required: ['ticker'] }, { required: ['cik'] }];
      if (recipe.id === 'R15') {
        input.anyOf = ['query', 'category', 'market_slug', 'polymarket_condition_id', 'kalshi_market_ticker']
          .map(key => ({ required: [key] }));
      }
    }
    paths[recipe.routePath] = {
      post: {
        operationId: recipe.mcpName,
        summary: recipe.title,
        description: compileRecipeMcpDescription(recipe, single ? 'single' : 'bundle'),
        tags: [...recipe.tags],
        'x-unitcostlab-recipe-id': recipe.id,
        'x-unitcostlab-credits': recipe.creditsPerCall,
        'x-unitcostlab-price-usd': recipe.priceUsd,
        'x-unitcostlab-upstream-cost-cap-usd': recipe.upstreamCostCapUsd,
        'x-unitcostlab-monid-ingredients': [...recipe.requiredIngredients, ...recipe.optionalIngredients],
        security: [{ BearerApiKey: [] }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: input,
              example: recipe.inputExample,
            },
          },
        },
        responses: {
          '200': {
            description: 'Compact multi-source decision report with source receipts and cost metadata.',
            content: {
              'application/json': {
                schema: recipeOutputJsonSchema(recipe),
              },
            },
          },
          '400': { description: 'Invalid input ($0.00 charged).' },
          '401': { description: 'Missing or invalid credentials ($0.00 charged).' },
          '402': { description: 'Payment required (x402 USDC quote or insufficient prepaid credits; $0.00 charged).' },
          '409': { description: 'Idempotency-Key conflict ($0.00 charged).' },
          '429': { description: 'Rate limit exceeded ($0.00 charged).' },
          '503': { description: 'Live Monid upstream ingredient unavailable or budget cap reached ($0.00 charged).' },
        },
      },
    };
  }

  return {
    openapi: '3.1.0',
    info: {
      title: single
        ? `${single.title} | UnitCostLab`
        : `UnitCostLab Flagship Live-Data Recipes API (R01–${RECIPES.at(-1)?.id ?? 'R12'})`,
      version: API_VERSION,
      description: single
        ? compileRecipeMcpDescription(single, 'single')
        : 'Multi-source live-data decision recipes fusing verified Monid endpoints, free official feeds, and deterministic domain math. $0.00 charged on all 4xx/503 errors.',
      contact: {
        name: 'UnitCostLab',
        url: config.publicBaseUrl,
      },
    },
    servers: [{ url: config.publicBaseUrl, description: 'UnitCostLab Production API' }],
    components: {
      securitySchemes: {
        BearerApiKey: {
          type: 'http',
          scheme: 'bearer',
          bearerFormat: 'ama_live_...',
          description: 'UnitCostLab prepaid API key (`Authorization: Bearer ama_live_...`), or pay per call via x402 Base Mainnet USDC.',
        },
      },
    },
    paths,
  };
}

export function buildRecipesMonidManifest(config: AppConfig): Record<string, unknown> {
  return {
    schema_version: '1.0',
    api_version: API_VERSION,
    provider: 'unitcostlab-recipes',
    name: `UnitCostLab Flagship Live-Data Recipes (R01–${RECIPES.at(-1)?.id ?? 'R12'})`,
    description:
      'Multi-source live-data decision recipes combining live marketplace, ad-library, search/GEO, and corporate feeds with official government data and deterministic math. $0.00 on errors.',
    base_url: config.publicBaseUrl,
    openapi_url: `${config.publicBaseUrl}/openapi/recipes.json`,
    mcp_endpoint: `${config.publicBaseUrl}/mcp/recipes`,
    pricing_currency: 'USD',
    credit_unit_usd: CREDIT_UNIT_USD,
    endpoints: RECIPES.map((recipe) => ({
      recipe_id: recipe.id,
      slug: recipe.slug,
      method: 'POST',
      path: recipe.routePath,
      mcp_name: recipe.mcpName,
      title: recipe.discoverability.registryTitle,
      description: compileRecipeMcpDescription(recipe, 'single'),
      pricing_model: 'PER_CALL',
      price_usd: recipe.priceUsd,
      credits_per_call: recipe.creditsPerCall,
      upstream_cost_cap_usd: recipe.upstreamCostCapUsd,
      required_ingredients: [...recipe.requiredIngredients],
      optional_ingredients: [...recipe.optionalIngredients],
      free_sources: [...recipe.freeSources],
      input_schema: recipeInputJsonSchema(recipe),
      input_example: recipe.inputExample,
    })),
  };
}

export function buildRecipesCatalogResponse(
  config: AppConfig,
  env: NodeJS.ProcessEnv = process.env,
): Record<string, unknown> {
  const policy = recipeSourcePolicy(env);
  const enabledSet = new Set(policy.enabledList);

  return {
    brand: 'UnitCostLab',
    architecture: 'ingredients_to_recipe',
    live_monid_configured: policy.configured,
    daily_upstream_budget_usd: policy.dailyUsd,
    daily_upstream_budget_unlimited: policy.dailyUsd === null,
    enabled_monid_ingredients: [...policy.enabledList],
    total_recipes: RECIPES.length,
    mcp_bundle_endpoint: `${config.publicBaseUrl}/mcp/recipes`,
    openapi_url: `${config.publicBaseUrl}/openapi/recipes.json`,
    monid_connector_url: `${config.publicBaseUrl}/monid-recipes-connector.json`,
    recipes: RECIPES.map((recipe) => {
      const ingredients = [...recipe.requiredIngredients, ...recipe.optionalIngredients].map((id) => {
        const spec: RecipeIngredientSpec = RECIPE_INGREDIENTS[id];
        return {
          id: spec.id,
          provider: spec.provider,
          endpoint: spec.endpoint,
          unit_usd: spec.unitUsd,
          locked_route: spec.lockedRoute ?? null,
          required: recipe.requiredIngredients.includes(id),
          live_enabled: policy.configured && enabledSet.has(id),
        };
      });
      return {
        id: recipe.id,
        slug: recipe.slug,
        mcp_name: recipe.mcpName,
        title: recipe.title,
        domain: recipe.domain,
        audience: recipe.audience,
        route: recipe.routePath,
        mcp_endpoint: `/mcp/recipes/${recipe.slug}`,
        openapi_url: `/openapi/recipes/${recipe.slug}.json`,
        portal_url: `/recipes/${recipe.slug}`,
        credits_per_call: recipe.creditsPerCall,
        price_usd: recipe.priceUsd,
        upstream_cost_cap_usd: recipe.upstreamCostCapUsd,
        latency_target: recipe.latencyTarget,
        description: recipe.description,
        free_sources: [...recipe.freeSources],
        monid_ingredients: ingredients,
        live_ready:
          policy.configured && recipe.requiredIngredients.every((id) => enabledSet.has(id)),
        input_example: recipe.inputExample,
      };
    }),
  };
}
