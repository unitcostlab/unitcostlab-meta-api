import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import type { FacilitatorClient } from '@x402/core/server';
import { APIFY_PPE_EVENT_NAME } from '../src/core/credits.js';
import { createAppRuntime, type AppRuntime } from '../src/core/runtime.js';
import { isBlockedIpAddress, normalizePublicDomain } from '../src/core/safe-http.js';
import { createHttpApp } from '../src/shells/http-server.js';
import { ENTITY_DOMAIN_CONSISTENCY_SEO_METADATA } from '../src/tools/entity-domain-consistency/schema.js';
import { MAX_FOB_REVERSE_SEO_METADATA } from '../src/tools/max-fob-reverse-calc/schema.js';
import { OSS_PACKAGE_HEALTH_SEO_METADATA } from '../src/tools/oss-package-health-audit/schema.js';
import { SHOPIFY_CATALOG_DIFF_SEO_METADATA } from '../src/tools/shopify-catalog-diff/schema.js';

process.env.LOG_SILENT = '1';

describe('Matrix Expansion Tools (#9-#12) & SSRF Safe-HTTP Guard', () => {
  describe('Safe-HTTP SSRF protection primitives', () => {
    it('Blocks loopback, private RFC1918, metadata 169.254, IP literals and internal TLDs', () => {
      assert.equal(isBlockedIpAddress('127.0.0.1'), true);
      assert.equal(isBlockedIpAddress('10.0.0.5'), true);
      assert.equal(isBlockedIpAddress('172.16.1.1'), true);
      assert.equal(isBlockedIpAddress('192.168.1.10'), true);
      assert.equal(isBlockedIpAddress('169.254.169.254'), true);
      assert.equal(isBlockedIpAddress('100.64.0.1'), true);
      assert.equal(isBlockedIpAddress('::1'), true);
      assert.equal(isBlockedIpAddress('fe80::1'), true);
      assert.equal(isBlockedIpAddress('::ffff:127.0.0.1'), true);
      assert.equal(isBlockedIpAddress('93.184.216.34'), false);

      assert.equal(normalizePublicDomain('localhost'), null);
      assert.equal(normalizePublicDomain('127.0.0.1'), null);
      assert.equal(normalizePublicDomain('169.254.169.254'), null);
      assert.equal(normalizePublicDomain('internal.local'), null);
      assert.equal(normalizePublicDomain('https://Shop.Example.COM/products.json'), 'shop.example.com');
    });
  });

  describe('#9 Max FOB Reverse Calculator (/v1/max-fob-reverse-calc)', () => {
    let runtime: AppRuntime;

    before(() => {
      runtime = createAppRuntime({ configOverrides: { ledgerDbPath: ':memory:' } });
    });

    after(() => runtime.close());

    it('Solves exact max FOB USD with 2026 USITC HTS, FBA fee-cliff trim headroom, and MOQ quote verdicts', async () => {
      const app = createHttpApp(runtime);
      const res = await app.request('/v1/max-fob-reverse-calc', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(MAX_FOB_REVERSE_SEO_METADATA.inputExample),
      });
      assert.equal(res.status, 200);
      const out = (await res.json()) as {
        verdict: string;
        duty_and_clearance_basis: { duty_source: string; effective_total_duty_pct: number };
        unit_economics: { fulfillment_source: string; max_landed_cost_usd: number; break_even_roas: number | null };
        max_fob_result: { max_unit_fob_usd: number; total_landed_cost_at_max_fob_usd: number };
        packaging_headroom_opportunity: { evaluated: boolean; fba_fee_savings_usd: number; unlocked_extra_fob_usd: number };
        quote_tier_comparisons: Array<{ label: string; verdict: string; required_fob_discount_pct: number }>;
      };

      assert.equal(out.verdict, 'FEASIBLE');
      assert.equal(out.duty_and_clearance_basis.duty_source, 'usitc_2026_hts');
      assert.equal(out.duty_and_clearance_basis.effective_total_duty_pct, 12.5);
      assert.equal(out.unit_economics.fulfillment_source, 'fba_2026_dims');
      assert.ok(out.max_fob_result.max_unit_fob_usd > 5 && out.max_fob_result.max_unit_fob_usd < 12);
      const unitLandedAtMax =
        out.max_fob_result.total_landed_cost_at_max_fob_usd / MAX_FOB_REVERSE_SEO_METADATA.inputExample.quantity;
      assert.ok(unitLandedAtMax <= out.unit_economics.max_landed_cost_usd + 0.02);
      assert.equal(out.packaging_headroom_opportunity.evaluated, true);
      assert.ok(out.packaging_headroom_opportunity.fba_fee_savings_usd > 1.5);
      assert.ok(out.packaging_headroom_opportunity.unlocked_extra_fob_usd > 1.2);
      assert.equal(out.quote_tier_comparisons.length, 3);
      assert.ok(out.unit_economics.break_even_roas && out.unit_economics.break_even_roas > 1);
    });

    it('Flags UNFEASIBLE_NEGATIVE_HEADROOM when fees exceed retail budget and returns 400 zero-charge on unknown HTS', async () => {
      const app = createHttpApp(runtime);
      const unfeasible = await app.request('/v1/max-fob-reverse-calc', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          retail_price_usd: 12.0,
          target_net_margin_pct: 30,
          platform_referral_fee_pct: 15,
          target_acos_pct: 20,
          returns_allowance_pct: 5,
          fulfillment_fee_usd: 6.5,
          freight_per_unit_usd: 1.5,
        }),
      });
      assert.equal(unfeasible.status, 200);
      const uOut = (await unfeasible.json()) as { verdict: string; max_fob_result: { max_unit_fob_usd: number } };
      assert.equal(uOut.verdict, 'UNFEASIBLE_NEGATIVE_HEADROOM');
      assert.equal(uOut.max_fob_result.max_unit_fob_usd, 0);

      const unknownHts = await app.request('/v1/max-fob-reverse-calc', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          retail_price_usd: 25,
          hts_code: '9999.99.9999',
        }),
      });
      assert.equal(unknownHts.status, 400);
    });
  });

  describe('#10 Entity & Domain Consistency Checker (/v1/entity-domain-consistency)', () => {
    let runtime: AppRuntime;
    let liveMode: 'contradiction' | 'unavailable' = 'contradiction';

    before(() => {
      runtime = createAppRuntime({
        configOverrides: { ledgerDbPath: ':memory:' },
        rdapFetcher: async () => {
          if (liveMode === 'unavailable') {
            return { status: 'UNAVAILABLE', registrationDate: null, registrar: null };
          }
          return {
            status: 'OK',
            registrationDate: '2026-10-01',
            registrar: 'NameCheap, Inc.',
          };
        },
        dnsResolver: async () => {
          if (liveMode === 'unavailable') {
            return { status: 'UNAVAILABLE', hasMx: null, hasSpf: null, hasDmarc: null };
          }
          return { status: 'OK', hasMx: false, hasSpf: false, hasDmarc: false };
        },
        websiteProbeFetcher: async () => {
          if (liveMode === 'unavailable') {
            return { status: 'UNAVAILABLE', httpStatus: null, pageTitle: null, bodySampleLower: '', copyrightYear: null };
          }
          return {
            status: 'REACHABLE',
            httpStatus: 200,
            pageTitle: 'Generic Wholesale Store',
            bodySampleLower: 'welcome to our catalog copyright 2026',
            copyrightYear: 2026,
          };
        },
      });
    });

    after(() => runtime.close());

    it('Flags DHS/OFAC sanctions hit immediately as SANCTIONS_BLOCK', async () => {
      const app = createHttpApp(runtime);
      const res = await app.request('/v1/entity-domain-consistency', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          claimed_entity_name: 'Baoding LYSZD Trade and Business Co., Ltd.',
          include_live_checks: false,
        }),
      });
      assert.equal(res.status, 200);
      const out = (await res.json()) as { verdict: string; risk_level: string; sanctions_check: { status: string } };
      assert.equal(out.verdict, 'SANCTIONS_BLOCK');
      assert.equal(out.risk_level, 'CRITICAL');
      assert.equal(out.sanctions_check.status, 'EXACT_HIT');
    });

    it('Cross-checks payee mismatch, free webmail, young RDAP domain vs 2009 founded year, and degrades honestly when live checks fail', async () => {
      const app = createHttpApp(runtime);
      liveMode = 'contradiction';

      const res = await app.request('/v1/entity-domain-consistency', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...ENTITY_DOMAIN_CONSISTENCY_SEO_METADATA.inputExample,
          include_live_checks: true,
          include_website_probe: true,
        }),
      });
      assert.equal(res.status, 200);
      const out = (await res.json()) as {
        verdict: string;
        meta: { live_checks_status: string; cache_hit: boolean };
        findings: Array<{ code: string }>;
      };
      assert.equal(out.verdict, 'HIGH_RISK_CONTRADICTION');
      assert.equal(out.meta.live_checks_status, 'COMPLETE');
      const codes = out.findings.map((f) => f.code);
      assert.ok(codes.includes('THIRD_PARTY_PAYEE_MISMATCH'));
      assert.ok(codes.includes('FREE_WEBMAIL_B2B_CONTACT'));
      assert.ok(codes.includes('DOMAIN_AGE_VS_FOUNDED_YEAR_GAP'));
      assert.ok(codes.includes('NO_CORPORATE_MX_RECORDS'));

      // Second call hits bounded domain cache
      const cachedRes = await app.request('/v1/entity-domain-consistency', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...ENTITY_DOMAIN_CONSISTENCY_SEO_METADATA.inputExample,
          include_live_checks: true,
          include_website_probe: true,
        }),
      });
      const cachedOut = (await cachedRes.json()) as { meta: { cache_hit: boolean } };
      assert.equal(cachedOut.meta.cache_hit, true);

      // Unavailable live sources degrade honestly without poisoning cache
      liveMode = 'unavailable';
      const degRes = await app.request('/v1/entity-domain-consistency', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          claimed_entity_name: 'Clean Manufacturing GmbH',
          website_domain: 'clean-mfg-outage.example',
          include_live_checks: true,
          include_website_probe: true,
        }),
      });
      assert.equal(degRes.status, 200);
      const degOut = (await degRes.json()) as { meta: { live_checks_status: string }; needs_verification: string[] };
      assert.equal(degOut.meta.live_checks_status, 'UNAVAILABLE');
      assert.ok(degOut.needs_verification.length > 0);

      // SSRF private target blocked at validation (400)
      const ssrf = await app.request('/v1/entity-domain-consistency', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          claimed_entity_name: 'Local Test Corp',
          website_domain: '169.254.169.254',
        }),
      });
      assert.equal(ssrf.status, 400);
    });
  });

  describe('#11 OSS Package Health Auditor (/v1/oss-package-health-audit)', () => {
    let runtime: AppRuntime;
    let outage = false;

    before(() => {
      runtime = createAppRuntime({
        configOverrides: { ledgerDbPath: ':memory:' },
        ossRegistryFetcher: async (ecosystem, name) => {
          if (outage) {
            return {
              status: 'UNAVAILABLE',
              latestVersion: null,
              license: null,
              lastPublishedDate: null,
              deprecated: false,
              maintainerCount: null,
              openssfScore: null,
            };
          }
          if (name === 'hallucinated-ai-pkg-xyz') {
            return {
              status: 'NOT_FOUND',
              latestVersion: null,
              license: null,
              lastPublishedDate: null,
              deprecated: false,
              maintainerCount: null,
              openssfScore: null,
            };
          }
          if (ecosystem === 'pypi' && name === 'agpl-engine') {
            return {
              status: 'FOUND',
              latestVersion: '2.0.0',
              license: 'AGPL-3.0-only',
              lastPublishedDate: '2026-01-15',
              deprecated: false,
              maintainerCount: 1,
              openssfScore: 3.2,
            };
          }
          return {
            status: 'FOUND',
            latestVersion: '3.24.2',
            license: 'MIT',
            lastPublishedDate: '2026-02-10',
            deprecated: false,
            maintainerCount: 5,
            openssfScore: 7.8,
          };
        },
        osvBatchFetcher: async (pkgs) => {
          if (outage) {
            return { status: 'UNAVAILABLE', vulnsByIndex: pkgs.map(() => []) };
          }
          return {
            status: 'CHECKED',
            vulnsByIndex: pkgs.map((p) =>
              p.name === 'agpl-engine' ? [{ id: 'GHSA-1111-2222', severity: 'CRITICAL' as const }] : [],
            ),
          };
        },
      });
    });

    after(() => runtime.close());

    it('Detects hallucinated NOT_FOUND packages, AGPL copyleft blocks, OSV vulns, and approves healthy MIT packages', async () => {
      outage = false;
      const app = createHttpApp(runtime);
      const res = await app.request('/v1/oss-package-health-audit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          allow_copyleft: false,
          include_live_lookup: true,
          packages: [
            { ecosystem: 'npm', name: 'zod', version: '3.24.2' },
            { ecosystem: 'pypi', name: 'agpl-engine', version: '2.0.0' },
            { ecosystem: 'npm', name: 'hallucinated-ai-pkg-xyz' },
          ],
        }),
      });
      assert.equal(res.status, 200);
      const out = (await res.json()) as {
        overall_verdict: string;
        summary: { approved: number; blocked: number; total_vulns_found: number; copyleft_violations: number };
        packages: Array<{ name: string; verdict: string; flags: string[] }>;
      };

      assert.equal(out.overall_verdict, 'BLOCK_RECOMMENDED');
      assert.equal(out.summary.approved, 1);
      assert.equal(out.summary.blocked, 2);
      assert.equal(out.summary.total_vulns_found, 1);
      assert.equal(out.summary.copyleft_violations, 1);
      assert.ok(
        out.packages
          .find((p) => p.name === 'hallucinated-ai-pkg-xyz')
          ?.flags.includes('PACKAGE_NOT_FOUND_IN_REGISTRY_SLOPSQUAT_RISK'),
      );
      assert.ok(
        out.packages
          .find((p) => p.name === 'agpl-engine')
          ?.flags.includes('COPYLEFT_POLICY_CONFLICT:AGPL_OR_SOURCE_AVAILABLE'),
      );
    });

    it('Returns HTTP 503 with zero charge when all live upstreams are unavailable and no provided_metadata was supplied', async () => {
      outage = true;
      const app = createHttpApp(runtime);
      const res = await app.request('/v1/oss-package-health-audit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          include_live_lookup: true,
          packages: [{ ecosystem: 'npm', name: 'fresh-outage-pkg-name' }],
        }),
      });
      outage = false;
      assert.equal(res.status, 503);
    });
  });

  describe('#12 Stateless Shopify Catalog Diff (/v1/shopify-catalog-diff)', () => {
    let runtime: AppRuntime;
    let storeAvailable = true;

    before(() => {
      runtime = createAppRuntime({
        configOverrides: { ledgerDbPath: ':memory:' },
        shopifyCatalogFetcher: async () => {
          if (!storeAvailable) {
            return {
              status: 'UNAVAILABLE',
              httpStatus: 404,
              products: [],
              errorMessage: 'HTTP 404 on /products.json',
            };
          }
          return {
            status: 'OK',
            httpStatus: 200,
            products: [
              {
                handle: 'merino-runner-black',
                title: 'Merino Runner',
                vendor: 'StrideLab',
                product_type: 'Shoes',
                variants: [
                  { key: 'v-9', title: 'US 9', sku: 'MR-9', price: 95, compare_at_price: 110, available: true },
                ],
              },
            ],
          };
        },
      });
    });

    after(() => runtime.close());

    it('Computes exact new/removed SKUs, price cuts/increases, promo shifts, and stockout/restock events in Mode A', async () => {
      const app = createHttpApp(runtime);
      const res = await app.request('/v1/shopify-catalog-diff', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(SHOPIFY_CATALOG_DIFF_SEO_METADATA.inputExample),
      });
      assert.equal(res.status, 200);
      const out = (await res.json()) as {
        meta: { mode: string };
        summary: {
          new_products_count: number;
          price_increases_count: number;
          price_cuts_count: number;
          discount_changes_count: number;
          stockouts_count: number;
          restocks_count: number;
        };
      };
      assert.equal(out.meta.mode, 'SNAPSHOT_DIFF');
      assert.equal(out.summary.new_products_count, 1);
      assert.equal(out.summary.price_cuts_count, 1);
      assert.equal(out.summary.price_increases_count, 1);
      assert.equal(out.summary.discount_changes_count, 1);
      assert.equal(out.summary.stockouts_count, 1);
      assert.equal(out.summary.restocks_count, 1);
    });

    it('Supports Mode B live baseline snapshot, returns 503 on non-Shopify store, and rejects SSRF localhost targets', async () => {
      storeAvailable = true;
      const app = createHttpApp(runtime);
      const liveRes = await app.request('/v1/shopify-catalog-diff', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          store_domain: 'stridelab.example',
          include_compact_snapshot: true,
        }),
      });
      assert.equal(liveRes.status, 200);
      const liveOut = (await liveRes.json()) as {
        meta: { mode: string; store_domain: string };
        compact_current_snapshot?: Array<{ handle: string }>;
      };
      assert.equal(liveOut.meta.mode, 'LIVE_SNAPSHOT_BASELINE');
      assert.equal(liveOut.meta.store_domain, 'stridelab.example');
      assert.equal(liveOut.compact_current_snapshot?.[0]?.handle, 'merino-runner-black');

      storeAvailable = false;
      const failRes = await app.request('/v1/shopify-catalog-diff', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ store_domain: 'not-shopify.example' }),
      });
      storeAvailable = true;
      assert.equal(failRes.status, 503);

      const ssrf = await app.request('/v1/shopify-catalog-diff', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ store_domain: '127.0.0.1' }),
      });
      assert.equal(ssrf.status, 400);
    });
  });

  describe('End-to-End 4-Shell Fine-Grained Billing (#9=3cr, #10=8cr, #11=4cr, #12=5cr)', () => {
    const mockFacilitator: FacilitatorClient = {
      async verify() {
        return { isValid: true, payer: '0x1111111111111111111111111111111111111111' };
      },
      async settle() {
        return {
          success: true,
          transaction: '0xdeadbeef',
          network: 'eip155:8453',
          payer: '0x1111111111111111111111111111111111111111',
        };
      },
      async getSupported() {
        return {
          kinds: [{ x402Version: 2, scheme: 'exact', network: 'eip155:8453' }],
          extensions: ['bazaar'],
          signers: { 'eip155:*': ['0x0000000000000000000000000000000000000001'] },
        };
      },
    };

    it('Debits 3, 8, 4, 5 Stripe credits, fires matching Apify PPE counts, and challenges exact Base USDC x402 amounts', async () => {
      const runtime = createAppRuntime({
        configOverrides: {
          ledgerDbPath: ':memory:',
          auth: { required: true, stripeWebhookSecret: 'whsec_test', adminApiToken: 'adm_test' },
          x402: {
            enabled: true,
            payTo: '0x2222222222222222222222222222222222222222',
            network: 'eip155:8453',
            facilitatorUrl: 'https://facilitator.payai.network',
            facilitatorApiKey: '',
            cdpApiKeyName: '',
            cdpApiKeyPrivateKey: '',
          },
        },
      });
      try {
        const acct = runtime.creditLedger.createAccount({ label: 'matrix-4new', initialCredits: 30 });
        const app = createHttpApp(runtime, { x402FacilitatorClient: mockFacilitator, x402SyncOnStart: true });
        const authHeaders = {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${acct.rawKey}`,
        };

        const cases = [
          { meta: MAX_FOB_REVERSE_SEO_METADATA, expectedUsdc: '30000' },
          { meta: ENTITY_DOMAIN_CONSISTENCY_SEO_METADATA, expectedUsdc: '80000' },
          { meta: OSS_PACKAGE_HEALTH_SEO_METADATA, expectedUsdc: '40000' },
          { meta: SHOPIFY_CATALOG_DIFF_SEO_METADATA, expectedUsdc: '50000' },
        ] as const;

        let expectedBalance = 30;
        for (const item of cases) {
          // Unpaid valid request -> x402 402 with exact USDC amount
          const unpaid = await app.request(item.meta.routePath, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(item.meta.inputExample),
          });
          assert.equal(unpaid.status, 402, `Expected 402 on ${item.meta.routePath}`);
          const decoded = JSON.parse(
            Buffer.from(unpaid.headers.get('payment-required')!, 'base64').toString('utf8'),
          ) as { accepts?: Array<{ amount?: string }> };
          assert.equal(decoded.accepts?.[0]?.amount, item.expectedUsdc);

          // Paid Stripe credit request -> exact fine-grained debit
          const paid = await app.request(item.meta.routePath, {
            method: 'POST',
            headers: authHeaders,
            body: JSON.stringify(item.meta.inputExample),
          });
          assert.equal(paid.status, 200, `Expected 200 on ${item.meta.routePath}`);
          expectedBalance -= item.meta.creditsPerCall;
          assert.equal(paid.headers.get('x-credits-charged'), String(item.meta.creditsPerCall));
          assert.equal(paid.headers.get('x-credits-remaining'), String(expectedBalance));
        }

        // Remaining balance: 30 - (3 + 8 + 4 + 5) = 10
        assert.equal(expectedBalance, 10);

        // Apify PPE via MCP fires unitcost-credit with counts 3, 8, 4, 5
        const ppeCharges: Array<{ eventName: string; count: number }> = [];
        const standbyApp = createHttpApp(runtime, {
          apifyChargeFn: async ({ eventName, count }) => {
            ppeCharges.push({ eventName, count: count ?? 1 });
          },
        });
        for (const [idx, item] of cases.entries()) {
          const mcpRes = await standbyApp.request('/mcp', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream' },
            body: JSON.stringify({
              jsonrpc: '2.0',
              id: idx + 1,
              method: 'tools/call',
              params: { name: item.meta.mcpName, arguments: item.meta.inputExample },
            }),
          });
          assert.equal(mcpRes.status, 200);
          const json = (await mcpRes.json()) as { result?: { isError?: boolean } };
          assert.notEqual(json.result?.isError, true, `MCP failed for ${item.meta.mcpName}`);
        }
        assert.deepEqual(ppeCharges, [
          { eventName: APIFY_PPE_EVENT_NAME, count: 3 },
          { eventName: APIFY_PPE_EVENT_NAME, count: 8 },
          { eventName: APIFY_PPE_EVENT_NAME, count: 4 },
          { eventName: APIFY_PPE_EVENT_NAME, count: 5 },
        ]);
      } finally {
        runtime.close();
      }
    });
  });
});
