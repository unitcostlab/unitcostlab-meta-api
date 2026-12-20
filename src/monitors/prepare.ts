// Standalone local tool. The HTTP app and scheduler never import this entry point.
import { pathToFileURL } from 'node:url';
import { z } from 'zod';
import { safePublicFetch } from '../core/safe-http.js';
import { boardUrl } from '../tools/job-board-verify/boards.js';
import { MonitorError, parse } from './contracts.js';
import { greenhouseRequest, projectCapture, secRequest } from './source-projections.js';

const maxBytes = 2 * 1024 * 1024;
const official = z.discriminatedUnion('source', [greenhouseRequest, secRequest]);
type Network = Pick<NonNullable<Parameters<typeof safePublicFetch>[1]>, 'lookupFn' | 'fetchImpl'>;
function decode(text: string): unknown {
  if (Buffer.byteLength(text) > maxBytes) throw new MonitorError(413, 'SOURCE_TOO_LARGE');
  try { return JSON.parse(text); } catch { throw new MonitorError(400, 'INVALID_SOURCE_JSON'); }
}

export async function prepareMonitor(text: string, options: {
  fetchOfficial?: boolean; secUserAgent?: string; network?: Network;
} = {}) {
  const raw = decode(text);
  if (!options.fetchOfficial) return projectCapture(raw);
  const request = parse(official, raw);
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (request.source === 'sec') {
    const agent = options.secUserAgent;
    if (!agent || !/^[\x20-\x7E]{6,200}$/.test(agent) || !/\S+@\S+\.\S+/.test(agent)) {
      throw new MonitorError(400, 'SEC_CONTACT_REQUIRED');
    }
    headers['User-Agent'] = agent;
  }
  const url = request.source === 'greenhouse' ? boardUrl('greenhouse', request.board)
    : 'https://data.sec.gov/submissions/CIK' + request.cik + '.json';
  const response = await safePublicFetch(url, {
    ...options.network, headers, timeoutMs: 12_000, maxBytes, maxRedirects: 0,
  });
  if (response.truncated) throw new MonitorError(413, 'SOURCE_TOO_LARGE');
  if (response.status !== 200) throw new MonitorError(503, 'SOURCE_HTTP_' + response.status);
  return projectCapture({ ...request, observed_at: new Date().toISOString(), response: decode(response.bodyText) });
}

async function main() {
  const args = process.argv.slice(2);
  if (!args.every(a => a === '--samples' || a === '--fetch')) throw new MonitorError(400, 'UNKNOWN_FLAG');
  const chunks: Buffer[] = [];
  let bytes = 0;
  for await (const chunk of process.stdin) {
    bytes += chunk.length;
    if (bytes > maxBytes) throw new MonitorError(413, 'SOURCE_TOO_LARGE');
    chunks.push(chunk);
  }
  const envelope = await prepareMonitor(Buffer.concat(chunks).toString('utf8'), {
    fetchOfficial: args.includes('--fetch'), secUserAgent: process.env.SEC_USER_AGENT,
  });
  console.log(JSON.stringify(args.includes('--samples') ? { samples: envelope.input.samples } : envelope));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch(error => {
    const detail = error instanceof MonitorError ? { error: error.message, ...error.detail } : { error: 'SOURCE_UNAVAILABLE' };
    console.error(JSON.stringify(detail));
    process.exitCode = 1;
  });
}
