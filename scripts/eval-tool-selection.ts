#!/usr/bin/env tsx
/**
 * Offline evaluation uses local initialize/tools/list only. Default: all three v2 collections.
 * --endpoint /mcp/pack/data  evaluates one collection
 * --out <file> --compare <prior-report>  compares the same endpoint and question set
 * --mode llm --provider openai|openrouter --model <id>  optional paid, one endpoint only
 */
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { AjvJsonSchemaValidator } from '@modelcontextprotocol/sdk/validation/ajv';
import {
  checkCatalog, checkMount, readCases, singlePath, suiteFiles, type EvalCase,
} from '../evals/selection.js';
import { getStudioToolCatalog } from '../src/core/catalog.js';
import { getDiscoverabilitySpecBySlug } from '../src/core/discoverability.js';
import { buildMcpCollections } from '../src/core/matrix.js';
import { RECIPES } from '../src/recipes/index.js';
import { createAppRuntime } from '../src/core/runtime.js';
import { createHttpApp } from '../src/shells/http-server.js';

interface WireTool {
  name: string;
  title?: string;
  description: string;
  inputSchema: {
    type?: string;
    required?: string[];
    properties?: Record<string, { type?: string; description?: string; enum?: unknown[] }>;
  };
  outputSchema?: Record<string, unknown>;
}

interface ContractMetrics {
  tool_count: number;
  studio_tools_list_kib: number;
  avg_single_tool_kib: number;
  studio_has_instructions: boolean;
  studio_instructions_chars: number;
  single_tools_with_instructions: number;
  tools_with_use_when: number;
  tools_with_explicit_price: number;
  tools_with_scope_boundary: number;
  studio_tools_in_target_length_200_560: number;
  single_tools_in_target_length_180_480: number;
  single_tool_dangling_sibling_refs: number;
  required_params_described: number;
  required_params_total: number;
  top_level_params_described: number;
  top_level_params_total: number;
}

interface RetrievalMetrics {
  mode: 'offline_bm25';
  total_cases: number;
  positive_cases: number;
  negative_cases: number;
  recall_at_1: number;
  recall_at_3: number;
  by_category_recall_at_1: Record<'direct' | 'colloquial' | 'confusable', number>;
  confusable_pair_win_rate: number;
  negative_rejection_rate: number;
  negative_threshold: number;
  negative_not_rejected: string[];
  confusable_pairs: number;
  missed_top1_examples: Array<{ id: string; expected: string; top1: string | null; category: string }>;
}

interface LlmMetrics {
  mode: 'live_llm';
  provider: string;
  model: string;
  evaluated_cases: number;
  recall: number;
  selection_accuracy: number;
  first_call_schema_pass_rate: number;
  false_positive_overcall_rate: number;
  estimated_valid_paid_calls_per_1000_relevant: number;
}

interface EvalReport {
  endpoint: string;
  suite_sha256: string;
  timestamp: string;
  contract: ContractMetrics;
  retrieval: RetrievalMetrics;
  llm?: LlmMetrics;
}

const STOPWORDS = new Set([
  'a', 'an', 'the', 'and', 'or', 'for', 'to', 'of', 'in', 'on', 'at', 'by', 'with', 'from',
  'is', 'are', 'be', 'my', 'our', 'we', 'i', 'you', 'it', 'this', 'that', 'these', 'those',
  'can', 'do', 'does', 'should', 'would', 'could', 'before', 'after', 'into', 'about', 'if',
  'as', 'per', 'vs', 'via', 'not', 'no', 'only', 'when', 'use', 'check', 'how', 'what', 'which',
]);

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9$]+/g, ' ')
    .split(/\s+/)
    .filter((tok) => tok.length >= 2 && !STOPWORDS.has(tok));
}

function buildToolDocument(tool: WireTool): string[] {
  const propNames = Object.keys(tool.inputSchema?.properties ?? {});
  const propDescs = Object.values(tool.inputSchema?.properties ?? {})
    .map((p) => (typeof p?.description === 'string' ? p.description : ''))
    .join(' ');
  const combined = [
    tool.name.replace(/_/g, ' '),
    tool.name.replace(/_/g, ' '),
    tool.title ?? '',
    tool.title ?? '',
    tool.description,
    tool.description,
    propNames.join(' ').replace(/_/g, ' '),
    propDescs,
  ].join(' ');
  return tokenize(combined);
}

