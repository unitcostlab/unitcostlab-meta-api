import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { z } from 'zod';
import type { AppRuntime } from '../src/core/runtime.js';
import type { defineProduct } from '../src/products/define.js';
import { verticalPresets } from '../src/products/vertical-presets.js';
import { outdoor } from '../src/products/wave23/catalog-events.js';
import { readiness } from '../src/products/wave23/site.js';

const checked: string[] = [];

function decision<T extends ReturnType<typeof defineProduct>>(
  tool: T, slug: string, verify: (result: z.output<T['outputSchema']>) => void,
) {
  checked.push(slug);
  test('#' + tool.index + ' ' + slug, async () => {
    const preset = verticalPresets[tool.index]?.find(p => p.taskSlug === slug);
    assert.ok(preset?.payload);
    const input = tool.inputSchema.parse(preset.payload);
    if (tool.index === 32) {
      assert.equal(input.live, false);
      assert.ok(input.snapshot);
    }
    const { output, upstreamCostUsd } = await tool.execute({} as AppRuntime, input);
    assert.equal(upstreamCostUsd, 0);
    verify(output);
  });
}

decision(readiness, 'retry-truncated-robots-before-policy-changes', out => {
  assert.equal(out.source, 'SNAPSHOT');
  assert.deepEqual(out.root_access, [
    { bot: 'OAI-SearchBot', signal: 'UNKNOWN' }, { bot: 'GPTBot', signal: 'UNKNOWN' },
  ]);
  assert.deepEqual(out.review, ['robots/UNKNOWN']);
});

decision(readiness, 'check-storefront-migration-sitemap-and-json-ld', out => {
  assert.equal(out.source, 'SNAPSHOT');
  assert.deepEqual(out.root_access, [{ bot: 'OAI-SearchBot', signal: 'NO_ROOT_BLOCK_OBSERVED' }]);
  assert.deepEqual(out.json_ld_types, []);
  assert.equal(out.files.sitemap, 'REDIRECT');
  assert.equal(out.files.home_json_ld, 'INVALID_OR_EMPTY');
});

decision(outdoor, 'check-heat-advisory-by-venue-zone', out => {
  assert.equal(out.verdict, 'REVIEW_ALERTS');
  assert.deepEqual(out.hits, [{ id: 'heat', event: 'Heat Advisory', severity: 'Moderate', match: 'ZONE' }]);
  assert.deepEqual(out.unresolved, []);
});

decision(outdoor, 'resolve-missing-venue-zone-before-race-start', out => {
  assert.equal(out.verdict, 'UNKNOWN');
  assert.deepEqual(out.hits, []);
  assert.deepEqual(out.unresolved, ['storm']);
});

test('each vertical preset has its own offline decision check and a distinct public task slug', () => {
  assert.deepEqual(Object.keys(verticalPresets).map(Number), [32, 38]);
  const presets = Object.values(verticalPresets).flat();
  const slugs = presets.map(p => p.taskSlug);
  assert.equal(presets.length, 4);
  assert.equal(new Set(slugs).size, 4);
  assert.deepEqual(slugs.sort(), checked.toSorted());
  for (const preset of presets) {
    assert.match(preset.taskSlug, /^(?!ucl-)[a-z]+(?:-[a-z]+)*$/);
    assert.ok(preset.taskSlug.length <= 56);
    assert.ok(preset.title.trim() && preset.summary.trim() && preset.searchIntentQuery.trim());
    assert.ok(!('id' in preset) && !('inputOverride' in preset));
    assert.doesNotMatch(JSON.stringify(preset), /\b(stripe|x402)\b|buy\.stripe\.com|checkout\/success|ama_live_/i);
  }
});
