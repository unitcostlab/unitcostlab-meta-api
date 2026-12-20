// Explicit local paths only. This CLI is never imported by the HTTP app,
// never follows hyperlinks and outputs only a prepared monitor envelope.
import { constants } from 'node:fs';
import { open } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { z } from 'zod';
import { MonitorError, parse } from './contracts.js';
import { prepareMonitor } from './prepare.js';

const time = z.string().max(40).datetime({ offset: true });
const file = z.string().min(1).max(4096);
const name = z.string().min(1).max(96);
const options = z.union([
  z.tuple([z.literal('meta'), name, name, time, file, file, time, file, file]),
  z.tuple([z.literal('forum'), name, name, time, file, file, file]),
]);

async function sources(paths: string[]) {
  let remaining = 2 * 1024 * 1024;
  return Promise.all(paths.map(async path => {
    if (path === '-') return undefined;
    const handle = await open(path, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK)
      .catch(() => { throw new MonitorError(400, 'CANNOT_READ_EXPORT'); });
    try {
      const before = await handle.stat();
      if (!before.isFile() || !before.size) throw new MonitorError(400, 'INVALID_EXPORT_FILE');
      if (before.size > remaining) throw new MonitorError(413, 'SOURCE_TOO_LARGE');
      remaining -= before.size;
      const buffer = Buffer.alloc(before.size);
      const { bytesRead } = await handle.read(buffer);
      const after = await handle.stat();
      if (bytesRead !== before.size || before.size !== after.size || before.ctimeMs !== after.ctimeMs) {
        throw new MonitorError(400, 'EXPORT_CHANGED');
      }
      try { return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(buffer)) as unknown; }
      catch { throw new MonitorError(400, 'INVALID_SOURCE_JSON'); }
    } finally { await handle.close(); }
  }));
}

export async function prepareEvidenceFiles(argv: string[]) {
  const args = parse(options, argv);
  if (args[0] === 'meta') {
    const [, page_id, region, start, oldAds, oldPage, end, newAds, newPage] = args;
    if (Date.parse(start) >= Date.parse(end) || oldAds === '-' || newAds === '-') {
      throw new MonitorError(400, 'REQUIRE_TWO_ACCOUNT_EXPORTS');
    }
    const [a, b, c, d] = await sources([oldAds, oldPage, newAds, newPage]);
    return prepareMonitor(JSON.stringify({ scope: { source: 'meta-archive', page_id, region }, captures: [
      { observed_at: start, ad_export: a, page_export: b }, { observed_at: end, ad_export: c, page_export: d },
    ] }));
  }
  const [, from, to, observed_at, listing, stories, reviews] = args;
  const [reddit, hacker_news, capterra] = await sources([listing, stories, reviews]);
  return prepareMonitor(JSON.stringify({ source: 'switch-ledger', products: [from, to], observed_at, reddit, hacker_news, capterra }));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  prepareEvidenceFiles(process.argv.slice(2)).then(data => console.log(JSON.stringify(data))).catch(e => {
    console.error(JSON.stringify({ error: e instanceof MonitorError ? e.message : 'INVALID_EXPORT_FILES' }));
    process.exitCode = 1;
  });
}
