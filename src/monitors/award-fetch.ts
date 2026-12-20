// Local, explicit --fetch only. No URL or credential from a job listing,
// contract response, archive index or CRM record is a network destination.
import { createHash } from 'node:crypto';
import { z } from 'zod';
import { boundedArray } from '../core/bounded-array.js';
import { normalizePublicDomain, safePublicFetch } from '../core/safe-http.js';
import { boardUrl } from '../tools/job-board-verify/boards.js';
import { US_STATES } from '../tools/job-board-verify/remote.js';
import { limits, MonitorError, parse, snapshot } from './contracts.js';
import { hiring } from './hiring.js';
import { projectLocalDisclosures, publicAwardDocument } from './local-disclosures.js';
import type { Prepared } from './source-projections.js';

type Network = Pick<NonNullable<Parameters<typeof safePublicFetch>[1]>, 'lookupFn' | 'fetchImpl'>;
const instant = z.string().datetime({ offset: true }).max(40);
const request = z.strictObject({
  source: z.literal('award-postings'), board: publicAwardDocument.shape.board,
  award_id: z.string().max(240).regex(/^CONT_AWD_[A-Za-z0-9][A-Za-z0-9.-]{0,95}_[A-Za-z0-9-]{1,12}_[A-Za-z0-9.-]{1,96}_[A-Za-z0-9-]{1,12}$/),
  company_id: publicAwardDocument.shape.event.shape.company_id.optional(),
  employer_domain: z.string().trim().toLowerCase().max(253).refine(d => normalizePublicDomain(d) === d),
  time_zone: z.string().max(64).refine(timeZone => {
    try { new Intl.DateTimeFormat('en', { timeZone }); return true; } catch { return false; }
  }),
  archive: z.boolean().default(false), qualification: hiring.schema.shape.qualification,
});
const archiveLimit = 4;
const cdxFields = ['timestamp', 'original', 'statuscode', 'mimetype', 'digest'];
const indexRows = boundedArray(z.tuple([
  z.string().regex(/^\d{14}$/), z.string().max(512), z.literal('200'), z.literal('application/json'),
  z.string().regex(/^[A-Z2-7]{32}$/),
]), archiveLimit);
const stamp = (t: number) => new Date(t).toISOString().replace(/\D/g, '').slice(0, 14);

// Wayback CDX payload digests are base32 SHA-1 checksums. A timestamp in
// the requested URL alone does not bind the returned payload to the index.
function archiveChecksum(text: string) {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  let bits = 0, value = 0, output = '';
  for (const byte of createHash('sha1').update(text, 'utf8').digest()) {
    value = value << 8 | byte;
    bits += 8;
    while (bits >= 5) {
      bits -= 5;
      output += alphabet[(value >>> bits) & 31];
    }
  }
  return output;
}

function json(text: string): unknown {
  try { return JSON.parse(text); } catch { throw new MonitorError(503, 'INVALID_SOURCE_JSON'); }
}

function archiveRows(data: unknown, url: string, from: string, until: string) {
  if (!Array.isArray(data)) throw new MonitorError(503, 'INVALID_ARCHIVE_INDEX');
  if (!data.length) return [];
  if (data.length > archiveLimit + 1) throw new MonitorError(413, 'ARCHIVE_COVERAGE_LIMIT');
  const [header] = data;
  if (!Array.isArray(header) || header.length !== cdxFields.length || cdxFields.some((key, i) => key !== header[i])) {
    throw new MonitorError(503, 'INVALID_ARCHIVE_INDEX');
  }
  const entries = new Map<string, string>();
  for (const [time, original, , , digest] of parse(indexRows, data.slice(1))) {
    if (original !== url) throw new MonitorError(400, 'ARCHIVE_BOARD_MISMATCH');
    if (time < from || time > until) throw new MonitorError(400, 'ARCHIVE_CLOCK');
    if (entries.has(time) && entries.get(time) !== digest) throw new MonitorError(400, 'ARCHIVE_CONFLICT');
    entries.set(time, digest);
  }
  return [...entries].sort(([a], [b]) => a.localeCompare(b)).map(([time, digest]) => {
    const observed_at = time.replace(/^(\d{4})(\d\d)(\d\d)(\d\d)(\d\d)(\d\d)$/, '$1-$2-$3T$4:$5:$6Z');
    if (!instant.safeParse(observed_at).success || stamp(Date.parse(observed_at)) !== time) {
      throw new MonitorError(400, 'ARCHIVE_CLOCK');
    }
    return { observed_at, time, digest };
  });
}

