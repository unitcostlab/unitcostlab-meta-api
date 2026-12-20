import assert from 'node:assert/strict';
import { Resolver } from 'node:dns/promises';
import { it } from 'node:test';
import { comboSourcePlan, FREE_SOURCE_BY_ID, isRetiredProbe } from '../src/combos/free-sources.js';
import { createComboRuntime } from '../src/combos/orchestrator.js';
import { jobBoardAtsVerifyTool as jobs } from '../src/combos/tools/job-board-ats-verify.js';
import { serpIntentOverlapTool as serp } from '../src/combos/tools/serp-intent-overlap.js';
import { BoundedTtlCache } from '../src/core/cache.js';
import type { AppRuntime } from '../src/core/runtime.js';
import { existingScenarios } from '../src/products/existing.js';
import { customs } from '../src/products/wave23/commerce.js';
import { readiness } from '../src/products/wave23/site.js';
import { HtsStore } from '../src/tools/cn-us-landed-cost/hts-store.js';
import { EntityDomainConsistencyInputSchema } from '../src/tools/entity-domain-consistency/schema.js';
import { EntityDomainConsistencyService } from '../src/tools/entity-domain-consistency/service.js';
import { JobBoardVerifyInputSchema } from '../src/tools/job-board-verify/schema.js';
import { JobBoardVerifyService } from '../src/tools/job-board-verify/service.js';

for (const product of ['jobs', 'serp']) {
  it(product + ' forwards q and reads exported output.data.items', async () => {
    const queries: unknown[] = [];
    const runtime = await createComboRuntime({
      fetchImpl: async url => ({ ok: true, status: 200, finalUrl: url, contentType: 'application/json',
        bodyText: JSON.stringify({ jobs: [] }), truncated: false }),
      runMonid: async req => {
        queries.push(req.input.q);
        const items = product === 'jobs' ? [{ title: 'Designer' }] : [{ link: 'https://example.org/a' }];
        return { ok: true, costUsd: 0, output: { data: { items } } };
      },
    });
    try {
      if (product === 'jobs') {
        const input = jobs.inputSchema.parse({ ats_provider: 'greenhouse', board_token: 'demo',
          monid_job_query: { keywords: 'Designer' } });
        const { output } = await jobs.execute(input, runtime.context);
        assert.deepEqual(queries, ['Designer']);
        assert.equal(output.postings_checked, 1);
      } else {
        const input = serp.inputSchema.parse({ query_a: { query: 'one' }, query_b: { query: 'two' } });
        const { output } = await serp.execute(input, runtime.context);
        assert.deepEqual(queries, ['one', 'two']);
        assert.equal(output.shared_url_count, 1);
      }
    } finally { runtime.close(); }
  });
}

it('retires six HTTP probes while keeping optional sources and their provenance explicit', () => {
  for (const [id, runtime] of Object.entries({
    usitc_hts: 'local_hts', dns_doh: 'node_dns', crt_sh: 'optional_snapshot', lever_ats: 'optional_snapshot',
    wikimedia_pageviews: 'optional_snapshot', youtube_atom_rss: 'optional_snapshot',
  })) {
    const ref = '@' + id;
    assert.deepEqual(comboSourcePlan(ref), { sourceRef: ref, runtime, optional: runtime === 'optional_snapshot' });
    assert.ok(isRetiredProbe(new URL(FREE_SOURCE_BY_ID.get(id)!.probeUrl)));
  }
  assert.equal(isRetiredProbe(new URL(FREE_SOURCE_BY_ID.get('crossref')!.probeUrl)), false);
  assert.equal(comboSourcePlan('@npm_registry', true).optional, true);
  assert.equal(comboSourcePlan('@ofac_uflpa_local').runtime, 'local_snapshot');
  assert.equal(comboSourcePlan('@unknown').runtime, 'unlisted');
});

