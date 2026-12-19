/**
 * Official Public-Domain U.S. Government Trade Screening Snapshot Builder ($0).
 * Sources:
 *  1. U.S. DHS UFLPA Entity List (https://www.dhs.gov/uflpa-entity-list)
 *  2. U.S. Treasury OFAC SDN List (https://sanctionslistservice.ofac.treas.gov/api/PublicationPreview/exports/SDN.CSV)
 *
 * Strictly public-domain federal datasets (never uses CC BY-NC third-party mirrors).
 * Outputs compact versioned snapshot to rules/us_sanctions_snapshot.json for <5ms local matching.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = path.resolve(__dirname, '..');
const OUTPUT_PATH = path.join(PROJECT_ROOT, 'rules', 'us_sanctions_snapshot.json');

export interface SanctionsEntry {
  id: string;
  list: 'DHS_UFLPA' | 'OFAC_SDN';
  name: string;
  aliases: string[];
  program: string;
  effective_date: string | null;
  remarks_short: string | null;
}

export interface SanctionsSnapshot {
  version: string;
  synced_at: string;
  sources: Array<{ name: string; url: string; count: number }>;
  entries: SanctionsEntry[];
}

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#039;|&apos;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/\s+/g, ' ')
    .trim();
}

function parseUflpaHtml(html: string): SanctionsEntry[] {
  const entries: SanctionsEntry[] = [];
  const trRegex = /<tr[^>]*>([\s\S]*?)<\/tr>/gi;
  const tdRegex = /<t[dh][^>]*>([\s\S]*?)<\/t[dh]>/gi;

  let trMatch: RegExpExecArray | null;
  let idx = 0;
  while ((trMatch = trRegex.exec(html)) !== null) {
    const rowHtml = trMatch[1] ?? '';
    const cells: string[] = [];
    let tdMatch: RegExpExecArray | null;
    while ((tdMatch = tdRegex.exec(rowHtml)) !== null) {
      const text = decodeHtmlEntities((tdMatch[1] ?? '').replace(/<[^>]+>/g, ' '));
      cells.push(text);
    }
    if (cells.length < 2) continue;
    const rawName = cells[0];
    const effectiveDate = cells[1] || null;
    if (!rawName || /^name of entity$/i.test(rawName)) continue;

    // Extract inline aliases such as "(and two aliases: Foo; and Bar)" or "(also known as ...)"
    let primaryName = rawName;
    const aliases: string[] = [];
    const aliasGroup = rawName.match(/\((?:[^)]*alias(?:es)?|[^)]*also known as|[^)]*including)[^)]*\)/i);
    if (aliasGroup) {
      primaryName = rawName.replace(aliasGroup[0], '').trim();
      const inside = aliasGroup[0]
        .replace(/^\(/, '')
        .replace(/\)$/, '')
        .replace(/^.*?(?:alias(?:es)?|known as|including)\s*:?\s*/i, '');
      for (const part of inside.split(/;\s*(?:and\s+)?|\band\s+(?=[A-Z])/)) {
        const cleaned = part.replace(/^and\s+/i, '').replace(/\.$/, '').trim();
        if (cleaned.length >= 3 && cleaned.toLowerCase() !== primaryName.toLowerCase()) {
          aliases.push(cleaned);
        }
      }
    }

    idx += 1;
    entries.push({
      id: `UFLPA-${idx}`,
      list: 'DHS_UFLPA',
      name: primaryName,
      aliases: aliases.slice(0, 8),
      program: 'UFLPA_REBUTTABLE_PRESUMPTION',
      effective_date: effectiveDate,
      remarks_short: 'DHS Forced Labor Enforcement Task Force (FLETF) UFLPA Entity List',
    });
  }

  return entries;
}

function parseCsvLine(line: string): string[] {
  const out: string[] = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"' && line[i + 1] === '"') {
        cur += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cur += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      out.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  out.push(cur.trim());
  return out;
}

