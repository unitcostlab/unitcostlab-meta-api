/**
 * Official Public-Domain U.S. Federal Register ITA AD/CVD & Circumvention Sync Script ($0).
 * Fetches recent International Trade Administration (ITA) China AD/CVD Orders & Circumvention Inquiries
 * from https://www.federalregister.gov/api/v1/documents.json and refreshes rules/us_trade_remedy_2026.json.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = path.resolve(__dirname, '..');
const RULES_PATH = path.join(PROJECT_ROOT, 'rules', 'us_trade_remedy_2026.json');

interface FrDoc {
  document_number: string;
  publication_date: string;
  title: string;
  html_url: string;
}

interface FrResponse {
  count?: number;
  results?: FrDoc[];
}

async function main() {
  const url =
    'https://www.federalregister.gov/api/v1/documents.json?' +
    'conditions[agencies][]=international-trade-administration&' +
    'conditions[term]=%22People%27s+Republic+of+China%22+(antidumping+OR+countervailing+OR+circumvention)&' +
    'per_page=15&order=newest';

  console.log('Fetching latest official ITA China AD/CVD & circumvention notices from Federal Register API...');
  const res = await fetch(url, {
    headers: {
      'User-Agent': 'UnitCostLab-MetaAPI/1.2 (+https://api.unitcostlab.com)',
      Accept: 'application/json',
    },
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) throw new Error(`Federal Register API HTTP ${res.status}`);

  const payload = (await res.json()) as FrResponse;
  const notices = (payload.results ?? []).slice(0, 12).map((d) => ({
    document_number: d.document_number,
    publication_date: d.publication_date,
    title: d.title.slice(0, 160),
    url: d.html_url,
  }));

  const existing = JSON.parse(fs.readFileSync(RULES_PATH, 'utf8')) as Record<string, unknown>;
  const now = new Date().toISOString();
  existing.synced_at = now;
  existing.effective_as_of = now.slice(0, 10);
  existing.recent_federal_register_notices = notices;

  fs.writeFileSync(RULES_PATH, JSON.stringify(existing, null, 2) + '\n', 'utf8');
  console.log(`Updated ${RULES_PATH} with ${notices.length} live Federal Register ITA notices (synced_at=${now}).`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
