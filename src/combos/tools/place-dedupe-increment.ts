import { z } from 'zod';
import { ComboUpstreamError, measureJsonBytes, roundNum } from '../orchestrator.js';
import type { ComboToolModule } from '../types.js';

const MapRowSchema = z.object({
  place_id: z.string().max(160).optional().nullable(),
  title: z.string().max(200).optional(),
  address: z.string().max(240).optional(),
  rating: z.number().min(0).max(5).optional(),
});

const QueryBatchSchema = z.object({
  query: z.string().min(1).max(200),
  rows: z.array(MapRowSchema).max(200).optional(),
});

const InputBaseSchema = z.object({
  batch_a: QueryBatchSchema.describe('Baseline viewport map query + rows'),
  batch_b: QueryBatchSchema.describe('Second viewport map query + rows to deduplicate against batch_a'),
  estimated_detail_cost_per_place_usd: z
    .number()
    .min(0)
    .max(1)
    .default(0.01)
    .describe('Optional downstream per-place enrichment cost to quantify exact avoided waste'),
});

function extractPlaces(output: unknown): Array<z.infer<typeof MapRowSchema>> {
  const obj = output as { places?: unknown[]; results?: unknown[] } | null;
  const rows = Array.isArray(obj?.places) ? obj.places : Array.isArray(obj?.results) ? obj.results : [];
  return (rows as Array<Record<string, unknown>>).slice(0, 100).map((r) => ({
    place_id: typeof r.place_id === 'string' ? r.place_id : typeof r.placeId === 'string' ? r.placeId : null,
    title: typeof r.title === 'string' ? r.title : typeof r.name === 'string' ? r.name : undefined,
    address: typeof r.address === 'string' ? r.address : undefined,
    rating: typeof r.rating === 'number' ? r.rating : undefined,
  }));
}

