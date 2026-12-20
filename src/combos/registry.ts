import { zodToJsonSchema } from 'zod-to-json-schema';
import { COMBO_BLUEPRINT_SEEDS } from './catalog-graph.js';
import { comboSourcePlan } from './free-sources.js';
import { COMBO_TOOL_MODULES } from './tools/index.js';
import {
  REACTION_OPERATORS,
  type ComboBlueprintSeed,
  type ComboMatrixGroup,
  type ComboSourcePlan,
  type ReactionOperatorId,
} from './types.js';

export const LAB_SCOPE = {
  scope: 'local_lab',
  published: false,
  billing_enabled: false,
  monid_gateway_configured: false,
} as const;
const LAB_NOTICE = 'Local prototype. Offline by default. Use supplied snapshots or injected fixtures. No billing.';
export const LAB_HOST = '127.0.0.1';
export const LAB_PORT = 8799;

// Never put the production origin or an untrusted Host header into lab discovery.
function labOrigin(candidate?: string): string {
  if (candidate && URL.canParse(candidate)) {
    const url = new URL(candidate);
    if (url.protocol === 'http:' && url.hostname === LAB_HOST) return url.origin;
  }
  return `http://${LAB_HOST}:${LAB_PORT}`;
}

// Only override discovery copy. Keep each prototype's validation and execution intact.
const fieldNotes: Record<string, string> = {
  monid_job_query: 'Test fixture only. Supply aggregated_postings for local replay.',
  aggregated_postings: 'Job listings to compare with the test ATS fixture.',
  gl: 'Country code for an injected search fixture. Supply URLs for both queries.',
  platform_batches: 'Supply sampled items from two or more platforms.',
};
const snapshotSources: Record<string, string[]> = {
  'job-board-ats-verify': ['ATS fixture (Lever optional)', 'Caller job listings'],
  'serp-intent-overlap': ['Caller SERP URLs'],
  'place-dedupe-increment': ['Caller map batches'],
  'cross-platform-topic-echo': ['Caller platform batches'],
  'local-review-inflection': ['Caller venue and review snapshots'],
};
export const LAB_TOOLS = COMBO_TOOL_MODULES.map(mod => {
  const fields = mod.inputBaseSchema.shape;
  const notes = Object.entries(fieldNotes).filter(([key]) => fields[key])
    .map(([key, note]) => [key, fields[key].describe(note)]);
  const jobs = mod.slug === 'job-board-ats-verify';
  const description = jobs
    ? 'Compare aggregated listings with an injected official ATS fixture. Lever evidence is optional.'
    : mod.description;
  return {
    ...mod,
    titleZh: jobs ? '招聘信息与官方 ATS 样本核验' : mod.titleZh,
    description: `${LAB_NOTICE} ${description}`,
    sourcesSummary: snapshotSources[mod.slug] ?? mod.sourcesSummary,
    inputBaseSchema: notes.length ? mod.inputBaseSchema.extend(Object.fromEntries(notes)) : mod.inputBaseSchema,
    scenarios: jobs ? mod.scenarios.map(s => ({ ...s, summary: description })) : mod.scenarios,
  };
});

export const MATRIX_GROUP_META: Record<
  ComboMatrixGroup,
  { nameEn: string; nameZh: string; thinShellSlug: string; description: string }
> = {
  'broad-growth-seo': {
    nameEn: 'Growth, SEO, GEO & Social Content Intelligence',
    nameZh: '增长、SEO/GEO 与跨平台内容选题矩阵',
    thinShellSlug: 'unitcostlab-combo-growth-seo',
    description: 'Cross-channel SERP intent clustering, topic echo validation, and AI-search vs organic visibility audits.',
  },
  'jobs-hr-intel': {
    nameEn: 'Recruiting, ATS Reality & Compensation Intelligence',
    nameZh: '招聘幽灵岗核验、薪酬基准与雇主扩招信号矩阵',
    thinShellSlug: 'unitcostlab-combo-jobs-hr',
    description: 'Compare job listings with official ATS snapshots. Lever evidence is optional.',
  },
  'commerce-pricing-arb': {
    nameEn: 'E-Commerce Pricing, FX Unit Arbitrage & Collectibles',
    nameZh: '电商比价、跨币种单价反转、出海应用与评级卡套利矩阵',
    thinShellSlug: 'unitcostlab-combo-commerce-arb',
    description: 'Normalize multi-currency pack sizes, cross-region iOS app reviews, and graded trading-card sold vs ask spreads.',
  },
  'trust-compliance-risk': {
    nameEn: 'Corporate Lineage, Sanctions, Food Safety & Risk',
    nameZh: '法人血缘制裁排雷、食品过敏原与合规风控矩阵',
    thinShellSlug: 'unitcostlab-combo-trust-risk',
    description: 'Cross-graph official GLEIF LEI former names & parents with federal sanctions and openFDA food recall checks.',
  },
  'dev-research-ops': {
    nameEn: 'Developer Runtime EOL, Research & Citation Verification',
    nameZh: '开发者运行时 EOL 生命周期与学术撤稿验真矩阵',
    thinShellSlug: 'unitcostlab-combo-dev-research',
    description: 'Triangulate academic DOI retractions across 3 scholarly registries and audit runtime/package End-of-Life cutoffs.',
  },
  'local-travel-vertical': {
    nameEn: 'Local Venues, Travel Holidays, Vehicles & Real Estate',
    nameZh: '本地门店口碑、节假日营业、二手车召回与垂类决策矩阵',
    thinShellSlug: 'unitcostlab-combo-local-vertical',
    description: 'Audit holiday venue hours across 110+ countries, storefront review cliffs, map Place ID dedupe, and vehicle recalls.',
  },
};

