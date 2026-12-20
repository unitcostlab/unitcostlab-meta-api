// Standalone, CSP-compatible client. All request paths are same-origin constants.
// Only an explicit user action can send an API key. No jobs or payloads in URLs/storage.
export const MONITOR_JS = String.raw`(() => {
  'use strict';
  const root = document.getElementById('monitor-view');
  if (!root || root.classList.contains('mv-ready')) return;
  const el = id => document.getElementById('mv-' + id);
  const t = JSON.parse(el('locale').textContent);
  const product = root.dataset.product;
  const live = el('live'), key = el('key'), input = el('data'), extra = el('add');
  const recipe = el('recipe'), target = el('target'), budget = el('budget');
  const notice = el('status'), output = el('output');
  const api = '/v1/monitors';
  let current = null, jobs = [], active = null, confirmation = null;
  let retry = null, lastCreated = '';
  let automatic = false;
  root.classList.add('mv-ready');

  function status(message = '', problem = false) {
    notice.textContent = message;
    notice.toggleAttribute('data-error', problem);
    if (message && message !== t.waiting) notice.focus({preventScroll: false});
  }

  function clearResult() {
    status();
    output.textContent = '';
    output.hidden = true;
  }

  function cancel() {
    confirmation = null;
    el('confirmation').hidden = true;
  }

  function ask(message, callback) {
    if (active) return;
    cancel();
    el('warning').textContent = message;
    el('confirmation').hidden = false;
    el('cancel').focus();
    confirmation = callback;
  }

  function mode(name) {
    cancel();
    clearResult();
    live.hidden = false;
    const managing = name === 'jobs';
    el('new').hidden = managing;
    el('existing').hidden = !managing;
    if (!managing) {
      const scheduled = !!recipe && name === 'recipe';
      if (automatic !== scheduled) {
        const rate = scheduled ? recipe.dataset.price : root.dataset.credits;
        budget.min = rate;
        budget.value = String(Number(rate) * 3);
      }
      automatic = scheduled;
      if (recipe) recipe.hidden = !scheduled;
      el('upload').hidden = scheduled;
      el('schedule').hidden = !scheduled && el('config').getAttribute('aria-expanded') !== 'true';
      el('rate').textContent = scheduled ? t.automaticRate + ' · ' + t.automaticTerms : t.billing;
      el('create').textContent = scheduled ? t.automaticStart : t.start;
    }
    el('live-title').textContent = managing ? t.myJobs : automatic ? t.automatic : t.newInput;
    for (const button of live.querySelectorAll('[data-mode]')) {
      button.setAttribute('aria-pressed', String(button.dataset.mode === name));
    }
    el('live-title').focus({preventScroll:true});
    live.scrollIntoView({block:'start'});
  }

  function resetAccount() {
    cancel();
    clearResult();
    retry = null;
    lastCreated = '';
    jobs = [];
    current = null;
    extra.value = '';
    el('list').replaceChildren();
    el('reports').replaceChildren();
    el('stats').textContent = '';
    el('job-title').textContent = '';
    el('job').hidden = true;
    el('more').open = false;
  }

  function clear() {
    if (active) {
      active.abort();
      active = null;
      lock(false);
    }
    resetAccount();
    input.value = key.value = '';
    if (target) target.value = '';
    automatic = false;
    budget.min = root.dataset.credits;
    el('config').setAttribute('aria-expanded','false');
    el('schedule').hidden = true;
    for (const field of live.querySelectorAll('input[type=number]')) field.value = field.defaultValue;
    el('changes').checked = true;
    for (const link of document.querySelectorAll('#locale-menu a, .mv-choice')) {
      link.removeAttribute('target');
      link.removeAttribute('rel');
    }
    live.hidden = true;
  }

  // Inputs may be lost on navigation. Keep the current tab for private work.
  function preserve() {
    for (const link of document.querySelectorAll('#locale-menu a, .mv-choice')) {
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
    }
  }
  live.addEventListener('input', () => {
    cancel();
    preserve();
  });
  key.addEventListener('input', resetAccount);
  el('clear').addEventListener('click', clear);
  window.addEventListener('pagehide', clear);

  // Reuse the portal's plain-text clipboard handler and accessible fallback.
  el('copy').addEventListener('click', () => {
    const tab = root.querySelector('input[name=mv-tab]:checked');
    el('copy').dataset.copyTarget = 'mv-source-' + tab.id.slice('mv-tab-'.length);
  });
  for (const control of root.querySelectorAll('[data-mode]')) {
    control.addEventListener('click', event => {
      event.preventDefault();
      if (!active) mode(control.dataset.mode);
    });
  }
  if (recipe && location.hash === '#mv-recipe') {
    mode('recipe');
  } else if (location.hash === '#mv-live' || location.hash === '#mv-jobs') {
    mode(location.hash === '#mv-jobs' ? 'jobs' : 'new');
  }

  function lock(busy) {
    live.setAttribute('aria-busy', String(busy));
    for (const field of live.querySelectorAll('input, textarea, button')) field.disabled = busy;
  }

  function authorized() {
    if (/^ama_live_\S+$/.test(key.value.trim())) return true;
    status(t.keyError, true);
    key.focus();
    return false;
  }

  function read(field) {
    try {
      const data = JSON.parse(field.value);
      if (field === target) {
        if (!data || typeof data !== 'object' || Array.isArray(data) || 'samples' in data) throw new TypeError();
        return data;
      }
      if (!Array.isArray(data?.samples) || data.samples.length < 1 || data.samples.length > 64 ||
        !data.samples.every(s => typeof s?.observed_at === 'string') ||
        (field === extra && Object.keys(data).length !== 1)) throw new TypeError();
      return data;
    } catch {
      status(t.invalid, true);
      field.focus();
    }
  }

  function errorText(code, detail) {
    if (code === 409 && detail === 'DUPLICATE_IDEMPOTENCY_KEY') return t.duplicate;
    const description = ({400:t.invalid, 401:t.keyError, 402:t.noCredit, 404:t.absent, 409:t.conflict, 413:t.size})[code] || t.retry;
    return [description, 'HTTP ' + code, /^[A-Z_]{2,80}$/.test(detail) ? detail : ''].filter(Boolean).join(' · ');
  }

  async function send(path, body, done, idempotency) {
    if (active || !authorized()) return;
    cancel();
    const encoded = body && JSON.stringify(body);
    if (encoded && new TextEncoder().encode(encoded).length > 65536) return status(t.size, true);
    const headers = {Authorization:'Bearer ' + key.value.trim(), Accept:'application/json'};
    if (encoded) headers['Content-Type'] = 'application/json';
    if (idempotency) headers['Idempotency-Key'] = idempotency;
    const request = new AbortController();
    active = request;
    lock(true);
    clearResult();
    status(t.waiting);
    const timeout = setTimeout(() => request.abort(), 30000);
    try {
      const res = await fetch(api + path, {
        method: encoded ? 'POST' : 'GET', headers, body: encoded, cache:'no-store',
        credentials:'omit', redirect:'error', referrerPolicy:'no-referrer', signal:request.signal,
      });
      const data = await res.json();
      if (active !== request) return;
      if (!res.ok) return status(errorText(res.status, data?.error), true);
      status();
      done(data);
    } catch {
      if (active === request) status(t.unknown, true);
    } finally {
      clearTimeout(timeout);
      if (active === request) { active = null; lock(false); }
    }
  }

  function delivered(data) {
    output.textContent = JSON.stringify(data, null, 2);
    output.hidden = false;
    status(t.charged + ' ' + data.credits_charged + ' ' + t.unit + ' · ' + t.remaining + ' ' + data.credits_remaining);
  }

  el('cancel').addEventListener('click', cancel);
  el('example')?.addEventListener('click', () => {
    cancel();
    const load = () => { target.value = target.placeholder; target.setSelectionRange(0, 0); target.focus(); clearResult(); };
    if (target.value.trim() && target.value !== target.placeholder) ask(t.replace, load);
    else load();
  });
  el('confirm').addEventListener('click', () => {
    const action = confirmation;
    cancel();
    if (action && !active) action();
  });
  el('sample').addEventListener('click', () => {
    const example = el('input').querySelector('pre').textContent;
    const load = () => { input.value = example; input.focus(); clearResult(); };
    if (input.value.trim() && input.value !== example) ask(t.replace, load);
    else load();
  });
  el('preview').addEventListener('click', () => {
    if (!authorized()) return;
    const data = read(input);
    if (!data) return;
    const body = { product, input:data };
    const fingerprint = JSON.stringify(body);
    ask(t.pay + ' · ' + t.analyze, () => {
      if (retry?.body !== fingerprint) retry = {body:fingerprint, id:crypto.randomUUID()};
      send('/preview', body, result => {
        retry = null;
        delivered(result);
      }, retry.id);
    });
  });
  el('config').addEventListener('click', () => {
    cancel();
    const expanded = el('schedule').hidden;
    el('config').setAttribute('aria-expanded', String(expanded));
    el('schedule').hidden = !expanded;
    if (expanded) el('budget').focus();
  });

  function make(tag, text) {
    const node = document.createElement(tag);
    node.textContent = text;
    return node;
  }
  function action(text, handler) {
    const button = make('button', text);
    button.type = 'button';
    button.addEventListener('click', handler);
    return button;
  }
  function jobPath(id) {
    if (!/^[A-Za-z0-9_-]{1,100}$/.test(id)) throw new TypeError();
    return '/jobs/' + encodeURIComponent(id);
  }
  function date(value) {
    return new Date(value).toLocaleString(document.documentElement.lang, {dateStyle:'short', timeStyle:'short'});
  }
  function state(job) {
    return ({active:t.active, paused:t.paused, PAUSED_BUDGET_CAP:t.capped})[job.state] || job.state;
  }
  function displayJobs() {
    const rows = jobs.map(job => {
      const text = [job.recipe_id || t.newInput, job.job_id.slice(0,8), state(job), date(job.created_at)].join(' · ');
      const button = action(text, () => {
        if (current?.job_id !== job.job_id) {
          current = null;
          extra.value = '';
          el('job').hidden = true;
        }
        send(jobPath(job.job_id), null, showJob);
      });
      button.setAttribute('aria-pressed', String(current?.job_id === job.job_id));
      return button;
    });
    el('list').replaceChildren(...(rows.length ? rows : [make('p', t.empty)]));
  }
  function reportRow(report, job) {
    const row = document.createElement('div');
    const price = report.claim_credits;
    const number = 'v' + report.version;
    const text = [number, date(report.created_at), report.change, !report.coverage_complete ? t.gap : ''].filter(Boolean).join(' · ');
    row.append(make('p', text));
    if (Number.isSafeInteger(price) && price >= 0 && (price > 0 || report.claimed || job.source === 'recipe') && Number.isSafeInteger(report.version)) {
      const label = price ? t.claim + ' · ' + price + ' ' + t.unit : report.claimed ? t.reopen : t.readFree;
      row.append(action(label, () => {
        const claim = () => send(jobPath(job.job_id) + '/reports/' + report.version + '/claim', {}, data => {
          report.claimed = true;
          report.claim_credits = 0;
          job.spent_credits += data.credits_charged;
          showJob(job);
          delivered(data);
        });
        if (price) ask([t.pay, number, label].join(' · '), claim);
        else claim();
      }));
    }
    return row;
  }
  function showJob(job) {
    if (job.product !== product) throw new TypeError();
    current = job;
    jobs = [job, ...jobs.filter(j => j.job_id !== job.job_id)];
    displayJobs();
    el('job').hidden = false;
    el('job-title').textContent = job.job_id;
    el('stats').textContent = [
      state(job), t.count + ' ' + job.sample_count, t.spent + ' ' + job.spent_credits + ' / ' + job.max_credits,
      job.next_run_at ? t.next + ' ' + date(job.next_run_at) : '', t.expires + ' ' + date(job.expires_at),
      job.coverage_gap ? t.gap : '', job.last_outcome === 'INSUFFICIENT_CREDITS' ? t.noCredit : ''
    ].filter(Boolean).join(' · ');
    el('pause').hidden = job.state === 'PAUSED_BUDGET_CAP';
    el('pause').textContent = job.state === 'paused' ? t.resume : t.pause;
    el('more').hidden = job.state !== 'active' || job.source === 'recipe';
    el('report-rate').textContent = job.source === 'recipe' ? t.readFree : t.billing;
    el('more').open = false;
    const reports = job.reports.map(report => reportRow(report, job));
    el('reports').replaceChildren(...(reports.length ? reports : [make('p', t.pending)]));
  }
  el('create').addEventListener('click', () => {
    if (!authorized()) return;
    const data = read(automatic ? target : input);
    if (!data) return;
    for (const field of el('schedule').querySelectorAll('input[type=number]')) {
      if (!field.reportValidity()) return;
    }
    const body = { product, input:data, report_mode:el('changes').checked ? 'changes_only' : 'all_updates',
      interval_hours:el('interval').valueAsNumber, retention_days:el('retention').valueAsNumber,
      max_credits:el('budget').valueAsNumber };
    if (automatic) Object.assign(body, { source: 'recipe', confirm_credits: Number(recipe.dataset.price) });
    const fingerprint = JSON.stringify(body);
    if (lastCreated === fingerprint) return mode('jobs');
    const submit = () => send('/jobs', body, job => {
      lastCreated = fingerprint;
      extra.value = '';
      mode('jobs');
      showJob(job);
    });
    if (automatic) ask([t.pay, t.automaticRate, t.interval + ' ' + body.interval_hours,
      t.budget + ' ' + body.max_credits, t.automaticTerms].join(' · '), submit);
    else submit();
  });
  el('load').addEventListener('click', () => send('/jobs', null, data => {
    jobs = data.jobs.filter(job => job.product === product);
    current = null;
    extra.value = '';
    el('job').hidden = true;
    displayJobs();
  }));
  el('refresh').addEventListener('click', () => send(jobPath(current.job_id), null, showJob));
  el('pause').addEventListener('click', () => {
    const path = jobPath(current.job_id) + (current.state === 'paused' ? '/resume' : '/pause');
    send(path, {}, showJob);
  });
  el('append').addEventListener('click', () => {
    const data = read(extra);
    if (!data) return;
    send(jobPath(current.job_id) + '/samples', data, response => {
      extra.value = '';
      current.sample_count = response.sample_count;
      showJob(current);
      status(t.added + ' · ' + response.added);
    });
  });
})();`;
