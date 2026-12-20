import type { z } from 'zod';
import type { BoundedTtlCache } from '../core/cache.js';
import type { RequestCostGuard } from '../core/cost-guard.js';
import type { SanctionsStore } from '../tools/china-supplier-audit/sanctions-store.js';

/**
 * 8 core information-asymmetry & cognitive-gap reaction operators.
 * Every valuable combination collides two distinct signal roles on a shared entity key.
 */
export type ReactionOperatorId =
  | 'R1_TRUTH_VS_CLAIM'
  | 'R2_SOLD_VS_ASK'
  | 'R3_CROSS_GEO_ARB'
  | 'R4_DEMAND_VS_SUPPLY_GAP'
  | 'R5_CROSS_PLATFORM_ECHO'
  | 'R6_HISTORY_VS_INFLECTION'
  | 'R7_TEMPORAL_LIFECYCLE'
  | 'R8_ENTITY_MONEY_GRAPH';

export const REACTION_OPERATORS: Record<
  ReactionOperatorId,
  { code: string; nameZh: string; nameEn: string; thesis: string }
> = {
  R1_TRUTH_VS_CLAIM: {
    code: 'R1',
    nameZh: '权威真相 vs 市场宣称',
    nameEn: 'Authoritative Truth vs. Market Claim',
    thesis: 'Collide official registries/calendars/ATS/recalls against marketplace listings, ads, or self-reported claims to expose hidden invalidation.',
  },
  R2_SOLD_VS_ASK: {
    code: 'R2',
    nameZh: '成交真相 vs 挂牌虚高',
    nameEn: 'Realized Transaction vs. Asking Price',
    thesis: 'Contrast actual closed transactions or wholesale tiers against inflated public asking prices to compute exact bid ceilings and break-even hurdles.',
  },
  R3_CROSS_GEO_ARB: {
    code: 'R3',
    nameZh: '跨市场 / 跨语种认知差',
    nameEn: 'Cross-Geography & Cross-Language Arbitrage',
    thesis: 'Bridge non-English / regional markets (CN/JP/EU/US) with live FX and unit normalization to surface pricing, feature, or localization gaps.',
  },
  R4_DEMAND_VS_SUPPLY_GAP: {
    code: 'R4',
    nameZh: '真实求助声量 vs 供给/内容缺口',
    nameEn: 'Verified Demand Voice vs. Supply/Content Gap',
    thesis: 'Match deduplicated buyer questions or bug symptoms against available SKUs, spare parts, or tutorials with strict second-pass falsification.',
  },
  R5_CROSS_PLATFORM_ECHO: {
    code: 'R5',
    nameZh: '多源独立共现与集合差去噪',
    nameEn: 'Cross-Platform Echo & Set-Difference Deduplication',
    thesis: 'Intersect or diff independent channels on stable entity IDs (Place ID, URL, topic anchor) to cut noise, duplicate spend, and SEO cannibalization.',
  },
  R6_HISTORY_VS_INFLECTION: {
    code: 'R6',
    nameZh: '历史均分 vs 近期拐点预警',
    nameEn: 'Historical Aggregate vs. Recent Inflection',
    thesis: 'Detect sudden rating cliffs, version regressions, or maintenance decay hidden behind high lifetime averages.',
  },
  R7_TEMPORAL_LIFECYCLE: {
    code: 'R7',
    nameZh: '时间窗口与生命周期套利',
    nameEn: 'Temporal Window & Lifecycle Arbitrage',
    thesis: 'Combine release/EOL schedules, holiday calendars, event dates, or fuel curves to time purchases, upgrades, or travel shifts.',
  },
  R8_ENTITY_MONEY_GRAPH: {
    code: 'R8',
    nameZh: '跨源法人血缘与资金流排雷',
    nameEn: 'Entity Lineage, Capital & Consensus Divergence',
    thesis: 'Join legal entity IDs, parent trees, filings, prediction markets, or merchant descriptors to spot hidden affiliation, sanctions, or expectation divergence.',
  },
};