function tokenizeBilingual(text: string): string[] {
  const lower = text.toLowerCase();
  const tokens: string[] = [];
  // Latin / numeric words
  const latin = lower.match(/[a-z0-9]{2,}/g) ?? [];
  tokens.push(...latin);
  // CJK characters + bigrams for strong Chinese substring matching
  const cjkRuns = lower.match(/[\u4e00-\u9fff]+/g) ?? [];
  for (const run of cjkRuns) {
    if (run.length === 1) {
      tokens.push(run);
      continue;
    }
    for (let i = 0; i < run.length - 1; i += 1) {
      tokens.push(run.slice(i, i + 2));
    }
    if (run.length <= 6) tokens.push(run);
  }
  return tokens;
}

interface SearchableRecipeDoc {
  slug: string;
  title: string;
  titleZh: string;
  group: ComboMatrixGroup;
  breadth: 'BROAD' | 'VERTICAL';
  operator: ReactionOperatorId;
  entityKey: string;
  liveExecutable: boolean;
  routePath: string | null;
  mcpName: string | null;
  buyerQuestion: string;
  cognitiveGap: string;
  sources: ComboSourcePlan[];
  tokenSet: Set<string>;
  rawTextLower: string;
}

let cachedIndex: { docs: SearchableRecipeDoc[]; idf: Map<string, number> } | null = null;

function getSearchIndex(): { docs: SearchableRecipeDoc[]; idf: Map<string, number> } {
  if (cachedIndex) return cachedIndex;

  const docs: SearchableRecipeDoc[] = COMBO_BLUEPRINT_SEEDS.map((bp: ComboBlueprintSeed) => {
    const liveMod = bp.implementedSlug ? LAB_TOOLS.find(m => m.slug === bp.implementedSlug) : undefined;
    const opInfo = REACTION_OPERATORS[bp.operator];
    const combined = [
      bp.slug,
      bp.title,
      bp.titleZh,
      bp.group,
      bp.entityKey,
      bp.buyer,
      bp.buyerQuestion,
      bp.cognitiveGap,
      bp.actionableOutput,
      opInfo.nameZh,
      opInfo.nameEn,
      ...bp.keywords,
      ...(liveMod ? [...liveMod.tags, ...liveMod.searchKeywords] : []),
    ].join(' ');
    const tokenSet = new Set(tokenizeBilingual(combined));
    return {
      slug: bp.slug,
      title: bp.title,
      titleZh: liveMod?.titleZh ?? bp.titleZh,
      group: bp.group,
      breadth: bp.breadth,
      operator: bp.operator,
      entityKey: bp.entityKey,
      liveExecutable: Boolean(liveMod),
      routePath: liveMod?.routePath ?? null,
      mcpName: liveMod?.mcpName ?? null,
      buyerQuestion: bp.buyerQuestion,
      cognitiveGap: bp.cognitiveGap,
      sources: bp.steps.map(s => comboSourcePlan(s.sourceRef, s.optional)),
      tokenSet,
      rawTextLower: combined.toLowerCase(),
    };
  });

  const df = new Map<string, number>();
  for (const doc of docs) {
    for (const tok of doc.tokenSet) {
      df.set(tok, (df.get(tok) ?? 0) + 1);
    }
  }
  const N = docs.length;
  const idf = new Map<string, number>();
  for (const [tok, count] of df) {
    idf.set(tok, Math.log((N + 1) / (count + 1)) + 1);
  }

  cachedIndex = { docs, idf };
  return cachedIndex;
}

