// Explicit local intake only. A news article is never a network target.
// The contact for SEC fair access stays on the two fixed SEC hosts.
import { setTimeout as wait } from 'node:timers/promises';
import { Parser } from 'htmlparser2';
import { z } from 'zod';
import { normalizePublicDomain, safePublicFetch } from '../core/safe-http.js';
import { MonitorError, parse } from './contracts.js';
import { edgarNewsDocument, projectLocalDisclosures } from './local-disclosures.js';
import { secEasternTime } from './filings.js';

type Transport = Pick<NonNullable<Parameters<typeof safePublicFetch>[1]>, 'lookupFn' | 'fetchImpl'>;

export function secAgent(value?: string) {
  if (!value || !/^[\x20-\x7E]{6,200}$/.test(value) || !/\S+@\S+\.\S+/.test(value)) {
    throw new MonitorError(400, 'SEC_CONTACT_REQUIRED');
  }
  return value;
}

const archive = /^https:\/\/www\.sec\.gov\/Archives\/edgar\/data\/(\d{1,10})\/(\d{10})(\d{2})(\d{6})\/[a-zA-Z0-9_-][a-zA-Z0-9._-]{0,120}\.html?$/;

// A discovery miss must never imply that the issuer had not published.
// Search only the linked investor page, and follow at most three first-party
// news links. Neither the home page nor any candidate can redirect us.
function possibleReleases(html: string, home: string) {
  const found = new Set<string>();
  let skip = 0;
  const inert = new Set(['script', 'template', 'style', 'noscript', 'svg']);
  const origin = new URL(home).origin;
  const parser = new Parser({
    onopentag(name, attrs) {
      if (inert.has(name)) skip++;
      if (skip || name !== 'a' || !attrs.href || attrs.href.length > 512 || found.size >= 3) return;
      let u: URL;
      try { u = new URL(attrs.href, home); } catch { return; }
      if (u.origin !== origin || u.username || u.password || u.hash || u.search || u.href === home ||
          !/^\/[a-zA-Z0-9_./~-]+$/.test(u.pathname) ||
          !/\/(?:press[-_]?releases?|news(?:[-_]?(?:releases?|details?))?|releases?)\/.+/i.test(u.pathname)) return;
      found.add(u.href);
    },
    onclosetag(name) { if (inert.has(name)) skip--; },
  });
  parser.end(html);
  return [...found];
}

