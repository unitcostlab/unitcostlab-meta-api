import { safePublicFetch } from '../../core/safe-http.js';

// Only callers below construct URLs, from fixed registry hosts and validated identifiers.
// 404 describes an absent record. Timeout, truncation and malformed documents are gaps.
export async function publicRecord(url: string, fetcher = safePublicFetch) {
  try {
    const response = await fetcher(url, {
      timeoutMs: 1500, maxBytes: 256 * 1024, maxRedirects: 0, headers: { Accept: 'application/json' },
    });
    if (response.status === 404) return { status: 'NOT_FOUND' as const, data: null };
    if (response.ok && !response.truncated) {
      const data: unknown = JSON.parse(response.bodyText);
      if (data && typeof data === 'object') return { status: 'FOUND' as const, data };
    }
  } catch {
    // Do not echo provider diagnostics or identifiers in the client response.
  }
  return { status: 'UNAVAILABLE' as const, data: null };
}