export interface ComboSearchOptions {
  liveOnly?: boolean;
  group?: ComboMatrixGroup;
  operator?: ReactionOperatorId;
  breadth?: 'BROAD' | 'VERTICAL';
  limit?: number;
}

export interface ComboSearchHit extends Readonly<typeof LAB_SCOPE> {
  slug: string;
  title: string;
  title_zh: string;
  group: ComboMatrixGroup;
  breadth: 'BROAD' | 'VERTICAL';
  operator: ReactionOperatorId;
  operator_zh: string;
  entity_key: string;
  /** Legacy in-process flag for a registered local executor. Never a deployment claim. */
  status: 'LIVE_EXECUTABLE' | 'BLUEPRINT_READY';
  route_path: string | null;
  mcp_tool: string | null;
  buyer_question: string;
  cognitive_gap: string;
  sources: ComboSourcePlan[];
  score: number;
  matched_terms: string[];
}

/**
 * Bilingual (Chinese + English) IDF-weighted combo recipe router.
 * Retains the original in-process status vocabulary for existing lab callers.
 */
export function findMatchingCombos(query: string, options: ComboSearchOptions = {}): ComboSearchHit[] {
  const { docs, idf } = getSearchIndex();
  const limit = Math.max(1, Math.min(options.limit ?? 8, 30));
  const qClean = query.trim();
  const qLower = qClean.toLowerCase();
  const qTokens = Array.from(new Set(tokenizeBilingual(qClean)));

  const filtered = docs.filter((doc) => {
    if (options.liveOnly && !doc.liveExecutable) return false;
    if (options.group && doc.group !== options.group) return false;
    if (options.operator && doc.operator !== options.operator) return false;
    if (options.breadth && doc.breadth !== options.breadth) return false;
    return true;
  });

  if (qTokens.length === 0) {
    return filtered
      .sort((a, b) => Number(b.liveExecutable) - Number(a.liveExecutable) || a.slug.localeCompare(b.slug))
      .slice(0, limit)
      .map((doc) => ({
        ...LAB_SCOPE,
        slug: doc.slug,
        title: doc.title,
        title_zh: doc.titleZh,
        group: doc.group,
        breadth: doc.breadth,
        operator: doc.operator,
        operator_zh: REACTION_OPERATORS[doc.operator].nameZh,
        entity_key: doc.entityKey,
        status: doc.liveExecutable ? 'LIVE_EXECUTABLE' : 'BLUEPRINT_READY',
        route_path: doc.routePath,
        mcp_tool: doc.mcpName,
        buyer_question: doc.buyerQuestion,
        cognitive_gap: doc.cognitiveGap,
        sources: doc.sources,
        score: doc.liveExecutable ? 1 : 0.5,
        matched_terms: [],
      }));
  }

  const scored: ComboSearchHit[] = [];
  for (const doc of filtered) {
    let score = 0;
    const matchedTerms: string[] = [];

    for (const tok of qTokens) {
      if (doc.tokenSet.has(tok)) {
        score += idf.get(tok) ?? 1.5;
        matchedTerms.push(tok);
      } else if (tok.length >= 3 && doc.rawTextLower.includes(tok)) {
        score += (idf.get(tok) ?? 1.2) * 0.65;
        matchedTerms.push(tok);
      }
    }

    if (doc.slug.includes(qLower) || doc.titleZh.toLowerCase().includes(qLower)) {
      score += 4;
    }
    if (score <= 0) continue;

    // Prefer recipes with a local executor.
    if (doc.liveExecutable) {
      score *= 1.35;
    }

    scored.push({
      ...LAB_SCOPE,
      slug: doc.slug,
      title: doc.title,
      title_zh: doc.titleZh,
      group: doc.group,
      breadth: doc.breadth,
      operator: doc.operator,
      operator_zh: REACTION_OPERATORS[doc.operator].nameZh,
      entity_key: doc.entityKey,
      status: doc.liveExecutable ? 'LIVE_EXECUTABLE' : 'BLUEPRINT_READY',
      route_path: doc.routePath,
      mcp_tool: doc.mcpName,
      buyer_question: doc.buyerQuestion,
      cognitive_gap: doc.cognitiveGap,
      sources: doc.sources,
      score: Number(score.toFixed(3)),
      matched_terms: matchedTerms.slice(0, 8),
    });
  }

  scored.sort((a, b) => b.score - a.score || Number(b.status === 'LIVE_EXECUTABLE') - Number(a.status === 'LIVE_EXECUTABLE'));
  return scored.slice(0, limit);
}

