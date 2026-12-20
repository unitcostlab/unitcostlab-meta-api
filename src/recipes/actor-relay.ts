import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto';
import { readBoundedText } from '../core/safe-http.js';
import { RecipeUpstreamError } from '../core/monid-recipes.js';
import type { RecipeDefinition, RecipeExecutionSummary } from './types.js';

const origin = 'https://api.unitcostlab.com';
const maxSkewMs = 30_000;
const keyPattern = /^[a-f0-9]{64}$/;
const runPattern = /^[a-zA-Z0-9]{17}$/;
const routePattern = /^\/v1\/recipes\/[a-z0-9-]+$/;
export const relayHeader = 'x-ucl-actor-proof';

function mac(key: string, stamp: string, path: string, body: string) {
  return createHmac('sha256', Buffer.from(key, 'hex'))
    .update(['v1', 'POST', path, stamp, body].join('\n')).digest();
}

export function signActorRequest(key: string, run: string, path: string, body: string, now = Date.now()) {
  if (!keyPattern.test(key) || !runPattern.test(run) || !routePattern.test(path)) {
    throw new RecipeUpstreamError('Actor credentials unavailable.');
  }
  const stamp = [run, now, randomUUID()].join('.');
  return stamp + '.' + mac(key, stamp, path, body).toString('hex');
}

// One verifier per gateway instance. Fail closed on saturation. Entries expire
// only after their signed timestamps fall outside the acceptance window.
export function actorVerifier(key = process.env.UCL_ACTOR_VERIFY_KEY) {
  const seen = new Map<string, number>();
  return (proof: string, path: string, body: string, now = Date.now()) => {
    if (!key || !keyPattern.test(key) || !routePattern.test(path) || proof.length > 160) return false;
    const parts = proof.split('.');
    const [run, time, nonce, signature] = parts;
    if (parts.length !== 4 || !runPattern.test(run ?? '') || !/^\d{13}$/.test(time ?? '') ||
        !nonce || !/^[0-9a-f-]{36}$/.test(nonce) || !signature || !/^[0-9a-f]{64}$/.test(signature) ||
        Math.abs(now - Number(time)) > maxSkewMs || seen.has(nonce)) return false;
    const expected = mac(key, parts.slice(0, 3).join('.'), path, body);
    if (!timingSafeEqual(expected, Buffer.from(signature, 'hex'))) return false;
    for (const [id, expires] of seen) {
      if (expires >= now) break;
      seen.delete(id);
    }
    if (seen.size >= 4096) return false;
    seen.set(nonce, now + 2 * maxSkewMs);
    return true;
  };
}

export function actorRelayEnabled(env = process.env): boolean {
  return env.APIFY_IS_AT_HOME === '1' && Boolean(env.UCL_ACTOR_SIGNING_KEY);
}

// Only application-owned recipe routes are allowed. The client cannot choose
// hosts, HTTP headers, downstream credentials, prices or payment channels.
export async function relayRecipe(
  recipe: RecipeDefinition, input: unknown, env = process.env, request = fetch,
): Promise<RecipeExecutionSummary> {
  try {
    const body = JSON.stringify(input);
    const proof = signActorRequest(env.UCL_ACTOR_SIGNING_KEY ?? '',
      env.ACTOR_RUN_ID ?? env.APIFY_ACTOR_RUN_ID ?? '', recipe.routePath, body);
    const res = await request(origin + recipe.routePath, {
      method: 'POST', redirect: 'error', signal: AbortSignal.timeout(90_000), body,
      headers: { 'content-type': 'application/json', [relayHeader]: proof },
    });
    if (res.status !== 200 || res.headers.get('x-recipe-id') !== recipe.id ||
        res.headers.get('x-billing-channel') !== 'apify') {
      await res.body?.cancel();
      throw Error('Delivery failed');
    }
    const { text, truncated } = await readBoundedText(res, recipe.maxPayloadBytes);
    if (truncated) throw Error('Oversized response');
    const output = recipe.outputSchema.parse(JSON.parse(text));
    const usd = output.meta?.upstream_cost_usd;
    if (output.meta?.recipe_id !== recipe.id || typeof usd !== 'number' ||
        !Number.isFinite(usd) || usd < 0 || usd > recipe.upstreamCostCapUsd) throw Error('Invalid receipt');
    return { output, upstreamCostUsd: usd, responseBytes: Buffer.byteLength(text) };
  } catch {
    throw new RecipeUpstreamError('Recipe gateway unavailable or receipt invalid. No Actor charge.');
  }
}
