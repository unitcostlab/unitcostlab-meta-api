import { MATRIX_GROUP_LABELS, type StudioToolCatalogEntry } from './catalog.js';
import {
  COMMON_PARAM_DESCRIPTIONS,
  TOOL_DISCOVERABILITY_SPECS,
  type ToolDiscoverabilitySpec,
} from './discoverability-data.js';

export type { ToolDiscoverabilitySpec };
export { COMMON_PARAM_DESCRIPTIONS, TOOL_DISCOVERABILITY_SPECS };

const SPECS_BY_SLUG = new Map<string, ToolDiscoverabilitySpec>(
  TOOL_DISCOVERABILITY_SPECS.map((spec) => [spec.slug, spec]),
);
const SPECS_BY_MCP_NAME = new Map<string, ToolDiscoverabilitySpec>(
  TOOL_DISCOVERABILITY_SPECS.map((spec) => [spec.mcpName, spec]),
);

export function getDiscoverabilitySpecBySlug(slug: string): ToolDiscoverabilitySpec | undefined {
  return SPECS_BY_SLUG.get(slug);
}

export function getDiscoverabilitySpecByMcpName(mcpName: string): ToolDiscoverabilitySpec | undefined {
  return SPECS_BY_MCP_NAME.get(mcpName);
}

export interface CompiledRegistryListing {
  readonly title: string;
  readonly description: string;
}

/**
 * Compiles channel-tailored MCP tool descriptions from the canonical discoverability record.
 * - `studio` (/mcp): includes concise neighbor-tool disambiguation so 38 tools do not cannibalize each other.
 * - `single` (/mcp/:slug & standalone SKILL.md): strictly omits references to unmounted sibling tool names.
 */
export function compileMcpDescription(
  tool: Pick<StudioToolCatalogEntry, 'slug' | 'mcpName' | 'priceUsd' | 'description'>,
  mode: 'studio' | 'single',
): string {
  const spec = SPECS_BY_SLUG.get(tool.slug) ?? SPECS_BY_MCP_NAME.get(tool.mcpName);
  const priceTag = `$${tool.priceUsd.toFixed(2)}/call ($0 on errors).`;
  if (!spec) {
    return `${tool.description} ${priceTag}`;
  }

  const parts = [
    spec.useWhen,
    spec.minimumInput,
    spec.valueAndOutput,
    priceTag,
    spec.scopeBoundary,
  ];
  if (mode === 'studio' && spec.studioRouting) {
    parts.push(spec.studioRouting);
  }
  return parts.join(' ').replace(/\s+/g, ' ').trim();
}

/**
 * Compiles standalone Agent Skill (`SKILL.md` frontmatter) description.
 * Always uses single-tool isolation (zero dangling references to unmounted sibling MCP tools).
 */
export function compileSkillFrontmatterDescription(
  tool: Pick<StudioToolCatalogEntry, 'slug' | 'mcpName' | 'title' | 'priceUsd' | 'description'>,
): string {
  const core = compileMcpDescription(tool, 'single');
  return `${tool.title} — ${core}`;
}

/**
 * Compiles OpenAPI 3.1 operation description from the canonical single-tool description.
 */
export function compileOpenApiDescription(
  tool: Pick<StudioToolCatalogEntry, 'slug' | 'mcpName' | 'priceUsd' | 'description'>,
): string {
  return compileMcpDescription(tool, 'studio');
}

/**
 * Compiles Official MCP Registry & downstream directory listing metadata (<=100 chars each).
 * Preserves stable server `name` IDs while placing high-intent buyer keywords at the start of `title`.
 */
export function compileRegistryListing(
  tool: Pick<StudioToolCatalogEntry, 'slug' | 'mcpName' | 'title' | 'priceUsd' | 'description'>,
): CompiledRegistryListing {
  const spec = SPECS_BY_SLUG.get(tool.slug) ?? SPECS_BY_MCP_NAME.get(tool.mcpName);
  if (spec) {
    return {
      title: spec.registryTitle,
      description: spec.registryDescription,
    };
  }
  const fallbackTitle = `${tool.title} | UnitCostLab`.slice(0, 100);
  const fallbackDesc = `${tool.description.slice(0, 82).trim()} ($${tool.priceUsd.toFixed(2)}/call).`.slice(0, 100);
  return { title: fallbackTitle, description: fallbackDesc };
}

/**
 * Compiles calibrated, non-coercive MCP `initialize.instructions`.
 * - Guides when deterministic/official data beats LLM guessing.
 * - Reminds agents to check minimum inputs and ask users rather than fabricate parameters.
 * - Discloses pricing ($0.03-$0.24) and $0.00 error policy to prevent wasteful overcalling.
 */