export async function fetchAwardPostings(raw: unknown, network?: Network): Promise<Prepared> {
  const cfg = parse(request, raw);
  const { board, qualification, award_id, time_zone, employer_domain } = cfg;
  if (qualification?.board_id && qualification.board_id !== board) throw new MonitorError(400, 'BOARD_ID_MISMATCH');
  const read = async (url: string, maxBytes: number) => {
    const response = await safePublicFetch(url, {
      lookupFn: network?.lookupFn, fetchImpl: network?.fetchImpl, headers: { Accept: 'application/json' },
      maxBytes, maxRedirects: 0, timeoutMs: 12_000,
    }).catch(() => { throw new MonitorError(503, 'AWARD_SOURCE_UNAVAILABLE'); });
    if (response.truncated) throw new MonitorError(413, 'SOURCE_TOO_LARGE');
    if (response.status !== 200) throw new MonitorError(503, 'SOURCE_HTTP_' + response.status);
    if (response.finalUrl !== url || !/^application\/json(?:\s*;|$)/i.test(response.contentType) ||
        response.bodyText.includes('\ufffd')) throw new MonitorError(503, 'INVALID_SOURCE_RESPONSE');
    return response.bodyText;
  };
  const awardUrl = 'https://api.usaspending.gov/api/v2/awards/' + award_id + '/';
  const award = parse(publicAwardDocument.shape.event.shape.usaspending, json(await read(awardUrl, 512 * 1024)));
  if (award.generated_unique_award_id !== award_id || !award_id.startsWith('CONT_AWD_' + award.piid + '_') ||
      !(award.category || award.type) || !Object.hasOwn(US_STATES, award.place_of_performance.state_code) ||
      !/^[A-Z0-9]{12}$/.test(award.recipient.recipient_uei)) throw new MonitorError(400, 'WRONG_AWARD');
  const company_id = cfg.company_id ?? award.recipient.recipient_uei;
  const q = qualification?.lead_order?.quote;
  if (q && (q.board_id !== board || q.event_id !== award.piid || q.uei !== award.recipient.recipient_uei ||
      q.employer_domain !== employer_domain || q.company_id !== company_id ||
      q.region !== 'US-' + award.place_of_performance.state_code)) throw new MonitorError(400, 'QUOTE_SCOPE_MISMATCH');
  const event = { kind: 'federal_award', company_id, employer_domain, time_zone, usaspending: award };
  const url = boardUrl('greenhouse', board) + (qualification?.department ? '?content=true' : '');
  const project = (response: unknown, observed_at: string) => {
    const result = projectLocalDisclosures({ source: cfg.source, board, event, qualification,
      url, observed_at, http_status: 200, response })!;
    if (!result.input.samples[0]!.complete) throw new MonitorError(400, 'INCOMPLETE_BOARD');
    return result;
  };
  const current = json(await read(url, 2 * 1024 * 1024));
  const live = Date.now();
  const ready = project(current, new Date(live).toISOString());
  const samples: Prepared['input']['samples'] = [];
  if (cfg.archive) {
    // Include the local signing boundary plus the longest permitted baseline
    // gap. Ask for one extra row so an over-cap index cannot look complete.
    const from = stamp(Date.parse(award.date_signed) - 8 * 86_400_000);
    const until = stamp(live - 1000);
    if (from > until) throw new MonitorError(400, 'ARCHIVE_CLOCK');
    const query = new URL('https://web.archive.org/cdx/search/cdx');
    query.search = new URLSearchParams({ url, matchType: 'exact', output: 'json', fl: cdxFields.join(','),
      from, to: until, limit: String(archiveLimit + 1) }).toString();
    const rows = archiveRows(json(await read(query.href, 32 * 1024)), url, from, until);
    // Fail before requesting another document if this replay cannot be
    // verified. The index is capped at four, with no retries or pagination.
    for (const entry of rows) {
      const text = await read('https://web.archive.org/web/' + entry.time + 'id_/' + url, 2 * 1024 * 1024);
      if (archiveChecksum(text) !== entry.digest) throw new MonitorError(400, 'ARCHIVE_PAYLOAD_MISMATCH');
      const sample = project(json(text), entry.observed_at).input.samples[0]!;
      const b = sample.board as { award_observation: Record<string, unknown> };
      b.award_observation.cdx_digest = entry.digest;
      samples.push(sample);
    }
  }
  samples.push(ready.input.samples[0]!);
  const receipt = new Date().toISOString();
  for (const sample of samples) {
    const b = sample.board as { award_observation: Record<string, unknown> };
    b.award_observation.retrieved_at = receipt;
  }
  // For a live, opt-in quote, evaluate as of final receipt. Never move an
  // explicitly supplied earlier cutoff forward to rescue a late archive.
  const input = { ...ready.input, samples, ...(qualification?.lead_order && !qualification.decision_at && {
    qualification: { ...qualification, decision_at: receipt },
  }) };
  const validated = snapshot(hiring, input, [], Date.now(), true);
  const result: Prepared = { product: ready.product, input: JSON.parse(validated.json) };
  if (Buffer.byteLength(JSON.stringify(result)) > limits.max_body_bytes) throw new MonitorError(413, 'PAYLOAD_TOO_LARGE');
  return result;
}
