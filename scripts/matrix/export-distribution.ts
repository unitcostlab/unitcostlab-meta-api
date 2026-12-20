#!/usr/bin/env tsx
// Offline channel materials. No upstream or publishing API calls.
import { API_VERSION } from '../../src/core/version.js';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { ModuleKind, ScriptTarget, transpileModule } from 'typescript';
import { loadConfig, PROJECT_ROOT } from '../../src/config.js';
import { getStudioToolCatalog, MATRIX_GROUP_LABELS } from '../../src/core/catalog.js';
import { buildRecipesOpenApiSpec, RECIPES } from '../../src/recipes/index.js';
import { buildLiveDataOpenApiSpec, buildOpenApiSpec, buildSingleToolOpenApiSpec, buildMonidConnectorManifest } from '../../src/shells/monid-connector.js';
import {
  listing, type Listing, PUBLIC_BASE, REPO_URL, bundleCard, cardFor, buildSkillMarkdown, buildMcpServerReadme,
} from './listings.js';

if (process.argv.includes('--priority') || process.env.UNITCOSTLAB_ENABLED_TOOLS) {
  throw new Error('Distribution requires the complete v2 catalog without channel filters');
}
const ROOT = path.resolve(process.env.UNITCOSTLAB_RELEASE_DIR ?? PROJECT_ROOT);
const OUT_ROOT = path.join(ROOT, 'ops/distribution');

function ensureDir(dir: string): void {
  fs.mkdirSync(dir, { recursive: true });
}

function writeJson(filePath: string, data: unknown): void {
  ensureDir(path.dirname(filePath));
  fs.writeFileSync(filePath, `${JSON.stringify(data, null, 2)}\n`, 'utf8');
}

function writeText(filePath: string, content: string): void {
  ensureDir(path.dirname(filePath));
  fs.writeFileSync(filePath, content, 'utf8');
}

function toYamlString(value: string): string {
  return JSON.stringify(value);
}

function buildPostmanCollection(tool: Listing) {
  const restUrl = `${PUBLIC_BASE}${tool.routePath}`;
  const sampleBody = JSON.stringify(tool.inputExample, null, 2);
  const scenarioItems = tool.scenarios.slice(0, 4).map((sc) => ({
    name: `Scenario: ${sc.title}`,
    request: {
      method: 'POST',
      header: [
        { key: 'Content-Type', value: 'application/json' },
        { key: 'Authorization', value: 'Bearer {{unitcostlab_api_key}}' },
        { key: 'Idempotency-Key', value: `${tool.slug}-{{$guid}}` },
      ],
      body: {
        mode: 'raw',
        raw: JSON.stringify(sc.payload ?? { ...tool.inputExample, ...(sc.inputOverride ?? {}) }, null, 2),
        options: { raw: { language: 'json' } },
      },
      url: restUrl,
      description: sc.summary,
    },
  }));

  return {
    info: {
      _postman_id: `unitcostlab-${tool.slug}-v1`,
      name: `UnitCostLab — ${tool.title}`,
      description: [
        tool.single,
        '',
        `- **Endpoint**: \`POST ${restUrl}\``,
        `- **Dedicated Remote MCP**: \`${PUBLIC_BASE}/mcp/${tool.endpoint}\``,
        `- **Tool Landing Page**: ${PUBLIC_BASE}/${tool.docFolder}/${tool.slug}`,
        `- **Pricing**: ${tool.creditsPerCall} credits ($${tool.priceUsd.toFixed(2)} per HTTP 200 result; $0 on 400/401/402/409/429/503 errors).`,
        `- **Get Prepaid Key**: ${PUBLIC_BASE}/pricing (or pay per call via x402 Base Mainnet USDC).`,
      ].join('\n'),
      schema: 'https://schema.getpostman.com/json/collection/v2.1.0/collection.json',
    },
    variable: [
      { key: 'unitcostlab_api_key', value: 'ama_live_REPLACE_ME', type: 'string' },
    ],
    item: [
      {
        name: `${tool.shortLabel} (Primary Example)`,
        request: {
          method: 'POST',
          header: [
            { key: 'Content-Type', value: 'application/json' },
            { key: 'Authorization', value: 'Bearer {{unitcostlab_api_key}}' },
            { key: 'Idempotency-Key', value: `${tool.slug}-{{$guid}}` },
          ],
          body: {
            mode: 'raw',
            raw: sampleBody,
            options: { raw: { language: 'json' } },
          },
          url: restUrl,
          description: `Primary example payload for ${tool.title}.`,
        },
      },
      {
        name: 'Zero-Charge Validation Check (HTTP 400)',
        request: {
          method: 'POST',
          header: [{ key: 'Content-Type', value: 'application/json' }],
          body: { mode: 'raw', raw: '{}', options: { raw: { language: 'json' } } },
          url: restUrl,
          description: 'Verifies pre-billing Zod validation returns HTTP 400 with zero charge.',
        },
      },
      ...scenarioItems,
    ],
  };
}

