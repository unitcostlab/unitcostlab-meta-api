import { Resolver } from 'node:dns/promises';
import { Parser } from 'htmlparser2';
import { SaxesParser } from 'saxes';
import { z } from 'zod';
import { isBlockedIpAddress, safePublicFetch, UnsafeTargetError } from '../../core/safe-http.js';
import { extractPageEvidence } from '../../core/text-extract.js';
import { DomainNotFoundError } from '../../tools/cn-us-landed-cost/service.js';
import { domainParts } from '../../tools/entity-domain-consistency/identity.js';
import { defaultRdapFetcher } from '../../tools/entity-domain-consistency/live.js';
import { defineProduct, UnavailableError } from '../define.js';
import { key, unique } from './shared.js';

const File = z.object({
  status: z.number().int().min(100).max(599), body: z.string().max(256 * 1024), truncated: z.boolean().default(false),
}).strict().nullable();
const Snapshot = z.object({
  dns_public: z.boolean().nullable(), rdap: z.enum(['OK', 'NOT_FOUND', 'UNAVAILABLE']),
  robots: File, llms: File, home: File, sitemap: File,
}).strict();
const sample = {
  domain: 'example.com',
  snapshot: {
    dns_public: true, rdap: 'OK',
    robots: { status: 200, body: 'User-agent: GPTBot\nDisallow: /\nUser-agent: *\nAllow: /' },
    llms: { status: 200, body: '# Example\n## Docs\n- [Help](https://example.com/help)' },
    home: { status: 200, body: '<script type="application/ld+json">{"@context":"https://schema.org","@type":"Organization"}</script>' },
    sitemap: { status: 404, body: '' },
  },
};

async function live(host: string, registry: string): Promise<z.output<typeof Snapshot>> {
  const resolver = new Resolver({ timeout: 750, tries: 1 });
  const ips = (await Promise.allSettled([resolver.resolve4(host), resolver.resolve6(host)]))
    .flatMap(r => r.status === 'fulfilled' ? r.value : []);
  if (!ips.length) throw new UnavailableError('No confirmed public address for the domain');
  if (ips.some(isBlockedIpAddress)) throw new DomainNotFoundError('UNSAFE_TARGET_HOST', 'Private DNS targets are blocked.');
  // Pin every file to the same validated addresses. Surface redirects without following them.
  async function read(path: string) {
    try {
      const r = await safePublicFetch('https://' + host + path, {
        maxRedirects: 0, timeoutMs: 1100, maxBytes: path === '/' ? 256 * 1024 : 64 * 1024,
        lookupFn: async () => ips.map(address => ({ address })),
      });
      return { status: r.status, body: r.bodyText, truncated: r.truncated };
    } catch (err) {
      if (err instanceof UnsafeTargetError) throw new DomainNotFoundError(err.code, err.message);
      return null;
    }
  }
  const [robots, llms, home, sitemap, rdap] = await Promise.all([
    read('/robots.txt'), read('/llms.txt'), read('/'), read('/sitemap.xml'),
    defaultRdapFetcher(registry, (url, opts) => safePublicFetch(url, { ...opts, timeoutMs: 1100 })),
  ]);
  return { dns_public: true, robots, llms, home, sitemap, rdap: rdap.status };
}

type RootRule = { allow: boolean; length: number; line: number };
function rootGroups(robots: string) {
  const groups: { agents: string[]; rules: RootRule[]; hasDirectives: boolean }[] = [];
  let group: (typeof groups)[number] | undefined;
  for (const [index, raw] of robots.split(/\r\n?|\n/).entries()) {
    const line = raw.split('#', 1)[0]!.trim();
    const sep = line.indexOf(':');
    if (sep < 1) continue;
    const name = line.slice(0, sep).trim().toLowerCase();
    const value = line.slice(sep + 1).trim();
    if (name === 'user-agent') {
      if (!group || group.hasDirectives) { group = { agents: [], rules: [], hasDirectives: false }; groups.push(group); }
      group.agents.push(value.toLowerCase());
    } else if (group && ['allow', 'disallow'].includes(name)) {
      group.hasDirectives = true;
      // At the root, only slash, zero-length wildcards and an optional end
      // anchor can match. Trailing unanchored wildcards add no specificity.
      if (/^\/\**\$?$/.test(value)) group.rules.push({
        allow: name === 'allow', length: value.endsWith('$') ? value.length : 1, line: index + 1,
      });
    }
  }
  return groups;
}

