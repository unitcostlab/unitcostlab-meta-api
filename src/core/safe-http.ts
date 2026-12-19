import dns from 'node:dns/promises';
import net from 'node:net';
import { Agent, fetch as publicFetch, type RequestInit as PublicRequestInit } from 'undici';

export class UnsafeTargetError extends Error {
  readonly code = 'UNSAFE_TARGET_HOST';
  readonly httpStatus = 400;

  constructor(message: string) {
    super(message);
    this.name = 'UnsafeTargetError';
  }
}

export interface SafeFetchResult {
  ok: boolean;
  status: number;
  finalUrl: string;
  contentType: string;
  bodyText: string;
  truncated: boolean;
}

const DOMAIN_RE = /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+(?:[a-z]{2,63}|xn--[a-z0-9-]{1,59})$/i;
const BLOCKED_HOST_SUFFIXES = ['.local', '.localhost', '.internal', '.home.arpa', '.localdomain', '.lan'];

export function normalizePublicDomain(raw: string): string | null {
  const value = raw.trim();
  if (!value || /[\s\\]/.test(value)) return null;
  let candidate: string;
  try {
    const parsed = new URL(/^https?:\/\//i.test(value) ? value : `https://${value}`);
    if (parsed.username || parsed.password || parsed.port || !/^https?:$/.test(parsed.protocol)) return null;
    candidate = parsed.hostname.toLowerCase().replace(/\.$/, '');
  } catch {
    return null;
  }
  if (candidate.startsWith('www.')) {
    candidate = candidate.slice(4);
  }
  if (!candidate || candidate.length > 253) return null;
  if (net.isIP(candidate) !== 0) return null;
  if (candidate === 'localhost' || BLOCKED_HOST_SUFFIXES.some((suffix) => candidate.endsWith(suffix))) {
    return null;
  }
  if (!DOMAIN_RE.test(candidate)) return null;
  return candidate;
}

export function isBlockedIpAddress(ip: string): boolean {
  let cleaned = ip.trim().toLowerCase();
  const family = net.isIP(cleaned);
  if (family === 4) {
    const parts = cleaned.split('.').map((p) => Number.parseInt(p, 10));
    if (parts.length !== 4 || parts.some((p) => !Number.isFinite(p) || p < 0 || p > 255)) return true;
    const [a, b, c] = parts as [number, number, number, number];
    if (a === 0) return true; // 0.0.0.0/8
    if (a === 10) return true; // 10.0.0.0/8 RFC1918
    if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 CGNAT
    if (a === 127) return true; // 127.0.0.0/8 loopback
    if (a === 169 && b === 254) return true; // 169.254.0.0/16 link-local & cloud metadata
    if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12 RFC1918
    if (a === 192 && b === 0 && (c === 0 || c === 2)) return true; // IETF / TEST-NET-1
    if (a === 192 && b === 168) return true; // 192.168.0.0/16 RFC1918
    if (a === 198 && (b === 18 || b === 19)) return true; // benchmark
    if (a === 198 && b === 51 && c === 100) return true; // TEST-NET-2
    if (a === 203 && b === 0 && c === 113) return true; // TEST-NET-3
    if (a >= 224) return true; // multicast / reserved
    return false;
  }

  if (family === 6) {
    if (cleaned.includes('%')) return true;
    // Canonicalize expanded, compressed and embedded IPv4 spellings before classifying them.
    cleaned = new URL(`http://[${cleaned}]/`).hostname.slice(1, -1);
    const mapped = cleaned.match(/^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/);
    if (mapped) {
      const hi = parseInt(mapped[1]!, 16);
      const lo = parseInt(mapped[2]!, 16);
      return isBlockedIpAddress(`${hi >> 8}.${hi & 255}.${lo >> 8}.${lo & 255}`);
    }
    // Only global unicast. Exclude documentation, transition and special-purpose networks.
    return !/^[23][a-f0-9]{3}:/.test(cleaned) ||
      /^(?:2001:(?:[0-9a-f]{0,2}|1[0-9a-f]{2}|db8):|2002:|3fff:[0-9a-f]{0,3}:)/.test(cleaned);
  }

  return true;
}

async function resolvePublicHostname(
  hostname: string,
  lookupFn: (host: string) => Promise<Array<{ address: string }>> = (host) => dns.lookup(host, { all: true }),
): Promise<Array<{ address: string }>> {
  const lower = hostname.trim().toLowerCase().replace(/\.+$/, '');
  if (!lower || lower === 'localhost' || BLOCKED_HOST_SUFFIXES.some((s) => lower.endsWith(s))) {
    throw new UnsafeTargetError(`Host "${hostname}" is not a public routable domain.`);
  }
  if (net.isIP(lower) !== 0) {
    if (isBlockedIpAddress(lower)) {
      throw new UnsafeTargetError(`IP address "${hostname}" is blocked by SSRF policy.`);
    }
    throw new UnsafeTargetError(`Direct IP literal "${hostname}" is not allowed; provide a public domain.`);
  }
  if (!DOMAIN_RE.test(lower)) {
    throw new UnsafeTargetError(`Invalid public domain "${hostname}".`);
  }

  const records = await lookupFn(lower);
  if (!records || records.length === 0) {
    throw new Error(`DNS resolution returned no records for ${lower}`);
  }
  for (const rec of records) {
    if (isBlockedIpAddress(rec.address)) {
      throw new UnsafeTargetError(`Domain "${lower}" resolves to a non-public IP address.`);
    }
  }
  return records;
}

export async function assertSafePublicHostname(
  hostname: string,
  lookupFn?: (host: string) => Promise<Array<{ address: string }>>,
): Promise<void> {
  await resolvePublicHostname(hostname, lookupFn);
}

async function withDeadline<T>(work: Promise<T>, signal: AbortSignal): Promise<T> {
  signal.throwIfAborted();
  let abort: () => void;
  const deadline = new Promise<never>((_, reject) => {
    abort = () => reject(signal.reason);
    signal.addEventListener('abort', abort, { once: true });
  });
  try {
    return await Promise.race([work, deadline]);
  } finally {
    signal.removeEventListener('abort', abort!);
  }
}


export async function readBoundedText(response: Pick<Response, 'body'>, maxBytes: number): Promise<{ text: string; truncated: boolean }> {
  if (!response.body) {
    return { text: '', truncated: false };
  }
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  let truncated = false;

  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value) continue;
      if (total + value.byteLength > maxBytes) {
        const remaining = maxBytes - total;
        if (remaining > 0) {
          chunks.push(value.subarray(0, remaining));
          total += remaining;
        }
        truncated = true;
        break;
      }
      chunks.push(value);
      total += value.byteLength;
    }
  } finally {
    await reader.cancel().catch(() => undefined);
  }

  const merged = Buffer.concat(chunks, total);
  return { text: merged.toString('utf8'), truncated };
}