function buildN8nWorkflowTemplate(tool: Listing) {
  const restUrl = `${PUBLIC_BASE}${tool.routePath}`;
  return {
    name: `UnitCostLab — ${tool.title}`,
    nodes: [
      {
        parameters: {},
        id: `trigger-${tool.slug}`,
        name: 'Manual Trigger',
        type: 'n8n-nodes-base.manualTrigger',
        typeVersion: 1,
        position: [220, 300],
      },
      {
        parameters: {
          method: 'POST',
          url: restUrl,
          authentication: 'genericCredentialType',
          genericAuthType: 'httpHeaderAuth',
          sendHeaders: true,
          headerParameters: {
            parameters: [
              { name: 'Content-Type', value: 'application/json' },
              { name: 'Idempotency-Key', value: `={{ "${tool.slug}-" + $execution.id }}` },
            ],
          },
          sendBody: true,
          specifyBody: 'json',
          jsonBody: JSON.stringify(tool.inputExample, null, 2),
          options: { timeout: 60000 },
        },
        id: `http-${tool.slug}`,
        name: tool.shortLabel,
        type: 'n8n-nodes-base.httpRequest',
        typeVersion: 4.2,
        position: [480, 300],
      },
      {
        parameters: {
          content: [
            `## ${tool.title}`,
            '',
            tool.single,
            '',
            `- **Pricing**: $${tool.priceUsd.toFixed(2)} per HTTP 200 result ($0 on errors)`,
            `- **Auth**: Create an HTTP Header Auth credential with Name \`Authorization\` and Value \`Bearer ama_live_...\``,
            `- **Get Key / Docs**: ${PUBLIC_BASE}/${tool.docFolder}/${tool.slug}`,
          ].join('\n'),
          height: 260,
          width: 440,
        },
        id: `note-${tool.slug}`,
        name: 'Setup Instructions',
        type: 'n8n-nodes-base.stickyNote',
        typeVersion: 1,
        position: [200, 20],
      },
    ],
    connections: {
      'Manual Trigger': {
        main: [[{ node: tool.shortLabel, type: 'main', index: 0 }]],
      },
    },
    active: false,
    settings: { executionOrder: 'v1' },
    meta: {
      unitcostlab_slug: tool.slug,
      unitcostlab_mcp_tool: tool.mcpName,
      unitcostlab_tool_page: `${PUBLIC_BASE}/${tool.docFolder}/${tool.slug}`,
    },
  };
}

