// Use published sample payloads, never an account or a billable HTTP request.
const task = await taskSpace(SPACE);
console.log('spaceId', task.spaceId);
const page = await task.newPage();
try {
  await page.cdp('Network.setCacheDisabled', { cacheDisabled: true });
  await page.goto('https://api.unitcostlab.com/', { timeout: 30000 });
  const checks = await page.evaluate(async () => {
    const el = id => document.getElementById(id);
    const data = JSON.parse(el('portal-presets-data').textContent);
    const form = el('live-try-form');
    const picker = el('preset-select');
    const route = el('live-endpoint');
    const summary = el('live-decision');
    const run = el('live-run');
    const select = (control, value) => {
      control.value = value;
      control.dispatchEvent(new Event('change', { bubbles: true }));
    };
    const pick = id => picker ? select(picker, id) : el('preset-' + id).click();
    const assert = (ok, label) => { if (!ok) throw new Error(label); };
    const original = window.fetch;
    const cases = [
      ['compliance-guard', 'check_us_product_compliance', 'Product review'],
      ['supplier-audit', 'audit_china_supplier', 'Supplier'],
      ['cert-lab-verify', 'verify_product_cert_and_lab', 'Certificate review'],
    ];
    const records = [];
    let next;
    form.addEventListener('submit', ev => ev.preventDefault());
    window.fetch = async (url, init) => {
      records.push({ url, body: init.body, key: init.headers['Idempotency-Key'] });
      return next();
    };
    el('shipment').open = true;
    el('live-api-key').value = 'example-only';
    const submit = async respond => {
      next = respond;
      const index = records.length;
      form.requestSubmit();
      assert(records.length === index + 1 && run.disabled, 'Expected one request and a disabled submit button');
      assert(picker?.disabled ?? el('preset-compliance-guard').disabled, 'Sample switch active during request');
      await new Promise((resolve, reject) => {
        const observer = new MutationObserver(() => {
          if (run.disabled) return;
          clearTimeout(timer);
          observer.disconnect();
          resolve();
        });
        const timer = setTimeout(() => { observer.disconnect(); reject(new Error('Request did not finish')); }, 3000);
        observer.observe(run, { attributes: true, attributeFilter: ['disabled'] });
      });
      return records[index];
    };
    try {
      for (const [id, name, heading] of cases) {
        const p = data.presets.find(row => row.id === id);
        select(route, p.endpointPath);
        assert(el('inspector-panel').dataset.preset === id, id + ' not selected from paid form');
        el('view-code')?.click();
        for (const tab of ['curl', 'ts', 'mcp', 'monid']) {
          el('tab-' + tab).click();
          const code = el('snippet-code').textContent;
          assert(code.includes(['curl', 'ts'].includes(tab) ? p.endpointPath : name), id + ' wrong ' + tab);
          if (el('view-code')) {
            const expected = tab === 'mcp' ? 'POST /mcp'
              : tab === 'monid' ? 'GET /monid-connector.json' : 'POST ' + p.endpointPath;
            assert(document.querySelector('.method-line').textContent.trim() === expected, id + ' wrong method for ' + tab);
          }
        }
        if (el('view-request')) {
          el('view-request').click();
          assert(el('inspector-endpoint').textContent === p.endpointPath, id + ' stale request endpoint');
        }
        const lost = await submit(() => { throw new TypeError('Simulated interrupted response'); });
        assert(lost.key && lost.url === p.endpointPath && lost.body === JSON.stringify(p.requestPayload), id + ' wrong request');
        pick(id === cases[0][0] ? cases[2][0] : cases[0][0]);
        const other = await submit(() => Response.json({ error: 'VALIDATION_ERROR' }, { status: 400 }));
        assert(other.url !== lost.url && other.key !== lost.key, id + ' route did not change');
        pick(id);
        // The original operation settled. A pending or unknown debit must keep its retry key.
        const retry = await submit(() => Response.json({ error: 'DUPLICATE_IDEMPOTENCY_KEY', charged: false, in_progress: false }, { status: 409 }));
        assert(retry.url === lost.url && retry.body === lost.body && retry.key === lost.key, id + ' unsafe retry');
        assert(summary.textContent.includes('earlier request') && el('live-try-status').textContent.includes('no new debit'), id + ' duplicate warning');
        const fresh = await submit(() => Response.json(p.responsePayload, {
          headers: { 'x-billing-channel': 'stripe_credit', 'x-credits-charged': String(p.credits) },
        }));
        assert(fresh.key && fresh.key !== lost.key && fresh.url === p.endpointPath, id + ' reused completed key');
        assert(summary.textContent.startsWith(heading) && !el('live-try-output-wrap').classList.contains('is-hidden'), id + ' hidden result');
        assert(el('live-try-status').textContent.includes('Charged ' + p.credits + ' credits'), id + ' incorrect price');
      }
      return { tools: cases.length, simulatedRequests: records.length };
    } finally {
      window.fetch = original;
      el('live-api-key').value = '';
    }
  });
  console.log(checks);
} finally {
  await page.close();
}
