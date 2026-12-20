import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

export interface EvalCase {
  id: string;
  tool_slug: string;
  expected_mcp: string | null;
  category: 'direct' | 'colloquial' | 'confusable' | 'negative';
  confusable_with?: string[];
  prompt: string;
  should_call: boolean;
}

export interface Target {
  slug: string;
  mcpName: string;
  routePath: string;
}

export const suiteFiles = {
  '/mcp': 'tool-selection-eval.json',
  '/mcp/recipes': 'recipes-selection-eval.json',
  '/mcp/pack/data': 'data-lookups.json',
} as const;

export function isRecipe(tool: Target) {
  return tool.routePath.startsWith('/v1/recipes/');
}

export function singlePath(tool: Target) {
  return (isRecipe(tool) ? '/mcp/recipes/' : '/mcp/') + tool.slug;
}

// Independently pin the two launch cohorts. A missing tool must not shrink the benchmark.
export function checkCatalog<R extends Target, D extends Target>(recipes: readonly R[], data: readonly D[]) {
  assert.ok(recipes.length >= 12, 'Expected at least 12 recipes');
  assert.equal(data.length, 16, 'Expected 16 official data tools');
  assert.ok(recipes.every(isRecipe) && !data.some(isRecipe), 'Recipe/data route mismatch');
  const all = [...recipes, ...data];
  for (const key of ['slug', 'mcpName', 'routePath'] as const) {
    assert.equal(new Set(all.map(t => t[key])).size, all.length, 'Duplicate ' + key);
  }
  return all;
}

export function checkMount(actual: readonly string[], targets: readonly Target[], path: string) {
  assert.deepEqual([...actual].sort(), targets.map(t => t.mcpName).sort(), path + ' tool membership drift');
}

// Labels are used only for validation and scoring. The ranker receives prompt text alone.
export function checkCases(cases: EvalCase[], targets: readonly Target[], all: readonly Target[]) {
  const names = new Set(all.map(t => t.mcpName));
  const mounted = new Set(targets.map(t => t.mcpName));
  const expected = new Map(targets.map(t => [t.slug, t.mcpName]));
  const words = (text: string) => text.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  const forbidden = all.flatMap(t => [t.slug, t.mcpName]).map(words);
  const ids = new Set<string>();
  const prompts = new Set<string>();
  const categories = new Map<string, string[]>();
  assert.ok(Array.isArray(cases) && cases.length > 0, 'Empty evaluation suite');
  for (const c of cases) {
    assert.ok(typeof c.id === 'string' && c.id.trim() && !ids.has(c.id), 'Missing or duplicate id ' + c.id);
    ids.add(c.id);
    assert.ok(expected.has(c.tool_slug), c.id + ' unknown or unmounted target ' + c.tool_slug);
    assert.ok(typeof c.prompt === 'string' && c.prompt.trim(), c.id + ' missing intent');
    const text = c.prompt.toLowerCase().trim().replace(/\s+/g, ' ');
    assert.ok(!prompts.has(text), c.id + ' duplicate intent');
    prompts.add(text);
    const normalized = words(text);
    assert.ok(!forbidden.some(token => normalized.includes(token)) && !/\/(?:mcp|v1)\/|\bR\d{2}\b/i.test(text),
      c.id + ' leaked a tool identifier or route');
    assert.ok(['direct', 'colloquial', 'confusable', 'negative'].includes(c.category), c.id + ' invalid category');
    assert.equal(c.should_call, c.category !== 'negative', c.id + ' invalid call decision');
    assert.equal(c.expected_mcp, c.should_call ? expected.get(c.tool_slug) : null, c.id + ' invalid MCP label');
    const rivals = c.confusable_with ?? [];
    assert.ok(Array.isArray(rivals) && new Set(rivals).size === rivals.length, c.id + ' duplicate or invalid rivals');
    assert.ok(rivals.every(name => names.has(name) && name !== c.expected_mcp), c.id + ' stale or self rival');
    if (c.category === 'confusable') {
      assert.ok(rivals.some(name => mounted.has(name)), c.id + ' missing mounted rival');
    } else {
      assert.equal(rivals.length, 0, c.id + ' unexpected rivals');
    }
    const group = categories.get(c.tool_slug) ?? [];
    group.push(c.category);
    categories.set(c.tool_slug, group);
  }
  for (const tool of targets) {
    const group = categories.get(tool.slug) ?? [];
    for (const category of ['direct', 'colloquial', 'confusable', 'negative']) {
      assert.ok(group.includes(category), tool.slug + ' missing ' + category);
    }
    if (isRecipe(tool)) {
      assert.ok(group.filter(cat => cat !== 'negative').length >= 4, tool.slug + ' needs four positive intents');
    }
  }
}

export function readCases(file: string, all: readonly Target[], expected?: keyof typeof suiteFiles) {
  const suite = JSON.parse(readFileSync(file, 'utf8'));
  assert.equal(suite.schema_version, '2.0', file + ' schema version');
  const endpoint = suite.endpoint;
  assert.ok(Object.hasOwn(suiteFiles, endpoint), file + ' invalid endpoint');
  if (expected) assert.equal(endpoint, expected, file + ' endpoint');
  const targets = endpoint === '/mcp' ? all : all.filter(t => isRecipe(t) === (endpoint === '/mcp/recipes'));
  checkCases(suite.cases, targets, all);
  return suite.cases as EvalCase[];
}
