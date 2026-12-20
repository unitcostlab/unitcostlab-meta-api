import { createHash } from 'node:crypto';
import { Parser } from 'htmlparser2';
import { SaxesParser } from 'saxes';
import { z } from 'zod';

const stampTime = z.string().max(48).datetime({ offset: true }).refine(v => Number.isFinite(Date.parse(v)));
export const crawler = z.string().regex(/^[a-zA-Z0-9_-]{1,50}$/);
const capture = z.object({
  status: z.number().int().min(100).max(599), body: z.string().max(256 * 1024), truncated: z.boolean().default(false),
  url: z.string().max(1024).optional(), observed_at: stampTime.optional(),
  headers: z.union([z.string().max(16384), z.record(z.string().max(128), z.string().max(8192))]).optional()
    .describe('Raw response header block or headers object. Retain Content-Type, Location, Link and all X-Robots-Tag values.'),
  rendered_html: z.string().max(256 * 1024).optional(),
}).strict();
const file = capture.nullable();
export const Snapshot = z.object({
  dns_public: z.boolean().nullable(), rdap: z.enum(['OK', 'NOT_FOUND', 'UNAVAILABLE']),
  robots: file, llms: file, home: file, sitemap: file, pages: z.array(capture).max(4).optional(),
}).strict();
export const publish = z.object({
  bot: crawler, path: z.string().max(240).regex(/^\/(?!\/)[^\s\\?#*$]*$/).default('/'),
  keep_blocked: z.array(crawler).max(5).default([]), require_rendered: z.boolean().default(false),
  commitment: z.object({
    kind: z.enum(['PAID_LAUNCH', 'MIGRATION', 'PUBLICATION']),
    entry_url: z.string().max(1024).url(), final_url: z.string().max(1024).url(),
    body_sha256: z.string().regex(/^[0-9a-fA-F]{64}$/), commit_at: stampTime,
  }).strict().optional().describe('Approved release manifest. Compare entry and final HTTPS URLs and the SHA-256 of the exact UTF-8 response text before the non-refundable cutoff. Migration requires a permanent redirect.'),
}).strict().refine(s => !s.keep_blocked.some(b => b.toLowerCase() === s.bot.toLowerCase()), 'Conflicting crawler goals')
  .describe('One public HTTPS path. Check the access bot and any bots that must remain excluded at every hop. Attach same-host responses in snapshot.pages.');
export const publicationSchema = z.object({
  action: z.string(), bot: z.string(), hops: z.number(), blockers: z.array(z.string()), missing: z.array(z.string()),
  evidence_until: z.string().nullable(),
  unavailable_after: z.object({
    source: z.string(), at: z.string().nullable(), state: z.string(), applicability: z.literal('UNCONFIRMED_FOR_BOT'),
  }).optional(),
  commitment: z.object({
    action: z.string(), commit_at: z.string(), artifact_match: z.boolean().nullable(), recapture_after: z.string().nullable(),
  }).optional().describe('Technical evidence only, never spending approval. Expiry bounds are exclusive. Recheck after any release, policy or routing change.'),
  edit: z.object({ bot: z.string(), hop: z.number(), line: z.number().nullable(), directive: z.string(), group: z.string() }).optional(),
}).describe('Scoped technical preflight only. Hop 0 is the requested URL. One exact-path robots edit at a time. Recapture the chain, sitemap and robots within 15 minutes and 2 minutes of each other. Never proves indexing.');

type Capture = z.output<typeof capture>;
type Rule = { allow: boolean; pattern: string; length: number; line: number };
type Group = { agents: string[]; rules: Rule[]; started: boolean };
type Policy = ReturnType<typeof parseRules>;

// Percent-encoded reserved octets (notably %2F) and their literal forms are different.
function octets(s: string) {
  return s.replace(/%[\da-f]{2}|[^\x00-\x7f]/giu, token => {
    if (!token.startsWith('%')) return Buffer.from(token).toString('hex').replace(/../g, h => '%' + h.toUpperCase());
    const decoded = String.fromCharCode(parseInt(token.slice(1), 16));
    return /[a-z\d._~-]/i.test(decoded) ? decoded : token.toUpperCase();
  });
}

export function parseRules(body: string) {
  const groups: Group[] = [];
  let g: Group | undefined;
  for (const [index, raw] of body.split(/\r\n?|\n/).entries()) {
    const line = raw.split('#', 1)[0]!.trim(), sep = line.indexOf(':');
    if (!line) continue;
    const name = line.slice(0, sep).trim().toLowerCase(), value = line.slice(sep + 1).trim();
    if (sep < 1) {
      if (/^(?:user-agent|disallow|allow)\b/i.test(line)) return null;
      continue;
    }
    if (name === 'user-agent') {
      if (!/^(?:\*|[a-z\d_-]+)$/i.test(value)) return null;
      if (!g || g.started) { g = { agents: [], rules: [], started: false }; groups.push(g); }
      g.agents.push(value.toLowerCase());
    } else if (name === 'allow' || name === 'disallow') {
      if (!g) return null;
      g.started = true;
      if (!value) continue;
      if (!value.startsWith('/') || /%(?![\da-f]{2})|[\x00-\x1f]/i.test(value)) return null;
      if (value.length > 2048) return null;
      let end = value.length;
      while (end && value[end - 1] === '*') end--;
      const pattern = octets(value.slice(0, end));
      g.rules.push({ allow: name === 'allow', pattern, length: pattern.length, line: index + 1 });
    }
  }
  return groups.length ? groups : null;
}

// Literal pieces avoid untrusted regular expressions. Only the terminal $ anchors the end.
function matches(pattern: string, path: string) {
  const anchored = pattern.endsWith('$'), plain = anchored ? pattern.slice(0, -1) : pattern;
  if (!plain.includes('*')) return anchored ? path === plain : path.startsWith(plain);
  const pieces = plain.split('*'), prefix = pieces.shift()!, suffix = anchored ? pieces.pop()! : '';
  if (!path.startsWith(prefix) || !path.endsWith(suffix)) return false;
  let pos = prefix.length;
  for (const part of pieces) {
    pos = path.indexOf(part, pos);
    if (pos === -1) return false;
    pos += part.length;
  }
  return pos <= path.length - suffix.length;
}

export function ruleFor(groups: NonNullable<Policy>, bot: string, path = '/') {
  const id = bot.toLowerCase(), exact = groups.filter(g => g.agents.includes(id));
  const selected = exact.length ? exact : groups.filter(g => g.agents.includes('*'));
  let rule: Rule | undefined;
  const normalized = octets(path);
  for (const group of selected) for (const r of group.rules) {
    if ((!rule || r.length > rule.length || r.length === rule.length && r.allow && !rule.allow) &&
        matches(r.pattern, normalized)) rule = r;
  }
  const scope = !selected.length ? 'NEW_BOT_GROUP' : !exact.length ? 'COPY_ALL_WILDCARD_RULES_TO_BOT_FIRST' :
    selected.some(g => g.agents.length > 1) ? 'ISOLATE_BOT_PRESERVE_SHARED_RULES' : 'BOT_ONLY';
  return { rule, scope };
}

export function sitemapDocument(body: string, target?: string) {
  if (/<!DOCTYPE/i.test(body)) return { valid: false, count: 0 };
  const stack: string[] = [];
  let root = '', text = '', count = 0, namespace = '';
  try {
    const parser = new SaxesParser({ xmlns: true });
    parser.on('opentag', tag => {
      if (!stack.length) { root = tag.local; namespace = tag.uri; }
      stack.push(tag.uri === namespace ? tag.local : '');
      text = '';
    });
    const collect = (s: string) => { if (stack.length === 3 && stack[2] === 'loc') text += s; };
    parser.on('text', collect);
    parser.on('cdata', collect);
    parser.on('closetag', () => {
      if (stack.length === 3 && root === 'urlset' && stack[1] === 'url' && stack[2] === 'loc' && target) {
        try { if (new URL(text.trim()).href === target) count++; } catch { /* unrelated malformed location */ }
      }
      stack.pop();
    });
    parser.write(body).close();
    const validNs = !namespace || namespace === 'http://www.sitemaps.org/schemas/sitemap/0.9';
    return { valid: validNs && (root === 'urlset' || root === 'sitemapindex'), count };
  } catch { return { valid: false, count: 0 }; }
}

function headersOf(f: Capture) {
  const fields = new Map<string, string[]>();
  const raw = typeof f.headers === 'string' ? f.headers.split(/\r?\n/) :
    Object.entries(f.headers ?? {}).map(([k, v]) => k + ': ' + v);
  let invalid = false;
  for (const [i, row] of raw.entries()) {
    if (!row.trim()) continue;
    const status = /^HTTP\/[\d.]+\s+(\d{3})\b/i.exec(row);
    if (status) { if (i || Number(status[1]) !== f.status) invalid = true; continue; }
    const sep = row.indexOf(':'), name = row.slice(0, sep).trim().toLowerCase();
    if (sep <= 0 || !/^[\w-]+$/.test(name) || /[\r\n]/.test(row)) { invalid = true; continue; }
    const values = fields.get(name) ?? [];
    values.push(row.slice(sep + 1).trim());
    fields.set(name, values);
  }
  return { invalid, get: (name: string) => fields.get(name) ?? [] };
}

// A declared expiry is evidence of policy intent. It does not establish support by a given bot.
function directiveTime(raw: string) {
  const iso = stampTime.safeParse(raw);
  if (iso.success) return Date.parse(raw);
  const date = /^(\d{1,2})\s+(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\s+(\d{4})\s+(\d\d):([0-5]\d)(?::([0-5]\d))?\s+(GMT|UTC|[+-]\d\d:?\d\d)$/i.exec(raw);
  if (!date) return NaN;
  const month = 'janfebmaraprmayjunjulaugsepoctnovdec'.indexOf(date[2]!.toLowerCase()) / 3 + 1;
  const zone = /^(gmt|utc)$/i.test(date[7]!) ? 'Z' : date[7]!;
  const stamp = date[3] + '-' + String(month).padStart(2, '0') + '-' + date[1]!.padStart(2, '0') +
    'T' + date[4] + ':' + date[5] + ':' + (date[6] ?? '00') + zone;
  return stampTime.safeParse(stamp).success ? Date.parse(stamp) : NaN;
}

function indexPolicy(value: string, bot: string, expiry: (ms: number) => void) {
  let applies = true, noindex = false;
  const parts = value.split(',');
  for (let i = 0; i < parts.length; i++) {
    let part = parts[i]!.trim();
    const prefix = /^([\w*-]+)\s*:/.exec(part);
    if (prefix && !/^(?:unavailable_after|max-.+)$/i.test(prefix[1]!)) {
      applies = ['*', bot.toLowerCase(), 'robots'].includes(prefix[1]!.toLowerCase());
      part = part.slice(prefix[0].length).trim();
    }
    if (!applies) continue;
    if (/(?:^|\s)(?:noindex|none)(?:$|\s)/i.test(part)) noindex = true;
    const after = /^unavailable_after\s*:\s*(.*)$/i.exec(part);
    if (!after) continue;
    const weekday = /^(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun)$/i.test(after[1]!);
    expiry(directiveTime(weekday ? (parts[++i] ?? '').trim() : after[1]!.trim()));
  }
  return noindex;
}

function htmlEvidence(body: string, bot: string, url: string, expiry: (ms: number) => void) {
  let noindex = false, base: string | undefined;
  const canonicals: string[] = [];
  const parser = new Parser({
    onopentag(tag, attrs) {
      if (tag === 'meta' && ['robots', bot.toLowerCase()].includes(attrs.name?.trim().toLowerCase() ?? '') &&
          indexPolicy(attrs.content ?? '', bot, expiry)) noindex = true;
      if (tag === 'base' && attrs.href !== undefined) base ??= attrs.href;
      if (tag === 'link' && /(?:^|\s)canonical(?:$|\s)/i.test(attrs.rel ?? '')) canonicals.push(attrs.href ?? '');
    },
  });
  parser.end(body);
  const canonical = canonicals[0]?.trim();
  let self = false;
  try { self = !!canonical && canonicals.length === 1 && new URL(canonical, new URL(base ?? '', url)).href === url; }
  catch { /* malformed canonical or base */ }
  return { noindex, self, count: canonicals.length };
}

export function publication(host: string, s: z.output<typeof Snapshot>, groups: Policy, goal: z.output<typeof publish>) {
  const origin = 'https://' + host, { bot, keep_blocked, commitment } = goal;
  const blockers = new Set<string>(), missing = new Set<string>(), seen = new Set<string>();
  const now = Date.now(), times: number[] = [];
  const commitAt = commitment ? Date.parse(commitment.commit_at) : now;
  const ttl = 900000;
  let evidenceEnd = Infinity, artifactMatch: boolean | null = null;
  let expiry: { source: string; ms: number } | undefined;
  const recordExpiry = (source: string) => (ms: number) => {
    if (!expiry || !Number.isFinite(ms) || ms < expiry.ms) expiry = { source, ms };
  };
  let edit: z.output<typeof publicationSchema>['edit'];
  function check(f: Capture | null, url: string, label: string) {
    if (!f || f.truncated) { missing.add(label + '_INCOMPLETE'); return; }
    if (!f.url || f.url !== url) missing.add(label + '_URL');
    const at = Date.parse(f.observed_at ?? '');
    if (!Number.isFinite(at) || at > now || now - at >= ttl) missing.add(label + '_TIME');
    else { times.push(at); evidenceEnd = Math.min(evidenceEnd, at + ttl); }
    const headers = headersOf(f);
    if (headers.invalid) missing.add(label + '_HEADERS');
    const date = headers.get('date'), age = headers.get('age');
    if (date.length && (date.length > 1 || !Number.isFinite(Date.parse(date[0]!)) ||
        Date.parse(date[0]!) > at + 1000 || now - Date.parse(date[0]!) >= ttl)) missing.add(label + '_HTTP_DATE');
    else if (date.length) evidenceEnd = Math.min(evidenceEnd, Date.parse(date[0]!) + ttl);
    if (age.length && (age.length > 1 || !/^\d+$/.test(age[0]!) || now - at + Number(age[0]) * 1000 >= ttl)) {
      missing.add(label + '_STALE_CACHE');
    } else if (age.length && Number.isFinite(at)) evidenceEnd = Math.min(evidenceEnd, at + ttl - Number(age[0]) * 1000);
    return headers;
  }
  if (s.dns_public !== true) missing.add('PUBLIC_DNS');
  const robots = check(s.robots, origin + '/robots.txt', 'ROBOTS');
  if (!groups || !s.robots || s.robots.status !== 200) missing.add('ROBOTS_POLICY');
  if (robots && (robots.get('content-type').length !== 1 || !/^text\/plain(?:\s*;|$)/i.test(robots.get('content-type')[0]!))) missing.add('ROBOTS_TYPE');
  const map = check(s.sitemap, origin + '/sitemap.xml', 'SITEMAP');
  if (!map || s.sitemap?.status !== 200 || map.get('content-type').length !== 1 ||
      !/^(?:text|application)\/xml(?:\s*;|$)/i.test(map.get('content-type')[0]!)) missing.add('SITEMAP_XML');

  let url = new URL(goal.path, origin).href;
  if (commitment && commitment.entry_url !== url) blockers.add('ENTRY_URL_MISMATCH');
  if (commitment && (!Number.isFinite(commitAt) || commitAt <= now)) blockers.add('COMMIT_CUTOFF_PASSED');
  const pages = [...(s.home ? [s.home] : []), ...(s.pages ?? [])];
  for (let hop = 0; hop <= 2; hop++) {
    if (seen.has(url)) { blockers.add('REDIRECT_LOOP'); break; }
    seen.add(url);
    const target = new URL(url), label = 'H' + hop;
    if (target.origin !== origin || target.username || target.password || target.hash || target.search ||
        target.pathname.length > 240 || /[*$]|%(?![\da-f]{2})/i.test(target.pathname)) {
      missing.add(label + '_UNSUPPORTED_REDIRECT'); break;
    }
    if (groups) for (const agent of [bot, ...keep_blocked]) {
      const { rule, scope } = ruleFor(groups, agent, target.pathname);
      const allow = agent === bot;
      if (allow === (rule?.allow ?? true)) continue;
      blockers.add(label + (allow ? '_ROBOTS_BLOCK' : '_EXCLUSION_GAP') + ':' + agent);
      // An equal Allow wins ties. A longer wildcard can also defeat an exact exception.
      const exact = octets(target.pathname) + '$';
      const override = rule && (rule.length > exact.length || !allow && rule.length === exact.length);
      edit ??= { bot: agent, hop, line: rule?.line ?? null, group: scope,
        directive: override ? 'REVISE_WINNING_RULE_AND_RETEST' : (allow ? 'Allow: ' : 'Disallow: ') + exact };
    }
    const matches = pages.filter(p => p.url === url || !p.url && p === s.home && url === origin + '/');
    if (matches.length !== 1) { missing.add(label + (matches.length ? '_DUPLICATE_RESPONSE' : '_RESPONSE')); break; }
    const f = matches[0]!, headers = check(f, url, label);
    if (!headers) break;
    if (!f.headers) missing.add(label + '_HEADERS');
    for (const v of headers.get('x-robots-tag')) {
      if (indexPolicy(v, bot, recordExpiry(label + '_X_ROBOTS'))) blockers.add(label + '_X_ROBOTS_NOINDEX');
    }
    if ([301, 302, 303, 307, 308].includes(f.status)) {
      if (commitment?.kind === 'MIGRATION' && ![301, 308].includes(f.status)) blockers.add(label + '_TEMPORARY_REDIRECT');
      const locations = headers.get('location');
      if (hop === 2 || locations.length !== 1 || !locations[0]) { missing.add(label + '_REDIRECT'); break; }
      try { url = new URL(locations[0], url).href; } catch { missing.add(label + '_REDIRECT'); break; }
      continue;
    }
    if (f.status !== 200) { blockers.add(label + '_HTTP_' + f.status); break; }
    if (commitment) {
      if (commitment.kind === 'MIGRATION' && !hop) blockers.add('MISSING_PERMANENT_REDIRECT');
      if (commitment.final_url !== url) blockers.add('FINAL_URL_MISMATCH');
      artifactMatch = createHash('sha256').update(f.body, 'utf8').digest('hex') === commitment.body_sha256.toLowerCase();
      if (!artifactMatch) blockers.add('DEPLOYED_BODY_MISMATCH');
    }
    if (headers.get('content-type').length !== 1 || !/^text\/html(?:\s*;|$)/i.test(headers.get('content-type')[0]!)) missing.add(label + '_HTML_TYPE');
    if (headers.get('link').some(v => /\bcanonical\b/i.test(v))) missing.add(label + '_RECONCILE_LINK_HEADER');
    for (const [kind, body] of [['HTML', f.body], ['DOM', f.rendered_html]] as const) {
      if (!body?.trim()) {
        if (kind === 'HTML' || goal.require_rendered || body !== undefined) missing.add(label + '_' + kind);
        continue;
      }
      const e = htmlEvidence(body, bot, url, recordExpiry(label + '_' + kind));
      if (e.noindex) blockers.add(label + '_' + kind + '_NOINDEX');
      if (!e.self) (e.count ? blockers : missing).add(label + '_' + kind + '_SELF_CANONICAL');
    }
    if (s.sitemap?.status === 200 && !s.sitemap.truncated) {
      const result = sitemapDocument(s.sitemap.body, url);
      if (!result.valid) missing.add('SITEMAP_XML');
      else if (result.count !== 1) blockers.add(result.count ? 'DUPLICATE_SITEMAP_LOC' : 'ADD_FINAL_SITEMAP_LOC');
    }
    break;
  }
  if (times.length && Math.max(...times) - Math.min(...times) > 120000) missing.add('MIXED_CAPTURE_TIMES');
  const recapture = !!commitment && commitAt >= evidenceEnd;
  if (recapture) missing.add('EVIDENCE_EXPIRES_BEFORE_COMMIT');
  const state = !expiry ? undefined : !Number.isFinite(expiry.ms) ? 'UNPARSEABLE' : expiry.ms <= now ?
    'EXPIRED' : expiry.ms <= commitAt ? 'EXPIRES_BY_COMMIT' : 'FUTURE';
  const verifyExpiry = expiry && state !== 'FUTURE';
  if (expiry && verifyExpiry) blockers.add(expiry.source + '_UNAVAILABLE_AFTER_' + state + '_VERIFY_BOT_SUPPORT');
  if (expiry && Number.isFinite(expiry.ms)) evidenceEnd = Math.min(evidenceEnd, expiry.ms);
  const action = missing.size ? 'HOLD_RECAPTURE' : verifyExpiry ? 'HOLD_VERIFY_DIRECTIVE' : blockers.size ? 'HOLD_FIX' : 'PASS_SCOPED_PREFLIGHT';
  return { action, evidence_until: missing.size || !Number.isFinite(evidenceEnd) ? null : new Date(evidenceEnd).toISOString(),
    ...(expiry && state ? { unavailable_after: { source: expiry.source, state, applicability: 'UNCONFIRMED_FOR_BOT' as const,
      at: Number.isFinite(expiry.ms) ? new Date(expiry.ms).toISOString() : null } } : {}),
    ...(commitment ? { commitment: { action: action === 'PASS_SCOPED_PREFLIGHT' ? 'TECHNICAL_MATCH' : 'HOLD_COMMITMENT',
      commit_at: commitment.commit_at, artifact_match: artifactMatch,
      recapture_after: recapture ? new Date(commitAt - ttl).toISOString() : null } } : {}),
    bot, hops: seen.size, blockers: [...blockers], missing: [...missing], ...(!missing.size && edit ? { edit } : {}) };
}