/**
 * SSRF-guarded bounded public HTTP(S) fetcher.
 * Validates protocol, hostname, DNS resolution, and every redirect hop; enforces hard byte & timeout caps.
 */
export async function safePublicFetch(
  rawUrl: string,
  options: {
    timeoutMs?: number;
    maxBytes?: number;
    maxRedirects?: number;
    headers?: Record<string, string>;
    allowRedirect?: (from: URL, to: URL) => boolean;
    lookupFn?: (host: string) => Promise<Array<{ address: string }>>;
    fetchImpl?: (url: string, init: PublicRequestInit) => Promise<Response>;
  } = {},
): Promise<SafeFetchResult> {
  const timeoutMs = options.timeoutMs ?? 4500;
  const maxBytes = options.maxBytes ?? 256 * 1024;
  const maxRedirects = options.maxRedirects ?? 2;
  const fetchImpl = options.fetchImpl ?? publicFetch;

  const signal = AbortSignal.timeout(timeoutMs);
  let currentUrl = new URL(rawUrl);
  for (let hop = 0; hop <= maxRedirects; hop += 1) {
    if (currentUrl.protocol !== 'https:' && currentUrl.protocol !== 'http:') {
      throw new UnsafeTargetError(`Unsupported protocol: ${currentUrl.protocol}`);
    }
    if (currentUrl.username || currentUrl.password) {
      throw new UnsafeTargetError('Credentials in URL are not allowed.');
    }
    if (currentUrl.port && currentUrl.port !== '80' && currentUrl.port !== '443') {
      throw new UnsafeTargetError(`Non-standard port "${currentUrl.port}" is blocked by SSRF policy.`);
    }

    signal.throwIfAborted();
    const addresses = await withDeadline(resolvePublicHostname(currentUrl.hostname, options.lookupFn), signal);
    const approved = addresses.map(({ address }) => ({ address, family: net.isIP(address) }));
    // Keep the URL and TLS server name intact. The dialer may only use the answers
    // just checked for this hop, including when Node requests all address families.
    const lookup: net.LookupFunction = (_host, opts, done) => {
      if (opts.all) done(null, approved);
      else done(null, approved[0]!.address, approved[0]!.family);
    };
    const dispatcher = new Agent({ connect: { lookup, timeout: timeoutMs } });
    try {
      const init = {
        method: 'GET',
        redirect: 'manual' as const,
        headers: {
          'User-Agent': 'UnitCostLab-MetaAPI/1.4 (+https://api.unitcostlab.com)',
          Accept: 'application/json, text/html;q=0.9, */*;q=0.5',
          ...(options.headers ?? {}),
        },
        signal,
        dispatcher,
      };
      const res = await fetchImpl(currentUrl.toString(), init as PublicRequestInit);
      const contentType = res.headers.get('content-type') ?? '';
      if (res.status >= 300 && res.status < 400) {
        const loc = res.headers.get('location');
        await res.body?.cancel();
        if (!loc || hop === maxRedirects) {
          return { ok: false, status: res.status, finalUrl: currentUrl.href, contentType, bodyText: '', truncated: false };
        }
        const next = new URL(loc, currentUrl);
        if (currentUrl.protocol === 'https:' && next.protocol !== 'https:') {
          throw new UnsafeTargetError('HTTPS downgrade rejected.');
        }
        if (options.allowRedirect && !options.allowRedirect(currentUrl, next)) {
          throw new Error('Redirect changed the requested data source.');
        }
        currentUrl = next;
        continue;
      }

      const { text, truncated } = await readBoundedText(res, maxBytes);
      return { ok: res.ok, status: res.status, finalUrl: currentUrl.href, contentType, bodyText: text, truncated };
    } finally {
      await dispatcher.destroy();
    }
  }

  throw new Error('Maximum redirect hops exceeded');
}