function exportN8nNodePackage(catalog: Listing[]): void {
  const pkgDir = path.join(OUT_ROOT, 'n8n/node-package');
  writeJson(path.join(pkgDir, 'package.json'), {
    name: 'n8n-nodes-unitcostlab',
    version: API_VERSION,
    description: `UnitCostLab for n8n: ${RECIPES.length} live-data recipes and ${catalog.length - RECIPES.length} supporting data APIs.`,
    keywords: ['n8n-community-node-package', 'unitcostlab', 'tariff', 'compliance', 'devops', 'ecommerce', 'mcp'],
    license: 'MIT',
    homepage: `${PUBLIC_BASE}/docs`,
    author: { name: 'UnitCostLab (BettybeMort LLC)', email: 'support@unitcostlab.com' },
    repository: { type: 'git', url: `git+${REPO_URL}.git` },
    main: 'dist/nodes/UnitCostLab/UnitCostLab.node.js',
    scripts: {
      build: 'tsc -p tsconfig.json',
      lint: 'echo "Run n8n-node lint before publish"',
    },
    files: ['dist'],
    n8n: {
      n8nNodesApiVersion: 1,
      credentials: ['dist/credentials/UnitCostLabApi.credentials.js'],
      nodes: ['dist/nodes/UnitCostLab/UnitCostLab.node.js'],
    },
    peerDependencies: { 'n8n-workflow': '*' },
    devDependencies: { typescript: '^5.9.3' },
  });

  writeText(
    path.join(pkgDir, 'credentials/UnitCostLabApi.credentials.ts'),
    `import type { ICredentialType, INodeProperties } from 'n8n-workflow';

export class UnitCostLabApi implements ICredentialType {
  name = 'unitCostLabApi';
  displayName = 'UnitCostLab API';
  documentationUrl = '${PUBLIC_BASE}/pricing';
  properties: INodeProperties[] = [
    {
      displayName: 'API Key',
      name: 'apiKey',
      type: 'string',
      typeOptions: { password: true },
      default: '',
      placeholder: 'ama_live_...',
      required: true,
    },
    {
      displayName: 'Base URL',
      name: 'baseUrl',
      type: 'string',
      default: '${PUBLIC_BASE}',
      required: true,
    },
  ];
}
`,
  );

  const optionLines = catalog
    .map(
      (t) =>
        `      { name: ${JSON.stringify(`${t.id} ${t.title} ($${t.priceUsd.toFixed(2)})`)}, value: ${JSON.stringify(t.slug)}, description: ${JSON.stringify(t.registry.description)} },`,
    )
    .join('\n');
  const routeMapLines = catalog
    .map((t) => `  ${JSON.stringify(t.slug)}: ${JSON.stringify(t.routePath)},`)
    .join('\n');

  writeText(
    path.join(pkgDir, 'nodes/UnitCostLab/UnitCostLab.node.ts'),
    `import type { IExecuteFunctions, INodeExecutionData, INodeType, INodeTypeDescription } from 'n8n-workflow';

const ROUTE_BY_SLUG: Record<string, string> = {
${routeMapLines}
};

export class UnitCostLab implements INodeType {
  description: INodeTypeDescription = {
    displayName: 'UnitCostLab',
    name: 'unitCostLab',
    group: ['transform'],
    version: 1,
    subtitle: '={{$parameter["toolSlug"]}}',
    description: 'Run any of the ${catalog.length} UnitCostLab trade, compliance, DevSecOps and market intelligence APIs.',
    defaults: { name: 'UnitCostLab' },
    inputs: ['main'],
    outputs: ['main'],
    credentials: [{ name: 'unitCostLabApi', required: true }],
    properties: [
      {
        displayName: 'Tool',
        name: 'toolSlug',
        type: 'options',
        noDataExpression: false,
        default: '${catalog[0]!.slug}',
        options: [
${optionLines}
        ],
      },
      {
        displayName: 'JSON Payload',
        name: 'payloadJson',
        type: 'json',
        default: '{}',
        required: true,
        description: 'Request body matching the selected UnitCostLab tool schema (see ${PUBLIC_BASE}/openapi/live-data.json).',
      },
      {
        displayName: 'Idempotency Key',
        name: 'idempotencyKey',
        type: 'string',
        default: '',
        description: 'Optional deduplication key so retries never double-bill.',
      },
    ],
  };

  async execute(this: IExecuteFunctions): Promise<INodeExecutionData[][]> {
    const items = this.getInputData();
    const creds = (await this.getCredentials('unitCostLabApi')) as { apiKey: string; baseUrl?: string };
    const baseUrl = (creds.baseUrl || '${PUBLIC_BASE}').replace(/\\/+$/, '');
    const results: INodeExecutionData[] = [];

    for (let i = 0; i < items.length; i++) {
      const slug = this.getNodeParameter('toolSlug', i) as string;
      const route = ROUTE_BY_SLUG[slug];
      if (!route) throw new Error(\`Unknown UnitCostLab tool slug: \${slug}\`);
      const rawPayload = this.getNodeParameter('payloadJson', i);
      const body = typeof rawPayload === 'string' ? JSON.parse(rawPayload) : rawPayload;
      const idem = (this.getNodeParameter('idempotencyKey', i, '') as string).trim();

      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        Authorization: \`Bearer \${creds.apiKey}\`,
      };
      if (idem) headers['Idempotency-Key'] = idem;

      const response = await this.helpers.httpRequest({
        method: 'POST',
        url: \`\${baseUrl}\${route}\`,
        headers,
        body,
        timeout: 60000,
        json: true,
      });
      results.push({ json: response });
    }
    return [results];
  }
}
`,
  );

  writeJson(path.join(pkgDir, 'tsconfig.json'), {
    compilerOptions: { target: 'ES2022', module: 'CommonJS', rootDir: '.', outDir: 'dist', skipLibCheck: true },
    include: ['credentials/**/*.ts', 'nodes/**/*.ts'],
  });
  for (const file of ['credentials/UnitCostLabApi.credentials', 'nodes/UnitCostLab/UnitCostLab.node']) {
    const source = fs.readFileSync(path.join(pkgDir, file + '.ts'), 'utf8');
    const emitted = transpileModule(source, {
      compilerOptions: { target: ScriptTarget.ES2022, module: ModuleKind.CommonJS },
      reportDiagnostics: true,
    });
    if (emitted.diagnostics?.length) throw new Error(JSON.stringify(emitted.diagnostics));
    writeText(path.join(pkgDir, 'dist', file + '.js'), emitted.outputText);
  }
  writeText(path.join(pkgDir, 'README.md'), `# n8n-nodes-unitcostlab

Connect n8n to ${RECIPES.length} [live-data recipes](${PUBLIC_BASE}/recipes) and ${catalog.length - RECIPES.length} [official data APIs](${PUBLIC_BASE}/tools).
Check [source availability](${PUBLIC_BASE}/v1/recipes) before sending a request.

Select a tool, add a UnitCostLab API credential and use the matching [JSON request schema](${PUBLIC_BASE}/openapi/live-data.json).
Supply a unique idempotency key per logical operation. A successful report costs the listed price. Missing required upstreams return HTTP 503 at zero charge.

[Source](${REPO_URL}) · [Prepaid keys](${PUBLIC_BASE}/pricing) · support@unitcostlab.com
`);

  writeText(
    path.join(pkgDir, '.github/workflows/publish-n8n-node.yml'),
    `name: Publish n8n-nodes-unitcostlab with npm provenance
on:
  workflow_dispatch:
permissions:
  contents: read
  id-token: write
jobs:
  publish:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 22
          registry-url: https://registry.npmjs.org
      - run: npm install --ignore-scripts && npm run build
      - run: npm publish --provenance --access public
        env:
          NODE_AUTH_TOKEN: \${{ secrets.NPM_TOKEN }}
`,
  );
}

