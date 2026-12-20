const jobs = 'https://api.unitcostlab.com/v1/monitors/jobs';
const uuid = '[a-fA-F0-9]{8}-(?:[a-fA-F0-9]{4}-){3}[a-fA-F0-9]{12}';
const authGuide = 'Use a private Authorization header credential (Bearer token). Never paste credentials into graph fields or samples.';

export function n8nMonitor(slug: string, scenario: string, job: string) {
  const nodes: Record<string, unknown>[] = [];
  const connections: Record<string, { main: { node: string; type: 'main'; index: number }[][] }> = {};
  function add(name: string, kind: string, typeVersion: number, x: number, y: number,
               parameters: object, extra: object = {}) {
    nodes.push({
      id: 'ucl-' + (nodes.length + 1), name, type: 'n8n-nodes-base.' + kind,
      typeVersion, position: [x, y], parameters, ...extra,
    });
  }
  function chain(...names: string[]) {
    names.slice(1).forEach((node, index) => {
      connections[names[index]!] = { main: [[{ node, type: 'main', index: 0 }]] };
    });
  }
  function gate(name: string, x: number) {
    add(name, 'if', 2.2, x, 0, {
      conditions: {
        options: { typeValidation: 'strict', version: 2, caseSensitive: true, leftValue: '' },
        conditions: [{ id: 'send', leftValue: '={{ $json.send }}', rightValue: true,
          operator: { type: 'boolean', operation: 'true', singleValue: true } }],
        combinator: 'and',
      },
      options: {},
    });
  }
  function http(name: string, x: number) {
    add(name, 'httpRequest', 4.2, x, -50, {
      method: '={{ $json.method }}', url: '=' + jobs + '{{ $json.path }}',
      authentication: 'genericCredentialType', genericAuthType: 'httpHeaderAuth',
      sendBody: '={{ $json.method === "POST" }}', contentType: 'json',
      specifyBody: 'json', jsonBody: '={{ JSON.stringify($json.body || {}) }}',
      options: { timeout: 15000, redirect: { redirect: { followRedirects: false } } },
    }, { notes: authGuide, retryOnFail: false });
  }
  add('Start manually', 'manualTrigger', 1, -640, -120, {});
  add('Daily after setup', 'scheduleTrigger', 1.2, -640, 160, {
    rule: { interval: [{ field: 'days', daysInterval: 1, triggerAtHour: 9, triggerAtMinute: 0 }] },
  }, { disabled: true });
  add('Manual settings', 'code', 2, -400, -120, {
    jsCode: `// Edit public example data here. Choose example, create, status, tick or claim.
// Create exactly once. Reset to status after any manual claim.
const job = ${job};
return [{json: {job, action: 'example', authorized: false, jobId: '',
  samples: [], version: 0, acceptCredits: -1, scheduled: false}}];`,
  });
  add('Authorized data', 'code', 2, -400, 160, {
    jsCode: `// Insert a private data source after the schedule. Supply one {samples:[...]} item.
// Configure jobId and authorized here, never from the data source.
return [{json: {jobId: '', action: 'tick', authorized: false, scheduled: true,
  samples: $input.first().json.samples || []}}];`,
  });
  add('Prepare', 'code', 2, -160, 0, {
    jsCode: `const item = $input.first().json;
if (item.scheduled && item.action !== 'tick') throw Error('Only tick can be scheduled');
if (item.action === 'example') return [{json:{send:false, job:item.job}}];
if (item.action === 'create') {
  if (item.authorized !== true || item.jobId || item.job.product !== '${slug}') throw Error('Check scope and consent');
  return [{json:{send:true, path:'', method:'POST', action:'create', body:item.job}}];
}
if (!['status','tick','claim'].includes(item.action) || !(new RegExp('^${uuid}$')).test(item.jobId)) throw Error('Choose action and job');
if (item.action === 'tick' && item.authorized !== true) throw Error('Only authorized, de-identified data');
return [{json:{...item,send:true,path:'/'+item.jobId,method:'GET'}}];`,
  });
  gate('Send request', 70);
  http('Create or inspect', 300);
  add('Review state', 'code', 2, 530, 0, {
    jsCode: `const plan = $('Prepare').first().json;
const state = $input.first().json;
if (state.product !== '${slug}' || (plan.jobId && state.job_id !== plan.jobId)) throw Error('Wrong monitor');
const done = () => [{json:{send:false,state}}];
const post = (route,body) => [{json:{send:true,path:plan.path+route,method:'POST',body}}];
if (plan.action === 'claim') {
  const report = state.reports.find(r => r.version === plan.version);
  if (plan.scheduled || !Number.isSafeInteger(plan.version) || plan.version < 1 ||
      !Number.isSafeInteger(plan.acceptCredits) || plan.acceptCredits < 0 ||
      !report || report.claim_credits !== plan.acceptCredits) throw Error('Check version and confirm exact claim_credits manually');
  return post('/reports/'+plan.version+'/claim',{});
}
if (plan.action !== 'tick' || state.state !== 'active' || state.budget_slots_left < 1) return done();
if (!Array.isArray(plan.samples) || plan.samples.length > 64) throw Error('Supply a batch of at most 64 observations');
const last = Date.parse(state.last_at);
if (!Number.isFinite(last)) throw Error('Missing watermark');
const samples = plan.samples.filter(row => {
  const t = Date.parse(row.observed_at);
  if (!Number.isFinite(t) || t > Date.now()) throw Error('Check observation times');
  return t > last;
});
if (state.sample_count + samples.length > 64) throw Error('Sample cap');
return samples.length ? post('/samples',{samples}) : done();`,
  });
  gate('Upload or confirmed claim', 770);
  http('Submit once', 1020);
  add('Read first', 'stickyNote', 1, -650, -410, {
    width: 850, height: 225,
    content: `## UnitCostLab ${scenario} · ${slug}
${authGuide} Bind it to both HTTP nodes.
Start manually to see the example. Replace the input, set authorized, create once, then copy job_id to the manual and scheduled settings. Run status to see reports and claim_credits. For a paid claim set version and acceptCredits explicitly. Leave schedules off until you connect a fresh de-identified source. A schedule never claims a report.`,
  });
  chain('Start manually', 'Manual settings', 'Prepare');
  chain('Daily after setup', 'Authorized data', 'Prepare');
  chain('Prepare', 'Send request', 'Create or inspect', 'Review state', 'Upload or confirmed claim', 'Submit once');
  return {
    name: 'UnitCostLab ' + scenario + ' ' + slug, active: false, nodes, connections,
    settings: { executionOrder: 'v1', timezone: 'UTC', saveDataSuccessExecution: 'none',
      saveDataErrorExecution: 'none', saveManualExecutions: false, executionTimeout: 90 },
  };
}


