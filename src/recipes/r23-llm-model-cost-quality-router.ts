import { z } from 'zod';
import { createRecipeCallScope, RecipeUpstreamError } from '../core/monid-recipes.js';
import { safePublicFetch } from '../core/safe-http.js';
import {
  asArray,
  asRecord,
  defineRecipe,
  pickNumber,
  pickString,
  RecipeMetaSchema,
  RecipeSourceReceiptSchema,
  round2,
  truncateStr,
} from './types.js';

const CAP_USD = 0.085;
const MAX_PAYLOAD_BYTES = 4096;

const inputSchema = z.strictObject({
  workload: z.enum(['coding', 'reasoning', 'general_chat', 'high_throughput_extraction', 'agentic_tool_use'])
    .describe('Target LLM production workload profile used to weight intelligence, Elo, speed and token price.'),
  max_blended_usd_per_1m: z.number().min(0.05).max(100).optional()
    .describe('Optional maximum blended $/1M token ceiling (e.g. 3.0) to filter out overpriced frontier models.'),
  min_tokens_per_sec: z.number().min(5).max(1000).optional()
    .describe('Optional minimum output throughput in tokens/sec (e.g. 80) for real-time UX SLAs.'),
  max_ttft_sec: z.number().min(0.1).max(60).optional()
    .describe('Optional maximum Time-To-First-Token latency in seconds (e.g. 1.5).'),
  min_quality_score: z.number().min(0).max(100).optional()
    .describe('Optional minimum workload quality score floor (0–100) so low price never masks sub-threshold models.'),
  monthly_tokens_millions: z.number().min(1).max(100_000).default(100)
    .describe('Expected monthly token volume in millions (default 100M) for monthly spend & savings math.'),
  include_cost_per_task: z.boolean().default(false)
    .describe('When true, also pulls Artificial Analysis cost-per-task reasoning-token inflation data.'),
});

const ParetoModelSchema = z.object({
  model: z.string(),
  provider: z.string().nullable(),
  quality_score: z.number(),
  blended_usd_per_1m: z.number(),
  tokens_per_sec: z.number().nullable(),
  ttft_sec: z.number().nullable(),
  lmarena_elo: z.number().nullable(),
  est_monthly_spend_usd: z.number(),
  cost_per_task_usd: z.number().nullable().optional(),
});

const outputSchema = z.object({
  verdict: z.enum([
    'PARETO_OPTIMAL_FOUND',
    'BUDGET_CONSTRAINED_TRADEOFF',
    'LATENCY_CONSTRAINED_TRADEOFF',
    'NO_MODEL_MEETS_SLA',
    'LIMITED_EVIDENCE',
  ]),
  workload: z.string(),
  summary: z.string(),
  recommended_primary: ParetoModelSchema.nullable(),
  recommended_fallback: ParetoModelSchema.nullable(),
  pareto_frontier: z.array(ParetoModelSchema).max(6),
  benchmarks_scanned: z.object({
    aa_models_parsed: z.number().int(),
    lmarena_models_parsed: z.number().int(),
    sla_eligible_count: z.number().int(),
    estimated_monthly_savings_vs_priciest_usd: z.number().nullable(),
  }),
  limitations: z.array(z.string()).max(6),
  sources: z.array(RecipeSourceReceiptSchema).max(6),
  meta: RecipeMetaSchema,
});

interface Candidate {
  model: string;
  provider: string | null;
  quality: number;
  price: number;
  tps: number | null;
  ttft: number | null;
  elo: number | null;
  taskCost: number | null;
}

function normKey(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, '');
}

function computePareto(items: Candidate[]): Candidate[] {
  const frontier: Candidate[] = [];
  for (const c of items) {
    const dominated = items.some(
      (o) =>
        o !== c &&
        o.quality >= c.quality &&
        o.price <= c.price &&
        (o.tps ?? 0) >= (c.tps ?? 0) * 0.85 &&
        (o.quality > c.quality || o.price < c.price),
    );
    if (!dominated) frontier.push(c);
  }
  return frontier.sort((a, b) => b.quality - a.quality || a.price - b.price ||
    (a.taskCost !== null && b.taskCost !== null ? a.taskCost - b.taskCost : 0));
}

