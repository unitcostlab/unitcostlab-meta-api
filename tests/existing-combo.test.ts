import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createComboRuntime } from '../src/combos/orchestrator.js';
import { crossPlatformTopicEchoTool as echo } from '../src/combos/tools/cross-platform-topic-echo.js';

test('C11 aggregates all pages before counting distinct platforms and IDs', async t => {
  const runtime = await createComboRuntime({ monidApiKey: '' });
  t.after(() => runtime.close());
  const reddit = { platform: 'reddit', items: [{ id: '1', title: 'Espresso grinder noise' }] };
  const run = async (platform_batches: unknown[]) => (await echo.execute(echo.inputSchema.parse({
    anchor_topic: 'espresso', candidate_themes: [{ theme: 'noise', keywords: ['noise'] }], platform_batches,
  }), runtime.context)).output;
  const single = await run([reddit, reddit]);
  assert.equal(single.validated_themes_count, 0);
  assert.deepEqual(single.platforms_evaluated, [{
    platform: 'reddit', raw_count: 2, duplicates_removed: 1,
    anchor_mismatches_skipped: 0, unique_anchored_count: 1,
  }]);
  const mixed = await run([reddit, reddit, { platform: 'youtube', items: [{ id: '1', title: 'Testing espresso machine noise' }] }]);
  assert.equal(mixed.validated_themes_count, 1);
  assert.equal(reddit.items.length, 1);
});