function scoreBm25(queryTokens: string[], docs: string[][], df: Map<string, number>, avgdl: number): number[] {
  const N = docs.length;
  const k1 = 1.5;
  const b = 0.75;
  return docs.map((doc) => {
    const tf = new Map<string, number>();
    for (const tok of doc) tf.set(tok, (tf.get(tok) ?? 0) + 1);
    let score = 0;
    const dl = doc.length || 1;
    for (const q of new Set(queryTokens)) {
      const f = tf.get(q) ?? 0;
      if (f === 0) continue;
      const nq = df.get(q) ?? 0;
      const idf = Math.log(1 + (N - nq + 0.5) / (nq + 0.5));
      score += idf * ((f * (k1 + 1)) / (f + k1 * (1 - b + b * (dl / avgdl))));
    }
    return score;
  });
}

function parseArgs(argv: string[]) {
  const args = argv.slice(2);
  let mode: 'offline' | 'llm' = 'offline';
  let provider = 'openai';
  let model = 'gpt-4.1-mini';
  let suitePath: string | null = null;
  let outPath: string | null = null;
  let comparePath: string | null = null;
  let limit = 0;
  let endpoint: string | null = null;

  for (let i = 0; i < args.length; i += 1) {
    const a = args[i];
    const next = args[i + 1];
    if (a === '--mode' && (next === 'offline' || next === 'llm')) {
      mode = next;
      i += 1;
    } else if (a === '--provider' && next) {
      provider = next;
      i += 1;
    } else if (a === '--model' && next) {
      model = next;
      i += 1;
    } else if (a === '--endpoint' && next) {
      if (!/^\/mcp(?:\/featured|\/recipes|\/pack\/[a-z]+)?$/.test(next)) throw new Error('Expected an MCP collection path');
      endpoint = next;
      i += 1;
    } else if (a === '--suite' && next) {
      suitePath = path.resolve(process.cwd(), next);
      i += 1;
    } else if (a === '--out' && next) {
      outPath = path.resolve(process.cwd(), next);
      i += 1;
    } else if (a === '--compare' && next) {
      comparePath = path.resolve(process.cwd(), next);
      i += 1;
    } else if (a === '--limit' && next) {
      limit = Number(next);
      assert.ok(Number.isSafeInteger(limit) && limit > 0, '--limit must be a positive integer');
      i += 1;
    } else {
      throw new Error('Invalid or incomplete argument: ' + a);
    }
  }
  assert.ok(provider === 'openrouter' || provider === 'openai', 'Unknown LLM provider');
  return { mode, provider, model, suitePath, outPath, comparePath, limit, endpoint };
}