function exportDifyPlugin(tool: Listing): void {
  const pluginSlug = `unitcostlab-${tool.slug}`;
  const dir = path.join(OUT_ROOT, 'dify/plugins', pluginSlug);
  const pyName = tool.mcpName.replace(/[^a-z0-9_]/gi, '_');
  const singleDesc = tool.single;

  writeText(
    path.join(dir, 'manifest.yaml'),
    `version: ${API_VERSION}
type: plugin
author: unitcostlab
name: ${pluginSlug}
label:
  en_US: ${toYamlString(`UnitCostLab: ${tool.title}`)}
  zh_Hans: ${toYamlString(`UnitCostLab：${tool.title}`)}
description:
  en_US: ${toYamlString(singleDesc)}
  zh_Hans: ${toYamlString(`${tool.title}（单次成功计费 $${tool.priceUsd.toFixed(2)}，参数或上游故障零扣费）。`)}
icon: icon.svg
resource:
  memory: 134217728
  permission:
    tool:
      enabled: true
plugins:
  tools:
    - provider/unitcostlab.yaml
meta:
  version: 0.0.1
  arch:
    - amd64
    - arm64
  runner:
    language: python
    version: "3.12"
    entrypoint: main
created_at: 2026-12-20T00:00:00Z
privacy: PRIVACY.md
`,
  );

  writeText(path.join(dir, 'main.py'), `from dify_plugin import DifyPluginEnv, Plugin

plugin = Plugin(DifyPluginEnv())

if __name__ == "__main__":
    plugin.run()
`);
  writeText(path.join(dir, 'requirements.txt'), 'dify_plugin>=0.4,<1\nrequests>=2.32,<3\n');
  writeText(path.join(dir, '_assets/icon.svg'), `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
  <rect width="64" height="64" rx="13" fill="#142c43"/>
  <path d="M16 15v20a16 16 0 0 0 32 0V15" fill="none" stroke="white" stroke-width="8"/>
  <circle cx="32" cy="19" r="5" fill="#51e3b5"/>
</svg>
`);
  writeText(path.join(dir, 'provider/unitcostlab.py'), `from typing import Any

import requests
from dify_plugin import ToolProvider
from dify_plugin.errors.tool import ToolProviderCredentialValidationError


class UnitCostLabProvider(ToolProvider):
    def _validate_credentials(self, credentials: dict[str, Any]) -> None:
        key = (credentials.get("api_key") or "").strip()
        if not key:
            raise ToolProviderCredentialValidationError("A UnitCostLab key is required.")
        try:
            response = requests.get(
                "${PUBLIC_BASE}/v1/account/balance",
                headers={"Authorization": f"Bearer {key}"},
                timeout=10,
                allow_redirects=False,
            )
        except requests.RequestException as exc:
            raise ToolProviderCredentialValidationError("Account check unavailable.") from exc
        if response.status_code != 200:
            raise ToolProviderCredentialValidationError(f"Account check returned HTTP {response.status_code}.")
`);
  writeText(
    path.join(dir, 'provider/unitcostlab.yaml'),
    `identity:
  author: unitcostlab
  name: ${pluginSlug}
  label:
    en_US: ${toYamlString(`UnitCostLab ${tool.shortLabel}`)}
    zh_Hans: ${toYamlString(`UnitCostLab ${tool.shortLabel}`)}
  description:
    en_US: ${toYamlString(singleDesc)}
    zh_Hans: ${toYamlString(singleDesc)}
  icon: icon.svg
credentials_for_provider:
  api_key:
    type: secret-input
    required: true
    label:
      en_US: UnitCostLab API Key (ama_live_...)
      zh_Hans: UnitCostLab API Key（ama_live_...）
    placeholder:
      en_US: ama_live_...
      zh_Hans: ama_live_...
    url: ${PUBLIC_BASE}/pricing
tools:
  - tools/${pyName}.yaml
extra:
  python:
    source: provider/unitcostlab.py
`,
  );

  writeText(
    path.join(dir, `tools/${pyName}.yaml`),
    `identity:
  name: ${pyName}
  author: unitcostlab
  label:
    en_US: ${toYamlString(tool.title)}
    zh_Hans: ${toYamlString(tool.title)}
description:
  human:
    en_US: ${toYamlString(singleDesc)}
    zh_Hans: ${toYamlString(singleDesc)}
  llm: ${toYamlString(`${tool.title}. ${singleDesc} Endpoint: POST ${PUBLIC_BASE}${tool.routePath}.`)}
parameters:
  - name: payload_json
    type: string
    required: true
    label:
      en_US: JSON Payload
      zh_Hans: JSON 请求体
    human_description:
      en_US: ${toYamlString(`JSON input matching ${PUBLIC_BASE}/openapi/${tool.endpoint}.json`)}
      zh_Hans: ${toYamlString(`符合 ${PUBLIC_BASE}/openapi/${tool.endpoint}.json 的 JSON 请求体`)}
    llm_description: ${toYamlString(`Valid JSON string matching the input schema. Example: ${JSON.stringify(tool.inputExample)}`)}
    form: llm
extra:
  python:
    source: tools/${pyName}.py
`,
  );

  writeText(
    path.join(dir, `tools/${pyName}.py`),
    `import json
from collections.abc import Generator
from typing import Any
import requests
from dify_plugin import Tool
from dify_plugin.entities.tool import ToolInvokeMessage


class UnitCostLabTool(Tool):
    def _invoke(self, tool_parameters: dict[str, Any]) -> Generator[ToolInvokeMessage, None, None]:
        api_key = (self.runtime.credentials or {}).get("api_key", "").strip()
        raw = tool_parameters.get("payload_json", "{}")
        payload = json.loads(raw) if isinstance(raw, str) else raw
        resp = requests.post(
            "${PUBLIC_BASE}${tool.routePath}",
            headers={
                "Content-Type": "application/json",
                "Authorization": f"Bearer {api_key}",
            },
            json=payload,
            timeout=60,
            allow_redirects=False,
        )
        data = resp.json()
        if resp.status_code != 200:
            raise ValueError(f"UnitCostLab HTTP {resp.status_code}: {json.dumps(data)}")
        yield self.create_json_message(data)
`,
  );

  writeText(
    path.join(dir, 'PRIVACY.md'),
    `# Privacy Policy — ${pluginSlug}

- The credential check sends the Bearer key over HTTPS to ${PUBLIC_BASE}/v1/account/balance.
- Tool calls send the key and your structured request to ${PUBLIC_BASE}${tool.routePath}. The service may query upstream sources using the identifiers you submit. Use authorized data only.
- A successful report costs ${tool.creditsPerCall} credits. Validation and source failures cost $0.00.
- **Full Policy**: https://unitcostlab.com/privacy
`,
  );
}

