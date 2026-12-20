import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { actorVerifier, relayHeader, relayRecipe, signActorRequest } from '../src/recipes/actor-relay.js';
import { RECIPES } from '../src/recipes/index.js';
import { createAppRuntime } from '../src/core/runtime.js';
import { createHttpApp } from '../src/shells/http-server.js';

const key = randomBytes(32).toString('hex');
const run = '123456ABCDEFGabcd';
const recipe = RECIPES[4]!;
const body = JSON.stringify(recipe.inputExample);
const path = recipe.routePath;

test('Actor proof binds run, nonce, timestamp, route and exact payload, and cannot be reused', () => {
  const verify = actorVerifier(key);
  const now = Date.now();
  const token = signActorRequest(key, run, path, body, now);
  assert.equal(verify(token, path, body + ' ', now), false);
  assert.equal(verify(token, RECIPES[0]!.routePath, body, now), false);
  assert.equal(verify(token, path, body, now + 31_000), false);
  assert.equal(verify(token.replace(run, '123456ABCDEFGabce'), path, body, now), false);
  assert.equal(verify(token, path, body, now), true);
  assert.equal(verify(token, path, body, now), false);
  assert.throws(() => signActorRequest(key, run, 'https://example.com', body));
});

test('only signed Actor delivery can dispatch and unavailable sources never charge', async t => {
  const old = process.env.UCL_ACTOR_VERIFY_KEY;
  process.env.UCL_ACTOR_VERIFY_KEY = key;
  t.after(() => {
    if (old === undefined) delete process.env.UCL_ACTOR_VERIFY_KEY;
    else process.env.UCL_ACTOR_VERIFY_KEY = old;
  });
  let hits = 0;
  const runtime = createAppRuntime({ configOverrides: { ledgerDbPath: ':memory:', htsDbPath: ':memory:',
    auth: { required: true, adminApiToken: '', stripeWebhookSecret: '' } },
    recipeRunner: async () => { hits++; throw Error('No source'); } });
  t.after(() => runtime.close());
  const app = createHttpApp(runtime);
  const call = (token: string) => app.request(path, {
    method: 'POST', headers: { 'content-type': 'application/json', [relayHeader]: token }, body,
  });
  assert.equal((await call('spoof')).status, 401);
  assert.equal(hits, 0);
  const proof = signActorRequest(key, run, path, body);
  const out = await call(proof);
  assert.equal(out.status, 503);
  assert.equal((await out.json() as {charged: boolean}).charged, false);
  assert.ok(hits > 0);
  const count = hits;
  assert.equal((await call(proof)).status, 401);
  assert.equal(hits, count);
  assert.deepEqual(runtime.metrics.chargedByChannel, {});
});

test('Actor client rejects mismatched receipts and never forwards credentials or follows redirects', async () => {
  const receipt = { 'x-recipe-id': recipe.id, 'x-billing-channel': 'apify' };
  const env = { UCL_ACTOR_SIGNING_KEY: key, ACTOR_RUN_ID: run };
  const verify = actorVerifier(key);
  let checked = false;
  await assert.rejects(relayRecipe(recipe, recipe.inputExample, env, async (url, init) => {
    const headers = new Headers(init?.headers);
    checked = url === 'https://api.unitcostlab.com' + path && init?.redirect === 'error' &&
      !headers.has('authorization') && verify(headers.get(relayHeader)!, path, String(init.body));
    return new Response('{}', { headers: receipt });
  }), /receipt invalid/);
  assert.equal(checked, true);
});