async function runLiveLlmEval(
  cases: EvalCase[],
  tools: WireTool[],
  instructions: string,
  provider: string,
  model: string,
): Promise<LlmMetrics> {
  const apiKey =
    provider === 'openrouter'
      ? process.env.OPENROUTER_API_KEY
      : process.env.OPENAI_API_KEY;
  if (!apiKey) {
    throw new Error(`Missing API key env var for provider "${provider}" (set OPENAI_API_KEY or OPENROUTER_API_KEY).`);
  }
  const baseUrl =
    provider === 'openrouter'
      ? 'https://openrouter.ai/api/v1/chat/completions'
      : 'https://api.openai.com/v1/chat/completions';

  const validator = new AjvJsonSchemaValidator();
  const validators = new Map(tools.map((t) => [t.name, validator.getValidator(t.inputSchema as never)]));
  const openAiTools = tools.map((t) => ({
    type: 'function',
    function: {
      name: t.name,
      description: t.description,
      parameters: t.inputSchema,
    },
  }));

  let posTotal = 0;
  let posRecalled = 0;
  let posCorrect = 0;
  let schemaValid = 0;
  let negTotal = 0;
  let negOvercalled = 0;

  for (const c of cases) {
    const res = await fetch(baseUrl, {
      signal: AbortSignal.timeout(60_000),
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        temperature: 0,
        messages: [
          {
            role: 'system',
            content:
              instructions ||
              'You are an assistant with access to paid tools. Only call a tool when it directly solves the request with supplied inputs; otherwise reply directly without calling a tool.',
          },
          { role: 'user', content: c.prompt },
        ],
        tools: openAiTools,
        tool_choice: 'auto',
      }),
    });
    if (!res.ok) {
      throw new Error(`LLM API returned HTTP ${res.status}: ${await res.text()}`);
    }
    const body = (await res.json()) as {
      choices?: Array<{
        message?: {
          tool_calls?: Array<{ function?: { name?: string; arguments?: string } }>;
        };
      }>;
    };
    const firstCall = body.choices?.[0]?.message?.tool_calls?.[0]?.function;
    if (c.should_call) {
      posTotal += 1;
      if (firstCall?.name) {
        posRecalled += 1;
        if (firstCall.name === c.expected_mcp) {
          posCorrect += 1;
          try {
            const parsedArgs = JSON.parse(firstCall.arguments || '{}');
            const v = validators.get(firstCall.name);
            if (v && v(parsedArgs).valid) {
              schemaValid += 1;
            }
          } catch {
            // invalid JSON counts as schema failure
          }
        }
      }
    } else {
      negTotal += 1;
      if (firstCall?.name) {
        negOvercalled += 1;
      }
    }
  }

  const recall = posTotal ? posRecalled / posTotal : 0;
  const selectionAccuracy = posTotal ? posCorrect / posTotal : 0;
  const firstCallPass = posCorrect ? schemaValid / posCorrect : 0;
  const overcallRate = negTotal ? negOvercalled / negTotal : 0;
  return {
    mode: 'live_llm',
    provider,
    model,
    evaluated_cases: cases.length,
    recall: Number(recall.toFixed(4)),
    selection_accuracy: Number(selectionAccuracy.toFixed(4)),
    first_call_schema_pass_rate: Number(firstCallPass.toFixed(4)),
    false_positive_overcall_rate: Number(overcallRate.toFixed(4)),
    estimated_valid_paid_calls_per_1000_relevant: Math.round(
      selectionAccuracy * firstCallPass * 1000,
    ),
  };
}

type Options = ReturnType<typeof parseArgs>;