function exportChatGptAppBundle(tool: Listing): void {
  const dir = path.join(OUT_ROOT, 'chatgpt-apps', `unitcostlab-${tool.slug}`);
  const mcpUrl = `${PUBLIC_BASE}/mcp/${tool.endpoint}`;
  const openapiUrl = `${PUBLIC_BASE}/openapi/${tool.endpoint}.json`;
  const pageUrl = `${PUBLIC_BASE}/${tool.docFolder}/${tool.slug}`;

  writeJson(path.join(dir, 'manifest.json'), {
    schema_version: '1.0',
    name: `UnitCostLab ${tool.shortLabel}`,
    slug: `unitcostlab-${tool.slug}`,
    version: API_VERSION,
    publisher: 'UnitCostLab (BettybeMort LLC)',
    description: tool.single,
    homepage_url: pageUrl,
    documentation_url: `${PUBLIC_BASE}/docs`,
    privacy_policy_url: 'https://unitcostlab.com/privacy',
    terms_of_service_url: 'https://unitcostlab.com/terms',
    support_email: 'support@unitcostlab.com',
    category: tool.matrixGroup,
    mcp: {
      transport: 'streamable-http',
      url: mcpUrl,
      tool_name: tool.mcpName,
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: tool.openWorldHint,
      },
      oauth: {
        protected_resource_metadata: `${PUBLIC_BASE}/.well-known/oauth-protected-resource/mcp/${tool.endpoint}`,
        authorization_server_metadata: `${PUBLIC_BASE}/.well-known/oauth-authorization-server`,
        scopes: ['mcp:tools'],
      },
    },
    openapi_url: openapiUrl,
  });

  const positiveCases = [
    { id: 'pos-1', scenario: 'Primary request with working upstreams', payload: tool.inputExample, expected_status: 200 },
    ...tool.scenarios.slice(0, 4).map((sc, idx) => ({
      id: `pos-${idx + 2}`,
      scenario: sc.title,
      payload: sc.payload ?? { ...tool.inputExample, ...(sc.inputOverride ?? {}) },
      expected_status: 200,
    })),
  ];

  // Exercise the same validated example across the available entry points.
  for (const route of [mcpUrl, PUBLIC_BASE + '/mcp', PUBLIC_BASE + (tool.tier === 'recipe' ? '/mcp/recipes' : '/mcp/pack/data'), PUBLIC_BASE + tool.routePath]) {
    if (positiveCases.length >= 5) break;
    positiveCases.push({
      id: 'pos-' + (positiveCases.length + 1), scenario: 'Call ' + tool.mcpName + ' via ' + route,
      payload: tool.inputExample, expected_status: 200,
    });
  }
  const negativeCases = [
    { id: 'neg-1', scenario: 'Empty JSON object rejected with zero charge', payload: {}, expected_status: 400 },
    { id: 'neg-2', scenario: 'Invalid type payload rejected before billing', payload: { invalid_field: 12345 }, expected_status: 400 },
    { id: 'neg-3', scenario: 'Unauthenticated tools/call triggers RFC 9728 OAuth challenge', expected_status: 401 },
  ];

  writeJson(path.join(dir, 'test-cases.json'), {
    tool_slug: tool.slug,
    mcp_url: mcpUrl,
    positive_cases: positiveCases,
    negative_cases: negativeCases,
  });

  writeText(
    path.join(dir, 'README.md'),
    `# ChatGPT & Claude Connector Bundle — ${tool.title}

- **Remote MCP URL**: \`${mcpUrl}\`
- **OAuth Protected Resource**: \`${PUBLIC_BASE}/.well-known/oauth-protected-resource/mcp/${tool.endpoint}\`
- **OAuth Authorization Server**: \`${PUBLIC_BASE}/.well-known/oauth-authorization-server\`
- **Single-Tool OpenAPI 3.1**: \`${openapiUrl}\`
- **Public Tool Page**: ${pageUrl}
- **Privacy Policy**: https://unitcostlab.com/privacy
- **Support**: support@unitcostlab.com
`,
  );
}