export const placeDedupeIncrementTool: ComboToolModule<z.infer<typeof InputBaseSchema>> = {
  slug: 'place-dedupe-increment',
  routePath: '/v1/combos/place-dedupe-increment',
  mcpName: 'place_dedupe_increment',
  title: 'Google Maps Dual-Query Place ID Dedupe & Incremental Yield Engine',
  titleZh: '地图同视口双查询 Place ID 增量去重与省费引擎',
  group: 'local-travel-vertical',
  breadth: 'BROAD',
  operator: 'R5_CROSS_PLATFORM_ECHO',
  entityKey: 'local_place',
  creditsPerCall: 4,
  priceUsd: 0.04,
  upstreamCostCapUsd: 0.004,
  latencyTarget: '30-1500ms',
  openWorldHint: true,
  description:
    'Computes exact Place ID set-difference between two local map queries, returns strictly net-new row indices to enrich, flags duplicate overlaps and missing-ID rows (never blindly merging same-name branches), and quantifies avoided downstream API spend.',
  cognitiveGap:
    'Enriching overlapping local search keywords ("specialty coffee" + "espresso bar") wastes 20–50% of downstream review/detail API budget on duplicate places.',
  sourcesSummary: ['Caller Map Batches ($0) or Optional Monid litescrape:/google/maps ×2 ($0.0003)'],
  tags: ['google-maps', 'place-id', 'dedupe', 'local-leads', 'cost-savings'],
  searchKeywords: ['google maps', 'place_id', 'dedupe', 'local', 'places', 'enrichment', '地图', '去重', '门店', '新增', '省费'],
  inputBaseSchema: InputBaseSchema,
  inputSchema: InputBaseSchema,
  inputExample: {
    batch_a: {
      query: 'specialty coffee austin',
      rows: [
        { place_id: 'ChIJ_001', title: 'Houndstooth Coffee' },
        { place_id: 'ChIJ_002', title: 'Flat Track Coffee' },
      ],
    },
    batch_b: {
      query: 'espresso bar austin',
      rows: [
        { place_id: 'ChIJ_002', title: 'Flat Track Coffee' },
        { place_id: 'ChIJ_003', title: 'Figure 8 Coffee' },
        { place_id: null, title: 'Unnamed Pop-up Cart' },
      ],
    },
    estimated_detail_cost_per_place_usd: 0.01,
  },
  outputExample: {
    net_new_count: 1,
    shared_place_count: 1,
    missing_place_id_count_b: 1,
  },
  scenarios: [
    {
      taskSlug: 'dedupe-dual-map-queries-before-enrichment',
      title: 'Find net-new Google Maps Place IDs between two keywords to cut duplicate enrichment spend',
      searchIntentQuery: 'deduplicate Google Maps place_id across two queries incremental yield',
      summary: 'Separates overlapping places, net-new places, and missing-ID rows before paying for reviews or details.',
      payload: {
        batch_a: {
          query: 'specialty coffee austin',
          rows: [
            { place_id: 'ChIJ_001', title: 'Houndstooth Coffee' },
            { place_id: 'ChIJ_002', title: 'Flat Track Coffee' },
          ],
        },
        batch_b: {
          query: 'espresso bar austin',
          rows: [
            { place_id: 'ChIJ_002', title: 'Flat Track Coffee' },
            { place_id: 'ChIJ_003', title: 'Figure 8 Coffee' },
            { place_id: null, title: 'Unnamed Pop-up Cart' },
          ],
        },
      },
    },
  ],
  async execute(input, ctx) {
    const guard = ctx.createCostGuard(this.upstreamCostCapUsd, this.priceUsd);
    let rowsA = input.batch_a.rows;
    let rowsB = input.batch_b.rows;

    if (!rowsA || !rowsB) {
      if (!ctx.runMonid) {
        throw new ComboUpstreamError(
          'MAP_BATCH_OR_MONID_REQUIRED',
          'Provide rows for both batch_a and batch_b ($0 upstream), or configure MONID_API_KEY for live Maps fetch. Zero charge applied.',
        );
      }
      const [resA, resB] = await Promise.all([
        rowsA
          ? Promise.resolve({ ok: true, output: null, costUsd: 0 })
          : ctx.runMonid(
              { provider: 'litescrape', endpoint: '/google/maps', input: { query: input.batch_a.query }, maxCostUsd: 0.001, tag: 'maps_a' },
              guard,
            ),
        rowsB
          ? Promise.resolve({ ok: true, output: null, costUsd: 0 })
          : ctx.runMonid(
              { provider: 'litescrape', endpoint: '/google/maps', input: { query: input.batch_b.query }, maxCostUsd: 0.001, tag: 'maps_b' },
              guard,
            ),
      ]);
      if (!resA.ok || !resB.ok) {
        throw new ComboUpstreamError('MONID_MAPS_FETCH_FAILED', 'One or both live Google Maps queries failed. Zero charge applied.');
      }
      if (!rowsA) rowsA = extractPlaces(resA.output);
      if (!rowsB) rowsB = extractPlaces(resB.output);
    }

    const indexA = new Map<string, number>();
    let missingIdA = 0;
    rowsA.forEach((row, idx) => {
      const pid = row.place_id?.trim();
      if (!pid) {
        missingIdA += 1;
        return;
      }
      if (!indexA.has(pid)) indexA.set(pid, idx);
    });

    const seenB = new Set<string>();
    const sharedPairs: Array<{ place_id: string; index_a: number; index_b: number; title: string | null }> = [];
    const netNewIndicesB: number[] = [];
    const netNewPlaces: Array<{ index_b: number; place_id: string; title: string | null }> = [];
    const intraBatchDuplicateIndicesB: number[] = [];
    const missingIdIndicesB: number[] = [];

    rowsB.forEach((row, idx) => {
      const pid = row.place_id?.trim();
      if (!pid) {
        missingIdIndicesB.push(idx);
        return;
      }
      if (seenB.has(pid)) {
        intraBatchDuplicateIndicesB.push(idx);
        return;
      }
      seenB.add(pid);

      const matchA = indexA.get(pid);
      if (matchA !== undefined) {
        sharedPairs.push({ place_id: pid, index_a: matchA, index_b: idx, title: row.title ?? null });
      } else {
        netNewIndicesB.push(idx);
        netNewPlaces.push({ index_b: idx, place_id: pid, title: row.title ?? null });
      }
    });

    const duplicatesAvoided = sharedPairs.length + intraBatchDuplicateIndicesB.length;
    const validRowsB = rowsB.length - missingIdIndicesB.length;
    const wasteAvoidedPct = validRowsB > 0 ? roundNum((duplicatesAvoided / validRowsB) * 100, 1) : 0;
    const estimatedSavingsUsd = roundNum(duplicatesAvoided * input.estimated_detail_cost_per_place_usd, 4);

    const output = {
      query_a: input.batch_a.query,
      query_b: input.batch_b.query,
      total_rows_a: rowsA.length,
      total_rows_b: rowsB.length,
      unique_place_ids_a: indexA.size,
      shared_place_count: sharedPairs.length,
      intra_batch_duplicates_b: intraBatchDuplicateIndicesB.length,
      net_new_count: netNewIndicesB.length,
      missing_place_id_count_a: missingIdA,
      missing_place_id_count_b: missingIdIndicesB.length,
      avoided_enrichment_waste_pct: wasteAvoidedPct,
      estimated_avoided_downstream_usd: estimatedSavingsUsd,
      net_new_row_indices_b: netNewIndicesB,
      net_new_places: netNewPlaces.slice(0, 50),
      shared_pairs: sharedPairs.slice(0, 50),
      missing_id_row_indices_b: missingIdIndicesB,
      refusal_boundary:
        'Deduplicates strictly on identical non-empty place_id. Same-name branches or rows missing place_id are never merged by title and are surfaced in missing_id_row_indices_b for review.',
      meta: {
        operator: 'R5_CROSS_PLATFORM_ECHO',
        upstream_cost_usd: guard.totalSpentUsd,
        evaluated_at: ctx.nowIso(),
      },
    };

    return {
      output,
      upstreamCostUsd: guard.totalSpentUsd,
      responseBytes: measureJsonBytes(output),
    };
  },
};
