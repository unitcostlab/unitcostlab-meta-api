import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { after, describe, it } from 'node:test';
import { getStudioToolCatalog } from '../src/core/catalog.js';
import {
  compileRegistryListing,
  getDiscoverabilitySpecBySlug,
  TOOL_DISCOVERABILITY_SPECS,
} from '../src/core/discoverability.js';
import { createAppRuntime } from '../src/core/runtime.js';
import { createHttpApp } from '../src/shells/http-server.js';

process.env.LOG_SILENT = '1';

const ROOT = path.resolve(new URL('..', import.meta.url).pathname);
const MCP_HEADERS = {
  'Content-Type': 'application/json',
  Accept: 'application/json, text/event-stream',
};

const COERCIVE_PATTERN = /\b(must always call|always invoke|you must call|mandatory to call)\b/i;

interface WireTool {
  name: string;
  title?: string;
  description: string;
  inputSchema?: {
    required?: string[];
    properties?: Record<string, { description?: string }>;
  };
}

function extractSkillFrontmatterDescription(md: string): string {
  const match = md.match(/^---\n([\s\S]*?)\n---/);
  if (!match) return '';
  const descLine = match[1]!.split('\n').find((line) => line.startsWith('description:'));
  if (!descLine) return '';
  const raw = descLine.slice('description:'.length).trim();
  try {
    return JSON.parse(raw) as string;
  } catch {
    return raw;
  }
}

