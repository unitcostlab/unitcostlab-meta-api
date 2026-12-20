import { zodToJsonSchema } from 'zod-to-json-schema';
import { monitors } from '../monitors/registry.js';
import { appendSchema } from '../monitors/contracts.js';
import { recipeDetails } from '../monitors/recipe.js';
import type { MonitorDefinition } from '../monitors/types.js';
import { PORTAL_VERSION } from './discovery.js';
import { monitorAnalysisName, monitorJobContract } from './monitor-mcp.js';
import { monitorCards } from './monitor-catalog.js';
import type { z } from 'zod';

type ObjectMap = Record<string, unknown>;
const jsonSchema = (schema: z.ZodTypeAny) => {
  const { $schema, ...shape } = zodToJsonSchema(schema, {
    target: 'jsonSchema7', $refStrategy: 'none', applyRegexFlags: true, pipeStrategy: 'input',
  });
  return shape;
};
const prepaid = 'Prepaid Bearer key only. Choose a scheduled recipe or authorized, de-identified uploads.';
const prices = 'Recipe jobs bill each successful check, even if unchanged. Recipe claims are free. Uploads bill a successful analysis and first claim per version separately. Repeat claims and errors cost $0.';
const previewShape = (m: MonitorDefinition) => ({
  type: 'object', additionalProperties: false, required: ['product','input'],
  properties: {
    product: { type:'string', const:m.slug, description:`Monitor product slug (must be "${m.slug}").` },
    input: { description:`Authorized, de-identified snapshot payload for ${m.title}.`, ...jsonSchema(m.schema) },
  },
});
export function monitorWebTools() {
  return monitors.map(m => ({
    name: monitorAnalysisName(m.slug),
    description: `Use when comparing authorized snapshots for ${m.title}. ${m.description} $${(m.credits/100).toFixed(2)}/call ($0 on errors). Prepaid uploads only. ${scheduleLine(m.slug)}`,
    endpoint: '/v1/monitors/preview', method:'POST' as const, readOnly:false,
    inputSchema: previewShape(m),
  }));
}

export function scheduleLine(product: string) {
  const r = recipeDetails(product);
  return r ? `${r.id} · POST /v1/monitors/jobs · ${r.minimum_input} $${r.price_usd.toFixed(2)}/successful check. ${r.boundary}` : '';
}

export function monitorLinks(origin: string) {
  return {
    catalog: origin+'/v1/monitors', directory: origin+'/monitors', openapi: origin+'/openapi/monitors.json',
    mcp: origin+'/mcp/monitors', billing: prepaid+' '+prices,
    products: monitors.map(m => ({
      slug:m.slug, name:monitorAnalysisName(m.slug), title:m.title, credits:m.credits,
      page:origin+'/monitors/'+m.slug, mcp:origin+'/mcp/monitors/'+m.slug,
      scenarios:m.scenarios.map(s=>s.id), scheduled: scheduleLine(m.slug),
    })),
  };
}
export function monitorMarkdown(origin: string, cards = monitorCards('en')) {
  return [
    '# UnitCostLab monitors', prepaid, prices, 'Job creation, sample upload and status checks are free. Set max_credits to cap the report budget.',
    `[OpenAPI](${origin}/openapi/monitors.json) · [Sample data](${origin}/v1/monitors) · MCP: ${origin}/mcp/monitors`,
    ...cards.map(m => [
      `## [${m.title}](${origin}/monitors/${m.slug})`,
      scheduleLine(m.slug),
      `Uploads · ${m.summary} ${m.credits} credits per successful analysis or new report claim.`,
      `MCP: ${origin}/mcp/monitors/${m.slug} · ${monitorAnalysisName(m.slug)}`,
      ...m.scenarios.map(s=>`- ${s.id} [${s.title}](${origin}/monitors/${m.slug}?scenario=${s.id}&format=json)`),
    ].join('\n')),
  ].join('\n\n');
}