function rootRule(groups: ReturnType<typeof rootGroups>, bot: string) {
  const exact = groups.filter(g => g.agents.includes(bot.toLowerCase()));
  const selected = exact.length ? exact : groups.filter(g => g.agents.includes('*'));
  let winner: RootRule | undefined;
  for (const group of selected) for (const r of group.rules) {
    if (!winner || r.length > winner.length || (r.length === winner.length && r.allow && !winner.allow)) winner = r;
  }
  return winner;
}

function sitemapDocument(body: string) {
  if (/<!DOCTYPE/i.test(body)) return false;
  let root: string | undefined;
  try {
    const parser = new SaxesParser({ xmlns: true });
    parser.on('opentag', tag => { root ??= tag.local; });
    parser.write(body).close();
    return root === 'urlset' || root === 'sitemapindex';
  } catch { return false; }
}

function indexingDirective(body: string) {
  let blocked = false;
  const parser = new Parser({
    onopentag(tag, attrs) {
      if (tag === 'meta' && attrs.name?.trim().toLowerCase() === 'robots' &&
          /(?:^|[,\s])(?:noindex|none)(?:$|[,\s])/i.test(attrs.content ?? '')) blocked = true;
    },
  });
  parser.end(body);
  return blocked ? 'META_NOINDEX' : 'NO_META_NOINDEX_OBSERVED';
}

function inspect(file: z.output<typeof File>, check: (s: string) => boolean) {
  if (!file || file.truncated || file.status >= 500 || file.status === 429) return 'UNKNOWN';
  if (file.status >= 300 && file.status < 400) return 'REDIRECT';
  if (file.status === 404 || file.status === 410) return 'MISSING';
  if (file.status !== 200) return 'HTTP_ERROR';
  return check(file.body) ? 'PRESENT' : 'INVALID_OR_EMPTY';
}

