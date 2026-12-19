import assert from 'node:assert/strict';
import {webCrossborder} from './index.mjs';
import {webLimiter} from './index.mjs';
import {webPayment} from './index.mjs';
import {webSeo} from './index.mjs';
import {webGeo} from './index.mjs';
import {webMarkdown} from './index.mjs';

{ assert(webCrossborder.evaluateTaxFreeAndCustoms({standardTaxIncluded:5500,standardRate:0.1,minThreshold:5000}).thresholdMet); }
{ const gate=webLimiter.createBoundedRateLimiter({windowMs:2000,maxHits:1});
assert.equal(gate.check('a',0).allowed,true);
assert.equal(gate.check('a',1).retryAfterSec,2);
assert.equal(gate.check('a',2000).allowed,true); }
{ const s='vault-secret-at-least-16-chars'; const t=webPayment.signVaultDownloadToken({orderNo:'O1',filename:'a.zip',secret:s,ip:'198.51.100.1',nowSec:100}); assert(webPayment.verifyVaultDownloadToken(t.token,{secret:s,ip:'198.51.100.9',nowSec:120}).ok); }
{ assert(webSeo.sitemap('https://site.example',['/a?b=1&c=2']).includes('&amp;'));
assert.throws(()=>webSeo.sitemap('https://site.example',['//else.example/'])); }
{ const rt=webGeo.createLocaleRouter({origin:'https://site.example',locales:[{code:'en',hreflang:'en',prefix:''},{code:'de',hreflang:'de-DE',prefix:'/de'}]}); assert(rt.renderHreflangTags('/calc','de').includes('hreflang="x-default"')); }
{ assert(webMarkdown.wantsMarkdown('text/markdown, text/html;q=0.7'));
assert(!webMarkdown.wantsMarkdown('text/markdown;q=0.5,text/html')); }
console.log('Node 本地接线通过');