export function monitorOpenApi(origin: string, slug?: string) {
  const selected = monitors.filter(m => !slug || m.slug === slug);
  const paths: Record<string, ObjectMap> = {};
  function add(method: 'get'|'post'|'delete', suffix: string, id: string, summary: string,
    description: string, schema?: ObjectMap, examples?: ObjectMap, status = '200') {
    const path = '/v1/monitors'+suffix;
    const parameters: ObjectMap[] = [];
    if (suffix.includes('{jobId}')) parameters.push({ in:'path',name:'jobId',required:true,schema:{type:'string'} });
    if (suffix.includes('{version}')) parameters.push({ in:'path',name:'version',required:true,schema:{type:'integer',minimum:1} });
    if (suffix === '/preview') parameters.push({ in:'header',name:'Idempotency-Key',description:'Use a new value per intentional analysis. Reuse only to retry the identical input.',schema:{type:'string',pattern:'^[!-~]{1,128}$'} });
    const content = { 'application/json': {schema:{type:'object',additionalProperties:true}} };
    (paths[path] ??= {})[method] = {
      operationId:id,summary,description,parameters,security:suffix ? [{prepaid:[]}] : [],
      ...(schema && {requestBody:{required:true,content:{'application/json':{schema,examples}}}}),
      responses:{[status]:{description:status==='201'?'Job created':'Success',content},
        default:{description:'Check the HTTP status and error code. Validation, authentication and insufficient-credit errors do not charge.',content}},
    };
  }
  const examples = (create: boolean) => Object.fromEntries(selected.flatMap(m => m.scenarios.map(s =>
    [s.id,{summary:s.title,value:{product:m.slug,input:s.input,...(create && {max_credits:m.credits*3, report_mode:'changes_only'})}}])));
  const choices = selected.map(previewShape);
  const schedules = Object.fromEntries(selected.flatMap(m => {
    const r = recipeDetails(m.slug);
    return r ? [[r.id, { summary: r.title, value: r.job_example }]] : [];
  }));
  add('get','','listMonitors','List products, input schemas and public examples','Free. No key required.');
  add('post','/preview','analyzeSnapshots','Analyze supplied snapshots once (paid)',
    'Obtain confirmation before calling. '+selected.map(m=>m.slug+' '+m.credits+' credits').join(', ')+'. '+prices,
    choices.length === 1 ? choices[0] : { oneOf: choices },examples(false));
  add('post','/jobs','createMonitorJob','Create a budget-limited monitor',
    'Set source=recipe, target input, approved confirm_credits per check and max_credits for automatic monitoring. Omit source and confirm_credits to use uploads. Creation is free. '+prices,
    monitorJobContract(selected), { ...schedules, ...examples(true) }, '201');
  add('get','/jobs','listMonitorJobs','List your unexpired jobs','Free.');
  const job = '/jobs/{jobId}';
  add('get',job,'getMonitorJob','Check status and available report versions','Free. Check reports[].claim_credits before claiming.');
  add('post',job+'/samples','appendMonitorSamples','Append new observations','Upload jobs only. Free. Stay within the original scope.',jsonSchema(appendSchema));
  add('post',job+'/pause','pauseMonitorJob','Pause a job','Free. Retention still applies.');
  add('post',job+'/resume','resumeMonitorJob','Resume a job','Free. The original budget still applies.');
  add('post',job+'/reports/{version}/claim','claimMonitorReport','Read a version and its change summary','Confirm the displayed credits first. '+prices);
  add('delete',job,'deleteMonitorJob','Permanently delete this job and its reports','Destructive. Requires explicit owner approval. No refund.');
  return {
    openapi:'3.1.0',
    info:{title:'UnitCostLab · '+(slug ? selected[0]!.title : 'Monitors'),version:PORTAL_VERSION,description:prepaid+' '+prices},
    servers:[{url:origin}],paths,components:{securitySchemes:{prepaid:{type:'http',scheme:'bearer'}}},
    externalDocs:{url:origin+'/monitors'+(slug ? '/'+slug : '')},
  };
}