export const readiness = defineProduct({
  index: 32, slug: 'ai-site-readiness-audit', title: 'AI crawler and structured data readiness',
  shortLabel: '#32 AI Site Audit', domain: 'Public website publishing', audience: 'Web publishers and SEO teams',
  matrixGroup: 'devops-software', creditsPerCall: 5, tags: ['robots', 'llms.txt', 'json-ld', 'rdap'],
  openWorldHint: true, maxPayloadBytes: 1024 * 1024,
  description: 'Separate root crawl rules from homepage noindex, sitemap XML and JSON-LD issues using snapshots or public HTTPS files. These checks cannot establish indexing.',
  inputSchema: z.object({
    domain: z.string().trim().max(253).refine(v => !/[/?#:@\\]/.test(v) && !!domainParts(v, true), 'Use a public hostname'),
    live: z.boolean().default(false), snapshot: Snapshot.optional(),
    bots: z.array(z.string().regex(/^[a-zA-Z0-9_-]{1,50}$/)).min(1).max(10).default(['GPTBot', 'OAI-SearchBot', 'Google-Extended']),
  }).strict().refine(s => s.live !== !!s.snapshot, 'Supply exactly one of snapshot or live=true'),
  outputSchema: z.object({
    domain: z.string(), source: z.string(), dns_public: z.boolean().nullable(), rdap: z.string(),
    root_access: z.array(z.object({ bot: key, signal: z.string() })), json_ld_types: z.array(z.string()),
    files: z.object({ robots: z.string(), llms: z.string(), sitemap: z.string(), home_json_ld: z.string() }),
    review: z.array(z.string()),
    decision: z.object({ action: z.string(), bot: key.nullable(), robots_line: z.number().int().positive().nullable() })
      .describe('First check for the publisher. For a root block, verify the intended policy at the one-based line in robots.txt.'),
    indexing: z.enum(['META_NOINDEX', 'NO_META_NOINDEX_OBSERVED', 'UNKNOWN'])
      .describe('Generic HTML robots meta only. HTTP headers, bot-specific directives and rendered changes are outside this check.'),
  }),
  inputExample: sample,
  scenarios: [{ id: 'B062', title: 'Audit public files for AI crawler access', summary: 'Distinguish explicit root blocks, missing files and unreadable content.', payload: sample }],
  async run(input) {
    const { host, registry } = domainParts(input.domain, true)!;
    const s = input.snapshot ?? await live(host, registry);
    const types: string[] = [];
    const files = {
      robots: inspect(s.robots, body => !/<(?:!doctype|html)\b/i.test(body) && /^[ \t]*user-agent[ \t]*:[ \t]*[^\s#]+/im.test(body)),
      llms: inspect(s.llms, body => !/<(?:!doctype|html)\b/i.test(body) && /^#\s+\S/.test(body.trim())),
      sitemap: inspect(s.sitemap, sitemapDocument),
      home_json_ld: inspect(s.home, body => {
        for (const rec of extractPageEvidence(body).jsonLd) {
          const item = rec['@type'];
          const values = Array.isArray(item) ? item.slice(0, 10) : [item];
          for (const v of values) if (typeof v === 'string' && v.trim() && v.length <= 100) types.push(v);
        }
        return types.length > 0;
      }),
    };
    if (Object.values(files).every(v => v === 'UNKNOWN')) throw new UnavailableError('No public file could be evaluated.');
    const groups = files.robots === 'PRESENT' ? rootGroups(s.robots!.body) : null;
    const policies = unique(input.bots).map(bot => ({ bot, rule: groups && rootRule(groups, bot) }));
    const root_access = policies.map(({ bot, rule }) => ({
      bot, signal: !groups ? 'UNKNOWN' : rule && !rule.allow ? 'ROOT_BLOCKED' : 'NO_ROOT_BLOCK_OBSERVED',
    }));
    const review = Object.entries(files).filter(([, v]) => v !== 'PRESENT').map(([k, v]) => k + '/' + v);
    const indexing = s.home?.status === 200 && !s.home.truncated && s.home.body.trim()
      ? indexingDirective(s.home.body) : 'UNKNOWN';
    if (indexing === 'META_NOINDEX') review.push('REVIEW_META_NOINDEX');
    if (s.dns_public !== true) review.push('VERIFY_PUBLIC_DNS');
    if (s.rdap !== 'OK') review.push('VERIFY_REGISTRY');
    for (const { bot, signal } of root_access) if (signal === 'ROOT_BLOCKED') review.push('REVIEW_ROBOTS_POLICY/' + bot);
    const block = policies.find(p => p.rule && !p.rule.allow);
    const action = s.dns_public !== true ? 'VERIFY_PUBLIC_DNS' : files.robots === 'UNKNOWN' ? 'RETRY_ROBOTS' :
      block ? 'REVIEW_ROOT_POLICY' : indexing === 'UNKNOWN' ? 'CHECK_HOMEPAGE' :
      indexing === 'META_NOINDEX' ? 'REVIEW_META_NOINDEX' : !groups ? 'CHECK_ROBOTS_FILE' :
      files.home_json_ld !== 'PRESENT' ? 'CHECK_STRUCTURED_DATA' : files.sitemap !== 'PRESENT' ? 'CHECK_SITEMAP' :
      s.rdap !== 'OK' ? 'VERIFY_REGISTRY' : files.llms !== 'PRESENT' ? 'REVIEW_OPTIONAL_LLMS_FILE' : 'NO_GAP_OBSERVED';
    const decision = { action, bot: block?.bot ?? null, robots_line: block?.rule?.line ?? null };
    return { domain: host, source: input.live ? 'LIVE' : 'SNAPSHOT', files, dns_public: s.dns_public, rdap: s.rdap,
      root_access, json_ld_types: unique(types), review, indexing, decision };
  },
});
