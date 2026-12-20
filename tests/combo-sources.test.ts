import assert from 'node:assert/strict';
import { Resolver } from 'node:dns/promises';
import { it } from 'node:test';
import { BoundedTtlCache } from '../src/core/cache.js';
import { createAppRuntime, type AppRuntime } from '../src/core/runtime.js';
import { existingScenarios } from '../src/products/existing.js';
import { readiness } from '../src/products/wave23/site.js';
import { EntityDomainConsistencyInputSchema } from '../src/tools/entity-domain-consistency/schema.js';
import { EntityDomainConsistencyService } from '../src/tools/entity-domain-consistency/service.js';
import { JobBoardVerifyInputSchema } from '../src/tools/job-board-verify/schema.js';
import { JobBoardVerifyService } from '../src/tools/job-board-verify/service.js';

it('B061 uses native MX/TXT resolution and B054 keeps missing CT evidence unknown', async t => {
  const runtime = createAppRuntime({ configOverrides: { ledgerDbPath: ':memory:', htsDbPath: ':memory:' } });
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
