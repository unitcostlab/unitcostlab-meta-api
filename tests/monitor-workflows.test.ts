import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { it } from 'node:test';
import { runInNewContext } from 'node:vm';
import { jobSchema, snapshot } from '../src/monitors/contracts.js';
import { monitors } from '../src/monitors/registry.js';
import { monitorWorkflow } from '../src/portal/monitor-workflows.js';

const exportsByScenario = monitors.flatMap(m => m.scenarios.map(({ id, input }) => ({
  id, product: m, input,
  python: monitorWorkflow('python', m.slug, id, input),
  n8n: JSON.parse(monitorWorkflow('n8n', m.slug, id, input)),
  make: JSON.parse(monitorWorkflow('make', m.slug, id, input)),
})));
const byId = (id: string) => exportsByScenario.find(item => item.id === id)!;
const jobId = '12345678-1234-1234-1234-123456789abc';
const status = {
  product: byId('B008').product.slug, job_id: jobId, state: 'active', latest_version: 1, budget_slots_left: 2,
  sample_count: 1, last_at: '2025-01-01T00:00:00Z', reports: [{ version: 1, claim_credits: 8 }],
};

function python(body: string, input: unknown) {
  const result = spawnSync('python3', ['-I', '-c', 'import json,sys\npayload=json.load(sys.stdin)\n' + body], {
    input: JSON.stringify(input), encoding: 'utf8', timeout: 12_000, env: { PATH: process.env.PATH },
  });
  assert.equal(result.status, 0, result.stderr);
  return JSON.parse(result.stdout);
}
function code(workflow: any, node: string, incoming = {}, plan = {}) {
  const jsCode = workflow.nodes.find((n: { name: string }) => n.name === node).parameters.jsCode;
  const data = runInNewContext('(function(){' + jsCode + '})()', {
    $input: { first: () => ({ json: incoming }) }, $: () => ({ first: () => ({ json: plan }) }),
  }, { timeout: 1000 });
  return JSON.parse(JSON.stringify(data[0].json));
}

it('all 33 downloads preserve the real input and begin without writes or credentials', () => {
  assert.equal(exportsByScenario.length, 11);
  const jobs = python(`
import contextlib,io,unittest.mock
out=[]
for script in payload:
    buffer=io.StringIO()
    with contextlib.redirect_stdout(buffer), unittest.mock.patch('urllib.request.OpenerDirector.open',side_effect=AssertionError('network disabled')):
        exec(script, {'__name__':'__main__'})
    out.append(json.loads(buffer.getvalue()))
print(json.dumps(out))
`, exportsByScenario.map(e => e.python));
  for (const [i, { id, product, input, n8n, make }] of exportsByScenario.entries()) {
    const job = jobs[i];
    assert.equal(job.product, product.slug);
    assert.deepEqual(job.input, JSON.parse(JSON.stringify(input)), id);
    assert.equal(job.report_mode, 'changes_only');
    assert.ok(job.max_credits >= product.credits);
    jobSchema.parse(job);
    assert.ok(snapshot(product, job.input, [], Date.parse('2031-01-01')).count > 0);
    assert.equal(n8n.active, false);
    const offline = code(n8n, 'Prepare', code(n8n, 'Manual settings'));
    assert.deepEqual(offline, { send: false, job });
    assert.ok(n8n.nodes.find((n: any) => n.type.endsWith('scheduleTrigger')).disabled);
    const settings = Object.fromEntries(make.flow[0].mapper.variables.map((v: any) => [v.name, v.value]));
    assert.equal(settings.action, 'example');
    assert.equal(settings.authorized, 'NO');
    assert.deepEqual(JSON.parse(settings.job_json), job);
    for (const route of make.flow[1].routes) {
      assert.ok(route.flow[0].filter.conditions[0].some((c: any) => c.a === '{{1.action}}' && c.b !== 'example'));
      for (const step of route.flow) {
        assert.ok(step.mapper.url.startsWith('https://api.unitcostlab.com/v1/monitors/jobs'));
        assert.equal(step.mapper.followRedirect, false);
      }
    }
    assert.doesNotMatch(JSON.stringify([n8n, make]), /ama_live_|[?&](token|key)=/);
  }
  assert.throws(() => monitorWorkflow('make', 'abc', 'B001', { samples: ['{{1.private}}'] }));
});

it('n8n selects only newer observations and prevents unapproved or scheduled charges', () => {
  const { n8n } = byId('B008');
  const settings = code(n8n, 'Manual settings');
  const prepare = (action: string, values = {}) => code(n8n, 'Prepare', { ...settings, action, ...values });
  assert.throws(() => prepare('create'), /consent/);
  assert.equal(prepare('create', { authorized: true }).body.product, status.product);
  assert.throws(() => prepare('claim', { jobId, scheduled: true }), /scheduled/);
  const plan = prepare('claim', { jobId, version: 1 });
  assert.throws(() => code(n8n, 'Review state', status, plan), /claim_credits/);
  const claim = code(n8n, 'Review state', status, { ...plan, acceptCredits: 8 });
  assert.equal(claim.path, '/' + jobId + '/reports/1/claim');
  const row = { observed_at: '2025-01-02T00:00:00Z' };
  const tick = prepare('tick', { jobId, scheduled: true, authorized: true, samples: [{ observed_at: status.last_at }, row] });
  assert.deepEqual(code(n8n, 'Review state', status, tick).body, { samples: [row] });
  assert.equal(code(n8n, 'Review state', { ...status, state: 'paused' }, tick).send, false);
});