// Make's HTTP v3 "Make an API Key Auth request" uses an account-local
// keychain. The importer must bind that connection after import.
export function makeMonitor(slug: string, scenario: string, job: string) {
  const designer = (x: number, y: number, name: string) => ({ designer: { x, y, name } });
  const match = (a: string, b: string, o = 'text:equal') => ({ a, o, b });
  const isJob = match('{{1.job_id}}', '^' + uuid + '$', 'text:pattern');
  const action = (name: string) => match('{{1.action}}', name);
  const consent = match('{{1.authorized}}', 'YES');
  const jobPath = '/{{1.job_id}}';
  function request(id: number, title: string, x: number, y: number, conditions: ReturnType<typeof match>[],
                   path: string, data?: string) {
    return {
      id, module: 'http:ActionSendDataAPIKeyAuth', version: 3, parameters: { handleErrors: true },
      filter: { name: title, conditions: [conditions] },
      mapper: {
        url: jobs + path, method: data === undefined ? 'get' : 'post',
        headers: [], qs: [], timeout: '15', parseResponse: true, followRedirect: false, followAllRedirects: false,
        rejectUnauthorized: true, shareCookies: false, gzip: true, serializeUrl: false, useMtls: false,
        ...(data === undefined ? {} : { bodyType: 'raw', contentType: 'application/json', data }),
      },
      metadata: designer(x, y, title),
    };
  }
  const settings = {
    action: 'example', job_id: '', authorized: 'NO', new_samples_json: '{"samples":[]}',
    version: '0', accept_credits: '-1', confirm: '',
    instructions: authGuide + ' Select the same API Key keychain for every HTTP module. Run once in example mode. Replace job_json and set authorized to YES before create. Copy job_id. Schedule only tick with fresh timestamped samples. Use status to inspect reports. For one manual claim disable scheduling and type CLAIM <job_id>/<version> into confirm, matching accept_credits.',
    job_json: job,
  };
  const routes = [
    [request(3, 'Create once', 620, -400, [action('create'), consent, match('{{1.job_id}}', '')], '', '{{1.job_json}}')],
    [request(4, 'Check versions and costs', 620, -120, [action('status'), isJob], jobPath)],
    [
      request(5, 'Check job before upload', 620, 160, [action('tick'), isJob, consent], jobPath),
      request(6, 'Upload authorized new samples', 940, 160, [
        match('{{5.data.product}}', slug), match('{{5.data.state}}', 'active'),
        match('{{5.data.job_id}}', '{{1.job_id}}'), match('{{1.new_samples_json}}', '{"samples":[]}', 'text:notequal'),
      ], jobPath + '/samples', '{{1.new_samples_json}}'),
    ],
    [
      request(7, 'Inspect manual claim', 620, 440, [
        action('claim'), isJob, match('{{1.version}}', '^[1-9][0-9]?$', 'text:pattern'),
        match('{{1.accept_credits}}', '^[0-9]{1,4}$', 'text:pattern'),
        match('{{1.confirm}}', 'CLAIM {{1.job_id}}/{{1.version}}'),
      ], jobPath),
      request(8, 'Claim only at confirmed price', 940, 440, [
        match('{{7.data.product}}', slug), match('{{7.data.job_id}}', '{{1.job_id}}'),
        match('{{first(map(7.data.reports; "claim_credits"; "version"; parseNumber(1.version)))}}', '{{1.accept_credits}}', 'number:equal'),
      ], jobPath + '/reports/{{1.version}}/claim', '{}'),
    ],
  ];
  return {
    name: 'UnitCostLab ' + scenario + ' ' + slug,
    flow: [
      {
        id: 1, module: 'util:SetVariables', version: 1, parameters: {},
        mapper: { scope: 'roundtrip', variables: Object.entries(settings).map(([name, value]) => ({ name, value })) },
        metadata: designer(0, 0, 'Start here · example / create / status / tick / claim'),
      },
      { id: 2, module: 'builtin:BasicRouter', version: 1, mapper: null,
        metadata: designer(300, 0, 'No request in example mode'), routes: routes.map(flow => ({ flow })) },
    ],
    metadata: {
      instant: false, version: 1,
      scenario: { roundtrips: 1, maxErrors: 1, autoCommit: true, sequential: true, confidential: true,
        dataloss: false, dlq: false, freshVariables: false },
      designer: { orphans: [] },
    },
  };
}