export type EntityKey =
  | 'company_entity'
  | 'domain_web'
  | 'product_sku'
  | 'social_topic'
  | 'ad_creative'
  | 'local_place'
  | 'job_posting'
  | 'app_mobile'
  | 'oss_package'
  | 'academic_doi'
  | 'vehicle_vin'
  | 'food_barcode'
  | 'collectible_card'
  | 'real_estate'
  | 'travel_event'
  | 'equity_filing'
  | 'prediction_market'
  | 'brand_merchant'
  | 'patent_ip'
  | 'media_music_game';

export type SignalRole =
  | 'AUTHORITATIVE_REGISTRY'
  | 'MARKET_PRICE_ASK'
  | 'REALIZED_TRANSACTION'
  | 'PUBLIC_DEMAND_VOICE'
  | 'AD_PROMO_CLAIM'
  | 'RISK_RECALL_SANCTION'
  | 'TEMPORAL_CALENDAR_FX'
  | 'WEB_SEARCH_SERP'
  | 'SUPPLY_WHOLESALE';

export type ComboMatrixGroup =
  | 'broad-growth-seo'
  | 'jobs-hr-intel'
  | 'commerce-pricing-arb'
  | 'trust-compliance-risk'
  | 'dev-research-ops'
  | 'local-travel-vertical';

export interface FreeSourceSpec {
  /** For replaced sources, both URLs are historical provenance only. */
  runtime?: 'local_hts' | 'node_dns' | 'optional_snapshot';
  id: string;
  name: string;
  baseUrl: string;
  probeUrl: string;
  entityKeys: readonly EntityKey[];
  signalRoles: readonly SignalRole[];
  licenseNote: string;
  commercialReady: 'OPEN_COMMERCIAL' | 'VERIFY_ATTRIBUTION' | 'VERIFY_RATE_AND_TOS';
  category: string;
  summary: string;
}

export interface ComboSourcePlan {
  sourceRef: string;
  runtime: NonNullable<FreeSourceSpec['runtime']> | 'local_snapshot' | 'public_catalog' | 'monid_catalog' | 'unlisted';
  optional: boolean;
}

export interface MonidRawEndpoint {
  provider: string;
  endpoint: string;
  displayName?: string;
  displayDescription?: string;
  displayDescriptionZh?: string;
  categories?: string[];
  tags?: string[];
  price?: {
    type?: string;
    amount?: { currency?: string; value?: number };
    variants?: Array<{ when?: Record<string, unknown>; price?: { type?: string; amount?: { currency?: string; value?: number } } }>;
  } | null;
}

export interface MonidRankRow {
  id: string;
  category?: string | null;
  model: string;
  unitUsd: number | null;
  bucket: string;
  callers30: number;
  callers7: number | null;
  calls30: number;
  errors30: number;
  passes?: boolean;
}

export interface ClassifiedEndpointNode {
  id: string;
  provider: string;
  endpoint: string;
  displayName: string;
  priceType: string;
  unitUsd: number | null;
  entityKeys: EntityKey[];
  signalRoles: SignalRole[];
  excludedReason: string | null;
  callers30: number;
  calls30: number;
  errorRate30: number | null;
}

export interface RecipeSourceStep {
  /** Historical references. Resolve the source plan before showing or using a step. */
  sourceRef: string;
  calls: number;
  role: SignalRole;
  optional?: boolean;
  /** Override fixed USD unit price when endpoint uses a pinned matrix route (e.g. compsapi) */
  pinnedUnitUsd?: number;
}

export interface ComboBlueprintSeed {
  id: string;
  slug: string;
  title: string;
  titleZh: string;
  group: ComboMatrixGroup;
  breadth: 'BROAD' | 'VERTICAL';
  operator: ReactionOperatorId;
  entityKey: EntityKey;
  buyer: string;
  buyerQuestion: string;
  cognitiveGap: string;
  actionableOutput: string;
  refusalBoundary: string;
  keywords: readonly string[];
  steps: readonly RecipeSourceStep[];
  suggestedCredits: number;
  /** Local prototype slug in src/combos/tools, independent of production availability. */
  implementedSlug?: string;
}