export async function fetchDisclosure(raw: object, agent?: string, network?: Transport) {
  // Do not forward the output of this validation pass. The offline projection
  // hashes the original news-service identifiers exactly once.
  const intake = edgarNewsDocument.omit({ response: true, issuer_page: true, observed_at: true, sec_submission: true })
    .extend({ discover_release: z.literal(true).optional(), max_amendments: z.number().int().min(1).max(4).optional(),
      issuer_path: z.string().max(512).regex(/^\/[a-zA-Z0-9_-][a-zA-Z0-9_./~-]*$/)
      .refine(path => !path.split('/').some(s => s === '.' || s === '..')).optional() });
  const req = parse(intake, raw);
  const contact = secAgent(agent);
  if (req.max_amendments && (req.amendments || req.amendment_submissions)) {
    throw new MonitorError(400, 'AMBIGUOUS_AMENDMENT');
  }
  if (req.issuer_path && req.discover_release) throw new MonitorError(400, 'AMBIGUOUS_ISSUER_PATH');
  const refs = new Set(req.articles.filter(a => a.citation).map(a => {
    const r = archive.exec(a.citation);
    if (!r || r[1]!.padStart(10, '0') !== req.cik) throw new MonitorError(400, 'ISSUER_MISMATCH');
    return r.slice(2).join('-');
  }));
  const accession = refs.size ? (req.wire_order?.quote.accession ?? [...refs][0]) : undefined;
  if (refs.size > 1 || (accession && !refs.has(accession)) ||
      (!accession && (req.issuer_path || req.discover_release || req.max_amendments)) ||
      (req.wire_order && req.wire_order.quote.cik.padStart(10, '0') !== req.cik)) {
    throw new MonitorError(400, 'AMBIGUOUS_NEWS_TARGET');
  }
  const read = async (url: string, maxBytes: number, accept: string, sec: boolean) => {
    const headers: Record<string, string> = { Accept: accept };
    if (sec) headers['User-Agent'] = contact;
    const res = await safePublicFetch(url, { ...network, headers, maxRedirects: 0, maxBytes, timeoutMs: 12_000 });
    if (res.status !== 200) throw new MonitorError(503, 'SOURCE_HTTP_' + res.status);
    if (res.truncated) throw new MonitorError(413, 'SOURCE_TOO_LARGE');
    if (!res.bodyText || res.bodyText.includes('\ufffd')) throw new MonitorError(503, 'UNREADABLE_ORIGINAL');
    return res.bodyText;
  };
  const list = await read('https://data.sec.gov/submissions/CIK' + req.cik + '.json', 2 * 1024 * 1024, 'application/json', true);
  let response: unknown;
  try { response = JSON.parse(list); } catch { throw new MonitorError(503, 'INVALID_SOURCE_JSON'); }
  const entity = parse(edgarNewsDocument.shape.response, response);
  if (entity.cik !== req.cik) throw new MonitorError(400, 'ISSUER_MISMATCH');
  const { issuer_path, discover_release, max_amendments, ...fields } = raw as Record<string, unknown>;
  const args = { ...fields, response, observed_at: new Date().toISOString() };
  if (!accession) return projectLocalDisclosures(args)!;
  if (entity.filings.recent.accessionNumber.filter(k => k === accession).length !== 1) {
    throw new MonitorError(400, 'ACCESSION_NOT_IN_RECENT');
  }
  projectLocalDisclosures(args); // Reject conflicting response columns before another request.
  const recent = entity.filings.recent;
  const index = recent.accessionNumber.indexOf(accession);
  const form = recent.form[index], date = recent.reportDate[index], accepted = recent.acceptanceDateTime[index];
  const targets: string[] = [];
  if (req.max_amendments) {
    if (!form || !['8-K', '10-Q', '10-K'].includes(form) || !date || !accepted || Date.parse(accepted) > Date.now()) {
      throw new MonitorError(400, 'NEED_ORIGINAL_SEC_HEADER');
    }
    // Same-form and same-period rows are candidates, never proof of a link.
    // Other unlinked rows remain in recent for the conservative reporting gate.
    for (const [i, id] of recent.accessionNumber.entries()) {
      if (recent.form[i] !== form + '/A' || recent.reportDate[i] !== date) continue;
      const stamp = recent.acceptanceDateTime[i];
      if (!stamp || Date.parse(stamp) > Date.now()) throw new MonitorError(400, 'AMENDMENT_CLOCK');
      if (Date.parse(stamp) <= Date.parse(accepted)) continue;
      targets.push(id);
      if (targets.length > req.max_amendments) throw new MonitorError(400, 'AMENDMENT_LIMIT');
    }
  }
  const home = entity.investorWebsite;
  if (req.issuer_path || req.discover_release) {
    if (!home || !/^https:\/\//i.test(home) || !normalizePublicDomain(home)) {
      throw new MonitorError(400, 'NO_VERIFIED_INVESTOR_HOST');
    }
    const root = new URL(home);
    if (root.search || root.hash || root.port || root.username || root.password) throw new MonitorError(400, 'NO_VERIFIED_INVESTOR_HOST');
  }
  // SEC requests remain serial with an explicit gap even against a fast mirror.
  const submission = async (id: string, bytes: number) => {
    await wait(125);
    const url = 'https://www.sec.gov/Archives/edgar/data/' + Number(req.cik) + '/' +
      id.replaceAll('-', '') + '/' + id + '.txt';
    return read(url, bytes, 'text/plain', true);
  };
  const sec_submission = await submission(accession, 1_500_000);
  if (!sec_submission.trimEnd().endsWith('</SEC-DOCUMENT>')) throw new MonitorError(400, 'INCOMPLETE_SUBMISSION');
  const corrections: string[] = [];
  const observed = () => ({ ...args, sec_submission, observed_at: new Date().toISOString(),
    ...(corrections.length && { amendment_submissions: corrections }) });
  let first = projectLocalDisclosures(observed())!;
  const sample = first.input.samples[0]!;
  const { header } = sample.edgar as { header: {
    cik: string; accession: string; report_date: string; form: string; acceptance_local: string;
  } };
  if (header.cik.padStart(10, '0') !== req.cik || header.accession !== accession ||
      (req.max_amendments && (!accepted || header.form !== form || header.report_date !== date ||
        header.acceptance_local !== secEasternTime(Date.parse(accepted)) ||
        !sec_submission.startsWith('<SEC-DOCUMENT>' + accession + '.txt')))) {
    throw new MonitorError(400, 'SEC_HEADER_MISMATCH');
  }
  for (const target of targets) {
    const document = await submission(target, 512_000);
    if (!document.startsWith('<SEC-DOCUMENT>' + target + '.txt')) throw new MonitorError(400, 'AMENDMENT_HEADER_MISMATCH');
    corrections.push(document);
    // Reuse the offline SGML and primary-statement checks. Stop before
    // dispatching another request if any of the selected originals is invalid.
    first = projectLocalDisclosures(observed())!;
  }
  if (!req.issuer_path && !req.discover_release) return first;
  const links = req.issuer_path ? [new URL(home!).origin + req.issuer_path] :
    possibleReleases(await read(home!, 512_000, 'text/html', false), home!);
  let verified: typeof first | undefined;
  for (const release of links) {
    const html = await read(release, 512_000, 'text/html', false);
    const issuer_page = { url: release, observed_at: new Date().toISOString(), status: 200, html };
    let projected: typeof first;
    try { projected = projectLocalDisclosures({ ...observed(), issuer_page })!; }
    catch (e) {
      if (req.discover_release && e instanceof MonitorError &&
          ['AMBIGUOUS_ISSUER_PAGE', 'EXHIBIT_BODY_MISMATCH', 'EXHIBIT_COVERAGE'].includes(e.message)) continue;
      throw e;
    }
    if (verified) throw new MonitorError(400, 'AMBIGUOUS_ISSUER_RELEASE');
    verified = projected;
  }
  if (!verified) throw new MonitorError(400, 'VERIFY_ISSUER_RELEASE');
  return verified;
}
