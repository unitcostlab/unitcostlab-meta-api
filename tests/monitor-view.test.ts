import assert from 'node:assert/strict';
import { Script } from 'node:vm';
import { describe, it } from 'node:test';
import { parseDocument, DomUtils } from 'htmlparser2';
import { locales, pagePath } from '../src/portal/locales/index.js';
import { monitorCards } from '../src/portal/monitor-catalog.js';
import { monitorRecipe } from '../src/monitors/recipe.js';
import { MONITOR_CSS, MONITOR_JS, renderMonitorView } from '../src/portal/monitor-view.js';

function readView(html: string) {
  const tree = parseDocument(html);
  const byId = (id: string) => {
    const node = DomUtils.getElementById(id, tree);
    assert.ok(node, id);
    return node;
  };
  const code = (id: string) => {
    const pre = DomUtils.getElementsByTagName('pre', byId('mv-' + id))[0];
    assert.ok(pre, id);
    return DomUtils.textContent(pre);
  };
  return { tree, byId, code };
}

describe('Monitor report workspace', () => {
  it('serves all eleven real reports and executable request examples in each language without a browser or paid calls', () => {
    for (const lang of locales) {
      const cards = monitorCards(lang);
      assert.equal(cards.length, 6);
      assert.equal(cards.flatMap(entry => entry.scenarios).length, 11);
      for (const entry of cards) for (const sample of entry.scenarios) {
        const html = renderMonitorView(entry, lang, sample.id);
        const { tree, byId, code } = readView(html);
        const path = '/monitors/' + entry.slug;
        assert.equal(DomUtils.getElementsByTagName('h1', tree).length, 1);
        assert.equal(html.match(/ data-subject\b/g)?.length, 1);
        assert.equal(DomUtils.getElementsByTagName('dd', tree).length, 3, sample.id);
        assert.equal(DomUtils.getElementsByTagName('time', tree).length, 2, sample.id);
        assert.deepEqual(JSON.parse(code('input')), sample.input);
        assert.deepEqual(JSON.parse(code('result')), JSON.parse(JSON.stringify(sample.result)));
        const curl = code('curl');
        assert.ok(curl.includes('/v1/monitors/preview'));
        assert.ok(curl.includes('Authorization: Bearer ${UNITCOSTLAB_API_KEY:?}'));
        assert.ok(curl.includes('Idempotency-Key: ${REQUEST_ID:?}'));
        const body = curl.split("<<'UCL_PAYLOAD'\n")[1]?.split('\nUCL_PAYLOAD')[0];
        assert.ok(body);
        assert.deepEqual(JSON.parse(body), {product: entry.slug, input: sample.input});
        const links = DomUtils.getElementsByTagName('a', tree);
        assert.equal(DomUtils.textContent(byId('mv-endpoint')), 'https://api.unitcostlab.com/mcp' + path);
        assert.ok(links.some(a => a.attribs.href === path + '/openapi.json'));
        assert.equal(byId('mv-copy').attribs['data-copy-target'], 'mv-source-input');
        const selected = links.filter(a => a.attribs['aria-current'] === 'page');
        assert.equal(selected.length, 1);
        assert.equal(selected[0]!.attribs.href, pagePath(path + '?scenario=' + sample.id, lang));
        assert.notEqual(DomUtils.textContent(selected[0]!), sample.id);
        for (const name of ['n8n', 'make', 'python']) {
          assert.ok(links.some(a => a.attribs.href === path + '/workflows/' + name + '?scenario=' + sample.id));
        }
        const copy = JSON.parse(DomUtils.textContent(byId('mv-locale')));
        assert.ok(copy.charge.includes(String(entry.credits)));
        assert.equal(byId('mv-key').attribs.type, 'password');
        assert.equal(byId('mv-key').attribs.autocomplete, 'off');
        assert.equal(byId('mv-budget').attribs.min, String(entry.credits));
        assert.equal(byId('mv-budget').attribs.max, '1000');
        assert.equal(byId('mv-changes').attribs.checked, '');
        assert.equal(byId('mv-live').attribs.hidden, '');
        assert.equal(byId('mv-confirmation').attribs.hidden, '');
        const recipe = monitorRecipe(entry.slug)!;
        assert.equal(byId('mv-recipe').attribs['data-price'], String(recipe.creditsPerCall));
        assert.deepEqual(JSON.parse(byId('mv-target').attribs.placeholder!), recipe.inputExample);
        assert.ok(copy.automaticRate.includes(String(recipe.creditsPerCall)));
        assert.doesNotMatch(html, / style=| on(?:click|submit|change)=|ama_live_[A-Za-z0-9]/);
      }
    }
  });

  it('keeps markup inside scenario titles and data inert and ignores unknown scenario selectors', () => {
    const card = monitorCards('en')[0]!;
    const poison = '</pre><script>window.test=true</script>';
    const scenarios = [{id:'B001', title:poison, input:{ samples:[], text:poison }, result:{ example:poison }}];
    const { tree, code } = readView(renderMonitorView({...card, title:poison, summary:poison, scenarios}, 'en', poison));
    const scripts = DomUtils.getElementsByTagName('script', tree);
    assert.equal(scripts.length, 1);
    assert.equal(scripts[0]!.attribs.type, 'application/json');
    assert.equal(JSON.parse(code('input')).text, poison);
    assert.equal(JSON.parse(code('result')).example, poison);
  });

  it('loads a standalone client with no persistent credential store', () => {
    assert.doesNotThrow(() => new Script(MONITOR_JS));
    assert.doesNotMatch(MONITOR_JS, /\b(?:localStorage|sessionStorage|indexedDB)\b|document\.cookie|innerHTML|sendBeacon/);
    assert.match(MONITOR_JS, /Idempotency-Key/);
    assert.match(MONITOR_JS, /pagehide/);
    assert.match(MONITOR_CSS, /#mv-tab-result:checked/);
  });
});
