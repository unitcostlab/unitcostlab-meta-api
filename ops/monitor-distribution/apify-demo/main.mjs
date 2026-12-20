import { pathToFileURL } from 'node:url';
import products from './examples.json' with { type: 'json' };

const origin = 'https://api.unitcostlab.com';
const all = products.flatMap(card => card.scenarios.map(scenario => ({ card, scenario })));

async function readJSON(res, limit, empty) {
  if (empty && res.ok && !res.body) return empty;
  if (!res.ok || !res.body) throw Error('Cannot read JSON. HTTP ' + res.status);
  const chunks = [];
  let size = 0;
  for await (const chunk of res.body) {
    size += chunk.byteLength;
    if (size > limit) throw Error('Input exceeds size limit.');
    chunks.push(chunk);
  }
  const text = Buffer.concat(chunks).toString('utf8');
  return empty && !text.trim() ? empty : JSON.parse(text);
}

async function exampleRow({ card, scenario }, source, request) {
  const { slug } = card;
  const url = origin + '/monitors/' + slug;
  const sampleUrl = url + '?format=json&scenario=' + scenario.id;
  let selected = scenario;
  let price = card.credits;
  if (source === 'published') {
    // Public examples only. No caller-defined address, redirects, cookies or authorization.
    const res = await request(sampleUrl, {
      method: 'GET', headers: { accept: 'application/json' }, redirect: 'error', credentials: 'omit',
      signal: AbortSignal.timeout(8_000),
    });
    const response = await readJSON(res, 192 * 1024);
    if (response?.charged !== false || response.slug !== slug || response.scenario?.id !== scenario.id ||
      !Number.isSafeInteger(response.credits) || response.credits < 1 || typeof response.scenario.title !== 'string' ||
      !response.scenario.input || !response.scenario.result) throw Error('Unexpected public sample.');
    selected = response.scenario;
    price = response.credits;
  }
  const monitor = origin + '/mcp/monitors/' + slug;
  return {
    product: card.title, slug, scenario: scenario.id, question: selected.title, source,
    charged: false, credits_charged: 0, sample_input: selected.input, sample_result: selected.result,
    guide: url + '?scenario=' + scenario.id,
    free_get: sampleUrl, mcp_url: monitor,
    mcp_discovery: { jsonrpc: '2.0', id: 1, method: 'tools/list', params: {} },
    analysis_tool: 'analyze_' + slug.replaceAll('-', '_'),
    paid_analysis_credits: price, rest_preview: origin + '/v1/monitors/preview',
    rest_body_example: { product: slug, input: selected.input },
    notice: 'An actual preview or first report claim costs prepaid credits. This example performs neither.',
  };
}

export async function runDemo(input = {}, request = fetch) {
  if (!input || typeof input !== 'object' || Array.isArray(input) ||
      Object.keys(input).some(k => !['example', 'source'].includes(k))) {
    throw Error('Choose an example and source only. Do not supply credentials or data.');
  }
  const { example = 'all', source = 'bundled' } = input;
  if (source !== 'bundled' && source !== 'published') throw Error('Unknown sample source.');
  const chosen = all.filter(({ card, scenario }) => example === 'all' || card.slug === example || scenario.id === example);
  if (!chosen.length) throw Error('Unknown example.');
  const rows = [];
  // At most eleven allowlisted public examples, with at most three concurrent reads.
  for (let i = 0; i < chosen.length; i += 3) {
    rows.push(...await Promise.all(chosen.slice(i, i + 3).map(item => exampleRow(item, source, request))));
  }
  return { rows, summary: { source, reports: rows.length, products: new Set(rows.map(row => row.slug)).size,
    charged: false, credits_charged: 0, platform_costs: 'Apify may charge for compute and storage.' } };
}

export async function runApify(env = process.env, request = fetch) {
  const store = env.ACTOR_DEFAULT_KEY_VALUE_STORE_ID || env.APIFY_DEFAULT_KEY_VALUE_STORE_ID;
  const dataset = env.ACTOR_DEFAULT_DATASET_ID || env.APIFY_DEFAULT_DATASET_ID;
  const token = env.APIFY_TOKEN;
  const valid = id => typeof id === 'string' && /^[a-zA-Z0-9_-]{1,128}$/.test(id);
  if (!valid(store) || !valid(dataset) || !token) throw Error('Missing Apify storage configuration.');
  // The platform token is confined to the default Apify stores, even if another API base is supplied.
  const storage = async (path, method, data) => {
    const response = await request('https://api.apify.com/v2/' + path, {
      method, headers: { authorization: 'Bearer ' + token, 'content-type': 'application/json' },
      redirect: 'error', signal: AbortSignal.timeout(12_000), body: JSON.stringify(data),
    });
    // An Actor started without an INPUT record uses the same offline defaults as {}.
    if (method === 'GET' && response.status === 404) {
      await response.body?.cancel();
      return null;
    }
    if (!response.ok) throw Error('Apify storage HTTP ' + response.status);
    return response;
  };
  const records = 'key-value-stores/' + store + '/records/';
  const record = await storage(records + 'INPUT', 'GET');
  const input = record ? await readJSON(record, 4096, {}) : {};
  const { rows, summary } = await runDemo(input, request);
  const saved = await storage('datasets/' + dataset + '/items', 'POST', rows);
  await saved.body?.cancel();
  const output = await storage(records + 'OUTPUT', 'PUT', summary);
  await output.body?.cancel();
  return summary;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const local = process.env.APIFY_IS_AT_HOME !== '1' &&
      !process.env.ACTOR_DEFAULT_DATASET_ID && !process.env.APIFY_DEFAULT_DATASET_ID;
    const result = local ? await runDemo(JSON.parse(process.argv[2] || '{}')) : await runApify();
    process.stdout.write(JSON.stringify(result) + '\n');
  } catch {
    console.error('Monitor example unavailable. Use one listed example and a valid source. Check platform storage if running on Apify.');
    process.exitCode = 1;
  }
}
