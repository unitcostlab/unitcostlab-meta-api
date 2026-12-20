// A bounded foreground comparison. There is no service, job registration,
// background callback or implicit retry. No prompt, page, account or API key
// is saved. The directory belongs exclusively to this one comparison.
import { createHash } from 'node:crypto';
import { constants } from 'node:fs';
import { lstat, mkdir, open } from 'node:fs/promises';
import { join } from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';
import { pathToFileURL } from 'node:url';
import { z } from 'zod';
import { MonitorError, parse } from './contracts.js';
import { measureSearch, searchRequest } from './search-intake.js';
import { localClient, type IntakeClient } from './search-gateway.js';

const stamp = (raw: unknown) => createHash('sha256').update(JSON.stringify(raw)).digest('hex');
const session = searchRequest.omit({ history: true }).extend({
  at_utc: z.string().regex(/^(?:(?:[01][0-9]|2[0-2]):[0-5][0-9]|23:(?:[0-2][0-9]|30))$/),
});
const receipt = z.strictObject({
  run_id: z.string().regex(/^[0-9A-HJKMNP-TV-Z]{26}$/),
  source: z.enum(['litescrape', 'cloro']), cost_microusd: z.number().int().nonnegative().max(200_000),
});
const record = z.strictObject({
  key: z.string().length(64), day: z.string().date(), previous: z.string().length(64),
  samples: z.array(z.record(z.unknown())).min(1).max(4),
  receipts: z.array(receipt).min(2).max(8),
});
const max = 96 * 1024;
const isMissing = (e: unknown) => (e as NodeJS.ErrnoException)?.code === 'ENOENT';
async function create(path: string, value: unknown) {
  const data = JSON.stringify(value);
  if (Buffer.byteLength(data) > max) throw new MonitorError(413, 'PERIOD_RECORD_TOO_LARGE');
  // Exclusive creation also makes a second process lose before dispatch.
  const f = await open(path, 'wx', 0o600).catch(e => {
    if (e?.code === 'EEXIST') throw new MonitorError(409, 'PERIOD_ALREADY_RESERVED');
    throw new MonitorError(409, 'PERIOD_NOT_WRITABLE');
  });
  try { await f.writeFile(data); await f.sync(); } finally { await f.close(); }
}
async function read(path: string): Promise<unknown | undefined> {
  const f = await open(path, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK).catch(e => {
    if (isMissing(e)) return undefined;
    throw new MonitorError(409, 'UNSAFE_PERIOD_FILE');
  });
  if (!f) return;
  try {
    const stat = await f.stat();
    if (!stat.isFile() || stat.nlink !== 1 || stat.size > max || (stat.mode & 0o077) ||
        (process.getuid && stat.uid !== process.getuid())) throw new Error();
    const bytes = Buffer.alloc(stat.size);
    if ((await f.read(bytes)).bytesRead !== bytes.length) throw new Error();
    return JSON.parse(bytes.toString('utf8'));
  } catch { throw new MonitorError(409, 'CORRUPT_PERIOD_FILE'); }
  finally { await f.close(); }
}