export interface CompiledComboBlueprint extends ComboBlueprintSeed {
  suggestedPriceUsd: number;
  maxAllowedUpstreamUsd: number;
  worstCaseColdUsd: number | null;
  freeSourceCount: number;
  monidSourceCount: number;
  resolvedSteps: Array<{
    sourceRef: string;
    kind: 'FREE_DIRECT' | 'MONID_CATALOG' | 'MONID_UNLISTED';
    calls: number;
    unitUsd: number | null;
    subtotalUsd: number | null;
    callers30: number | null;
    priceType: string;
  }>;
  costGate: 'PASS_ZERO_COST' | 'PASS_LOW_COST' | 'VARIABLE_NEEDS_CAP' | 'OVER_25PCT_CAP' | 'MISSING_SOURCE';
  tier: 'TIER_0_FREE_LIVE' | 'TIER_1_LOW_COST_HYBRID' | 'TIER_2_MONITOR_OR_PREMIUM';
  estimatedGrossMarginPct: number | null;
  maxStepCallers30: number;
  minMonidCallers30: number | null;
  status: 'LIVE_IN_COMBO_STUDIO' | 'BLUEPRINT_READY';
}

export interface ComboScenarioPreset {
  taskSlug: string;
  title: string;
  searchIntentQuery: string;
  summary: string;
  payload: Record<string, unknown>;
}

export interface ComboExecutionResult<TOutput = Record<string, unknown>> {
  output: TOutput;
  upstreamCostUsd: number;
  responseBytes: number;
}

export interface MonidRunRequest {
  provider: string;
  endpoint: string;
  input: Record<string, unknown>;
  maxCostUsd: number;
  tag: string;
}

export interface MonidRunResponse {
  ok: boolean;
  output: unknown;
  costUsd: number;
  runId?: string;
  error?: string;
}

export interface ComboExecutionContext {
  cache: BoundedTtlCache<unknown>;
  sanctionsStore: SanctionsStore;
  fetchJson: (
    url: string,
    options?: {
      timeoutMs?: number;
      maxBytes?: number;
      headers?: Record<string, string>;
      cacheKey?: string;
      cacheTtlMs?: number;
    },
  ) => Promise<{ ok: boolean; status: number; data: unknown; fromCache: boolean; error?: string }>;
  /** Test double supplied by the caller. The lab has no paid transport. */
  runMonid?: (req: MonidRunRequest, guard: RequestCostGuard) => Promise<MonidRunResponse>;
  createCostGuard: (maxUsd: number, priceUsd: number) => RequestCostGuard;
  nowIso: () => string;
}

export interface ComboToolModule<TInput = unknown, TOutput = Record<string, unknown>> {
  slug: string;
  routePath: `/v1/combos/${string}`;
  mcpName: string;
  title: string;
  titleZh: string;
  group: ComboMatrixGroup;
  breadth: 'BROAD' | 'VERTICAL';
  operator: ReactionOperatorId;
  entityKey: EntityKey;
  creditsPerCall: number;
  priceUsd: number;
  upstreamCostCapUsd: number;
  latencyTarget: string;
  openWorldHint: boolean;
  description: string;
  cognitiveGap: string;
  sourcesSummary: readonly string[];
  tags: readonly string[];
  searchKeywords: readonly string[];
  inputBaseSchema: z.AnyZodObject;
  inputSchema: z.ZodType<TInput, z.ZodTypeDef, unknown>;
  inputExample: Record<string, unknown>;
  outputExample: Record<string, unknown>;
  scenarios: readonly ComboScenarioPreset[];
  execute: (input: TInput, ctx: ComboExecutionContext) => Promise<ComboExecutionResult<TOutput>>;
}
