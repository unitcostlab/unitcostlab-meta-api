import { Resolver } from 'node:dns/promises';
import { safePublicFetch, UnsafeTargetError } from '../../core/safe-http.js';
import { domainParts } from './identity.js';

export interface RdapDomainEvidence {
  status: 'OK' | 'NOT_FOUND' | 'UNAVAILABLE';
  registrationDate: string | null;
  registrar: string | null;
}

export interface DnsMailEvidence {
  status: 'OK' | 'UNAVAILABLE';
  hasMx: boolean | null;
  hasSpf: boolean | null;
  hasDmarc: boolean | null;
  nullMx?: boolean | null;
  spfMinusAllOnly?: boolean | null;
  dmarcPolicy?: 'none' | 'quarantine' | 'reject' | null;
}

export interface WebsiteProbeEvidence {
  status: 'REACHABLE' | 'HTTP_ERROR' | 'UNAVAILABLE';
  httpStatus: number | null;
  pageTitle: string | null;
  bodySampleLower: string;
  copyrightYear: number | null;
  redirectedOffDomain?: boolean;
}

export interface LiveDomainCheckBundle {
  rdap: RdapDomainEvidence;
  dns: DnsMailEvidence;
  website: WebsiteProbeEvidence | null;
  checkedAt?: string;
}

export type RdapFetcher = (domain: string) => Promise<RdapDomainEvidence>;
export type DnsMailResolver = (domain: string) => Promise<DnsMailEvidence>;
export type WebsiteProbeFetcher = (domain: string) => Promise<WebsiteProbeEvidence>;

export const UNAVAILABLE_RDAP = { status: 'UNAVAILABLE', registrationDate: null, registrar: null } as const;
export const UNAVAILABLE_DNS = { status: 'UNAVAILABLE', hasMx: null, hasSpf: null, hasDmarc: null } as const;
export const UNAVAILABLE_SITE = {
  status: 'UNAVAILABLE', httpStatus: null, pageTitle: null, bodySampleLower: '', copyrightYear: null,
} as const;

export function registrationDay(value: string | null, nowMs: number): string | null {
  if (!value || !/^\d{4}-\d{2}-\d{2}(?:T|$)/.test(value)) return null;
  const day = value.slice(0, 10);
  const ms = Date.parse(day);
  return Number.isFinite(ms) && ms <= nowMs && new Date(ms).toISOString().startsWith(day) ? day : null;
}

function scrubText(value: string) {
  return value.replace(/\S+/g, word => word.includes('@') ? ' ' : word).replace(/\+?\d[\d ()-]{6,24}\d/g, ' ')
    .replace(/[\u0000-\u001F\u007F\u202A-\u202E\u2066-\u2069]/g, ' ').replace(/\s+/g, ' ').trim();
}

export async function defaultRdapFetcher(domain: string, request = safePublicFetch): Promise<RdapDomainEvidence> {
  try {
    const res = await request(`https://rdap.org/domain/${encodeURIComponent(domain)}`, {
      headers: { Accept: 'application/rdap+json, application/json' },
      timeoutMs: 4000, maxBytes: 256 * 1024, maxRedirects: 3,
    });
    if (res.truncated || !res.finalUrl.startsWith('https://') || (!res.ok && res.status !== 404)) return UNAVAILABLE_RDAP;
    const data = JSON.parse(res.bodyText) as {
      ldhName?: string;
      errorCode?: number;
      events?: Array<{ eventAction?: string; eventDate?: string }>;
      entities?: Array<{ roles?: string[]; vcardArray?: [string, Array<[string, object, string, unknown]>] }>;
    };
    if (res.status === 404 && data?.errorCode === 404) return { ...UNAVAILABLE_RDAP, status: 'NOT_FOUND' };
    if (!res.ok || data?.ldhName?.toLowerCase().replace(/\.$/, '') !== domain) return UNAVAILABLE_RDAP;
    const registration = data.events?.find(e => /^(registration|registered)$/i.test(e.eventAction?.trim() ?? ''));
    const registrar = data.entities?.find(ent => ent.roles?.includes('registrar'))?.vcardArray?.[1]?.find(r => r[0] === 'fn')?.[3];
    return {
      status: 'OK', registrationDate: registrationDay(registration?.eventDate ?? null, Date.now()),
      registrar: typeof registrar === 'string' ? scrubText(registrar).slice(0, 80) || null : null,
    };
  } catch {
    // A bootstrap redirect or a malformed registry response is not evidence against the supplied domain.
    return UNAVAILABLE_RDAP;
  }
}