type Options = { collect?: boolean; client?: IntakeClient; waitUntil?: (utc: number) => Promise<void> };
export async function measurePeriod(value: unknown, directory: string, options: Options = {}) {
  const { at_utc, review, authorized_public_queries, ...base } = parse(session, value);
  const dry = await measureSearch(base);
  const key = stamp({ version: 1, at_utc, base });
  if (options.collect && (!authorized_public_queries || review)) {
    throw new MonitorError(400, review ? 'REVIEW_OFFLINE_ONLY' : 'PUBLIC_QUERY_CONSENT_REQUIRED');
  }
  if (options.collect && dry.plan.action !== 'CHECK_COVERAGE') throw new MonitorError(400, dry.plan.action);
  if (options.collect) await mkdir(directory, { mode: 0o700 }).catch(e => {
    if (e?.code !== 'EEXIST') throw new MonitorError(400, 'INVALID_PRIVATE_DIRECTORY');
  });
  const stat = await lstat(directory).catch(() => undefined);
  if (!stat?.isDirectory() || (stat.mode & 0o077) || (process.getuid && stat.uid !== process.getuid())) {
    throw new MonitorError(400, 'INVALID_PRIVATE_DIRECTORY');
  }
  const manifest = join(directory, 'plan.json');
  const identity = await read(manifest);
  if (identity === undefined && options.collect) await create(manifest, { key });
  else if (JSON.stringify(identity) !== JSON.stringify({ key })) throw new MonitorError(409, 'DIFFERENT_PERIOD');
  const history: Record<string, unknown>[] = [];
  const receipts: z.infer<typeof receipt>[] = [];
  const used = new Set<string>();
  let previous = key, settled = 0;
  const nextTime = options.waitUntil ?? (async (at: number) => {
    // The input covers at most 30 days. Never pass more than 24 h to one timer.
    for (let n = 0; n < 30 && at > Date.now(); n++) await wait(Math.min(86_400_000, at - Date.now()));
  });
  for (const day of base.days) {
    const target = Date.parse(day + 'T' + at_utc + ':00Z');
    const reserved = join(directory, day + '.reserved.json');
    const completed = join(directory, day + '.complete.json');
    let data = await read(completed);
    const marker = await read(reserved);
    const ticket = { key, day, previous };
    if (data === undefined) {
      if (marker !== undefined) throw new MonitorError(409, 'RECONCILE_PERIOD_BEFORE_RETRY', { day });
      if (!options.collect) break;
      if (target - Date.now() > 30 * 86_400_000) throw new MonitorError(400, 'PERIOD_TOO_EARLY');
      if (Date.now() < target) await nextTime(target);
      if (Date.now() < target || Date.now() >= target + 900_000) {
        throw new MonitorError(409, 'MISSED_PERIOD_WINDOW', { day });
      }
      // Commit intent first. An interrupted attempt never opens a second
      // budget on restart, even when no vendor receipt reached the client.
      const client = options.client ?? await localClient();
      await create(reserved, ticket);
      const round = await measureSearch({ ...base, authorized_public_queries, history }, true, client, used);
      // Use the same JSON representation in memory and on resume. The
      // digest catches file corruption, not a change by a malicious owner.
      const samples = JSON.parse(JSON.stringify(round.prepared!.input.samples.slice(history.length)));
      data = { ...ticket, samples, receipts: round.receipts };
    } else if (JSON.stringify(marker) !== JSON.stringify(ticket)) throw new MonitorError(409, 'PERIOD_TICKET_MISMATCH');
    else {
      const file = parse(z.strictObject({ data: record, checksum: z.string().length(64) }), data);
      if (file.checksum !== stamp(file.data)) throw new MonitorError(409, 'PERIOD_RECEIPT_MISMATCH', { day });
      data = file.data;
    }
    const row = parse(record, data);
    const fail = (): never => { throw new MonitorError(409, 'PERIOD_RECEIPT_MISMATCH', { day }); };
    if (row.key !== key || row.day !== day || row.previous !== previous ||
        row.samples.length !== base.questions.length || row.receipts.length !== 2 * row.samples.length) fail();
    for (const [index, r] of row.receipts.entries()) {
      const ranking = index % 2 === 0;
      const item = row.samples[Math.floor(index / 2)]!;
      const instant = Date.parse(String(ranking ? item.ranked_at : item.observed_at));
      if (used.has(r.run_id) || (ranking ? r.source !== 'litescrape' : r.source !== 'cloro') ||
          r.cost_microusd > (ranking ? base.quote.ranking_microusd : base.quote.answer_microusd) ||
          !Number.isFinite(instant) || instant < target || instant >= target + 1_800_000 ||
          item.query_id !== dry.plan.mapping[Math.floor(index / 2)]!.query_id ||
          (!ranking && item.capture_id !== createHash('sha256').update(r.run_id).digest('hex').slice(0, 32))) fail();
      used.add(r.run_id);
      settled += r.cost_microusd;
    }
    history.push(...row.samples);
    // Verify the entire chain before waiting or making another request.
    await measureSearch({ ...base, history });
    if (marker === undefined) await create(completed, { data: row, checksum: stamp(row) });
    receipts.push(...row.receipts);
    previous = stamp(row);
  }
  const result = await measureSearch({ ...base, review, history });
  return { ...result, receipts, settled_microusd: settled, comparison_complete: !result.pending.length };
}

async function main() {
  const [operation, directory, ...extra] = process.argv.slice(2);
  if (!directory || !['--read', '--collect-period'].includes(operation ?? '') || extra.length) {
    throw new MonitorError(400, 'EXPECTED_OPERATION_AND_DIRECTORY');
  }
  const chunks: Buffer[] = [];
  let bytes = 0;
  for await (const chunk of process.stdin) {
    bytes += chunk.length;
    if (bytes > 2 * 1024 * 1024) throw new MonitorError(413, 'SOURCE_TOO_LARGE');
    chunks.push(chunk);
  }
  const raw = JSON.parse(Buffer.concat(chunks).toString('utf8'));
  console.log(JSON.stringify(await measurePeriod(raw, directory, { collect: operation === '--collect-period' })));
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch(e => {
    console.error(JSON.stringify(e instanceof MonitorError ? { error: e.message, ...e.detail } : { error: 'PERIOD_UNAVAILABLE' }));
    process.exitCode = 1;
  });
}