export function compileMcpInstructions(
  catalog: readonly StudioToolCatalogEntry[],
  singleTool?: StudioToolCatalogEntry,
): string {
  if (singleTool) {
    const spec = SPECS_BY_SLUG.get(singleTool.slug);
    const price = `$${singleTool.priceUsd.toFixed(2)}`;
    if (!spec) {
      return [
        `UnitCostLab dedicated MCP tool: ${singleTool.mcpName} (${price} per successful call; $0.00 on 400/401/402/409/413/429/503 errors).`,
        'Call only when the user supplies concrete data for this task; ask for missing required fields instead of guessing.',
      ].join(' ');
    }
    return [
      `UnitCostLab single-tool MCP server (${singleTool.mcpName}).`,
      spec.useWhen,
      `Before calling, verify the user provided minimum inputs (${spec.minimumInput}); if key inputs are missing, ask a brief clarifying question rather than fabricating values.`,
      `Pricing: ${singleTool.creditsPerCall} credits (${price}) per valid result; $0.00 on validation/auth/upstream errors.`,
      `Do not call for general explanations, copywriting, or out-of-scope requests. Boundary: ${spec.scopeBoundary}`,
    ].join(' ');
  }

  const groupCounts = new Map<string, string[]>();
  for (const t of catalog) {
    const list = groupCounts.get(t.matrixGroup) ?? [];
    list.push(t.mcpName);
    groupCounts.set(t.matrixGroup, list);
  }
  const routingSummary = Object.entries(MATRIX_GROUP_LABELS)
    .map(([groupId, label]) => {
      const names = groupCounts.get(groupId) ?? [];
      return `- ${label.title} (${names.length}): ${label.subtitle}.`;
    })
    .join('\n');

  return [
    `UnitCostLab Meta-API Studio (${catalog.length} read-only, idempotent decision APIs; $0.03–$0.24 per successful result, $0.00 on 400/401/402/409/413/429/503 errors).`,
    'When to call: prefer a tool over LLM estimation whenever the task requires dated tariff/legal schedules, live official registries (openFDA, CPSC, OSV/deps.dev, RDAP/DNS, ATS feeds, NWS), exact fee-cliff math, or structured snapshot diffs.',
    'When NOT to call: skip paid calls for general concept explanations, creative writing, legal opinions, or live scraping outside a tool’s stated scope.',
    'Input discipline: check each tool’s required parameters before calling; if essential inputs are missing, ask the user rather than inventing values. Use dedicated single-tool endpoints (/mcp/<slug>) when only one workflow is needed.',
    'Vertical routing:',
    routingSummary,
  ].join('\n');
}

/**
 * Returns canonical single-line routing task text for `/llms.txt` and portal navigation.
 */
export function getCanonicalLlmsRoutingTask(
  tool: Pick<StudioToolCatalogEntry, 'slug' | 'title'>,
): string | undefined {
  return SPECS_BY_SLUG.get(tool.slug)?.llmsRoutingTask;
}

/**
 * Generates a readable fallback description if a newly added optional schema property
 * does not yet have an explicit inline Zod `.describe()` or `discoverability-data.ts` entry.
 */
function fallbackParamDescription(propName: string, propSchema: Record<string, unknown>): string {
  const readable = propName.replace(/_/g, ' ');
  const enumVals = Array.isArray(propSchema.enum) ? propSchema.enum.slice(0, 6).join(', ') : '';
  if (enumVals) {
    return `Option for ${readable} (allowed values: ${enumVals}).`;
  }
  const kind = typeof propSchema.type === 'string' ? propSchema.type : 'object';
  return `Structured ${kind} input for ${readable}.`;
}

/**
 * Non-destructively enriches top-level JSON Schema `properties` with missing `description` strings.
 * Preserves any existing inline Zod `.describe()` text verbatim so runtime contracts stay aligned.
 */
export function enrichInputJsonSchema<T extends Record<string, unknown>>(
  slugOrMcpName: string,
  schema: T,
): T {
  const props = schema?.properties;
  if (!props || typeof props !== 'object' || Array.isArray(props)) {
    return schema;
  }

  const spec = SPECS_BY_SLUG.get(slugOrMcpName) ?? SPECS_BY_MCP_NAME.get(slugOrMcpName);
  const perTool = spec?.paramDescriptions;
  const enrichedProps: Record<string, unknown> = {};
  let changed = false;

  for (const [key, rawVal] of Object.entries(props as Record<string, unknown>)) {
    if (rawVal && typeof rawVal === 'object' && !Array.isArray(rawVal)) {
      const propObj = rawVal as Record<string, unknown>;
      const existing = typeof propObj.description === 'string' ? propObj.description.trim() : '';
      if (!existing) {
        const desc =
          perTool?.[key] ??
          COMMON_PARAM_DESCRIPTIONS[key] ??
          fallbackParamDescription(key, propObj);
        enrichedProps[key] = { ...propObj, description: desc };
        changed = true;
        continue;
      }
    }
    enrichedProps[key] = rawVal;
  }

  if (!changed) return schema;
  return {
    ...schema,
    properties: enrichedProps,
  };
}
