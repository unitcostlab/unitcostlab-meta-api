import { createHash } from 'node:crypto';
import type { Env, Hono } from 'hono';
import { webGeo, webMarkdown } from '../../workbench_kit/index.mjs';
import type { AppRuntime } from '../core/runtime.js';
import { recipeDetails } from '../monitors/recipe.js';
import { pageLocale, pagePath, type Locale } from './locales/index.js';
import { monitorCards } from './monitor-catalog.js';
import { monitorLinks, monitorMarkdown, monitorOpenApi } from './monitor-discovery.js';
import { registerMonitorMcp } from './monitor-mcp.js';
import { monitorWorkflow } from './monitor-workflows.js';
import { MONITOR_CSS, MONITOR_JS, renderMonitorView } from './monitor-view.js';
import { renderShell } from './render.js';
import { PORTAL_ASSET_VERSION } from './assets.js';

export interface MonitorDiscovery {
  openApiDoc: Record<string, unknown>;
  monidManifest: Record<string, unknown>;
}

type Respond = (html:string, locale:Locale, cache:string, headers?:Record<string,string>)=>Response;
const version = createHash('sha256').update(MONITOR_CSS).update(MONITOR_JS).digest('hex').slice(0,12);
const formats = ['python','n8n','make'] as const;

export function registerMonitorPages<E extends Env>(app: Hono<E>, runtime: AppRuntime, origin: string, respond: Respond, discovery:MonitorDiscovery) {
  const links = monitorLinks(origin);
  // Keep the synchronous catalogs and settlement methods intact. Monitors use a separate prepaid contract.
  discovery.openApiDoc['x-unitcostlab-monitors'] = links;
  discovery.monidManifest['x-unitcostlab-monitors'] = { ...links, gateway:'direct_prepaid_only' };
  registerMonitorMcp(app,runtime);
  app.get('/openapi/monitors.json', c => c.json(monitorOpenApi(origin)));
  app.get('/monitors/:slug/openapi.json', c => {
    const slug = c.req.param('slug');
    return monitorCards('en').some(m=>m.slug === slug) ? c.json(monitorOpenApi(origin,slug)) : c.notFound();
  });
  for (const [file, content, type] of [['monitors.js', MONITOR_JS, 'text/javascript'],['monitors.css', MONITOR_CSS,'text/css']] as const) {
    app.get('/assets/'+file, c => new Response(content, {headers:{
      'Content-Type':type+'; charset=utf-8', 'X-Content-Type-Options':'nosniff',
      'Cache-Control':c.req.query('v')===version ? 'public, max-age=31536000, immutable' : 'no-cache',
    }}));
  }
  app.get('/monitors/:slug/workflows/:format', c=>{
    const entry = monitorCards('en').find(m=>m.slug===c.req.param('slug'));
    const format = formats.find(f=>f===c.req.param('format'));
    const scenario = c.req.query('scenario');
    const sample = scenario === undefined ? entry?.scenarios[0] : entry?.scenarios.find(s=>s.id===scenario);
    if (!entry || !format || !sample || (c.req.queries('scenario')?.length ?? 0)>1) return c.notFound();
    const file = entry.slug+'-'+sample.id+'-'+format+(format==='python'?'.py':'.json');
    return new Response(monitorWorkflow(format,entry.slug,sample.id,sample.input),{headers:{
      'Content-Disposition':'attachment; filename="'+file+'"','X-Content-Type-Options':'nosniff',
      'Content-Type':(format==='python'?'text/x-python':'application/json')+'; charset=utf-8','Cache-Control':'no-cache',
    }});
  });
  app.get('/monitors/:slug', c=>{
    const locale = pageLocale(c.req.query('lang'));
    const entry = monitorCards(locale).find(m=>m.slug===c.req.param('slug'));
    if (!entry) return c.notFound();
    const path = '/monitors/'+entry.slug;
    const id = c.req.query('scenario');
    const sample = id === undefined ? entry.scenarios[0] : entry.scenarios.find(s=>s.id===id);
    if (!sample || (c.req.queries('scenario')?.length ?? 0)>1) return c.json({error:'UNKNOWN_SCENARIO',charged:false},404);
    const url = origin+pagePath(path,locale);
    const {title,summary,credits,slug} = entry;
    const recipe = recipeDetails(slug);
    if (c.req.query('format')==='json') {
      c.header('Cache-Control','no-cache');
      return c.json({slug,title,summary,credits,recipe,charged:false,scenario:sample,openapi:origin+path+'/openapi.json',mcp:origin+'/mcp'+path});
    }
    const jsonLdScript = webGeo.renderJsonLdScript([{
      '@context':'https://schema.org','@type':'WebApplication',url,name:title,description:summary,
      inLanguage:locale,applicationCategory:'BusinessApplication',operatingSystem:'Web',
      offers:[{ '@type':'Offer',name:'Snapshot analysis',priceCurrency:'USD',price:(credits/100).toFixed(2) },
        ...(recipe ? [{ '@type':'Offer',name:recipe.id + ' per successful check',priceCurrency:'USD',price:recipe.price_usd.toFixed(2) }] : [])],
    }]);
    const html = renderShell({
      runtime,locale,title:title+' · UnitCostLab',description:summary,canonicalPath:path,activeNav:'tools',
      switchPath:path+(id?'?scenario='+id:''),jsonLdScript,mainHtml:renderMonitorView(entry,locale,id),
      extraStyles:`<link rel="stylesheet" href="/assets/monitors.css?v=${version}">`,
      extraScripts:`<script defer src="/assets/portal.js?v=${PORTAL_ASSET_VERSION}"></script>
        <script defer src="/assets/monitors.js?v=${version}"></script>`,
    });
    return webMarkdown.negotiate(c.req.raw,respond(html,locale,'no-cache',{'Referrer-Policy':'no-referrer'}),{
      isPublic:true,markdown:()=>monitorMarkdown(origin,[entry])+'\n\nFree example '+sample.id+'\n\n'+JSON.stringify(sample,null,2),
    });
  });
}