it('Python uses fixed origins, no token forwarding, a monotonic tick and exact per-version approval', () => {
  const result = python(String.raw`
import types
s={}
exec(payload['script'],s)
actions=[]
def api(path,data=None):
    actions.append([path,data])
    return payload['state']
s['api']=api
s['load']=lambda file: s['EXAMPLE'] if file=='config' else {'samples':[{'observed_at':'2024-02-01T00:00:00Z'},{'observed_at':'2025-01-02T00:00:00Z'}]}
def run(action,**opts):
    return s['run'](types.SimpleNamespace(action=action,job=payload['state']['job_id'],**opts))
def fail(fn):
    try:fn()
    except ValueError:return
    raise AssertionError('Expected error')
fail(lambda:run('create',authorized=False))
run('create',authorized=True,config='config')
run('tick',authorized=True,samples='batch',source=None)
fail(lambda:run('claim',version=1,accept_credits=7))
run('claim',version=1,accept_credits=8)
print(json.dumps(actions))
`, { script: byId('B008').python, state: status });
  assert.equal(result.length, 6);
  assert.equal(result[0][1].product, status.product);
  assert.deepEqual(result[2], ['/' + jobId + '/samples', { samples: [{ observed_at: '2025-01-02T00:00:00Z' }] }]);
  assert.deepEqual(result[5], ['/' + jobId + '/reports/1/claim', {}]);
});

it('operator feeds project only approved fields and fail closed on missing coverage', () => {
  const result = python(String.raw`
import os
def setup(script):
    scope={}
    exec(script,scope)
    return scope
def reject(fn):
    try: fn()
    except ValueError: return
    raise AssertionError('Expected failure')
def gh(url,headers,**kw):
    assert url=="https://boards-api.greenhouse.io/v1/boards/field/jobs" and 'Authorization' not in headers
    return {'jobs':[{'id':101,'internal_job_id':'A1','location':{'name':'City'},'extra':'PRIVATE'}],'meta':{'total':1}}
g=setup(payload['gh'])
g['fetch']=gh
target=g['EXAMPLE']['input']
cfg={'board_id':'field','location_regions':{'City':['US-VA']}}
reject(lambda:g['greenhouse'](dict(cfg,board_id='http://localhost'),target))
reject(lambda:g['greenhouse'](dict(cfg,location_regions={'Other':['US-VA']}),target))
projected=g['greenhouse'](cfg,target)
def filings(url,headers,**kw):
    assert url=='https://data.sec.gov/submissions/CIK0001000001.json' and 'Authorization' not in headers
    return {'cik':'1000001','filings':{'recent':{'accessionNumber':['0001000001-26-000099'],'reportDate':['2026-03-31'],'form':['10-Q'],'items':[''],'acceptanceDateTime':['2026-05-01T18:00:00Z']}}}
e=setup(payload['sec'])
e['fetch']=filings
source={'cik':'1000001','quarter_by_period_end':{'2026-03-31':'2026-Q1'}}
data=e['EXAMPLE']['input']
os.environ['SEC_USER_AGENT']='Unit test contact@example.com'
reject(lambda:e['sec'](dict(source,cik='0001999999'),data,None))
assert e['sec'](source,data,e['timestamp']("2026-05-02T00:00:00Z")) is None
print(json.dumps([projected,e['sec'](source,data,None)]))
`, { gh: byId('B010').python, sec: byId('B046').python });
  assert.doesNotMatch(JSON.stringify(result), /PRIVATE/);
  assert.equal(result[1].samples[0].coverage_complete, false);
  for (const [i, id] of ['B010', 'B046'].entries()) {
    const scenario = byId(id);
    const parsed = scenario.product.schema.safeParse({ ...scenario.input, samples: result[i].samples });
    assert.ok(parsed.success, JSON.stringify(parsed.error));
  }
});


it('timer credentials stay on the API origin, bounded reads back off and writes are not retried', () => {
  const result = python(String.raw`
import io, os, pathlib, tempfile, urllib.error
from unittest.mock import patch
s={}
exec(payload,s)
def blocked(fn):
    try: fn()
    except s['WorkflowError']:return
    raise AssertionError('Expected bounded error')
seen=[]
def open_mock(request, timeout):
    seen.append((request.full_url,request.get_header('Authorization'),timeout))
    if len(seen) in (1,3):
        raise urllib.error.HTTPError(request.full_url,429,'limit',{'Retry-After':'2'},io.BytesIO(b'{}'))
    return io.BytesIO(b'{"ok":true}')
assert s['NoRedirect']().redirect_request(None,None,None,None,None,None) is None
with tempfile.TemporaryDirectory() as d, patch.object(s['CLIENT'],'open',side_effect=open_mock), patch('time.sleep') as delay:
    os.environ['CREDENTIALS_DIRECTORY']=d
    pathlib.Path(d,'UNITCOSTLAB_API_KEY').write_text('ama_live_OFFLINE_FIXTURE')
    s['api']('')
    blocked(lambda:s['api']('',{}))
    assert len(seen)==3 and delay.call_count==1 and delay.call_args.args==(2,)
    assert all(url==s['API'] and auth=='Bearer ama_live_OFFLINE_FIXTURE' and timeout==15 for url,auth,timeout in seen)
    blocked(lambda:s['read_json'](io.BytesIO(b'[]'),1))
    blocked(lambda:s['api']('',{'samples':['x'*65536]}))
    assert len(seen)==3
print(json.dumps({'attempts':len(seen)}))
`, byId('B001').python);
  assert.deepEqual(result, { attempts: 3 });
});
