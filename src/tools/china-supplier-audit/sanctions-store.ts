import type { SanctionsHit } from './schema.js';

export interface SanctionsSnapshotEntry {
  id: string;
  list: 'DHS_UFLPA' | 'OFAC_SDN';
  name: string;
  aliases: string[];
  usccs?: string[];
  program: string;
  effective_date: string | null;
  remarks_short: string;
}

export interface SanctionsSnapshotFile {
  version: string;
  synced_at: string;
  sources: Array<{ name: string; url: string; count: number; as_of?: string }>;
  entries: SanctionsSnapshotEntry[];
}

const CORPORATE_STOPWORDS = new Set([
  'co',
  'ltd',
  'limited',
  'inc',
  'llc',
  'corp',
  'corporation',
  'company',
  'group',
  'holding',
  'holdings',
  'international',
  'china',
  'chinese',
  'hong',
  'kong',
  'hk',
  'trading',
  'trade',
  'business',
  'industrial',
  'industry',
  'industries',
  'technology',
  'technologies',
  'tech',
  'electronic',
  'electronics',
  'import',
  'export',
  'supply',
  'chain',
  'enterprise',
  'enterprises',
  'factory',
  'manufacturing',
  'manufacture',
  'development',
  'investment',
  'logistics',
  'shipping',
  'marine',
  'energy',
  'engineering',
  'products',
  'product',
  'material',
  'materials',
  'plastic',
  'plastics',
  'precision',
  'molding',
  'hardware',
  'packaging',
  'printing',
  'apparel',
  'garment',
  'textile',
  'textiles',
  'shenzhen',
  'dongguan',
  'guangzhou',
  'shanghai',
  'beijing',
  'yiwu',
  'ningbo',
  'hangzhou',
  'suzhou',
  'xiamen',
  'qingdao',
  'foshan',
  'wenzhou',
  'guangdong',
  'zhejiang',
  'jiangsu',
  'fujian',
  'shandong',
  'and',
  'the',
  'for',
  'from',
  'with',
  'gmbh',
  'pte',
  'sdn',
  'bhd',
  'fzco',
  'fze',
  'jsc',
  'ooo',
  'branch',
  'subsidiaries',
  'alias',
  'one',
]);