function dnsRecord<T>(result: PromiseSettledResult<T>, check: (value: T) => boolean) {
  if (result.status === 'fulfilled') return check(result.value);
  return ['ENODATA', 'ENOTFOUND'].includes(result.reason?.code) ? false : null;
}

export async function defaultDnsMailResolver(
  domain: string,
  resolver: Pick<Resolver, 'resolveMx' | 'resolveTxt' | 'cancel'> = new Resolver({ timeout: 1500, tries: 2 }),
): Promise<DnsMailEvidence> {
  const deadline = setTimeout(() => resolver.cancel(), 3500).unref();
  try {
    const [mx, spf, dmarc] = await Promise.allSettled([
      resolver.resolveMx(domain), resolver.resolveTxt(domain), resolver.resolveTxt(`_dmarc.${domain}`),
    ]);
    // RFC 7505 Null MX explicitly declines mail. Timeout/SERVFAIL remain unknown independently.
    const hasMx = dnsRecord(mx, records => records.some(r => !!r.exchange && r.exchange !== '.'));
    const hasSpf = dnsRecord(spf, records => records.some(r => /^v=spf1(?:\s|$)/i.test(r.join('').trim())));
    const hasDmarc = dnsRecord(dmarc, records => records.some(r => /^v=dmarc1\s*;/i.test(r.join('').trim())));
    const nullMx = dnsRecord(mx, records => records.length === 1 && records[0]!.priority === 0 &&
      (records[0]!.exchange === '.' || records[0]!.exchange === ''));
    const spfMinusAllOnly = dnsRecord(spf, records => records.some(r => /^v=spf1\s+-all$/i.test(r.join('').trim())));
    const policies = dmarc.status === 'fulfilled'
      ? dmarc.value.map(r => r.join('').trim().toLowerCase()).filter(t => /^v=dmarc1\s*;/.test(t)) : [];
    const p = policies.length === 1 ? policies[0]?.match(/;\s*p\s*=\s*(none|quarantine|reject)\s*(?:;|$)/)?.[1] : null;
    const dmarcPolicy = p === 'none' || p === 'quarantine' || p === 'reject' ? p : null;
    const status = [hasMx, hasSpf, hasDmarc].every(v => v === null) ? 'UNAVAILABLE' : 'OK';
    return { status, hasMx, hasSpf, hasDmarc, nullMx, spfMinusAllOnly, dmarcPolicy };
  } finally {
    clearTimeout(deadline);
  }
}

export async function defaultWebsiteProbeFetcher(domain: string, request = safePublicFetch): Promise<WebsiteProbeEvidence> {
  try {
    const res = await request(`https://${domain}/`, { timeoutMs: 4000, maxBytes: 48 * 1024, maxRedirects: 2 });
    const redirectedOffDomain = domainParts(res.finalUrl)?.boundary !== domainParts(domain)?.boundary;
    const result = { ...UNAVAILABLE_SITE, httpStatus: res.status, redirectedOffDomain };
    if (!res.ok) return { ...result, status: 'HTTP_ERROR' };
    if (!res.finalUrl.startsWith('https://') || !/^\s*(text\/html|application\/xhtml\+xml)\b/i.test(res.contentType)) {
      return result;
    }
    // Never credit a different registrable domain or tenant with the vendor's identity.
    if (redirectedOffDomain) return { ...result, status: 'REACHABLE' };
    const html = res.bodyText
      .replace(/<!--[\s\S]*?(?:-->|$)/g, ' ')
      .replace(/<(script|style|noscript)\b[\s\S]*?(?:<\/\1\s*>|$)/gi, ' ');
    const title = html.match(/<title\b[^>]*>([^<]*)<\/title>/i)?.[1];
    const text = scrubText(html.replace(/<[^>]*(?:>|$)/g, ' ').replace(/&(?:nbsp|amp);/gi, ' '));
    const year = Number(text.match(/(?:©|&copy;|copyright)\s*(?:\d{4}\s*[-–]\s*)?(\d{4})/i)?.[1]);
    return {
      ...result, status: 'REACHABLE', pageTitle: title ? scrubText(title).slice(0, 100) || null : null,
      bodySampleLower: text.toLowerCase().slice(0, 8000),
      copyrightYear: year >= 1990 && year <= new Date().getUTCFullYear() ? year : null,
    };
  } catch (err) {
    if (err instanceof UnsafeTargetError) throw err;
    return UNAVAILABLE_SITE;
  }
}