it('B048 uses the supplied SQLite HTS release and returns classifications without a purchase', async t => {
  const htsStore = new HtsStore(':memory:');
  t.after(() => htsStore.close());
  const search = t.mock.method(htsStore, 'searchCandidates');
  const input = customs.inputSchema.parse(customs.scenarios.find(s => s.id === 'B048')!.payload);
  const { output, upstreamCostUsd } = await customs.execute({ htsStore } as AppRuntime, input);
  assert.equal(search.mock.callCount(), 1);
  assert.equal(output.hts_release, htsStore.meta.releaseName);
  assert.ok(output.candidates.some((row: { code: string }) => row.code.replaceAll('.', '') === '9504400000'));
  assert.equal(output.purchase_made, false);
  assert.equal(upstreamCostUsd, 0);
});

it('B061 uses native MX/TXT resolution and B054 keeps missing CT evidence unknown', async t => {
  const runtime = await createComboRuntime();
  t.after(() => runtime.close());
  const queried: string[] = [];
  t.mock.method(Resolver.prototype, 'resolveMx', async (domain: string) => {
    queried.push('MX ' + domain);
    return [{ priority: 1, exchange: 'mail.example.org' }];
  });
  t.mock.method(Resolver.prototype, 'resolveTxt', async (domain: string) => {
    queried.push('TXT ' + domain);
    return [[domain.startsWith('_dmarc.') ? 'v=DMARC1; p=reject' : 'v=spf1 mx -all']];
  });
  const service = new EntityDomainConsistencyService({
    sanctionsStore: runtime.sanctionsStore,
    domainCache: new BoundedTtlCache({ maxEntries: 2, defaultTtlMs: 1000 }),
    rdapFetcher: async () => ({ status: 'OK', registrationDate: '2020-01-01', registrar: 'Fixture' }),
  });
  const scenarios = existingScenarios[10]!;
  const input = EntityDomainConsistencyInputSchema.parse({
    ...scenarios.find(s => s.id === 'B061')!.payload,
    ...scenarios.find(s => s.id === 'B054')!.payload,
    include_live_checks: true, include_website_probe: false,
  });
  const { output } = await service.check(input);
  assert.deepEqual(queried.sort(), ['MX fieldnote.com', 'TXT _dmarc.fieldnote.com', 'TXT fieldnote.com']);
  assert.equal(output.domain_evidence.dmarc_policy, 'reject');
  assert.equal(output.spf_budget?.status, 'WITHIN_LIMIT');
  assert.equal(output.brand_screen?.[0]?.certificate_observed, null);
  assert.equal(output.brand_screen?.[1]?.certificate_observed, true);
});

it('B062 uses native A/AAAA resolution and refuses a private target before HTTP', async t => {
  const v4 = t.mock.method(Resolver.prototype, 'resolve4', async () => ['127.0.0.1']);
  const v6 = t.mock.method(Resolver.prototype, 'resolve6', async () => []);
  const input = readiness.inputSchema.parse({ domain: 'example.org', live: true });
  await assert.rejects(readiness.execute({} as AppRuntime, input), { code: 'UNSAFE_TARGET_HOST' });
  assert.equal(v4.mock.callCount(), 1);
  assert.equal(v6.mock.callCount(), 1);
});

it('B023 and B094 evaluate supplied official jobs even when the Lever API is unavailable', async () => {
  const requests: string[] = [];
  const service = new JobBoardVerifyService({ fetcher: async url => {
    requests.push(url);
    throw new Error('No public ATS in this test');
  } });
  for (const id of ['B023', 'B094']) {
    const input = JobBoardVerifyInputSchema.parse({
      ...existingScenarios[14]!.find(s => s.id === id)!.payload,
      ats_provider: 'lever', ats_board_token: 'fixture', include_live_lookup: true,
    });
    const result = await service.verify(input);
    assert.equal(result.output.meta.verification_source, 'offline_snapshot');
    assert.equal(result.upstreamCostUsd, 0);
  }
  assert.deepEqual(requests, []);
});