export function normalizeEntityName(raw: string): string {
  return raw
    .normalize('NFKC')
    .toLowerCase()
    .replace(/['’`]/g, '')
    .replace(/[^\p{L}\p{N}\p{M}]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function extractDistinctiveTokens(normalized: string): string[] {
  const parts = normalized.split(' ').filter(Boolean);
  const out: string[] = [];
  const seen = new Set<string>();
  for (const p of parts) {
    if (p.length < 3 && !/[\u4e00-\u9fff]/.test(p)) continue;
    if (CORPORATE_STOPWORDS.has(p)) continue;
    if (!seen.has(p)) {
      seen.add(p);
      out.push(p);
    }
  }
  return out;
}

interface IndexedNameRecord {
  entryIndex: number;
  rawName: string;
  isAlias: boolean;
  distinctiveTokens: string[];
}

/**
 * In-memory inverted-index federal sanctions screener (DHS UFLPA + OFAC SDN).
 * Built at startup from a versioned snapshot. No disk I/O on the request path.
 */
export class SanctionsStore {
  readonly version: string;
  readonly syncedAt: string;
  readonly totalEntries: number;
  readonly sources: SanctionsSnapshotFile['sources'];
  readonly complete: boolean;

  private readonly entries: SanctionsSnapshotEntry[];
  private readonly usccIndex = new Map<string, SanctionsSnapshotEntry[]>();
  private readonly exactMap = new Map<string, IndexedNameRecord[]>();
  private readonly tokenIndex = new Map<string, number[]>();
  private readonly nameRecords: IndexedNameRecord[] = [];

  constructor(snapshot: SanctionsSnapshotFile) {
    this.version = snapshot.version;
    this.syncedAt = snapshot.synced_at;
    this.sources = snapshot.sources;
    this.entries = snapshot.entries;
    this.totalEntries = snapshot.entries.length;
    const dhs = snapshot.sources.find(s => s.url === 'https://www.dhs.gov/uflpa-entity-list');
    const ofac = snapshot.sources.find(s => s.url === 'https://sanctionslistservice.ofac.treas.gov/api/PublicationPreview/exports/SDN_ENHANCED.XML');
    const ids = new Set<string>();
    let dhsCount = 0, ofacCount = 0, hasCode = false, hasChinese = false;

    for (let entryIdx = 0; entryIdx < snapshot.entries.length; entryIdx += 1) {
      const entry = snapshot.entries[entryIdx]!;
      ids.add(entry.id);
      if (entry.list === 'DHS_UFLPA') dhsCount++;
      if (entry.list === 'OFAC_SDN') {
        ofacCount++;
        hasCode ||= !!entry.usccs?.length;
        hasChinese ||= entry.aliases.some(n => /\p{Script=Han}/u.test(n));
      }
      for (const code of entry.usccs ?? []) {
        const owners = this.usccIndex.get(code) ?? [];
        owners.push(entry);
        this.usccIndex.set(code, owners);
      }
      const variants: Array<{ text: string; isAlias: boolean }> = [
        { text: entry.name, isAlias: false },
        ...entry.aliases.map((a) => ({ text: a, isAlias: true })),
      ];

      for (const v of variants) {
        const norm = normalizeEntityName(v.text);
        if (norm.length < 2) continue;
        const distinctive = extractDistinctiveTokens(norm);
        const recIdx = this.nameRecords.length;
        const rec: IndexedNameRecord = {
          entryIndex: entryIdx,
          rawName: v.text,
          isAlias: v.isAlias,
          distinctiveTokens: distinctive,
        };
        this.nameRecords.push(rec);

        let exactList = this.exactMap.get(norm);
        if (!exactList) {
          exactList = [];
          this.exactMap.set(norm, exactList);
        }
        exactList.push(rec);

        for (const tok of distinctive) {
          let postings = this.tokenIndex.get(tok);
          if (!postings) {
            postings = [];
            this.tokenIndex.set(tok, postings);
          }
          postings.push(recIdx);
        }
      }
    }
    // A new sync timestamp alone must not bless a partial replacement or an
    // old SDN publication. DHS may legitimately have a long unchanged list.
    const synced = Date.parse(snapshot.synced_at);
    this.complete = !!(dhs && ofac && snapshot.version && ids.size === this.totalEntries &&
      dhsCount === dhs.count && ofacCount === ofac.count && dhsCount + ofacCount === this.totalEntries &&
      dhsCount >= 150 && ofacCount >= 3000 && hasChinese && hasCode &&
      [dhs, ofac].every(s => s.as_of && /^\d{4}-\d{2}-\d{2}$/.test(s.as_of) &&
        Date.parse(s.as_of) <= synced && new Date(s.as_of).toISOString().startsWith(s.as_of)) &&
      synced - Date.parse(ofac.as_of!) <= 7 * 86_400_000);
  }

  screen(queries: string[], uscc?: string, otherCodes: readonly string[] = []): SanctionsHit[] {
    const bestByEntryId = new Map<string, SanctionsHit>();
    const supplied = new Set(uscc ? [uscc, ...otherCodes] : otherCodes);

    const recordHit = (entry: SanctionsSnapshotEntry, hit: Omit<SanctionsHit, 'id' | 'list' | 'program' | 'effective_date' | 'remarks_short'>) => {
      const existing = bestByEntryId.get(entry.id);
      if (existing && existing.match_score >= hit.match_score) return;
      bestByEntryId.set(entry.id, {
        id: entry.id,
        list: entry.list,
        matched_name: hit.matched_name,
        program: entry.program,
        effective_date: entry.effective_date,
        match_type: hit.match_type,
        match_score: hit.match_score,
        remarks_short: entry.remarks_short ?? '',
        ...(hit.match_type !== 'FUZZY_TOKEN_OVERLAP' && supplied.size && entry.usccs?.length &&
          !entry.usccs.some(code => supplied.has(code)) && { different_listed_uscc: true }),
      });
    };

    // Index only the explicitly typed USCC documents in OFAC's organization feed.
    for (const code of supplied) {
      for (const entry of this.usccIndex.get(code) ?? []) {
        recordHit(entry, { matched_name: entry.name, match_type: 'EXACT_USCC', match_score: 1 });
      }
    }
    for (const rawQuery of queries) {
      const normQuery = normalizeEntityName(rawQuery);
      if (normQuery.length < 2) continue;

      // 1. Exact normalized match against primary name or alias
      const exactMatches = this.exactMap.get(normQuery);
      if (exactMatches) {
        for (const rec of exactMatches) {
          const entry = this.entries[rec.entryIndex]!;
          recordHit(entry, {
            matched_name: rec.rawName,
            match_type: rec.isAlias ? 'EXACT_ALIAS' : 'EXACT_NAME',
            match_score: 1.0,
          });
        }
      }

      // 2. Distinctive token overlap via inverted index
      const queryTokens = extractDistinctiveTokens(normQuery);
      if (queryTokens.length === 0) continue;

      const candidateCounts = new Map<number, number>();
      for (const tok of queryTokens) {
        const postings = this.tokenIndex.get(tok);
        if (!postings) continue;
        for (const recIdx of postings) {
          candidateCounts.set(recIdx, (candidateCounts.get(recIdx) ?? 0) + 1);
        }
      }

      for (const [recIdx, sharedCount] of candidateCounts.entries()) {
        const rec = this.nameRecords[recIdx]!;
        const candLen = rec.distinctiveTokens.length;
        const qLen = queryTokens.length;
        if (candLen === 0) continue;

        const minLen = Math.min(qLen, candLen);
        const unionLen = qLen + candLen - sharedCount;
        const overlapRatio = sharedCount / minLen;
        const jaccard = sharedCount / unionLen;

        const strongMultiToken = sharedCount >= 2 && overlapRatio >= 0.75 && jaccard >= 0.5;
        const strongSingleToken =
          sharedCount === 1 && qLen === 1 && candLen === 1 && queryTokens[0]!.length >= 7;

        if (strongMultiToken || strongSingleToken) {
          const entry = this.entries[rec.entryIndex]!;
          const score = Math.round(Math.min(0.96, overlapRatio * 0.65 + jaccard * 0.31) * 100) / 100;
          recordHit(entry, {
            matched_name: rec.rawName,
            match_type: 'FUZZY_TOKEN_OVERLAP',
            match_score: score,
          });
        }
      }
    }

    // Never let weak token candidates displace exact hits on either list.
    const ranked = Array.from(bestByEntryId.values()).sort((a, b) =>
      b.match_score - a.match_score || Number(b.match_type === 'EXACT_USCC') - Number(a.match_type === 'EXACT_USCC'));
    const top = ranked.slice(0, 5);
    const other = ranked.find(h => h.list !== top[0]?.list && h.match_score === 1);
    if (other && !top.includes(other)) top[top.length - 1] = other;
    return top;
  }
}