export function searchLabRecipes(query: string, options: ComboSearchOptions) {
  return findMatchingCombos(query, options).map(hit => ({
    ...hit,
    status: hit.status === 'LIVE_EXECUTABLE' ? 'LOCAL_PROTOTYPE' : 'BLUEPRINT_ONLY',
  }));
}

/**
 * Generates OpenAPI 3.1 specification automatically from COMBO_TOOL_MODULES.
 */
export function buildComboOpenApiSpec(localUrl?: string): Record<string, unknown> {
  const paths: Record<string, unknown> = {
    '/combos/search': {
      get: {
        operationId: 'searchComboRecipes',
        summary: 'Search research blueprints and local prototypes',
        tags: ['discovery'],
        parameters: [
          { name: 'q', in: 'query', required: false, schema: { type: 'string' } },
          { name: 'live_only', in: 'query', description: 'Only recipes with a local prototype', required: false, schema: { type: 'boolean' } },
          { name: 'group', in: 'query', required: false, schema: { type: 'string' } },
          { name: 'limit', in: 'query', required: false, schema: { type: 'integer', minimum: 1, maximum: 30 } },
        ],
        responses: { '200': { description: 'Ranked recipes with local route and MCP tool mapping' } },
      },
    },
  };

  for (const mod of LAB_TOOLS) {
    const jsonSchema = zodToJsonSchema(mod.inputBaseSchema, { target: 'openApi3' });
    paths[mod.routePath] = {
      post: {
        operationId: mod.mcpName,
        summary: mod.title,
        description: `${mod.description}\n\nInformation-asymmetry thesis: ${mod.cognitiveGap}`,
        tags: [mod.group, mod.operator],
        'x-unitcostlab-operator': mod.operator,
        'x-unitcostlab-breadth': mod.breadth,
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: jsonSchema,
              example: mod.inputExample,
            },
          },
        },
        responses: {
          '200': {
            description: 'Structured combinatorial decision output',
            content: {
              'application/json': {
                example: mod.outputExample,
              },
            },
          },
          '400': { description: 'Invalid input or SSRF refusal (zero billing charge)' },
          '503': { description: 'Required data unavailable or budget guard tripped (zero billing charge)' },
        },
      },
    };
  }

  return {
    openapi: '3.1.0',
    'x-unitcostlab-lab': LAB_SCOPE,
    info: {
      title: 'UnitCostLab Local Combo Lab',
      version: '1.0.0',
      description: LAB_NOTICE,
    },
    servers: [{ url: labOrigin(localUrl) }],
    paths,
  };
}

/**
 * Local schema preview only. No provider credentials or pricing.
 */
export function buildComboMonidConnectorManifest(localUrl?: string): Record<string, unknown> {
  return {
    ...LAB_SCOPE,
    name: 'UnitCostLab Local Combo Lab',
    version: '1.0.0',
    baseUrl: labOrigin(localUrl),
    endpoints: LAB_TOOLS.map((mod) => ({
      path: mod.routePath,
      method: 'POST',
      displayName: mod.title,
      description: mod.description,
      categories: [mod.group, mod.entityKey],
      tags: [...mod.tags],
      inputSchema: zodToJsonSchema(mod.inputBaseSchema, { target: 'jsonSchema7' }),
      exampleInput: mod.inputExample,
    })),
  };
}

/**
 * Preview historical Apify scenario inputs locally without a charge event.
 * Strictly prohibits off-platform payment terms (no stripe, x402, ama_live_, usdc, checkout).
 */
export function buildComboApifyManifest() {
  const thinShells = (Object.keys(MATRIX_GROUP_META) as ComboMatrixGroup[]).map((group) => {
    const meta = MATRIX_GROUP_META[group];
    const mods = LAB_TOOLS.filter((m) => m.group === group);
    return {
      group,
      actorSlug: meta.thinShellSlug,
      title: `UnitCostLab — ${meta.nameEn}`,
      description: meta.description,
      toolCount: mods.length,
    };
  });

  const publicTasks = LAB_TOOLS.flatMap((mod) =>
    mod.scenarios.map((sc) => ({
      taskSlug: sc.taskSlug,
      group: mod.group,
      toolSlug: mod.slug,
      mcpTool: mod.mcpName,
      title: sc.title,
      searchIntentQuery: sc.searchIntentQuery,
      summary: sc.summary,
      defaultInput: {
        tool: mod.mcpName,
        arguments: sc.payload,
      },
    })),
  );

  return {
    ...LAB_SCOPE,
    brand: 'UnitCostLab',
    generatedAt: new Date().toISOString(),
    thinShells,
    publicTasks,
  };
}