async function evaluate(runtime: ReturnType<typeof createAppRuntime>, app: ReturnType<typeof createHttpApp>,
                        opts: Options, endpoint: string): Promise<EvalReport> {
  const data = getStudioToolCatalog(runtime.config);
  const allTools = checkCatalog(RECIPES, data);
  const allMcpNames = new Set(allTools.map(t => t.mcpName));
  const byName = new Map(allTools.map(t => [t.mcpName, t]));
  const members = buildMcpCollections(data).get(endpoint)?.names;
  const catalog = endpoint === '/mcp' ? allTools : endpoint === '/mcp/recipes' ? RECIPES
    : endpoint === '/mcp/pack/data' ? data : data.filter(t => members?.has(t.mcpName));
  assert.ok(catalog.length, 'Unknown or empty collection ' + endpoint);
  const suiteKey = Object.hasOwn(suiteFiles, endpoint) ? endpoint as keyof typeof suiteFiles : '/mcp/pack/data';
  const file = opts.suitePath ?? path.resolve(process.env.UNITCOSTLAB_RELEASE_DIR ?? '.', 'evals', suiteFiles[suiteKey]);
  const pool = readCases(file, allTools, opts.suitePath ? undefined : suiteKey);
  // Filter by intended membership only, never by tools/list. Every intended tool needs cases.
  const slugs = new Set(catalog.map(t => t.slug));
  const selected = pool.filter(c => slugs.has(c.tool_slug));
  assert.deepEqual(new Set(selected.map(c => c.tool_slug)), slugs, 'Incomplete suite for ' + endpoint);
  const cases = opts.limit ? selected.slice(0, opts.limit) : selected;
  const suiteDigest = createHash('sha256').update(JSON.stringify(cases)).digest('hex');

  const postMcp = async (route: string, method: string, params: Record<string, unknown> = {}) => {
    const res = await app.request(route, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json, text/event-stream',
      },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
    });
    const text = await res.text();
    assert.equal(res.status, 200, route + ' ' + method + ' returned ' + res.status);
    const json = JSON.parse(text);
    assert.ok(json.result && !json.error, route + ' ' + method + ' failed: ' + JSON.stringify(json.error));
    return { bytes: Buffer.byteLength(text, 'utf8'), json };
  };

  const initStudio = await postMcp(endpoint, 'initialize', {
    protocolVersion: '2025-03-26',
    capabilities: {},
    clientInfo: { name: 'unitcostlab-eval', version: '1.0' },
  });
  const studioInstructions: string = initStudio.json?.result?.instructions ?? '';

  const listStudio = await postMcp(endpoint, 'tools/list');
  const studioTools: WireTool[] = listStudio.json?.result?.tools ?? [];

  checkMount(studioTools.map(t => t.name), catalog, endpoint);
  let singleInstructionsCount = 0;
  let singleBytesSum = 0;
  let danglingSiblingRefs = 0;
  let singleInLengthRange = 0;

  for (const entry of catalog) {
    const route = singlePath(entry);
    const [initOne, listOne] = await Promise.all([
      postMcp(route, 'initialize', {
        protocolVersion: '2025-03-26',
        capabilities: {},
        clientInfo: { name: 'unitcostlab-eval', version: '2.0' },
      }),
      postMcp(route, 'tools/list'),
    ]);
    const instructions: string = initOne.json.result.instructions ?? '';
    if (instructions.trim()) singleInstructionsCount += 1;
    singleBytesSum += listOne.bytes;
    const singles: WireTool[] = listOne.json.result.tools;
    checkMount(singles.map(t => t.name), [entry], route);
    const single = singles[0]!;
    if (single.description.length >= 180 && single.description.length <= 480) singleInLengthRange += 1;
    for (const other of allMcpNames) {
      if (other !== entry.mcpName && (single.description.includes(other) || instructions.includes(other))) {
        danglingSiblingRefs += 1;
        break;
      }
    }
  }

  let withUseWhen = 0;
  let withPrice = 0;
  let withBoundary = 0;
  let studioInLengthRange = 0;
  let reqDescribed = 0;
  let reqTotal = 0;
  let topDescribed = 0;
  let topTotal = 0;

  for (const t of studioTools) {
    const entry = byName.get(t.name)!;
    const spec = 'discoverability' in entry ? entry.discoverability : getDiscoverabilitySpecBySlug(entry.slug);
    assert.ok(spec && spec.scopeBoundary.trim(), 'Missing scope boundary for ' + t.name);
    if (/^Use (when|before)\b/.test(t.description)) withUseWhen += 1;
    if (t.description.includes('$' + entry.priceUsd.toFixed(2) + '/call ($0 on errors).')) withPrice += 1;
    if (t.description.includes(spec.scopeBoundary)) withBoundary += 1;
    if (t.description.length >= 200 && t.description.length <= 560) studioInLengthRange += 1;

    const props = t.inputSchema.properties;
    assert.ok(props && Object.keys(props).length > 0, 'No input properties for ' + t.name);
    const reqSet = new Set(t.inputSchema?.required ?? []);
    for (const k of reqSet) assert.ok(Object.hasOwn(props, k), t.name + ' missing required property ' + k);
    for (const [k, v] of Object.entries(props)) {
      const hasDesc = Boolean(v && typeof v.description === 'string' && v.description.trim().length > 0);
      topTotal += 1;
      if (hasDesc) topDescribed += 1;
      if (reqSet.has(k)) {
        reqTotal += 1;
        if (hasDesc) reqDescribed += 1;
      }
    }
  }

  const contract: ContractMetrics = {
    tool_count: studioTools.length,
    studio_tools_list_kib: Number((listStudio.bytes / 1024).toFixed(1)),
    avg_single_tool_kib: Number((singleBytesSum / Math.max(1, catalog.length) / 1024).toFixed(1)),
    studio_has_instructions: studioInstructions.trim().length > 0,
    studio_instructions_chars: studioInstructions.length,
    single_tools_with_instructions: singleInstructionsCount,
    tools_with_use_when: withUseWhen,
    tools_with_explicit_price: withPrice,
    tools_with_scope_boundary: withBoundary,
    studio_tools_in_target_length_200_560: studioInLengthRange,
    single_tools_in_target_length_180_480: singleInLengthRange,
    single_tool_dangling_sibling_refs: danglingSiblingRefs,
    required_params_described: reqDescribed,
    required_params_total: reqTotal,
    top_level_params_described: topDescribed,
    top_level_params_total: topTotal,
  };

  // Offline BM25 retrieval benchmark across all cases
  const docs = studioTools.map(buildToolDocument);
  const df = new Map<string, number>();
  for (const d of docs) {
    for (const tok of new Set(d)) {
      df.set(tok, (df.get(tok) ?? 0) + 1);
    }
  }
  const avgdl = docs.reduce((s, d) => s + d.length, 0) / Math.max(1, docs.length);
  const toolIndexByName = new Map(studioTools.map((t, idx) => [t.name, idx]));

  const positives = cases.filter((c) => c.should_call);
  const negatives = cases.filter((c) => !c.should_call);

  let hit1 = 0;
  let hit3 = 0;
  const catTotals: Record<'direct' | 'colloquial' | 'confusable', number> = {
    direct: 0,
    colloquial: 0,
    confusable: 0,
  };
  const catHits: Record<'direct' | 'colloquial' | 'confusable', number> = {
    direct: 0,
    colloquial: 0,
    confusable: 0,
  };
  let confusablePairsTotal = 0;
  let confusablePairsWon = 0;
  const missed: RetrievalMetrics['missed_top1_examples'] = [];
  const posTopScores: number[] = [];

  for (const c of positives) {
    const qTokens = tokenize(c.prompt);
    const scores = scoreBm25(qTokens, docs, df, avgdl);
    const ranked = scores
      .map((score, idx) => ({ name: studioTools[idx]!.name, score }))
      .sort((a, b) => b.score - a.score);
    posTopScores.push(ranked[0]?.score ?? 0);

    // Equal scores are ambiguous. Catalog order must not decide a correct answer.
    const top1 = ranked[0] && ranked[0].score > (ranked[1]?.score ?? 0) ? ranked[0].name : null;
    const top3 = ranked.slice(0, 3).filter((r) => r.score > 0).map((r) => r.name);
    const catKey = c.category as 'direct' | 'colloquial' | 'confusable';
    catTotals[catKey] += 1;

    if (top1 === c.expected_mcp) {
      hit1 += 1;
      catHits[catKey] += 1;
    } else {
      missed.push({ id: c.id, expected: c.expected_mcp ?? '', top1, category: c.category });
    }
    if (c.expected_mcp && top3.includes(c.expected_mcp)) {
      hit3 += 1;
    }
    if (c.category === 'confusable' && c.expected_mcp && c.confusable_with?.length) {
      const expIdx = toolIndexByName.get(c.expected_mcp);
      if (expIdx !== undefined) {
        const expScore = scores[expIdx] ?? 0;
        for (const rival of c.confusable_with) {
          const rivalIdx = toolIndexByName.get(rival);
          if (rivalIdx !== undefined) {
            confusablePairsTotal += 1;
            if (expScore > (scores[rivalIdx] ?? 0)) {
              confusablePairsWon += 1;
            }
          }
        }
      }
    }
  }

  // Calibrated threshold = 25th percentile of positive top-1 BM25 scores (floor 6.0)
  const sortedPosScores = [...posTopScores].sort((a, b) => a - b);
  const p25 = sortedPosScores[Math.floor(sortedPosScores.length * 0.25)] ?? 6.0;
  const threshold = Math.max(6.0, p25);

  const notRejected: string[] = [];
  for (const c of negatives) {
    const scores = scoreBm25(tokenize(c.prompt), docs, df, avgdl);
    const maxScore = Math.max(0, ...scores);
    if (maxScore >= threshold) notRejected.push(c.id);
  }

  const retrieval: RetrievalMetrics = {
    mode: 'offline_bm25',
    total_cases: cases.length,
    positive_cases: positives.length,
    negative_cases: negatives.length,
    recall_at_1: Number((hit1 / Math.max(1, positives.length)).toFixed(4)),
    recall_at_3: Number((hit3 / Math.max(1, positives.length)).toFixed(4)),
    by_category_recall_at_1: {
      direct: Number((catHits.direct / Math.max(1, catTotals.direct)).toFixed(4)),
      colloquial: Number((catHits.colloquial / Math.max(1, catTotals.colloquial)).toFixed(4)),
      confusable: Number((catHits.confusable / Math.max(1, catTotals.confusable)).toFixed(4)),
    },
    confusable_pair_win_rate: Number((confusablePairsWon / Math.max(1, confusablePairsTotal)).toFixed(4)),
    confusable_pairs: confusablePairsTotal,
    negative_threshold: Number(threshold.toFixed(4)),
    negative_not_rejected: notRejected,
    negative_rejection_rate: Number(((negatives.length - notRejected.length) / Math.max(1, negatives.length)).toFixed(4)),
    missed_top1_examples: missed.slice(0, 15),
  };

  const report: EvalReport = {
    endpoint,
    suite_sha256: suiteDigest,
    timestamp: new Date().toISOString(),
    contract,
    retrieval,
  };

  if (opts.mode === 'llm') {
    report.llm = await runLiveLlmEval(cases, studioTools, studioInstructions, opts.provider, opts.model);
  }

  console.log('=== ' + endpoint + ' ===');
  console.log('=== CONTRACT READINESS ===');
  console.log(JSON.stringify(contract, null, 2));
  console.log(`=== OFFLINE RETRIEVAL (${cases.length}-CASE BENCHMARK) ===`);
  console.log(JSON.stringify(retrieval, null, 2));
  if (report.llm) {
    console.log('=== LIVE LLM EVALUATION ===');
    console.log(JSON.stringify(report.llm, null, 2));
  }

  return report;
}