function parseOfacChinaEntities(csvText: string): SanctionsEntry[] {
  const entries: SanctionsEntry[] = [];
  const lines = csvText.split(/\r?\n/);
  // Focus on corporate entities relevant to CN/HK supply-chain screening to keep local index fast & compact
  const cnCorporatePattern =
    /\b(china|chinese|hong kong|shenzhen|guangzhou|shanghai|beijing|ningbo|hangzhou|suzhou|dongguan|yiwu|xiamen|qingdao|tianjin|zhuhai|foshan|chengdu|wuhan|xinjiang|urumqi|hetian|kashgar|dalian|co\.?,?\s*ltd|limited|technology|electronics|trading|industrial|manufacturing|logistics|shipping|semiconductor|group)\b/i;
  const cnProgramOrRemarkPattern =
    /\b(china|hong kong|hk-eo|cmic|xinjiang|prc|shenzhen|shanghai|beijing|guangzhou|ningbo|zhejiang|guangdong|jiangsu|fujian|shandong)\b/i;

  for (const line of lines) {
    if (!line.trim()) continue;
    const cols = parseCsvLine(line);
    if (cols.length < 12) continue;
    const [entNum, sdnName, sdnType, program, , , , , , , , remarks] = cols;
    if (!entNum || !sdnName || sdnType === 'individual') continue;
    // Keep non-individual entities tied to CN/HK programs, names, or corporate remarks
    const combined = `${sdnName} ${program} ${remarks}`;
    if (!cnProgramOrRemarkPattern.test(combined) && !/\b(co\.?,?\s*ltd|limited)\b/i.test(sdnName)) {
      continue;
    }
    if (!cnCorporatePattern.test(combined)) continue;

    // Extract a.k.a. aliases from remarks if present
    const aliases: string[] = [];
    const safeRemarks = remarks ?? '';
    const akaMatches = safeRemarks.matchAll(/a\.k\.a\.\s*'([^']{3,120})'/gi);
    for (const m of akaMatches) {
      if (m[1]) aliases.push(m[1].trim());
    }

    entries.push({
      id: `OFAC-${entNum}`,
      list: 'OFAC_SDN',
      name: sdnName,
      aliases: aliases.slice(0, 6),
      program: program && program !== '-0-' ? program : 'OFAC_SDN',
      effective_date: null,
      remarks_short: remarks && remarks !== '-0-' ? remarks.slice(0, 160) : null,
    });
  }

  return entries;
}

async function main() {
  const uflpaUrl = 'https://www.dhs.gov/uflpa-entity-list';
  const ofacUrl = 'https://sanctionslistservice.ofac.treas.gov/api/PublicationPreview/exports/SDN.CSV';

  console.log('Fetching official U.S. DHS UFLPA Entity List...');
  const uflpaRes = await fetch(uflpaUrl, {
    headers: { 'User-Agent': 'UnitCostLab-MetaAPI/1.1 (compliance-sync)' },
    signal: AbortSignal.timeout(20_000),
  });
  if (!uflpaRes.ok) throw new Error(`DHS UFLPA HTTP ${uflpaRes.status}`);
  const uflpaHtml = await uflpaRes.text();
  const uflpaEntries = parseUflpaHtml(uflpaHtml);

  console.log('Fetching official U.S. Treasury OFAC SDN CSV...');
  const ofacRes = await fetch(ofacUrl, {
    headers: { 'User-Agent': 'UnitCostLab-MetaAPI/1.1 (compliance-sync)' },
    signal: AbortSignal.timeout(30_000),
  });
  if (!ofacRes.ok) throw new Error(`OFAC SDN HTTP ${ofacRes.status}`);
  const ofacCsv = await ofacRes.text();
  const ofacEntries = parseOfacChinaEntities(ofacCsv);

  const now = new Date().toISOString();
  const snapshot: SanctionsSnapshot = {
    version: `us-gov-sanctions-${now.slice(0, 10)}`,
    synced_at: now,
    sources: [
      { name: 'U.S. DHS UFLPA Entity List', url: uflpaUrl, count: uflpaEntries.length },
      { name: 'U.S. Treasury OFAC SDN (CN/HK & Corporate Trade Subset)', url: ofacUrl, count: ofacEntries.length },
    ],
    entries: [...uflpaEntries, ...ofacEntries],
  };

  fs.writeFileSync(OUTPUT_PATH, JSON.stringify(snapshot, null, 2) + '\n', 'utf8');
  const sizeKb = (Buffer.byteLength(JSON.stringify(snapshot), 'utf8') / 1024).toFixed(1);
  console.log(
    `Saved ${snapshot.entries.length} official federal screening records (${uflpaEntries.length} UFLPA + ${ofacEntries.length} OFAC) to ${OUTPUT_PATH} (${sizeKb} KB)`,
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
