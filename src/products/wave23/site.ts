import { Resolver } from 'node:dns/promises';
import { Parser } from 'htmlparser2';
import { fetch as publicFetch } from 'undici';
import { z } from 'zod';
import { isBlockedIpAddress, safePublicFetch, UnsafeTargetError } from '../../core/safe-http.js';
import { extractPageEvidence } from '../../core/text-extract.js';
import { DomainNotFoundError } from '../../tools/cn-us-landed-cost/service.js';
import { domainParts } from '../../tools/entity-domain-consistency/identity.js';
import { defaultRdapFetcher } from '../../tools/entity-domain-consistency/live.js';
import { defineProduct, UnavailableError } from '../define.js';
import { fitsResponse, key, unique } from './shared.js';
import { crawler, parseRules, publication, publicationSchema, publish, ruleFor, sitemapDocument, Snapshot } from './site-publication.js';

type File = z.output<typeof Snapshot>['home'];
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

async function live(host: string, registry: string, target: string): Promise<z.output<typeof Snapshot>> {
  const resolver = new Resolver({ timeout: 750, tries: 1 });
  const ips = (await Promise.allSettled([resolver.resolve4(host), resolver.resolve6(host)]))
    .flatMap(r => r.status === 'fulfilled' ? r.value : []);
  if (!ips.length) throw new UnavailableError('No confirmed public address for the domain');
  if (ips.some(isBlockedIpAddress)) throw new DomainNotFoundError('UNSAFE_TARGET_HOST', 'Private DNS targets are blocked.');
  // All file reads and any explicit publication chain share the same validated addresses.
  const origin = 'https://' + host;
  const pages: NonNullable<z.output<typeof Snapshot>['pages']> = [];
  async function read(path: string, follow = false): Promise<File> {
    const chain: NonNullable<File>[] = [];
    try {
      await safePublicFetch(origin + path, {
        maxRedirects: follow ? 2 : 0, timeoutMs: 1100, maxBytes: follow || path === '/' ? 256 * 1024 : 64 * 1024,
        lookupFn: async () => ips.map(address => ({ address })),
        allowRedirect: (_from, to) => to.origin === origin && !to.search && !to.hash &&
          !to.pathname.startsWith('//') && to.pathname.length <= 240 && !chain.some(p => p.url === to.href),
        fetchImpl: async (url, init) => {
          const response = await publicFetch(url, init);
          const headers: Record<string, string> = {};
          for (const name of ['content-type', 'x-robots-tag', 'link', 'location', 'age', 'date']) {
            const value = response.headers.get(name);
            if (value !== null) headers[name] = value;
          }
          chain.push({ url, status: response.status, headers, observed_at: new Date().toISOString(), body: '', truncated: false });
          return response;
        },
      }).then(r => {
        const final = chain.at(-1)!;
        final.body = r.bodyText;
        final.truncated = r.truncated;
      });
    } catch (err) {
      if (err instanceof UnsafeTargetError) throw new DomainNotFoundError(err.code, err.message);
      // Keep only completed redirect hops. Never rely on a partly read terminal body.
      if (chain.at(-1)?.status === 200) chain.pop();
    }
    if (follow) pages.push(...chain.slice(1).filter(p => path === '/' || p.url !== origin + '/'));
    return chain[0] ?? null;
  }
  const [robots, llms, home, sitemap, rdap, extra] = await Promise.all([
    read('/robots.txt'), read('/llms.txt'), read('/', target === '/'), read('/sitemap.xml'),
    defaultRdapFetcher(registry, (url, opts) => safePublicFetch(url, { ...opts, timeoutMs: 1100 })),
    target === '/' ? null : read(target, true),
  ]);
  if (extra) pages.unshift(extra);
  return { dns_public: true, robots, llms, home, sitemap, rdap: rdap.status, pages };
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

function inspect(file: File, check: (s: string) => boolean) {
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
  description: 'Audit root access and gate one HTTPS publication path across redirects, robots, headers, canonical, sitemap and optional rendered HTML. No indexing guarantee.',
  inputSchema: z.object({
    domain: z.string().trim().max(253).refine(v => !/[/?#:@\\]/.test(v) && !!domainParts(v, true), 'Use a public hostname'),
    live: z.boolean().default(false), snapshot: Snapshot.optional(), publish: publish.optional(),
    bots: z.array(crawler).min(1).max(10).default(['GPTBot', 'OAI-SearchBot', 'Google-Extended']),
  }).strict().refine(s => s.live !== !!s.snapshot, 'Supply exactly one of snapshot or live=true'),
  outputSchema: z.object({
    domain: z.string(), source: z.string(), dns_public: z.boolean().nullable(), rdap: z.string(),
    root_access: z.array(z.object({ bot: key, signal: z.string() })), json_ld_types: z.array(z.string()),
    files: z.object({ robots: z.string(), llms: z.string(), sitemap: z.string(), home_json_ld: z.string() }),
    review: z.array(z.string()), publication: publicationSchema, omitted_types: z.number().optional(),
    decision: z.object({ action: z.string(), bot: key.nullable(), robots_line: z.number().int().positive().nullable() })
      .describe('First check for the publisher. For a root block, verify the intended policy at the one-based line in robots.txt.'),
    indexing: z.enum(['META_NOINDEX', 'NO_META_NOINDEX_OBSERVED', 'UNKNOWN'])
      .describe('Generic HTML robots meta only. HTTP headers, bot-specific directives and rendered changes are outside this check.'),
  }),
  inputExample: sample,
  scenarios: [{ id: 'B062', title: 'Audit public files for AI crawler access', summary: 'Distinguish explicit root blocks, missing files and unreadable content.', payload: sample }],
  async run(input) {
    const { host, registry } = domainParts(input.domain, true)!;
    const goal = input.publish ?? publish.parse({ bot: input.bots[0] });
    const s = input.snapshot ?? await live(host, registry, goal.path);
    const types: string[] = [];
    const files = {
      robots: inspect(s.robots, body => !/<(?:!doctype|html)\b/i.test(body) && /^[ \t]*user-agent[ \t]*:[ \t]*[^\s#]+/im.test(body)),
      llms: inspect(s.llms, body => !/<(?:!doctype|html)\b/i.test(body) && /^#\s+\S/.test(body.trim())),
      sitemap: inspect(s.sitemap, body => sitemapDocument(body).valid),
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
    const wrongOrigin = s.robots?.url && s.robots.url !== 'https://' + host + '/robots.txt';
    const groups = !wrongOrigin && files.robots === 'PRESENT' ? parseRules(s.robots!.body) : null;
    if (!groups && files.robots === 'PRESENT') files.robots = 'UNKNOWN';
    const gate = publication(host, s, groups, goal);
    const policies = unique(input.bots).map(bot => ({ bot, rule: groups && ruleFor(groups, bot).rule }));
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
    const decision = input.publish || action === 'NO_GAP_OBSERVED' ?
      { action: gate.action, bot: gate.bot, robots_line: gate.edit?.line ?? null } :
      { action, bot: block?.bot ?? null, robots_line: block?.rule?.line ?? null };
    const output = { domain: host, source: input.live ? 'LIVE' : 'SNAPSHOT', files, dns_public: s.dns_public, rdap: s.rdap,
      root_access, json_ld_types: unique(types), review, indexing, decision, publication: gate };
    if (fitsResponse(output)) return output;
    const brief = { ...output, omitted_types: output.json_ld_types.length, json_ld_types: [] as string[],
      review: review.filter(r => !r.startsWith('REVIEW_ROBOTS_POLICY/')) };
    if (!fitsResponse(brief)) {
      // Agent names are already preserved in root_access. Bound repeated policy conflicts per hop.
      gate.blockers = unique(gate.blockers.map(r => r.split(':')[0]!));
    }
    return brief;
  },
});