function compare(before: EvalReport, report: EvalReport) {
  assert.equal(before.endpoint, report.endpoint, 'Cannot compare different endpoints');
  assert.equal(before.suite_sha256, report.suite_sha256, 'Cannot compare different evaluation cases');
  const { contract, retrieval } = report;
  const pct = (v: number) => `${(v * 100).toFixed(1)}%`;
  const deltaPct = (a: number, b: number) => {
    const d = (a - b) * 100;
    return `${d >= 0 ? '+' : ''}${d.toFixed(1)}pp`;
  };
  console.log('\n=== BEFORE vs AFTER COMPARISON ===');
  console.log(`Use-when trigger copy:     ${before.contract.tools_with_use_when}/${before.contract.tool_count} -> ${contract.tools_with_use_when}/${contract.tool_count}`);
  console.log(`Explicit price in desc:    ${before.contract.tools_with_explicit_price}/${before.contract.tool_count} -> ${contract.tools_with_explicit_price}/${contract.tool_count}`);
  console.log(`Explicit scope boundary:   ${before.contract.tools_with_scope_boundary}/${before.contract.tool_count} -> ${contract.tools_with_scope_boundary}/${contract.tool_count}`);
  console.log(`Studio MCP instructions:   ${before.contract.studio_has_instructions} -> ${contract.studio_has_instructions} (${contract.studio_instructions_chars} chars)`);
  console.log(`Single MCP instructions:   ${before.contract.single_tools_with_instructions}/${before.contract.tool_count} -> ${contract.single_tools_with_instructions}/${contract.tool_count}`);
  console.log(`Single dangling tool refs: ${before.contract.single_tool_dangling_sibling_refs} -> ${contract.single_tool_dangling_sibling_refs}`);
  console.log(`Required params described: ${before.contract.required_params_described}/${before.contract.required_params_total} -> ${contract.required_params_described}/${contract.required_params_total}`);
  console.log(`Top-level params desc:     ${before.contract.top_level_params_described}/${before.contract.top_level_params_total} -> ${contract.top_level_params_described}/${contract.top_level_params_total}`);
  console.log(`Offline Recall@1:          ${pct(before.retrieval.recall_at_1)} -> ${pct(retrieval.recall_at_1)} (${deltaPct(retrieval.recall_at_1, before.retrieval.recall_at_1)})`);
  console.log(`Offline Recall@3:          ${pct(before.retrieval.recall_at_3)} -> ${pct(retrieval.recall_at_3)} (${deltaPct(retrieval.recall_at_3, before.retrieval.recall_at_3)})`);
  console.log(`  - direct R@1:            ${pct(before.retrieval.by_category_recall_at_1.direct)} -> ${pct(retrieval.by_category_recall_at_1.direct)} (${deltaPct(retrieval.by_category_recall_at_1.direct, before.retrieval.by_category_recall_at_1.direct)})`);
  console.log(`  - colloquial R@1:        ${pct(before.retrieval.by_category_recall_at_1.colloquial)} -> ${pct(retrieval.by_category_recall_at_1.colloquial)} (${deltaPct(retrieval.by_category_recall_at_1.colloquial, before.retrieval.by_category_recall_at_1.colloquial)})`);
  console.log(`  - confusable R@1:        ${pct(before.retrieval.by_category_recall_at_1.confusable)} -> ${pct(retrieval.by_category_recall_at_1.confusable)} (${deltaPct(retrieval.by_category_recall_at_1.confusable, before.retrieval.by_category_recall_at_1.confusable)})`);
  console.log(`Confusable pair win rate:  ${pct(before.retrieval.confusable_pair_win_rate)} -> ${pct(retrieval.confusable_pair_win_rate)} (${deltaPct(retrieval.confusable_pair_win_rate, before.retrieval.confusable_pair_win_rate)})`);
  console.log(`Negative rejection rate:   ${pct(before.retrieval.negative_rejection_rate)} -> ${pct(retrieval.negative_rejection_rate)} (${deltaPct(retrieval.negative_rejection_rate, before.retrieval.negative_rejection_rate)})`);
}