function exportDockerMcpEntry(tool: Listing): void {
  const dir = path.join(OUT_ROOT, 'docker-mcp/servers', `unitcostlab-${tool.slug}`);
  writeText(
    path.join(dir, 'server.yaml'),
    `name: unitcostlab-${tool.slug}
type: remote
remote:
  transport_type: streamable-http
  url: ${PUBLIC_BASE}/mcp/${tool.endpoint}
meta:
  category: ${tool.matrixGroup}
  tags:
${tool.tags.slice(0, 6).map((tag) => `    - ${toYamlString(tag)}`).join('\n')}
about:
  title: ${toYamlString(tool.registry.title)}
  description: ${toYamlString(tool.single)}
  icon: ${PUBLIC_BASE}/og.png
source:
  project: ${REPO_URL}
config:
  description: Optional UnitCostLab prepaid API key (ama_live_...) for tool execution.
  secrets:
    - name: unitcostlab.api_key
      env: UNITCOSTLAB_API_KEY
      example: ama_live_...
`,
  );
}

function exportNpmBridgePackage(catalog: Listing[]): void {
  const dir = path.join(OUT_ROOT, 'npm-bridge');
  writeJson(path.join(dir, 'package.json'), {
    name: '@unitcostlab/mcp',
    version: API_VERSION,
    description: `MCP bridge for ${RECIPES.length} UnitCostLab recipes and ${catalog.length - RECIPES.length} supporting APIs. Use --tool recipes for the recipe catalog.`,
    type: 'module',
    license: 'MIT',
    homepage: `${PUBLIC_BASE}/tools`,
    repository: { type: 'git', url: `git+${REPO_URL}.git` },
    bin: {
      'unitcostlab-mcp': './bin/cli.mjs',
    },
    files: ['bin/', 'README.md'],
    keywords: ['mcp', 'model-context-protocol', 'unitcostlab', 'tariff', 'compliance', 'devops', 'x402'],
    engines: { node: '>=20.0.0' },
  });

  writeText(
    path.join(dir, 'bin/cli.mjs'),
    `#!/usr/bin/env node
import readline from 'node:readline';

const args = process.argv.slice(2);
let toolSlug = process.env.UNITCOSTLAB_TOOL || '';
for (let i = 0; i < args.length; i++) {
  if ((args[i] === '--tool' || args[i] === '-t') && args[i + 1]) {
    toolSlug = args[i + 1].trim();
    i += 1;
  }
}

const baseUrl = (process.env.UNITCOSTLAB_BASE_URL || '${PUBLIC_BASE}').replace(/\\/+$/, '');
const routes = new Map(${JSON.stringify(catalog.map(t => [t.slug, '/mcp/' + t.endpoint]), null, 2)});
routes.set('recipes', '/mcp/recipes');
if (toolSlug && !routes.has(toolSlug)) throw new Error('Unknown UnitCostLab tool: ' + toolSlug);
const targetUrl = baseUrl + (routes.get(toolSlug) || '/mcp');
const apiKey = (process.env.UNITCOSTLAB_API_KEY || '').trim();

const rl = readline.createInterface({ input: process.stdin, crlfDelay: Infinity });
rl.on('line', async (line) => {
  const trimmed = line.trim();
  if (!trimmed) return;
  try {
    const headers = {
      'Content-Type': 'application/json',
      Accept: 'application/json, text/event-stream',
    };
    if (apiKey) headers.Authorization = \`Bearer \${apiKey}\`;
    const res = await fetch(targetUrl, { method: 'POST', headers, body: trimmed, signal: AbortSignal.timeout(60000) });
    const text = await res.text();
    if (text.trim()) process.stdout.write(\`\${text.trim()}\\n\`);
  } catch (err) {
    const payload = { jsonrpc: '2.0', id: null, error: { code: -32603, message: String(err) } };
    process.stdout.write(\`\${JSON.stringify(payload)}\\n\`);
  }
});
`,
  );

  writeText(
    path.join(dir, 'README.md'),
    `# @unitcostlab/mcp

Use **${RECIPES.length} live-data recipes** with the UnitCostLab stdio bridge. The full catalog also includes ${catalog.length - RECIPES.length} supporting data APIs.

## Quick Start (Single Tool or Full Studio)

\`\`\`bash
# Connect to the live-data recipe bundle
UNITCOSTLAB_API_KEY=ama_live_... npx -y @unitcostlab/mcp --tool recipes

# Connect to a dedicated single-tool MCP server
UNITCOSTLAB_API_KEY=ama_live_... npx -y @unitcostlab/mcp --tool ${catalog[0]!.slug}

# Or connect to all ${catalog.length} tools
UNITCOSTLAB_API_KEY=ama_live_... npx -y @unitcostlab/mcp
\`\`\`

## Available Slugs (${catalog.length})

${catalog.map((t) => `- \`${t.slug}\` — ${t.title} (\`$${t.priceUsd.toFixed(2)}\`)`).join('\n')}
`,
  );
}

function main(): void {
  const config = loadConfig({ publicBaseUrl: PUBLIC_BASE });
  const bases = getStudioToolCatalog(config);
  const catalog = [...RECIPES.map(listing), ...bases.map(listing)];
  if (RECIPES.length < 12 || bases.length !== 16 || new Set(catalog.map(t => t.slug)).size !== catalog.length) {
    throw new Error('Expected at least 12 recipes and 16 distinct official bases');
  }
  const bundle = bundleCard(RECIPES);
  const cards = catalog.map(cardFor);
  writeJson(path.join(ROOT, 'server.json'), bundle);
  writeJson(path.join(OUT_ROOT, 'mcp-registry/live-data-recipes/server.json'), bundle);
  writeJson(path.join(OUT_ROOT, 'glama-listings.json'), {
    version: API_VERSION, aggregate: bundle, listings: cards,
  });
  writeJson(path.join(OUT_ROOT, 'monid-connector.json'), buildMonidConnectorManifest(config));
  for (const card of cards) {
    writeJson(path.join(OUT_ROOT, 'mcp-registry', card.name.split('/')[1]!, 'server.json'), card);
  }
  const fullOpenApi = buildOpenApiSpec(config);
  writeJson(path.join(OUT_ROOT, 'openapi.json'), fullOpenApi);
  writeJson(path.join(OUT_ROOT, 'live-data.json'), buildLiveDataOpenApiSpec(config, fullOpenApi));

  const manifestEntries = catalog.map((tool) => {
    const singleSpec = tool.tier === 'recipe'
      ? buildRecipesOpenApiSpec(config, tool.slug)
      : buildSingleToolOpenApiSpec(config, tool.slug, fullOpenApi);
    if (!singleSpec) throw new Error(`Failed to build single-tool OpenAPI for ${tool.slug}`);

    writeJson(path.join(OUT_ROOT, 'openapi', `${tool.slug}.json`), singleSpec);
    writeJson(
      path.join(OUT_ROOT, 'postman/collections', `${tool.slug}.postman_collection.json`),
      buildPostmanCollection(tool),
    );
    writeText(
      path.join(OUT_ROOT, 'skills', `unitcostlab-${tool.slug}`, 'SKILL.md'),
      buildSkillMarkdown(tool),
    );
    writeText(
      path.join(OUT_ROOT, 'mcp-servers', tool.slug, 'README.md'),
      buildMcpServerReadme(tool, singleSpec),
    );
    writeJson(
      path.join(OUT_ROOT, 'n8n/templates', `${tool.slug}.workflow.json`),
      buildN8nWorkflowTemplate(tool),
    );
    exportDifyPlugin(tool);
    exportChatGptAppBundle(tool);
    exportDockerMcpEntry(tool);

    const registry = tool.registry;
    const listing = {
      id: tool.id,
      tier: tool.tier,
      index: tool.index,
      slug: tool.slug,
      name: `UnitCostLab — ${tool.title}`,
      registryTitle: registry.title,
      registryDescription: registry.description,
      shortLabel: tool.shortLabel,
      mcpName: tool.mcpName,
      matrixGroup: tool.matrixGroup,
      matrixGroupTitle: MATRIX_GROUP_LABELS[tool.matrixGroup].title,
      domain: tool.domain,
      audience: tool.audience,
      creditsPerCall: tool.creditsPerCall,
      priceUsd: tool.priceUsd,
      latencyTarget: tool.latencyTarget,
      description: tool.single,
      studioDescription: tool.studio,
      tags: [...tool.tags],
      urls: {
        rest: `${PUBLIC_BASE}${tool.routePath}`,
        toolPage: `${PUBLIC_BASE}/${tool.docFolder}/${tool.slug}`,
        openapi: `${PUBLIC_BASE}/openapi/${tool.endpoint}.json`,
        mcp: `${PUBLIC_BASE}/mcp/${tool.endpoint}`,
        oauthProtectedResource: `${PUBLIC_BASE}/.well-known/oauth-protected-resource/mcp/${tool.endpoint}`,
        oauthAuthServer: `${PUBLIC_BASE}/.well-known/oauth-authorization-server`,
        pricing: `${PUBLIC_BASE}/pricing`,
        docs: `${PUBLIC_BASE}/docs`,
        privacy: 'https://unitcostlab.com/privacy',
        githubRepo: REPO_URL,
      },
      mcpClientConfig: {
        mcpServers: {
          [`unitcostlab-${tool.slug}`]: {
            url: `${PUBLIC_BASE}/mcp/${tool.endpoint}`,
            headers: { Authorization: 'Bearer ama_live_REPLACE_ME' },
          },
        },
      },
      npxConfig: {
        mcpServers: {
          [`unitcostlab-${tool.slug}`]: {
            command: 'npx',
            args: ['-y', '@unitcostlab/mcp', '--tool', tool.slug],
            env: { UNITCOSTLAB_API_KEY: 'ama_live_REPLACE_ME' },
          },
        },
      },
      inputExample: tool.inputExample,
      scenarioCount: tool.scenarios.length,
    };

    writeJson(path.join(OUT_ROOT, 'mcp-directories/per-tool', `${tool.slug}.json`), listing);
    return listing;
  });

  // Normalize ZIP metadata and enumerate members explicitly. Never package stray local files.
  const zipDir = path.join(OUT_ROOT, 'chatgpt-apps/zips');
  ensureDir(zipDir);
  for (const tool of catalog) {
    const bundleDir = path.join(OUT_ROOT, 'chatgpt-apps', `unitcostlab-${tool.slug}`);
    const zipPath = path.join(zipDir, `unitcostlab-${tool.slug}.zip`);
    const files = ['README.md', 'manifest.json', 'test-cases.json'];
    for (const file of files) {
      const target = path.join(bundleDir, file);
      fs.chmodSync(target, 0o644);
      fs.utimesSync(target, 946684800, 946684800);
    }
    const archive = execFileSync('zip', ['-q', '-X', '-0', '-', ...files], {
      cwd: bundleDir, timeout: 10000, env: { ...process.env, TZ: 'UTC', ZIPOPT: '' },
    });
    fs.writeFileSync(zipPath, archive);
  }

  exportN8nNodePackage(catalog);
  exportNpmBridgePackage(catalog);

  // Overview Postman collection containing all primary requests
  const postmanRoot = path.join(OUT_ROOT, 'postman');
  const overviewFile = `UnitCostLab-${catalog.length}-APIs-Overview.postman_collection.json`;
  if (fs.existsSync(postmanRoot)) {
    for (const file of fs.readdirSync(postmanRoot)) {
      if (/^UnitCostLab-\d+-APIs-Overview\.postman_collection\.json$/.test(file) && file !== overviewFile) {
        fs.unlinkSync(path.join(postmanRoot, file));
      }
    }
  }
  writeJson(path.join(OUT_ROOT, `postman/${overviewFile}`), {
    info: {
      _postman_id: `unitcostlab-all-${catalog.length}-overview-v1`,
      name: `UnitCostLab Meta-API Studio — All ${catalog.length} APIs Overview`,
      description: `Complete catalog of all ${catalog.length} deterministic & verification APIs at ${PUBLIC_BASE}. Each API also has its own standalone collection under ops/distribution/postman/collections/.`,
      schema: 'https://schema.getpostman.com/json/collection/v2.1.0/collection.json',
    },
    variable: [{ key: 'unitcostlab_api_key', value: 'ama_live_REPLACE_ME', type: 'string' }],
    item: catalog.map((t) => ({
      name: `${t.id} ${t.title} ($${t.priceUsd.toFixed(2)})`,
      request: {
        method: 'POST',
        header: [
          { key: 'Content-Type', value: 'application/json' },
          { key: 'Authorization', value: 'Bearer {{unitcostlab_api_key}}' },
        ],
        body: { mode: 'raw', raw: JSON.stringify(t.inputExample, null, 2), options: { raw: { language: 'json' } } },
        url: `${PUBLIC_BASE}${t.routePath}`,
        description: t.single,
      },
    })),
  });

  const mcpDirRoot = path.join(OUT_ROOT, 'mcp-directories');
  if (fs.existsSync(mcpDirRoot)) {
    for (const file of fs.readdirSync(mcpDirRoot)) {
      if (/^\d+-listings\.json$/.test(file) && file !== `${catalog.length}-listings.json`) {
        fs.unlinkSync(path.join(mcpDirRoot, file));
      }
    }
  }
  writeJson(path.join(OUT_ROOT, `mcp-directories/${catalog.length}-listings.json`), {
    version: API_VERSION,
    total_tools: manifestEntries.length,
    publisher: 'UnitCostLab (BettybeMort LLC)',
    support_email: 'support@unitcostlab.com',
    tools: manifestEntries,
  });

  writeJson(path.join(OUT_ROOT, 'manifest.json'), {
    version: API_VERSION,
    total_tools: manifestEntries.length,
    public_base_url: PUBLIC_BASE,
    recipes: RECIPES.length,
    official_bases: bases.length,
    recommended_mcp: bundle.remotes[0]!.url,
    official_mcp: PUBLIC_BASE + '/mcp/pack/data',
    artifacts: {
      openapi_specs: manifestEntries.length,
      postman_collections: manifestEntries.length,
      agent_skills: manifestEntries.length,
      mcp_server_readmes: manifestEntries.length,
      n8n_templates: manifestEntries.length,
      dify_plugins: manifestEntries.length,
      chatgpt_app_zips: manifestEntries.length,
      docker_mcp_entries: manifestEntries.length,
      mcp_directory_listings: manifestEntries.length,
    },
    tools: manifestEntries,
  });

  console.log(`Exported ${catalog.length}-tool omnichannel distribution bundle to ${OUT_ROOT}`);
}

main();