describe('UnitCostLab Discoverability & Zero-Drift CI Gate (docs/TOOL_DISCOVERABILITY_SPEC.md)', () => {
  const runtime = createAppRuntime({
    configOverrides: {
      ledgerDbPath: ':memory:',
      rateLimit: { windowMs: 60_000, maxHits: 1000, maxBuckets: 100 },
    },
  });
  const app = createHttpApp(runtime);
  const catalog = getStudioToolCatalog(runtime.config);
  const allMcpNames = catalog.map((t) => t.mcpName);

  after(() => runtime.close());

  async function postMcp(route: string, method: string, params: Record<string, unknown> = {}) {
    const res = await app.request(route, {
      method: 'POST',
      headers: MCP_HEADERS,
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
    });
    assert.equal(res.status, 200, `${route} ${method} must return 200`);
    return (await res.json()) as { result?: { instructions?: string; tools?: WireTool[] } };
  }

  it('covers every catalog tool in canonical discoverability data with <=100-char Official MCP Registry listings', () => {
    const specSlugs = new Set(TOOL_DISCOVERABILITY_SPECS.map((s) => s.slug));
    assert.equal(
      specSlugs.size,
      TOOL_DISCOVERABILITY_SPECS.length,
      'Duplicate slug found in TOOL_DISCOVERABILITY_SPECS',
    );

    for (const tool of catalog) {
      const spec = getDiscoverabilitySpecBySlug(tool.slug);
      assert.ok(spec, `Missing TOOL_DISCOVERABILITY_SPECS entry for ${tool.slug}`);
      assert.equal(spec.mcpName, tool.mcpName, `mcpName mismatch for ${tool.slug}`);
      assert.match(spec.useWhen, /^Use (when|before)\b/, `${tool.slug} useWhen must start with "Use when" or "Use before"`);
      assert.ok(spec.minimumInput.trim().length >= 15, `${tool.slug} minimumInput too short`);
      assert.ok(spec.valueAndOutput.trim().length >= 20, `${tool.slug} valueAndOutput too short`);
      assert.ok(spec.scopeBoundary.trim().length >= 10, `${tool.slug} scopeBoundary too short`);
      assert.ok(spec.llmsRoutingTask.trim().length >= 15, `${tool.slug} llmsRoutingTask too short`);

      const listing = compileRegistryListing(tool);
      assert.ok(
        listing.title.length > 0 && listing.title.length <= 100,
        `${tool.slug} registryTitle length ${listing.title.length} exceeds 100`,
      );
      assert.ok(
        listing.title.endsWith('| UnitCostLab'),
        `${tool.slug} registryTitle must place buyer keywords first and end with "| UnitCostLab"`,
      );
      assert.ok(
        listing.description.length > 0 && listing.description.length <= 100,
        `${tool.slug} registryDescription length ${listing.description.length} exceeds 100`,
      );
      assert.ok(
        listing.description.includes(`$${tool.priceUsd.toFixed(2)}`),
        `${tool.slug} registryDescription must state explicit price $${tool.priceUsd.toFixed(2)}`,
      );
    }
  });

  it('emits calibrated non-coercive MCP initialize.instructions on /mcp and all 38 /mcp/:slug endpoints', async () => {
    const initParams = {
      protocolVersion: '2025-03-26',
      capabilities: {},
      clientInfo: { name: 'discoverability-gate', version: '1.0' },
    };

    const studioInit = await postMcp('/mcp', 'initialize', initParams);
    const studioInstructions = studioInit.result?.instructions ?? '';
    assert.ok(studioInstructions.length >= 200, 'Studio /mcp initialize must return calibrated instructions');
    assert.ok(studioInstructions.includes('$0.00'), 'Studio instructions must state $0.00 error guarantee');
    assert.equal(COERCIVE_PATTERN.test(studioInstructions), false, 'Studio instructions must not be coercive');

    for (const tool of catalog) {
      const oneInit = await postMcp(`/mcp/${tool.slug}`, 'initialize', initParams);
      const instr = oneInit.result?.instructions ?? '';
      assert.ok(instr.length >= 120, `/mcp/${tool.slug} initialize must return calibrated instructions`);
      assert.ok(instr.includes(tool.mcpName), `/mcp/${tool.slug} instructions must name ${tool.mcpName}`);
      assert.ok(instr.includes(`$${tool.priceUsd.toFixed(2)}`), `/mcp/${tool.slug} instructions must state exact price`);
      assert.ok(instr.includes('$0.00'), `/mcp/${tool.slug} instructions must state $0.00 error guarantee`);
      assert.equal(COERCIVE_PATTERN.test(instr), false, `/mcp/${tool.slug} instructions must not be coercive`);
      for (const otherName of allMcpNames) {
        if (otherName !== tool.mcpName) {
          assert.equal(
            instr.includes(otherName),
            false,
            `/mcp/${tool.slug} instructions must not reference unmounted sibling ${otherName}`,
          );
        }
      }
    }
  });

  it('enforces studio/single-tool description budgets, explicit pricing, and zero dangling sibling refs', async () => {
    const studioList = await postMcp('/mcp', 'tools/list');
    const studioTools = studioList.result?.tools ?? [];
    assert.equal(studioTools.length, catalog.length);

    for (const tool of catalog) {
      const studioItem = studioTools.find((t) => t.name === tool.mcpName);
      assert.ok(studioItem, `Missing ${tool.mcpName} in /mcp tools/list`);
      assert.match(studioItem.description, /^Use (when|before)\b/, `${tool.slug} studio desc must start with Use when/before`);
      assert.ok(
        studioItem.description.includes(`$${tool.priceUsd.toFixed(2)}/call ($0 on errors).`),
        `${tool.slug} studio desc missing explicit price/zero-error tag`,
      );
      assert.ok(
        studioItem.description.length >= 200 && studioItem.description.length <= 560,
        `${tool.slug} studio desc length ${studioItem.description.length} outside [200, 560]`,
      );

      const singleList = await postMcp(`/mcp/${tool.slug}`, 'tools/list');
      const singleTools = singleList.result?.tools ?? [];
      assert.equal(singleTools.length, 1, `/mcp/${tool.slug} must expose exactly 1 tool`);
      const singleDesc = singleTools[0]!.description;
      assert.match(singleDesc, /^Use (when|before)\b/, `${tool.slug} single desc must start with Use when/before`);
      assert.ok(
        singleDesc.includes(`$${tool.priceUsd.toFixed(2)}/call ($0 on errors).`),
        `${tool.slug} single desc missing explicit price/zero-error tag`,
      );
      assert.ok(
        singleDesc.length >= 180 && singleDesc.length <= 480,
        `${tool.slug} single desc length ${singleDesc.length} outside [180, 480]`,
      );

      for (const otherName of allMcpNames) {
        if (otherName !== tool.mcpName) {
          assert.equal(
            singleDesc.includes(otherName),
            false,
            `/mcp/${tool.slug} single description has dangling sibling tool ref: ${otherName}`,
          );
        }
      }

      const singleOaRes = await app.request(`/openapi/${tool.slug}.json`);
      assert.equal(singleOaRes.status, 200);
      const singleOa = (await singleOaRes.json()) as {
        info?: { description?: string };
        paths?: Record<string, { post?: { description?: string } }>;
      };
      const oaInfoDesc = singleOa.info?.description ?? '';
      const oaOpDesc = singleOa.paths?.[tool.routePath]?.post?.description ?? '';
      for (const otherName of allMcpNames) {
        if (otherName !== tool.mcpName) {
          assert.equal(
            oaInfoDesc.includes(otherName) || oaOpDesc.includes(otherName),
            false,
            `/openapi/${tool.slug}.json has dangling sibling tool ref: ${otherName}`,
          );
        }
      }
    }
  });

  it('requires 100% parameter description coverage across MCP, OpenAPI, Monid and WebMCP schemas', async () => {
    const studioList = await postMcp('/mcp', 'tools/list');
    const studioTools = studioList.result?.tools ?? [];
    const openApi = (await (await app.request('/openapi.json')).json()) as {
      paths: Record<string, { post?: { requestBody?: { content?: { 'application/json'?: { schema?: WireTool['inputSchema'] } } } } }>;
    };
    const monid = (await (await app.request('/monid-connector.json')).json()) as {
      endpoints: Array<{ id: string; input_schema?: WireTool['inputSchema'] }>;
    };
    const webmcp = (await (await app.request('/.well-known/webmcp.json')).json()) as {
      tools: Array<{ name: string; inputSchema?: WireTool['inputSchema'] }>;
    };

    for (const tool of catalog) {
      const mcpSchema = studioTools.find((t) => t.name === tool.mcpName)?.inputSchema;
      const oaSchema = openApi.paths[tool.routePath]?.post?.requestBody?.content?.['application/json']?.schema;
      const monidSchema = monid.endpoints.find((e) => e.id === tool.mcpName)?.input_schema;
      const webSchema = webmcp.tools.find((t) => t.name === tool.mcpName)?.inputSchema;

      assert.ok(mcpSchema && oaSchema && monidSchema && webSchema, `Missing schema on channel for ${tool.slug}`);
      assert.deepEqual(monidSchema, oaSchema, `Monid vs OpenAPI input_schema drift on ${tool.slug}`);
      assert.deepEqual(webSchema, oaSchema, `WebMCP vs OpenAPI input_schema drift on ${tool.slug}`);
      assert.deepEqual(mcpSchema, oaSchema, `MCP vs OpenAPI input_schema drift on ${tool.slug}`);

      const props = mcpSchema.properties ?? {};
      for (const [propName, propDef] of Object.entries(props)) {
        assert.ok(
          typeof propDef?.description === 'string' && propDef.description.trim().length > 0,
          `${tool.slug}.${propName} is missing inputSchema description`,
        );
      }
    }

    // Also verify ALL supporting/monitor tools declared in /.well-known/webmcp.json have 100% top-level param descriptions
    for (const webTool of webmcp.tools) {
      const props = webTool.inputSchema?.properties ?? {};
      for (const [propName, propDef] of Object.entries(props)) {
        assert.ok(
          typeof propDef?.description === 'string' && propDef.description.trim().length > 0,
          `WebMCP ${webTool.name}.${propName} is missing inputSchema description`,
        );
      }
    }
  });

  it('ensures evals/tool-selection-eval.json covers every catalog tool across direct, colloquial, confusable and negative cases', () => {
    const suitePath = path.join(ROOT, 'evals/tool-selection-eval.json');
    assert.ok(fs.existsSync(suitePath), 'Missing evals/tool-selection-eval.json');
    const suite = JSON.parse(fs.readFileSync(suitePath, 'utf8')) as {
      cases: Array<{ tool_slug: string | null; expected_mcp: string | null; category: string; should_call: boolean }>;
    };

    const categoriesBySlug = new Map<string, Set<string>>();
    for (const c of suite.cases) {
      if (c.tool_slug) {
        const set = categoriesBySlug.get(c.tool_slug) ?? new Set<string>();
        set.add(c.category);
        categoriesBySlug.set(c.tool_slug, set);
      }
    }

    const negCount = suite.cases.filter((c) => !c.should_call && c.category === 'negative').length;
    assert.ok(negCount >= catalog.length, `Expected at least ${catalog.length} negative eval cases, got ${negCount}`);

    for (const tool of catalog) {
      const cats = categoriesBySlug.get(tool.slug);
      assert.ok(cats, `Missing eval cases for ${tool.slug} in evals/tool-selection-eval.json`);
      for (const reqCat of ['direct', 'colloquial', 'confusable']) {
        assert.ok(cats.has(reqCat), `${tool.slug} missing "${reqCat}" case in evals/tool-selection-eval.json`);
      }
    }
  });

  it('prevents schema/copy drift in exported docs/tools, SKILL.md, mcp-servers README, and single-tool OpenAPI files', async () => {
    const openApi = (await (await app.request('/openapi.json')).json()) as {
      paths: Record<string, { post?: { requestBody?: { content?: { 'application/json'?: { schema?: WireTool['inputSchema'] } } } } }>;
    };

    for (const tool of catalog) {
      const liveProps = Object.keys(
        openApi.paths[tool.routePath]?.post?.requestBody?.content?.['application/json']?.schema?.properties ?? {},
      ).sort();

      // 1. Standalone docs/tools/<slug>.md
      const docPath = path.join(ROOT, 'docs/tools', `${tool.slug}.md`);
      assert.ok(fs.existsSync(docPath), `Missing docs/tools/${tool.slug}.md (run npm run docs:tools)`);
      const docMd = fs.readFileSync(docPath, 'utf8');
      for (const key of liveProps) {
        assert.ok(docMd.includes(`\`${key}\``), `docs/tools/${tool.slug}.md is missing live parameter \`${key}\``);
      }

      // 2. Standalone SKILL.md (studio ops/distribution/skills or public repo skills/)
      const skillBase = fs.existsSync(path.join(ROOT, 'ops/distribution/skills'))
        ? path.join(ROOT, 'ops/distribution/skills')
        : path.join(ROOT, 'skills');
      const skillPath = path.join(skillBase, `unitcostlab-${tool.slug}`, 'SKILL.md');
      assert.ok(fs.existsSync(skillPath), `Missing SKILL.md for ${tool.slug} (run npm run matrix:export-distribution)`);
      const skillMd = fs.readFileSync(skillPath, 'utf8');
      const fmDesc = extractSkillFrontmatterDescription(skillMd);
      assert.ok(
        fmDesc.includes(`$${tool.priceUsd.toFixed(2)}/call`),
        `SKILL.md frontmatter for ${tool.slug} missing explicit price`,
      );
      for (const otherName of allMcpNames) {
        if (otherName !== tool.mcpName) {
          assert.equal(
            fmDesc.includes(otherName),
            false,
            `SKILL.md frontmatter for ${tool.slug} references unmounted sibling tool ${otherName}`,
          );
        }
      }

      // 3. Standalone mcp-servers/<slug>/README.md (studio ops/distribution/mcp-servers or public repo mcp-servers/)
      const mcpReadmeBase = fs.existsSync(path.join(ROOT, 'ops/distribution/mcp-servers'))
        ? path.join(ROOT, 'ops/distribution/mcp-servers')
        : path.join(ROOT, 'mcp-servers');
      const mcpReadmePath = path.join(mcpReadmeBase, tool.slug, 'README.md');
      assert.ok(
        fs.existsSync(mcpReadmePath),
        `Missing mcp-servers/${tool.slug}/README.md (run npm run matrix:export-distribution)`,
      );
      const mcpReadme = fs.readFileSync(mcpReadmePath, 'utf8');
      for (const key of liveProps) {
        assert.ok(
          mcpReadme.includes(`\`${key}\``),
          `mcp-servers/${tool.slug}/README.md is missing live parameter \`${key}\``,
        );
      }
      for (const otherName of allMcpNames) {
        if (otherName !== tool.mcpName) {
          assert.equal(
            mcpReadme.includes(otherName),
            false,
            `mcp-servers/${tool.slug}/README.md references unmounted sibling tool ${otherName}`,
          );
        }
      }

      // 4. Single-tool OpenAPI export matches live schema keys (when ops/distribution/openapi is present)
      if (fs.existsSync(path.join(ROOT, 'ops/distribution/openapi'))) {
        const exportedOaPath = path.join(ROOT, 'ops/distribution/openapi', `${tool.slug}.json`);
        assert.ok(fs.existsSync(exportedOaPath), `Missing ops/distribution/openapi/${tool.slug}.json`);
        const exportedOa = JSON.parse(fs.readFileSync(exportedOaPath, 'utf8')) as {
          paths?: Record<string, { post?: { requestBody?: { content?: { 'application/json'?: { schema?: WireTool['inputSchema'] } } } } }>;
        };
        const exportedProps = Object.keys(
          exportedOa.paths?.[tool.routePath]?.post?.requestBody?.content?.['application/json']?.schema?.properties ?? {},
        ).sort();
        assert.deepEqual(exportedProps, liveProps, `ops/distribution/openapi/${tool.slug}.json schema drift vs runtime`);
      }
    }
  });
});
