import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { SafeFetchResult } from '../src/core/safe-http.js';
import { UnsafeTargetError } from '../src/core/safe-http.js';
import { defaultShopifyCatalogFetcher, normalizeProductList } from '../src/tools/shopify-catalog-diff/snapshot.js';
import {
  ShopifyCatalogDiffInputSchema as schema, SHOPIFY_CATALOG_DIFF_SEO_METADATA as meta,
} from '../src/tools/shopify-catalog-diff/schema.js';
import { ShopifyCatalogDiffService } from '../src/tools/shopify-catalog-diff/service.js';

const lamp = (id = '10', handle = 'desk-lamp', price = 90) => ({
  id, handle, title: 'Desk lamp',
  variants: [{ id: 'v1', title: 'Brass', price, compare_at_price: 100, available: true }],
});
const service = new ShopifyCatalogDiffService({});
const run = async (prev: unknown[], next: unknown[], opts = {}) =>
  (await service.diff(schema.parse({ baseline_products: prev, current_products: next, ...opts })));
const read = async (prev: unknown[], next: unknown[], opts = {}) => (await run(prev, next, opts)).output;

describe('Shopify catalog decisions', () => {
  it('separates matched-variant price movement from new assortment and missing stock', async () => {
    const { output: o, responseBytes } = await service.diff(schema.parse(meta.inputExample));
    assert.equal(o.verdict, 'CHANGES_DETECTED');
    assert.equal(o.summary.matched_basket_change_pct, -3.57);
    assert.equal(o.summary.current_avg_price, 108.75);
    assert.equal(o.summary.in_stock_price_cuts_count, 1);
    assert.equal(o.coverage.matched_variants, 3);
    assert.equal(o.coverage.fallback_product_matches, 0);
    assert.equal(o.coverage.unknown_availability, 0);
    assert.equal(o.coverage.omitted_events, 0);
    assert.match(o.next_action, /merino-runner-black/);
    assert.equal(responseBytes, Buffer.byteLength(JSON.stringify(o)));
    assert.ok(responseBytes <= 3072, String(responseBytes));
  });

  it('keeps the actionable cut in a bounded report and separates the in-stock basket from unavailable prices', async () => {
    const assortment = (after: boolean) => Array.from({ length: 30 }, (_, i) => ({
      id: String(i), title: 'Lamp ' + i, handle: 'lamp-' + i,
      variants: [{ id: 'v' + i, price: !after ? 100 : i === 29 ? 95 : 200, available: i === 29 }],
    }));
    for (const include_compact_snapshot of [true, false]) {
      const o = await read(assortment(false), assortment(true), { include_compact_snapshot });
      assert.equal(o.summary.matched_basket_change_pct, 96.5);
      assert.deepEqual(o.summary.in_stock_basket, { variants: 1, before: 100, after: 95, change_pct: -5 });
      assert.ok(o.coverage.omitted_events >= 10);
      assert.match(o.next_action, /lamp-29/);
      assert.equal(o.price_changes[0]?.handle, 'lamp-29');
      assert.equal(o.price_changes[0]?.was_available, true);
    }
    const before = [{ ...lamp(), variants: [
      { id: 'a', price: 0, available: true }, { id: 'b', price: 2, available: null }, { id: 'c', price: 4, available: false },
    ] }];
    const after = [{ ...lamp(), variants: ['a', 'b', 'c'].map(id => ({ id, price: 1, available: true })) }];
    assert.deepEqual((await read(before, after)).summary.in_stock_basket, { variants: 1, before: 0, after: 1, change_pct: null });
    assert.equal((await read([], after)).summary.in_stock_basket, null);
  });

  it('tracks renames by ID before falling back to a handle, including handle reuse', async () => {
    const o = await read([lamp()], [lamp('11', 'desk-lamp', 300), lamp('10', 'new-name', 70)]);
    assert.deepEqual(o.handle_changes, [{ id: '10', old_handle: 'desk-lamp', new_handle: 'new-name' }]);
    assert.equal(o.summary.new_products_count, 1);
    assert.equal(o.summary.removed_products_count, 0);
    assert.deepEqual(o.price_changes.map(v => v.new_price), [70]);
    const reuse = await read([lamp()], [lamp('11', 'desk-lamp', 300)]);
    assert.equal(reuse.summary.new_products_count, 1);
    assert.equal(reuse.summary.removed_products_count, 1);
    assert.equal(reuse.summary.matched_basket_change_pct, null);
    assert.equal(reuse.price_changes.length, 0);
  });

  it('matches unique fallback SKUs, exposes weaker keys, and distinguishes variant replacement from a stockout', async () => {
    const p = { handle: 'a', title: 'A', variants: [
      { sku: 'red', price: 20 }, { id: 'old', sku: 'blue', price: 33, available: true },
    ] };
    const q = { ...p, id: 77, variants: [
      { id: 'new', sku: 'blue', price: 9, available: false }, { id: 'new-red', sku: 'red', price: 18 },
    ] };
    const o = await read([p], [q]);
    assert.equal(o.coverage.fallback_product_matches, 1);
    assert.equal(o.coverage.fallback_variant_matches, 1);
    assert.equal(o.summary.price_cuts_count, 1);
    assert.equal(o.summary.in_stock_price_cuts_count, 0);
    assert.equal(o.summary.stockouts_count, 0);
    assert.deepEqual(o.variant_changes.map(x => [x.event, x.variant_key]), [['ADDED', 'new'], ['REMOVED', 'old']]);
    assert.equal(o.coverage.unknown_availability, 1);
    assert.equal(o.summary.current_in_stock_variant_ratio_pct, 0);
  });

  it('separates effective price changes, reference-only discounts and unobserved references', async () => {
    const compare = (price: number, compare_at_price?: number | null) => ({
      ...lamp(), variants: [{ id: 'v1', price, compare_at_price, available: null }],
    });
    const promo = await read([lamp()], [compare(70, 100)]);
    assert.deepEqual(promo.discount_changes.map(p => [p.event, p.basis, p.old_discount_pct, p.new_discount_pct]),
      [['PROMO_CHANGED', 'PRICE_ONLY', 10, 30]]);
    const ref = await read([compare(90, null)], [compare(90, 110)]);
    assert.equal(ref.discount_changes[0]?.basis, 'REFERENCE_ONLY');
    assert.equal(ref.discount_changes[0]?.event, 'PROMO_STARTED');
    assert.equal(ref.price_changes.length, 0);
    assert.equal((await read([compare(90, 100)], [compare(90, null)])).discount_changes[0]?.event, 'PROMO_ENDED');
    assert.equal((await read([compare(90, 80)], [compare(90, 75)])).discount_changes.length, 0);
    assert.equal((await read([lamp()], [compare(90)])).discount_changes.length, 0);
    assert.equal(promo.summary.current_in_stock_variant_ratio_pct, null);
    assert.equal(promo.availability_changes.length, 0);
  });

  it('does not round before the alert threshold and never fabricates a percentage for a free item', async () => {
    const p = (price: number) => lamp('p', 'item', price);
    const o = await read([p(100)], [p(99.501)], { price_change_threshold_pct: 0.5 });
    assert.equal(o.price_changes.length, 0);
    assert.equal(o.summary.matched_basket_change_pct, -0.5);
    const border = await read([p(100)], [p(99.5)], { price_change_threshold_pct: 0.5 });
    assert.equal(border.price_changes[0]?.delta_amount, -0.5);
    const zero = await read([p(0)], [p(0.005)]);
    assert.equal(zero.price_changes[0]?.delta_pct, null);
    assert.equal(zero.summary.matched_basket_change_pct, null);
    assert.equal(zero.price_changes[0]?.delta_amount, 0.005);
  });

  it('rejects malformed prices, ambiguous IDs, scope mismatches and backwards observations before lookup', () => {
    for (const price of ['20abc10', '-12', '1,99', 'NaN', '1e3', null, 0.00001, 10_000_001]) {
      const product = { ...lamp(), variants: [{ price }] };
      assert.equal(schema.safeParse({ baseline_products: [], current_products: [product] }).success, false, String(price));
    }
    for (const current_products of [
      [lamp(), lamp('10', 'other')], [lamp(), lamp('11', 'DESK-LAMP')], [{ ...lamp(), id: 2 ** 55 }],
      [{ ...lamp(), variants: [{ price: 5 }, { price: 7 }] }],
      [{ ...lamp(), variants: [{ id: 1, price: 5 }, { id: '1', price: 7 }] }],
    ]) assert.equal(schema.safeParse({ baseline_products: [], current_products }).success, false);
    for (const [baseline_context, current_context] of [
      [{ currency: 'USD' }, { currency: 'EUR' }], [{ market: 'JP' }, { market: 'US' }],
      [{ store_domain: 'a.example' }, { store_domain: 'b.example' }],
      [{ captured_at: '2026-10-12T12:30:00Z' }, { captured_at: '2026-10-12T13:00:00+01:00' }],
    ]) assert.equal(schema.safeParse({ baseline_products: [], current_products: [lamp()], baseline_context, current_context }).success, false);
    assert.equal(schema.safeParse({ store_domain: 'shop.example', current_context: { complete: true } }).success, false);
  });

  it('does not convert partial coverage into launches, removals or a false no-change verdict', async () => {
    const baseline = [lamp(), lamp('30', 'old')];
    const current = [lamp('10', 'desk-lamp', 70), lamp('20', 'other')];
    for (const partial of ['baseline_context', 'current_context']) {
      const o = await read(baseline, current, { [partial]: { complete: false } });
      assert.equal(o.verdict, 'PARTIAL_COVERAGE');
      assert.equal(o.summary.price_cuts_count, 1);
      assert.equal(o.summary.new_products_count + o.summary.removed_products_count, 0);
      assert.equal(o.coverage.current_only_unconfirmed, 1);
      assert.equal(o.coverage.baseline_only_unconfirmed, 1);
    }
  });

  it('round-trips more than 40 products, 10 variants and unknown stock without corrupting fallback keys', async () => {
    const current = Array.from({ length: 41 }, (_, i) => ({
      ...lamp(String(i), 'item-' + i),
      variants: Array.from({ length: i === 0 ? 11 : 1 }, (_, j) => ({ sku: 's-' + j, price: '1.0300' })),
    }));
    const o = await read([], current, { include_compact_snapshot: true });
    assert.equal(o.compact_current_snapshot?.length, 41);
    assert.equal(o.compact_current_snapshot?.[0]?.variants.length, 11);
    assert.equal(o.compact_current_snapshot?.[0]?.variants[0]?.available, null);
    const replay = await read(o.compact_current_snapshot!, current, { baseline_context: o.current_context });
    assert.equal(replay.verdict, 'NO_CHANGES');
    assert.equal(replay.coverage.matched_variants, 51);
    assert.equal(replay.coverage.fallback_variant_matches, 51);
    assert.equal(replay.summary.current_in_stock_variant_ratio_pct, null);
  });

  it('bounds multibyte output with exact counts and never slices through variants', async () => {
    const list = (price: number) => Array.from({ length: 90 }, (_, i) => ({
      id: i, handle: '灯-' + i, title: '样本'.repeat(40),
      variants: Array.from({ length: 3 }, (_, j) => ({ id: i * 100 + j, price, available: price > 5 })),
    }));
    for (const save of [false, true]) {
      const { output: o, responseBytes } = await run(list(8), list(4), { include_compact_snapshot: save });
      assert.ok(responseBytes <= (save ? 16_384 : 8192));
      assert.equal(o.summary.price_cuts_count, 270);
      assert.equal(o.summary.stockouts_count, 270);
      assert.equal(o.coverage.omitted_events, 540 - o.price_changes.length - o.availability_changes.length);
      if (save) {
        assert.equal(o.current_context.complete, false);
        assert.ok(o.compact_current_snapshot!.every(p => p.variants.length === 3));
        assert.equal(o.coverage.snapshot_omitted_products + o.compact_current_snapshot!.length, 90);
      }
    }
  });
});

