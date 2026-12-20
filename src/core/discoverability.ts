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
 * - `studio` (/mcp): routes related requests only to tools mounted on this endpoint.
 * - `single` (/mcp/:slug & standalone SKILL.md): strictly omits references to unmounted sibling tool names.
 */
export function compileMcpDescription(
  tool: Pick<StudioToolCatalogEntry, 'slug' | 'mcpName' | 'priceUsd' | 'description'>,
  mode: 'studio' | 'single',
  mounted?: ReadonlySet<string>,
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
    const clauses = spec.studioRouting.split(/;\s+/).filter(clause =>
      !mounted || (clause.match(/\b[a-z][a-z0-9]*_[a-z0-9_]+\b/g) ?? []).every(name => mounted.has(name)));
    if (clauses.length) {
      const route = clauses.join('; ').replace(/^for /, 'For ');
      parts.push(route.endsWith('.') ? route : route + '.');
    }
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
 * - Discloses the mounted tools’ price range and $0.00 error policy to prevent wasteful overcalling.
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

  if (!catalog.length) return 'No tools are enabled on this endpoint. Do not submit paid requests.';
  const prices = catalog.map(t => t.priceUsd);
  const range = '$' + Math.min(...prices).toFixed(2) + '–$' + Math.max(...prices).toFixed(2);
  const groups = new Map<string, string[]>();
  for (const tool of catalog) {
    const title = MATRIX_GROUP_LABELS[tool.matrixGroup].title;
    const names = groups.get(title) ?? [];
    names.push(tool.mcpName);
    groups.set(title, names);
  }
  return [
    `UnitCostLab data lookups (${catalog.length} read-only tools). Each successful result costs ${range}. Validation, authorization and upstream errors (400/401/402/409/413/429/503) cost $0.00.`,
    'Use a lookup for public records, versioned rules or source checks. Check the listed inputs and ask for missing identifiers before calling. Skip paid calls for general explanations, creative work and unrelated tasks.',
    'Check source coverage and observation dates. A supplied snapshot describes the capture time only.',
    ...Array.from(groups, ([title, names]) => '- ' + title + ' — ' + names.join(', ')),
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