function checkReport({ contract: c, retrieval: r, endpoint }: EvalReport) {
  const total = c.tool_count;
  assert.ok(c.studio_has_instructions, endpoint + ' missing instructions');
  for (const key of ['single_tools_with_instructions', 'tools_with_use_when', 'tools_with_explicit_price',
    'tools_with_scope_boundary', 'studio_tools_in_target_length_200_560', 'single_tools_in_target_length_180_480'] as const) {
    assert.equal(c[key], total, endpoint + ' ' + key);
  }
  assert.equal(c.single_tool_dangling_sibling_refs, 0, endpoint + ' dangling sibling refs');
  assert.equal(c.required_params_described, c.required_params_total, endpoint + ' required param descriptions');
  assert.equal(c.top_level_params_described, c.top_level_params_total, endpoint + ' top-level param descriptions');
  assert.deepEqual(r.missed_top1_examples, [], endpoint + ' missed top-1 intents');
  assert.deepEqual(r.negative_not_rejected, [], endpoint + ' failed negative controls');
}

async function main() {
  process.env.LOG_SILENT = '1';
  const opts = parseArgs(process.argv);
  // Never fan out paid LLM calls or a custom benchmark to other collections.
  const endpoints = opts.endpoint || opts.suitePath || opts.mode === 'llm' || opts.limit
    ? [opts.endpoint ?? '/mcp'] : Object.keys(suiteFiles);
  const runtime = createAppRuntime({
    configOverrides: {
      publicBaseUrl: 'https://api.unitcostlab.com',
      htsDbPath: ':memory:',
      ledgerDbPath: ':memory:',
      rateLimit: { windowMs: 60_000, maxHits: 1000, maxBuckets: 100 },
    },
  });
  try {
    const app = createHttpApp(runtime);
    const reports: EvalReport[] = [];
    for (const endpoint of endpoints) reports.push(await evaluate(runtime, app, opts, endpoint));
    const [mainReport, ...collections] = reports;
    const output = { ...mainReport!, collections };
    if (opts.comparePath) {
      const before = JSON.parse(fs.readFileSync(opts.comparePath, 'utf8')) as EvalReport & { collections?: EvalReport[] };
      compare(before, mainReport!);
      for (const current of collections) {
        const prior = before.collections?.find(r => r.endpoint === current.endpoint);
        assert.ok(prior, 'Missing baseline for ' + current.endpoint);
        compare(prior, current);
      }
    }
    if (opts.outPath) {
      fs.mkdirSync(path.dirname(opts.outPath), { recursive: true });
      fs.writeFileSync(opts.outPath, JSON.stringify(output, null, 2) + '\n');
    }
    for (const report of reports) checkReport(report);
  } finally {
    runtime.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
