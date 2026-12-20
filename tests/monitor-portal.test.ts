import assert from 'node:assert/strict';
import { after, describe, it } from 'node:test';
import { AjvJsonSchemaValidator } from '@modelcontextprotocol/sdk/validation/ajv';
import type { JsonSchemaType } from '@modelcontextprotocol/sdk/validation';
import { createAppRuntime } from '../src/core/runtime.js';
import { createHttpApp } from '../src/shells/http-server.js';
import { monitors } from '../src/monitors/registry.js';
import { monitorAnalysisName } from '../src/portal/monitor-mcp.js';
import { locales, pagePath } from '../src/portal/locales/index.js';
import { monitorCards } from '../src/portal/monitor-catalog.js';

process.env.LOG_SILENT = '1';
describe('monitor directory, search, reports and integration contracts', () => {
  const base='https://api.unitcostlab.com';
  const runtime=createAppRuntime({configOverrides:{ledgerDbPath:':memory:', publicBaseUrl:base}});
  after(()=>runtime.close());
  const app=createHttpApp(runtime);
  const read=async(path:string,accept='text/html')=>app.request(path,{headers:{accept}});
  const json=async(path:string)=>{
    const res=await read(path,'application/json');
    assert.equal(res.status,200,path);
    return res.json() as Promise<any>;
  };
  it('indexes 50 recipes, 16 official tools and six monitors in four locales', async()=>{
    const root=await json('/');
    assert.equal(root.product_count,72);
    assert.equal(root.scenario_count,78);
    const data=await json('/tools?format=json');
    assert.equal(data.matches.length,16);
    assert.equal(data.recipes.length,50);
    assert.equal(data.monitors.length,6);
    assert.equal(data.totalProducts,72);
    assert.equal((await json('/tools?kind=sync&format=json')).totalProducts,16);
    assert.equal((await json('/monitors?format=json')).totalProducts,6);
    const underBudget=await json('/monitors?format=json&max_credits=1');
    assert.equal(underBudget.minimumCredits,6);
    assert.equal(underBudget.overBudget,6);
    assert.equal((await json('/tools?format=json&max_credits=0')).overBudget,72);
    assert.equal((await json('/tools?kind=sync&format=json&max_credits=0')).overBudget,16);
    const text = (path:string) => read(path).then(r=>r.text());
    const [html,docs,prices]=await Promise.all([text('/tools'),text('/docs'),text('/pricing')]);
    assert.match(docs,/\/mcp\/monitors/);
    assert.match(docs,/\/openapi\/monitors\.json/);
    assert.equal((html.match(/class="monitor-row"/g)||[]).length,6);
    for (const m of monitors) assert.ok(prices.includes('/monitors/'+m.slug));
    for (const lang of locales) for(const m of monitorCards(lang)) {
      const path='/monitors/'+m.slug;
      const res=await read(pagePath(path,lang));
      const text=await res.text();
      assert.equal(res.headers.get('content-language'),lang);
      assert.equal(res.headers.get('referrer-policy'),'no-referrer');
      assert.doesNotMatch(text,/ style="|>undefined<|>NaN</);
      assert.match(text,/monitors\.js\?v=/);
      assert.ok(text.includes(`rel="canonical" href="${base}${pagePath(path,lang)}"`));
      for(const l of locales) assert.ok(text.includes(`hreflang="${l}" href="${base}${pagePath(path,l)}"`));
      const found=await json('/tools?format=json&q='+encodeURIComponent(m.title));
      assert.ok(found.monitors.some((r: { slug:string })=>r.slug===m.slug),m.title);
    }
    for (const [term,slug] of [['竞品广告监测','competitor-ad-angle-tracker'],['專利','patent-prior-art-timeline'],['KI-Zitate','geo-vs-seo-visibility-monitor'],['B008','saas-churn-trigger-digest']]) {
      const filtered=await json('/tools?format=json&q='+encodeURIComponent(term!));
      assert.equal(filtered.monitors[0].slug,slug);
      assert.equal((await json('/tools?format=json&max_credits=4&q='+encodeURIComponent(term!))).monitors.length,0);
    }
    const linked=await (await read('/tools/shopify-catalog-diff?lang=zh-Hans')).text();
    assert.ok(linked.includes('/monitors/competitor-ad-angle-tracker?lang=zh-Hans'));
  });
  it('exposes valid workflows and matching free reports, and rejects unknown scenario/format pairs',async()=>{
    const first='/monitors/'+monitors[0]!.slug;
    for(const path of [first+'?scenario=B008',first+'?scenario=B001&scenario=B001', first+'/workflows/env',first+'/workflows/python?scenario=B008','/monitors/missing']) {
      assert.equal((await read(path)).status,404,path);
    }
    const web=await json('/.well-known/webmcp.json');
    const validator=new AjvJsonSchemaValidator();
    let tested=0;
    for(const m of monitors) {
      const path='/monitors/'+m.slug;
      const tool=web.tools.find((v:{name:string})=>v.name===monitorAnalysisName(m.slug));
      const valid=validator.getValidator(tool.inputSchema as JsonSchemaType);
      assert.equal(tool.endpoint,'/v1/monitors/preview');
      for(const sample of m.scenarios) {
        const body={product:m.slug,input:sample.input};
        assert.equal(valid(body).valid,true,sample.id);
        assert.equal(valid({...body,product:'not-this-product'}).valid,false);
        const data=await json(path+'?format=json&scenario='+sample.id);
        assert.equal(data.charged,false);
        assert.equal(data.scenario.id,sample.id);
        assert.deepEqual(data.scenario.result,JSON.parse(JSON.stringify(m.analyze(m.schema.parse(sample.input)))));
        for (const format of ['python','n8n','make']) {
          const download=await read(path+'/workflows/'+format+'?scenario='+sample.id);
          assert.equal(download.status,200);
          assert.match(download.headers.get('content-disposition')!,/^attachment/);
          const text=await download.text();
          if(format!=='python') assert.ok(JSON.parse(text));
          assert.doesNotMatch(text,/ama_live_[0-9A-Za-z]{12}/);
        }
        tested++;
      }
    }
    assert.equal(tested,11);
  });
  it('keeps per-monitor OpenAPI and every discovery channel in sync',async()=>{
    const spec=await json('/openapi/monitors.json');
    const root=await json('/openapi.json');
    const monid=await json('/monid-connector.json');
    const llms=await (await read('/llms.txt')).text();
    const docs=await (await read('/monitors','text/markdown')).text();
    assert.equal(monid['x-unitcostlab-monitors'].gateway,'direct_prepaid_only');
    assert.equal(root['x-unitcostlab-monitors'].products.length,6);
    assert.equal(Object.keys(spec.paths['/v1/monitors/preview'].post.requestBody.content['application/json'].examples).length,11);
    const jobs=spec.paths['/v1/monitors/jobs'].post.requestBody.content['application/json'];
    assert.equal(Object.keys(jobs.examples).length,17);
    const valid = new AjvJsonSchemaValidator().getValidator(jobs.schema);
    const catalog = await json('/v1/monitors');
    for(const m of monitors) {
      assert.ok(llms.includes('/monitors/'+m.slug));
      assert.ok(docs.includes('/monitors/'+m.slug));
      const detail=await json('/monitors/'+m.slug+'/openapi.json');
      const recipe = catalog.products.find((p:{slug:string})=>p.slug===m.slug).recipe;
      const example = jobs.examples[recipe.id].value;
      assert.deepEqual(example,recipe.job_example);
      assert.equal(valid(example).valid,true,recipe.id);
      assert.equal(valid({...example,confirm_credits:m.credits}).valid,false);
      assert.equal(valid({...example,source:undefined}).valid,false);
      assert.ok(llms.includes(recipe.id+' · POST /v1/monitors/jobs'));
      const single = detail.paths['/v1/monitors/jobs'].post.requestBody.content['application/json'];
      assert.deepEqual(single.examples[recipe.id].value,example);
      assert.equal(Object.keys(single.examples).length,m.scenarios.length+1);
      for (const scenario of m.scenarios) assert.ok(valid(jobs.examples[scenario.id].value).valid);
      const op=detail.paths['/v1/monitors/preview'].post;
      assert.equal(op.requestBody.content['application/json'].schema.properties.product.const,m.slug);
    }
  });
});