describe('Public Shopify catalog', () => {
  const response = (products: unknown[]): SafeFetchResult => ({
    ok: true, status: 200, finalUrl: 'https://store.example/products.json', contentType: 'application/json',
    truncated: false, bodyText: JSON.stringify({ products }),
  });

  it('makes one fresh bounded read, detects an extra row and reports no invented removals', async t => {
    t.mock.timers.enable({ apis: ['Date'], now: Date.UTC(2026, 11, 20, 8) });
    let reads = 0;
    const live = new ShopifyCatalogDiffService({
      catalogFetcher: (domain, limit) => defaultShopifyCatalogFetcher(domain, limit, async (url, opts) => {
        reads++;
        assert.equal(new URL(url).searchParams.get('limit'), '2');
        assert.equal(opts?.maxBytes, 1_500_000);
        assert.equal(opts?.allowRedirect?.(new URL(url), new URL('https://wrong.example/products.json?limit=2')), false);
        return response([lamp('10', 'desk-lamp', reads === 1 ? 90 : 70), lamp('20', 'extra')]);
      }),
    });
    const request = { store_domain: 'store.example', limit: 1 };
    const a = (await live.diff(schema.parse(request))).output;
    assert.equal(a.current_context.complete, false);
    assert.equal(a.compact_current_snapshot?.length, 1);
    assert.equal(a.verdict, 'BASELINE_READY');
    const next = {
      ...request, baseline_products: a.compact_current_snapshot, baseline_context: a.current_context,
    };
    assert.throws(() => schema.parse(next), /The baseline must precede the current observation/);
    assert.equal(reads, 1);
    t.mock.timers.tick(1);
    const b = (await live.diff(schema.parse(next))).output;
    const first = a.current_context.captured_at;
    const second = b.current_context.captured_at;
    assert.ok(typeof first === 'string' && typeof second === 'string');
    assert.equal(Date.parse(second) - Date.parse(first), 1);
    assert.equal(reads, 2);
    assert.equal(b.meta.cache_hit, false);
    assert.equal(b.verdict, 'PARTIAL_COVERAGE');
    assert.equal(b.summary.price_cuts_count, 1);
    assert.equal(b.summary.removed_products_count, 0);
  });

  it('fails closed on refusal, incomplete data, damaged JSON, duplicate identities, empty catalogs and timeouts', async () => {
    for (const bad of [
      { ...response([lamp()]), truncated: true }, { ...response([lamp()]), status: 429, ok: false },
      { ...response([lamp()]), bodyText: 'unexpected' }, response([lamp(), lamp()]), response([]),
      response([lamp(), { ...lamp('20', 'b'), variants: [{ price: 'call' }] }]),
    ]) {
      const live = new ShopifyCatalogDiffService({
        catalogFetcher: (d, n) => defaultShopifyCatalogFetcher(d, n, async () => bad),
      });
      await assert.rejects(live.diff(schema.parse({ store_domain: 'shop.example', baseline_products: [lamp()] })),
        { code: 'SHOPIFY_CATALOG_UNAVAILABLE', httpStatus: 503 });
    }
    for (const err of [new Error('timeout'), new UnsafeTargetError('private')]) {
      const live = new ShopifyCatalogDiffService({ catalogFetcher: async () => { throw err; } });
      await assert.rejects(live.diff(schema.parse({ store_domain: 'shop.example' })),
        { httpStatus: err instanceof UnsafeTargetError ? 400 : 503 });
    }
  });

  it('treats legacy live baselines without coverage as samples even on a complete response', async () => {
    const live = new ShopifyCatalogDiffService({
      catalogFetcher: async () => ({ status: 'OK', httpStatus: 200, complete: true, products: normalizeProductList([lamp()]) }),
    });
    const legacy = (await live.diff(schema.parse({ store_domain: 'shop.example', baseline_products: [lamp('20','old')] }))).output;
    assert.equal(legacy.summary.removed_products_count, 0);
    const marked = (await live.diff(schema.parse({
      store_domain: 'shop.example', baseline_products: [lamp('20', 'old')], baseline_context: { complete: true },
    }))).output;
    assert.equal(marked.summary.removed_products_count, 1);
  });
});

