#!/usr/bin/env tsx
/** Local export only. No channel credentials, outbound requests or platform writes. */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import server from '../../server.json' with { type: 'json' };
import { PORTAL_VERSION } from '../../src/portal/discovery.js';
import { monitorCards } from '../../src/portal/monitor-catalog.js';
import { monitorAnalysisName } from '../../src/portal/monitor-mcp.js';

const origin = 'https://api.unitcostlab.com';
const descriptions: Record<string, string> = {
  'geo-vs-seo-visibility-monitor': 'Schedule AI citation and organic ranking checks, or compare uploaded visibility snapshots.',
  'funded-hiring-velocity-monitor': 'Schedule hiring checks by domain, or compare workforce snapshots after a funding event.',
  'sec-rumor-earnings-clock': 'Schedule SEC filing and insider checks, or compare earnings and rumor snapshots.',
  'competitor-ad-angle-tracker': 'Schedule competitor ad checks by brand, or compare claims in uploaded campaign snapshots.',
  'saas-churn-trigger-digest': 'Schedule SaaS renewal risk checks by domain, or compare de-identified churn reports.',
  'patent-prior-art-timeline': 'Schedule patent searches by keyword, or compare disclosure dates in supplied evidence.',
};

export function monitorExports() {
  const files = new Map<string, string>();
  const emit = (name: string, data: unknown) => files.set(name, JSON.stringify(data, null, 2) + '\n');
  const cards = monitorCards('en');
  const listings = cards.map(card => {
    const { slug, title, credits, scenarios } = card;
    if (!descriptions[slug] || !/^[a-z0-9-]+$/.test(slug)) throw Error('Missing monitor metadata');
    const name = 'com.unitcostlab.api/' + slug;
    const websiteUrl = origin + '/monitors/' + slug;
    const url = origin + '/mcp/monitors/' + slug;
    const remote = {
      type: 'streamable-http', url, headers: [{
        name: 'Authorization', description: 'Bearer prepaid key from https://api.unitcostlab.com/pricing. Required to call tools.',
        isRequired: false, isSecret: true,
      }],
    };
    emit('mcp-registry/' + slug + '/server.json', {
      $schema: server.$schema, name, title: 'UnitCostLab — ' + title, description: descriptions[slug],
      websiteUrl, repository: server.repository, version: PORTAL_VERSION, remotes: [remote],
    });
    return {
      name, title, description: descriptions[slug], repository: server.repository.url, websiteUrl,
      remote, analysisTool: monitorAnalysisName(slug), creditsPerAnalysisOrFirstReportClaim: credits,
      scenarios: scenarios.map(s => s.id), sample: websiteUrl + '?format=json&scenario=' + scenarios[0]!.id,
    };
  });
  emit('glama-listings.json', {
    purpose: 'Directory submission worksheet. Check each remote and listing before reporting availability.',
    version: PORTAL_VERSION, aggregate: origin + '/mcp/monitors', listings,
  });

  const dir = 'apify-demo/';
  const actor = dir + '.actor/';
  const scenarios = cards.flatMap(c => c.scenarios);
  emit(dir + 'examples.json', cards);
  emit(actor + 'actor.json', {
    actorSpecification: 1, name: 'unitcostlab-monitor-examples',
    title: 'UnitCostLab Monitor Examples — SEO, Hiring, SEC, Ads, SaaS and Patents',
    description: 'Explore six monitors and eleven sample reports. Get example requests and MCP links. No UnitCostLab credits required. Apify may charge for compute or storage.',
    version: PORTAL_VERSION.split('.').slice(0, 2).join('.'), buildTag: 'latest',
    input: './input_schema.json', output: './output_schema.json', storages: { dataset: './dataset_schema.json' },
    dockerfile: '../Dockerfile', readme: './README.md',
  });
  emit(actor + 'input_schema.json', {
    schemaVersion: 1, title: 'UnitCostLab sample reports', type: 'object',
    description: 'Examples only. Do not supply credentials, custom URLs or private data.',
    properties: {
      example: {
        title: 'Example', description: 'Browse the catalog, a monitor, or one scenario.', type: 'string', editor: 'select',
        enum: ['all', ...cards.map(c => c.slug), ...scenarios.map(s => s.id)],
        enumTitles: ['All sample reports', ...cards.map(c => c.title), ...scenarios.map(s => s.id + ' — ' + s.title)],
        default: 'all',
      },
      source: {
        title: 'Source', description: 'Use bundled examples or read the selected public JSON examples over HTTPS.',
        type: 'string', editor: 'select', enum: ['bundled', 'published'],
        enumTitles: ['Bundled examples (offline)', 'Public examples (GET only)'], default: 'bundled',
      },
    },
  });
  emit(actor + 'output_schema.json', {
    actorOutputSchemaVersion: 1, title: 'Monitor examples',
    properties: {
      results: {
        type: 'string', title: 'Examples', description: 'Selected sample inputs, results and client setup links.',
        template: '{{links.apiDefaultDatasetUrl}}/items',
      },
      summary: {
        type: 'string', title: 'Run summary', description: 'Source, report count and UnitCostLab credits used.',
        template: '{{links.apiDefaultKeyValueStoreUrl}}/records/OUTPUT',
      },
    },
  });
  const columns = {
    product: 'Monitor', scenario: 'Scenario', question: 'Question', source: 'Source',
    credits_charged: 'Credits used', guide: 'Guide',
  };
  emit(actor + 'dataset_schema.json', {
    actorSpecification: 1,
    fields: {
      type: 'object', properties: Object.fromEntries(Object.entries(columns).map(([key, title]) =>
        [key, { type: key === 'credits_charged' ? 'integer' : 'string', title }])),
    },
    views: {
      overview: {
        title: 'Sample reports', transformation: { fields: Object.keys(columns) },
        display: {
          component: 'table', properties: Object.fromEntries(Object.entries(columns).map(([key, label]) =>
            [key, { label, format: key === 'credits_charged' ? 'number' : key === 'guide' ? 'link' : 'text' }])),
        },
      },
    },
  });
  return files;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  if (args.length > 1 || (args.length === 1 && args[0] !== '--check')) throw Error('Usage: export-monitors.ts [--check]');
  const check = args[0] === '--check';
  const root = fileURLToPath(new URL('../../ops/monitor-distribution/', import.meta.url));
  const files = monitorExports();
  for (const [name, text] of files) {
    const target = resolve(root, name);
    if (check) {
      if (readFileSync(target, 'utf8') !== text) throw Error('Stale monitor export: ' + name);
    } else {
      mkdirSync(dirname(target), { recursive: true });
      writeFileSync(target, text);
    }
  }
  console.log(`${check ? 'Verified' : 'Wrote'} ${files.size} monitor assets locally.`);
}