export const r23 = defineRecipe({
  id: 'R23',
  slug: 'llm-model-cost-quality-router',
  mcpName: 'route_llm_cost_quality_pareto',
  shortLabel: 'LLM Pareto Router',
  title: 'Live LLM Cost-Quality-Latency Pareto Router',
  domain: 'AI Engineering & LLM Inference FinOps',
  audience: 'AI engineers, CTOs, FinOps architects, and autonomous agent routers',
  matrixGroup: 'devops-software',
  creditsPerCall: 40,
  upstreamCostCapUsd: CAP_USD,
  latencyTarget: '4–14s live multi-source',
  maxPayloadBytes: MAX_PAYLOAD_BYTES,
  tags: ['recipes', 'pro', 'llm-routing', 'artificial-analysis', 'lmarena', 'finops'],
  requiredIngredients: ['aa_llm_leaderboard', 'lmarena_coding_models'],
  optionalIngredients: ['aa_cost_per_task'],
  freeSources: ['OpenRouter live public model pricing catalog (failover/cross-check)', 'Deterministic 3-objective (quality × $/1M × throughput) Pareto frontier solver'],
  description: 'Combines Artificial Analysis live LLM provider price/speed/TTFT leaderboards with LMArena blind human-preference Elo to solve the optimal Pareto model router for your SLA.',
  inputExample: {
    workload: 'coding',
    max_blended_usd_per_1m: 5,
    min_tokens_per_sec: 60,
    monthly_tokens_millions: 250,
  },
  inputSchema,
  outputSchema,
  discoverability: {
    slug: 'llm-model-cost-quality-router',
    mcpName: 'route_llm_cost_quality_pareto',
    useWhen: 'Use when choosing or routing LLM API providers to compute the live cost-quality-latency Pareto frontier.',
    minimumInput: 'Requires workload (coding, reasoning, general_chat, high_throughput_extraction, agentic_tool_use).',
    valueAndOutput: 'Joins Artificial Analysis pricing/TTFT/speed with LMArena Elo for primary/fallback models and monthly spend.',
    scopeBoundary: 'Not for running LLM completions, prompt tuning, or GPU sizing.',
    llmsRoutingTask: 'Compute the live LLM API cost-quality-latency Pareto frontier across Artificial Analysis and LMArena',
    registryTitle: 'Live LLM Cost-Quality-Latency Pareto Router | UnitCostLab',
    registryDescription: 'Artificial Analysis × LMArena live LLM Pareto routing & FinOps savings — $0.40/call ($0 on errors).',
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

    const fetcher = runtime.recipePublicFetcher ?? safePublicFetch;
    const openRouterPromise = fetcher('https://openrouter.ai/api/v1/models', {
      timeoutMs: 4500,
      maxBytes: 1_500_000,
      headers: { Accept: 'application/json' },
    })
      .then((res) => {
        if (!res.ok) return null;
        const parsed = asRecord(JSON.parse(res.bodyText));
        const rows = asArray(parsed?.data);
        if (!rows.length) return null;
        const map = new Map<string, number>();
        for (const raw of rows) {
          const r = asRecord(raw);
          const id = pickString(r, ['id', 'canonical_slug', 'name']);
          const pricing = asRecord(r?.pricing);
          const promptPerTok = pickNumber(pricing, ['prompt']);
          const compPerTok = pickNumber(pricing, ['completion']);
          if (id && promptPerTok !== null && compPerTok !== null && promptPerTok >= 0 && compPerTok >= 0) {
            const blendedPer1M = ((promptPerTok * 3 + compPerTok) / 4) * 1_000_000;
            if (blendedPer1M > 0) {
              const tail = id.includes('/') ? id.split('/').slice(1).join('/') : id;
              map.set(normKey(tail), blendedPer1M);
              const name = pickString(r, ['name']);
              if (name) map.set(normKey(name), blendedPer1M);
            }
          }
        }
        return map;
      })
      .catch(() => null);

    const [aaBoard, arenaRes, aaTask, openRouterPrices] = await Promise.all([
      scope.callMonid('aa_llm_leaderboard', {}),
      scope.callMonid('lmarena_coding_models', {}),
      input.include_cost_per_task ? scope.callMonid('aa_cost_per_task', {}) : Promise.resolve(null),
      openRouterPromise,
    ]);

    if (!aaBoard && !arenaRes && !aaTask) {
      throw new RecipeUpstreamError('All live LLM benchmark Monid sources failed ($0.00 charged).');
    }

    const arenaMap = new Map<string, number>();
    const arenaObj = asRecord(arenaRes?.value);
    const arenaRows = [
      ...asArray(arenaObj?.coding_models ?? arenaObj?.code_arena ?? arenaObj?.coding ?? arenaObj?.models),
      ...asArray(arenaObj?.text_models ?? arenaObj?.text_arena ?? arenaObj?.top_text),
    ];
    for (const raw of arenaRows) {
      const r = asRecord(raw);
      const name = pickString(r, ['model', 'name', 'model_name', 'slug']);
      const elo = pickNumber(r, ['elo', 'score', 'arena_score', 'rating']);
      if (name && elo !== null) {
        const k = normKey(name);
        if (!arenaMap.has(k) || elo > arenaMap.get(k)!) arenaMap.set(k, elo);
      }
    }

    const aaObj = asRecord(aaBoard?.value);
    const aaDataObj = asRecord(aaObj?.data);
    const aaRows = asArray(
      aaDataObj?.endpoints ??
        aaDataObj?.models ??
        aaDataObj?.providers ??
        aaObj?.endpoints ??
        aaObj?.models ??
        aaObj?.providers ??
        aaObj?.data ??
        aaObj?.leaderboard ??
        aaBoard?.value,
    );
    const tasks = asRecord(aaTask?.value);
    const taskCosts = new Map<string, number>();
    for (const item of asArray(tasks?.tasks ?? tasks?.data ?? aaTask?.value)) {
      const row = asRecord(item);
      const name = pickString(row, ['model', 'model_name', 'name']);
      const usd = pickNumber(row, ['cost_usd', 'cost_per_task_usd']);
      if (name && usd !== null && usd >= 0) taskCosts.set(normKey(name), usd);
    }
    const candidates: Candidate[] = [];
    let matchedOpenRouter = 0;
    for (const raw of aaRows) {
      const r = asRecord(raw);
      const modelObj = asRecord(r?.model);
      if (modelObj?.deprecated === true) continue;
      const hostObj = asRecord(r?.host);
      const creatorObj = asRecord(modelObj?.creator);
      const releaseObj = asRecord(modelObj?.release);
      const pricingObj = asRecord(r?.pricing);
      const perfObj = asRecord(r?.performance);
      const scoresObj = asRecord(modelObj?.scores);

      const model =
        pickString(r, ['label', 'model', 'model_name', 'name', 'slug']) ??
        pickString(releaseObj, ['slug', 'name']);
      if (!model) continue;
      const provider =
        pickString(hostObj, ['name', 'slug']) ??
        pickString(creatorObj, ['name']) ??
        pickString(r, ['provider', 'creator', 'host', 'api_provider']);
      const price =
        pickNumber(pricingObj, ['priceBlended', 'price_blended', 'blended_price']) ??
        pickNumber(r, ['price_blended', 'blended_price', 'price_per_1m_blended', 'price_1m_blended', 'price']);
      const inputP =
        pickNumber(pricingObj, ['price1mInputTokens', 'price_1m_input', 'input_price']) ??
        pickNumber(r, ['price_input', 'input_price', 'price_1m_input']);
      const outputP =
        pickNumber(pricingObj, ['price1mOutputTokens', 'price_1m_output', 'output_price']) ??
        pickNumber(r, ['price_output', 'output_price', 'price_1m_output']);
      const releaseSlug = pickString(releaseObj, ['slug']) ?? model;
      const orBlended = openRouterPrices?.get(normKey(model)) ?? openRouterPrices?.get(normKey(releaseSlug)) ?? null;
      // A provider's pre-computed blended field may already be rounded. Derive it from
      // per-direction rates whenever both are available before enforcing the hard ceiling.
      const blended = inputP !== null && outputP !== null ? (inputP * 3 + outputP) / 4 : price ?? orBlended;
      if (blended === null || blended <= 0) continue;

      const codingBench = pickNumber(scoresObj, ['terminalbench-4-1', 'frontiercode-2-0', 'terminalbench-hard', 'livecodebench']);
      const codingScore =
        pickNumber(modelObj, ['codingIndex', 'coding_index']) ??
        pickNumber(r, ['coding_index', 'codingIndex']) ??
        (codingBench !== null ? (codingBench <= 1 ? codingBench * 100 : codingBench) : null);
      const reasoningBench = pickNumber(scoresObj, ['gpqa', 'aime', 'math', 'hle']);
      const reasoningScore =
        pickNumber(modelObj, ['reasoningIndex', 'reasoning_index', 'mathIndex', 'math_index']) ??
        pickNumber(r, ['reasoning_index', 'reasoningIndex', 'math_index', 'mathIndex']) ??
        (reasoningBench !== null ? (reasoningBench <= 1 ? reasoningBench * 100 : reasoningBench) : null);
      const agenticBench = pickNumber(scoresObj, ['tau2', 'toolbench', 'terminalbench-4-1']);
      const agenticScore =
        pickNumber(modelObj, ['agenticIndex', 'agentic_index', 'toolUseIndex']) ??
        pickNumber(r, ['agentic_index', 'agenticIndex', 'tool_use_index']) ??
        (agenticBench !== null ? (agenticBench <= 1 ? agenticBench * 100 : agenticBench) : null);
      const generalQuality =
        pickNumber(modelObj, ['intelligenceIndex', 'intelligence_index', 'qualityIndex']) ??
        pickNumber(r, ['intelligence_index', 'quality_index', 'score', 'benchmark_score']) ??
        codingScore ??
        reasoningScore;
      const tps =
        pickNumber(perfObj, ['outputSpeed', 'tokens_per_second', 'median_output_tokens_per_second']) ??
        pickNumber(r, ['tokens_per_second', 'median_output_tokens_per_second', 'throughput', 'speed']);
      const ttft =
        pickNumber(perfObj, ['timeToFirstToken', 'ttft', 'time_to_first_token']) ??
        pickNumber(r, ['ttft', 'ttft_seconds', 'time_to_first_token', 'median_time_to_first_token_seconds', 'latency']);
      const elo = arenaMap.get(normKey(model)) ?? arenaMap.get(normKey(releaseSlug)) ?? null;
      const eloScaled = elo !== null ? Math.max(0, Math.min(100, (elo - 900) / 5)) : null;
      const baseQuality = generalQuality ?? eloScaled ?? agenticScore;
      if (baseQuality === null) continue;
      let weightedQuality: number;
      if (input.workload === 'coding') {
        const primaryCoding = codingScore ?? baseQuality;
        weightedQuality = eloScaled !== null ? primaryCoding * 0.65 + eloScaled * 0.35 : primaryCoding;
      } else if (input.workload === 'reasoning') {
        const primaryReasoning = reasoningScore ?? baseQuality;
        weightedQuality = primaryReasoning * 0.8 + baseQuality * 0.2;
      } else if (input.workload === 'agentic_tool_use') {
        const primaryAgentic = agenticScore ?? codingScore ?? baseQuality;
        const speedBonus = tps !== null ? Math.min(10, tps / 25) : 0;
        weightedQuality = Math.min(100, primaryAgentic * 0.9 + speedBonus);
      } else if (input.workload === 'high_throughput_extraction') {
        const speedScore = tps !== null ? Math.min(100, tps / 2.2) : baseQuality;
        weightedQuality = baseQuality * 0.55 + speedScore * 0.45;
      } else {
        weightedQuality = eloScaled !== null ? baseQuality * 0.7 + eloScaled * 0.3 : baseQuality;
      }

      if (orBlended !== null) matchedOpenRouter++;
      const taskCost = taskCosts.get(normKey(model)) ?? taskCosts.get(normKey(releaseSlug)) ??
        pickNumber(pricingObj, ['costPerTask', 'cost_per_task_usd']);
      candidates.push({ model, provider, quality: weightedQuality, price: blended, tps, ttft, elo,
        taskCost: input.include_cost_per_task && taskCost !== null && taskCost >= 0 ? taskCost : null });
    }

    if (matchedOpenRouter) {
      scope.recordSource({ source: 'openrouter:models_catalog', kind: 'official_live', status: 'OK',
        cost_usd: 0, note: `${matchedOpenRouter} matching model prices` });
    }
    if (!matchedOpenRouter && !candidates.some(c => c.elo !== null)) {
      throw new RecipeUpstreamError('No model has a matching independent price or quality observation ($0.00 charged).');
    }
    const eligible = candidates.filter((c) => {
      if (input.max_blended_usd_per_1m !== undefined && c.price > input.max_blended_usd_per_1m) return false;
      if (input.min_tokens_per_sec !== undefined && (c.tps === null || c.tps < input.min_tokens_per_sec)) return false;
      if (input.max_ttft_sec !== undefined && (c.ttft === null || c.ttft > input.max_ttft_sec)) return false;
      if (input.min_quality_score !== undefined && c.quality < input.min_quality_score) return false;
      return true;
    });

    // Never fall back to SLA-violating candidates when zero models satisfy hard constraints.
    const frontier = eligible.length > 0 ? computePareto(eligible).slice(0, 6) : [];
    const toView = (c: Candidate) => ({
      model: c.model,
      provider: c.provider,
      quality_score: round2(c.quality),
      ...(input.include_cost_per_task ? { cost_per_task_usd: c.taskCost } : {}),
      blended_usd_per_1m: c.price,
      tokens_per_sec: c.tps,
      ttft_sec: c.ttft,
      lmarena_elo: c.elo,
      est_monthly_spend_usd: round2(c.price * input.monthly_tokens_millions),
    });

    const views = frontier.map(toView);
    const primary = views[0] ?? null;
    const fallback = views[1] ?? null;
    const priciest = candidates.length ? Math.max(...candidates.map((c) => c.price)) : null;
    const monthlySavings = primary && priciest ? round2((priciest - primary.blended_usd_per_1m) * input.monthly_tokens_millions) : null;

    let verdict: z.infer<typeof outputSchema>['verdict'] = 'PARETO_OPTIMAL_FOUND';
    if (!candidates.length) {
      verdict = 'LIMITED_EVIDENCE';
    } else if (!eligible.length) {
      verdict = 'NO_MODEL_MEETS_SLA';
    } else if (input.max_blended_usd_per_1m !== undefined && eligible.length < candidates.length * 0.4) {
      verdict = 'BUDGET_CONSTRAINED_TRADEOFF';
    } else if ((input.min_tokens_per_sec !== undefined || input.max_ttft_sec !== undefined) && eligible.length < candidates.length * 0.4) {
      verdict = 'LATENCY_CONSTRAINED_TRADEOFF';
    }

    const limitations: string[] = [];
    if (candidates.length > 0 && !eligible.length) {
      limitations.push(
        `All ${candidates.length} scanned live models violated hard SLA limits (budget/latency/quality); recommended_primary left null instead of returning a non-compliant model.`,
      );
    }
    if (!arenaRes) {
      limitations.push(
        matchedOpenRouter > 0
          ? 'LMArena leaderboard degraded/unavailable; cross-checked Artificial Analysis performance against live OpenRouter pricing.'
          : 'LMArena leaderboard timed out; Pareto ranking relied on Artificial Analysis intelligence scores.',
      );
    }
    if (input.include_cost_per_task && frontier.some(c => c.taskCost === null)) {
      limitations.push('Per-task cost was unavailable for some recommended models; missing values are excluded from tie-breaking.');
    }

    const summary = truncateStr(
      `${input.workload} LLM router: ${verdict}. Scanned ${candidates.length} live endpoints (${eligible.length} meet SLA). Primary: ${primary ? `${primary.model} ($${primary.blended_usd_per_1m}/1M, Q=${primary.quality_score}, ~$${primary.est_monthly_spend_usd}/mo)` : 'none'}.`,
      360,
    );

    const output = outputSchema.parse({
      verdict,
      workload: input.workload,
      summary,
      recommended_primary: primary,
      recommended_fallback: fallback,
      pareto_frontier: views,
      benchmarks_scanned: {
        aa_models_parsed: candidates.length,
        lmarena_models_parsed: arenaMap.size,
        sla_eligible_count: eligible.length,
        estimated_monthly_savings_vs_priciest_usd: monthlySavings,
      },
      limitations: limitations.slice(0, 6),
      sources: scope.receipts.slice(0, 6),
      meta: {
        recipe_id: 'R23',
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