describe('Shopify Storefront API connections', () => {
  const pageInfo = { hasNextPage: false, hasPreviousPage: false };
  const money = (amount: string, currencyCode = 'USD') => ({ amount, currencyCode });
  const connection = (price: string, page = pageInfo, currency = 'USD') => ({
    pageInfo,
    nodes: [{
      id: 'gid://shopify/Product/9007199254740993', title: 'First pressing', handle: 'limited',
      variants: {
        pageInfo: page,
        nodes: [{
          id: 'gid://shopify/ProductVariant/901', title: 'Black', availableForSale: true,
          price: money(price, currency), compareAtPrice: money('30', currency),
        }],
      },
    }],
  });
  const parse = (a: unknown, b: unknown) => schema.parse({ baseline_products: a, current_products: b });

  it('accepts Storefront edges without losing pagination or inventing a second identity', async () => {
    const current = connection('20');
    const product = current.nodes[0]!;
    const node = { ...product, variants: {
      pageInfo, edges: product.variants.nodes.map(v => ({ cursor: 'v1', node: v })),
    } };
    const raw = { pageInfo, edges: [{ cursor: 'p1', node }] };
    const { output } = await service.diff(parse(connection('25'), raw));
    assert.equal(output.coverage.matched_variants, 1);
    assert.equal(output.summary.matched_basket_change_pct, -20);
    assert.equal(output.verdict, 'CHANGES_DETECTED');
    const page = { pageInfo: { hasNextPage: false }, edges: raw.edges };
    assert.equal((await service.diff(parse(current, page))).output.verdict, 'PARTIAL_COVERAGE');
    assert.throws(() => parse(current, { ...raw, nodes: current.nodes }), /nodes or edges/);
    assert.throws(() => parse(current, { ...raw, edges: [...raw.edges, {
      node: { ...node, id: 'gid://shopify/Product/12', handle: 'other' },
    }] }), /Duplicate Storefront variant/);
  });

  it('saves a first observation on explicit request and compares only the verifiable part on replay', async () => {
    const source = connection('25.00', { ...pageInfo, hasNextPage: true });
    assert.equal(schema.safeParse({ current_products: source }).success, false);
    assert.equal(schema.safeParse({ current_products: [], include_compact_snapshot: true }).success, false);
    const { output: first } = await service.diff(schema.parse({
      current_products: source, include_compact_snapshot: true,
      current_context: { market: 'US', captured_at: '2026-01-01T10:00:00Z' },
    }));
    assert.equal(first.meta.mode, 'SNAPSHOT_BASELINE');
    assert.equal(first.verdict, 'BASELINE_READY');
    assert.equal(first.summary.new_products_count, 0);
    assert.equal(first.current_context.complete, false);
    assert.equal(first.compact_current_snapshot?.length, 1);
    const { output: second } = await service.diff(schema.parse({
      baseline_products: first.compact_current_snapshot, baseline_context: first.current_context,
      current_products: connection('20.00'), current_context: { market: 'US', captured_at: '2026-01-02T10:00:00Z' },
    }));
    assert.equal(second.verdict, 'PARTIAL_COVERAGE');
    assert.equal(second.summary.matched_basket_change_pct, -20);
    assert.equal(second.summary.new_products_count, 0);
    assert.equal(second.summary.removed_products_count, 0);
  });

  it('normalizes a MoneyV2 connection and replays large GIDs across representations', async () => {
    const input = parse(connection('25.00'), connection('20.00'));
    const { output: first } = await service.diff(input);
    assert.equal(first.current_context.currency, 'USD');
    assert.equal(first.current_context.complete, true);
    assert.equal(first.price_changes[0]?.variant_key, '901');
    assert.equal(first.price_changes[0]?.delta_pct, -20);
    assert.equal(first.discount_changes[0]?.basis, 'PRICE_ONLY');
    const hybrid = schema.parse({
      baseline_products: connection('25.00'), current_context: { currency: 'USD' },
      current_products: [{
        id: '9007199254740993', title: 'First pressing', handle: 'edition',
        variants: [{ id: 901, price: 20, compare_at_price: 30, available: false }],
      }],
    });
    const { output: second } = await service.diff(hybrid);
    assert.equal(second.handle_changes[0]?.id, '9007199254740993');
    assert.equal(second.summary.stockouts_count, 1);
  });

  it('requires both pagination directions for products and variants, respecting explicit partial flags', async () => {
    for (const current of [
      { ...connection('20'), pageInfo: undefined },
      { ...connection('20'), pageInfo: { ...pageInfo, hasPreviousPage: true } },
      connection('20', { ...pageInfo, hasNextPage: true }),
    ]) {
      const o = (await service.diff(parse(connection('22'), current))).output;
      assert.equal(o.verdict, 'PARTIAL_COVERAGE');
      assert.equal(o.summary.price_cuts_count, 1);
    }
  });

  it('rejects duplicate GIDs, mixed MoneyV2 values and inconsistent declared currency', () => {
    const a = connection('20');
    const mixed = connection('25');
    mixed.nodes[0]!.variants.nodes[0]!.compareAtPrice = money('29', 'EUR');
    assert.throws(() => parse(a, mixed), /Mixed currencies/);
    assert.throws(() => parse(a, connection('20', pageInfo, 'JPY')), /same currency/);
    assert.throws(() => parse(a, { ...a, nodes: [...a.nodes, ...a.nodes] }), /Duplicate product/);
    assert.throws(() => schema.parse({ baseline_products: a, current_products: a, current_context: { currency: 'GBP' } }), /Mixed currencies/);
  });
});
