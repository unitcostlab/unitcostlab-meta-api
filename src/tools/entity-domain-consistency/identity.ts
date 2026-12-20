import { domainToUnicode } from 'node:url';
import { getDomain } from 'tldts';
import { normalizePublicDomain } from '../../core/safe-http.js';
import { extractDistinctiveTokens, normalizeEntityName } from '../china-supplier-audit/sanctions-store.js';
import type { EntityDomainConsistencyInput, EntityDomainConsistencyOutput } from './schema.js';

const PUBLIC_MAIL = new Set([
  'gmail.com', 'googlemail.com', 'outlook.com', 'hotmail.com', 'live.com', 'yahoo.com', 'qq.com',
  'foxmail.com', '163.com', '126.com', 'sina.com', 'aliyun.com', 'icloud.com', 'proton.me',
  'protonmail.com', 'yandex.com', 'mail.ru',
]);

// Hosted sites can have independent operators even without a private PSL entry.
const HOSTED_SITES = new Set(['wordpress.com', 'squarespace.com', 'wixsite.com']);

export function domainParts(raw?: string, exactHost = false) {
  if (!raw) return null;
  const host = normalizePublicDomain(raw);
  if (!host) return null;
  const registry = getDomain(host);
  if (!registry) return null; // bare public suffix, e.g. co.uk
  // The shared URL normalizer strips "www". Retain it if it names a tenant or a mail host.
  const supplied = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`).hostname.replace(/\.$/, '');
  const exact = exactHost || (supplied !== host && (HOSTED_SITES.has(registry) ||
    getDomain(supplied, { allowPrivateDomains: true }) === supplied)) ? supplied : host;
  const boundary = HOSTED_SITES.has(registry) ? exact.split('.').slice(-3).join('.')
    : getDomain(exact, { allowPrivateDomains: true }) ?? registry;
  return { host: exact, registry, boundary, shared: boundary !== registry };
}

type DomainParts = NonNullable<ReturnType<typeof domainParts>>;

// An indicator for manual review, never proof of control or malicious intent.
function brandKey(domain: string) {
  return domainToUnicode(domain.split('.')[0]!).normalize('NFKD').toLowerCase()
    .replace(/[\p{M}-]/gu, '').replace(/[0оο]/g, 'o').replace(/[1іӏl]/g, 'i')
    .replace(/а/g, 'a').replace(/е/g, 'e').replace(/с/g, 'c').replace(/р/g, 'p')
    .replace(/х/g, 'x').replace(/у/g, 'y').replace(/rn/g, 'm').replace(/vv/g, 'w');
}

function oneEditApart(a: string, b: string) {
  if (Math.abs(a.length - b.length) > 1) return false;
  if (a.length > b.length) [a, b] = [b, a];
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  if (a.length !== b.length) return a.slice(i) === b.slice(i + 1);
  return a.slice(i + 1) === b.slice(i + 1) ||
    (a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2));
}

function similarDomain(a: DomainParts, b: DomainParts) {
  if (a.boundary === b.boundary) return false;
  const x = brandKey(a.boundary), y = brandKey(b.boundary);
  return a.host.includes(`${b.boundary}.`) || b.host.includes(`${a.boundary}.`) ||
    (x.length >= 3 && x === y) || (Math.min(x.length, y.length) >= 5 && oneEditApart(x, y));
}

function alignmentTo(source: DomainParts, reference: DomainParts) {
  return source.host === reference.host ? 'EXACT'
    : source.boundary === reference.boundary ? 'SAME_REGISTERED_DOMAIN'
    : PUBLIC_MAIL.has(source.registry) ? 'WEBMAIL'
    : similarDomain(source, reference) ? 'LOOKALIKE' : 'DIFFERENT';
}

export function screenObservedDomains(input: EntityDomainConsistencyInput): EntityDomainConsistencyOutput['brand_screen'] {
  if (!input.brand_watch) return;
  const site = domainParts(input.website_domain)!;
  const allowed = new Set(input.brand_watch.authorized.map(v => domainParts(v, true)!.host));
  return input.brand_watch.observed.map((candidate, index) => {
    const subject = domainParts(candidate.domain, true)!;
    const authorized = subject.boundary === site.boundary || allowed.has(subject.host);
    return { index, authorized, lookalike: !authorized && similarDomain(subject, site),
      certificate_observed: candidate.certificate_observed ?? null };
  });
}

// Count mechanisms, not DNS packets. Every include counts even if the TXT
// record is cached. This is an upper bound, never a sender authorization.
export function replaySpf(input: EntityDomainConsistencyInput): EntityDomainConsistencyOutput['spf_budget'] {
  if (!input.spf_snapshot) return;
  const records = new Map(input.spf_snapshot.map(row => [domainParts(row.domain, true)!.host, row.record.toLowerCase()]));
  let dns_terms = 0;
  type Status = NonNullable<EntityDomainConsistencyOutput['spf_budget']>['status'];
  const visit = (host: string, seen: Set<string>): Status => {
    if (seen.has(host)) return 'CYCLE';
    const parts = records.get(host)?.split(/\s+/);
    if (parts?.shift() !== 'v=spf1') return 'INCOMPLETE';
    const branch = new Set(seen).add(host);
    let redirect: string | undefined;
    for (const token of parts) {
      const term = token.replace(/^[+?~-]/, '');
      if (term === 'all') return 'WITHIN_LIMIT';
      if (/^(?:ip[46]:|exp=)/.test(term)) continue;
      if (term.startsWith('redirect=')) { redirect = term.slice(9); continue; }
      if (!/^(?:(?:a|mx|ptr)(?:$|[:/])|(?:exists|include):)/.test(term) || term.includes('%')) return 'INCOMPLETE';
      if (++dns_terms > 10) return 'LIMIT_EXCEEDED';
      if (term.startsWith('include:')) {
        const nested = visit(term.slice(8).replace(/\.$/, ''), branch);
        if (nested !== 'WITHIN_LIMIT') return nested;
      }
    }
    if (redirect === undefined) return 'WITHIN_LIMIT';
    return ++dns_terms > 10 ? 'LIMIT_EXCEEDED' : visit(redirect.replace(/\.$/, ''), branch);
  };
  const host = domainComparison(input).dnsDomain;
  const status = host && records.size === input.spf_snapshot.length ? visit(host, new Set()) : 'INCOMPLETE';
  return { status, dns_terms };
}

export function domainComparison(input: EntityDomainConsistencyInput) {
  const site = domainParts(input.website_domain);
  const previous = domainParts(input.previous_verified_domain);
  const contact = domainParts(input.contact_email?.split('@')[1], true);
  const free = !!contact && PUBLIC_MAIL.has(contact.registry);
  const alignment = !contact ? 'NOT_PROVIDED' : free ? 'WEBMAIL' : !site ? 'NO_WEBSITE' : alignmentTo(contact, site);
  const reply = domainParts(input.reply_to_domain, true);
  const reference = site ?? contact;
  const replyAlignment = reply && reference ? alignmentTo(reply, reference) : undefined;
  return {
    site, alignment, replyAlignment,
    replyDiverted: replyAlignment === 'DIFFERENT' || replyAlignment === 'LOOKALIKE' || replyAlignment === 'WEBMAIL',
    changed: previous && site ? previous.boundary !== site.boundary : null,
    similarToPrevious: !!(previous && site && similarDomain(previous, site)),
    // Use the actual mail host. A consumer provider's MX cannot attest to a vendor's mail setup.
    dnsDomain: site ? (contact && !free ? contact.host : site.boundary) : null,
  } as const;
}

export function nameKey(name: string) {
  return normalizeEntityName(name)
    .replace(/\bl l c$/, 'llc').replace(/\blimited$/, 'ltd').replace(/\bcompany ltd$/, 'co ltd')
    .replace(/\bincorporated$/, 'inc').replace(/\bcorporation$/, 'corp');
}

export function payeeMatch(entity: string, payee?: string) {
  if (!payee) return 'NOT_PROVIDED';
  const a = nameKey(entity), b = nameKey(payee);
  if (a === b && a.length > 0) return 'NORMALIZED_MATCH';
  const left = extractDistinctiveTokens(a), right = new Set(extractDistinctiveTokens(b));
  if (left.length === 0 || right.size === 0 || /\p{Script=Latin}/u.test(a) !== /\p{Script=Latin}/u.test(b)) {
    return 'INCONCLUSIVE';
  }
  return left.some(token => right.has(token)) ? 'PARTIAL' : 'DIFFERENT';
}

export function mentionsEntity(name: string, text: string): boolean | null {
  const normalized = normalizeEntityName(name);
  const sample = normalizeEntityName(text);
  if (!sample) return null;
  if (` ${sample} `.includes(` ${normalized} `)) return true;
  const tokens = extractDistinctiveTokens(normalized);
  if (!tokens.length) return null;
  const phrase = tokens.join(' ');
  return /\p{Script=Han}/u.test(phrase) ? sample.includes(phrase) : ` ${sample} `.includes(` ${phrase} `);
}
