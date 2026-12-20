import { fetch as publicFetch } from 'undici';
import { safePublicFetch } from '../../core/safe-http.js';

export class ObservationError extends Error {}

// Keep the existing DNS pinning, redirect and streaming bounds. A recent
// local timestamp alone cannot make an old cached storefront response fresh.
type Options = NonNullable<Parameters<typeof safePublicFetch>[1]>;
export async function freshStorefrontRead(url: string, options: Options = {}) {
  const send = options.fetchImpl ?? publicFetch;
  let httpDate = '';
  const page = await safePublicFetch(url, {
    ...options, maxRedirects: 0,
    headers: { ...options.headers, 'Cache-Control': 'no-cache' },
    fetchImpl: async (target, init) => {
      const response = await send(target, init);
      const date = response.headers.get('date') ?? '';
      const age = response.headers.get('age') ?? '0';
      const time = Date.parse(date), drift = Date.now() - time;
      if (!Number.isFinite(time) || new Date(time).toUTCString() !== date || drift > 60_000 || drift < -15_000 ||
          !/^\d{1,2}$/.test(age) || Number(age) > 60 ||
          /\brel\s*=\s*"?next\b/i.test(response.headers.get('link') ?? '')) {
        await response.body?.cancel();
        throw new ObservationError('STALE_OR_PAGED_RESPONSE');
      }
      httpDate = new Date(time).toISOString();
      return response;
    },
  });
  return { ...page, httpDate };
}

// Read literal assignments only. Neither the storefront nor a product
// document is executed. A second conflicting assignment invalidates the field.
export function storefrontIdentity() {
  const values = new Map<string, string>();
  const read = (script: string) => {
    for (const m of script.matchAll(/(?:^|[;\n])[ \t]*(?:window\.)?Shopify\.(shop|country|currency|routes\.root)\s*=\s*([^;\n]*)/g)) {
      const field = m[1]!, source = m[2]!.trim();
      let value = '';
      if (source.length <= 512) {
        if (field === 'currency') {
          try {
            const active = JSON.parse(source)?.active;
            if (typeof active === 'string') value = active;
          } catch { /* invalid assignment */ }
        } else value = /^(["'])([^"']+)\1$/.exec(source)?.[2] ?? '';
      }
      values.set(field, values.has(field) && values.get(field) !== value ? '' : value);
    }
  };
  const result = () => ({
    shop: values.get('shop'), market: values.get('country'), currency: values.get('currency'),
    root: values.get('routes.root') ?? '/',
  });
  return { read, result };
}
