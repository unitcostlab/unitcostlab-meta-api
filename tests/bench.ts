import { createAppRuntime } from '../src/core/runtime.js';
import { CnUsLandedCostInputSchema } from '../src/tools/cn-us-landed-cost/schema.js';

process.env.LOG_SILENT = '1';

function percentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  const idx = Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1);
  return Number(sorted[idx]!.toFixed(2));
}

async function runBenchmark(): Promise<void> {
  const runtime = createAppRuntime({
    configOverrides: { ledgerDbPath: ':memory:' },
    recallFetcher: async () => ({ count: 14, topHazards: ['Choking hazard', 'Small parts'] }),
  });

  try {
    console.log(
      `[bench] HTS DB: ${runtime.htsStore.meta.releaseName} (${runtime.htsStore.meta.recordCount} lines)`,
    );

    // Warm-up
    const modeAInput = CnUsLandedCostInputSchema.parse({
      hts_code: '9503.00.0073',
      origin_country: 'CN',
      destination_country: 'US',
      unit_fob_usd: 2.4,
      quantity: 500,
      shipping_mode: 'express_air',
      unit_weight_kg: 0.08,
      carton_cm: { length: 50, width: 40, height: 30 },
      units_per_carton: 100,
      target_audience: 'adult_collectible_14plus',
    });
    const warmRes = await runtime.landedCostService.calculate(modeAInput);

    // Mode A benchmark: 100 iterations
    const modeALatencies: number[] = [];
    let maxBytes = warmRes.responseBytes;
    const htsPool = ['9503.00.0073', '9504.40.0000', '8517.62.0090', '7326.90.8688', '9617.00.1000'];

    for (let i = 0; i < 100; i += 1) {
      const input = CnUsLandedCostInputSchema.parse({
        hts_code: htsPool[i % htsPool.length],
        origin_country: i % 5 === 0 ? 'HK' : 'CN',
        unit_fob_usd: 2.5 + (i % 7),
        quantity: 200 + i * 10,
        shipping_mode: i % 2 === 0 ? 'express_air' : 'ocean_lcl',
        unit_weight_kg: 0.12,
        carton_cm: { length: 48, width: 38, height: 28 },
        units_per_carton: 80,
      });
      const t0 = performance.now();
      const res = await runtime.landedCostService.calculate(input);
      modeALatencies.push(performance.now() - t0);
      if (res.responseBytes > maxBytes) maxBytes = res.responseBytes;
    }
    modeALatencies.sort((a, b) => a - b);

    // Mode B benchmark: FTS5 deterministic fallback (cold miss vs warm L1 hit)
    const modeBColdLatencies: number[] = [];
    const modeBWarmLatencies: number[] = [];
    const queries = [
      '304 stainless steel insulated travel mug 500ml',
      'plush stuffed collectible animal keychain pendant',
      'bluetooth wireless earbuds charging case lithium',
      'printed trading card deck playing cards tabletop',
      'silicone phone case cover protective sleeve',
      'ceramic coffee mug stoneware kitchenware',
      'usb-c fast wall charger power adapter 65w',
      'aluminum laptop stand foldable desk holder',
      'cotton graphic t-shirt knitted apparel',
      'acrylic anime figure display stand collectible',
    ];

    for (const q of queries) {
      const inp = CnUsLandedCostInputSchema.parse({
        product_description: q,
        origin_country: 'CN',
        unit_fob_usd: 3.5,
        quantity: 400,
        shipping_mode: 'express_air',
      });
      const t0 = performance.now();
      const res = await runtime.landedCostService.calculate(inp);
      modeBColdLatencies.push(performance.now() - t0);
      if (res.responseBytes > maxBytes) maxBytes = res.responseBytes;
    }

    for (let i = 0; i < 50; i += 1) {
      const q = queries[i % queries.length]!;
      const inp = CnUsLandedCostInputSchema.parse({
        product_description: q,
        origin_country: 'CN',
        unit_fob_usd: 4.0 + (i % 5),
        quantity: 1000 + i * 50,
        shipping_mode: 'ocean_lcl',
      });
      const t0 = performance.now();
      const res = await runtime.landedCostService.calculate(inp);
      modeBWarmLatencies.push(performance.now() - t0);
      if (res.responseBytes > maxBytes) maxBytes = res.responseBytes;
    }

    modeBColdLatencies.sort((a, b) => a - b);
    modeBWarmLatencies.sort((a, b) => a - b);

    console.log(
      JSON.stringify(
        {
          hts_release: runtime.htsStore.meta.releaseName,
          hts_records: runtime.htsStore.meta.recordCount,
          mode_a_n100: {
            p50_ms: percentile(modeALatencies, 50),
            p95_ms: percentile(modeALatencies, 95),
            max_ms: percentile(modeALatencies, 100),
          },
          mode_b_fts_cold_n10: {
            p50_ms: percentile(modeBColdLatencies, 50),
            p95_ms: percentile(modeBColdLatencies, 95),
            max_ms: percentile(modeBColdLatencies, 100),
          },
          mode_b_l1_warm_n50: {
            p50_ms: percentile(modeBWarmLatencies, 50),
            p95_ms: percentile(modeBWarmLatencies, 95),
            max_ms: percentile(modeBWarmLatencies, 100),
          },
          max_response_bytes: maxBytes,
          within_3kb_iron_rule: maxBytes <= 3072,
          classification_cache: runtime.classificationCache.stats(),
        },
        null,
        2,
      ),
    );
  } finally {
    runtime.close();
  }
}

runBenchmark().catch((err) => {
  console.error('[bench] Failed:', err);
  process.exit(1);
});
