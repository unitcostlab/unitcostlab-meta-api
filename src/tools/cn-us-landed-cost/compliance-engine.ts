import type { BoundedTtlCache } from '../../core/cache.js';
import type { ComplianceFlag, MaterialFlag, TargetAudience } from './schema.js';
import type { HtsRecord } from './hts-store.js';

export interface PgaTriggerRules {
  version: string;
  hts_rules: Array<{
    prefixes: string[];
    agency: string;
    code: string;
    severity: 'LOW' | 'MEDIUM' | 'HIGH';
    summary: string;
  }>;
  material_flag_rules: Record<
    string,
    {
      agency: string;
      code: string;
      severity: 'LOW' | 'MEDIUM' | 'HIGH';
      summary: string;
    }
  >;
}

export interface CpscRecallSummary {
  count: number | null;
  topHazards: string[];
}

export interface ComplianceEvaluation {
  risk_level: 'LOW' | 'MEDIUM' | 'HIGH';
  pga_agencies: string[];
  flags: ComplianceFlag[];
  cpsc_recent_recalls_count: number | null;
  top_recall_hazards: string[];
}

export type CpscRecallFetcher = (keyword: string, timeoutMs: number) => Promise<CpscRecallSummary | null>;

/**
 * Free public U.S. CPSC Recalls REST JSON fetcher ($0, strict AbortSignal.timeout).
 */
export async function fetchCpscRecallsLive(keyword: string, timeoutMs: number): Promise<CpscRecallSummary | null> {
  const url = `https://www.saferproducts.gov/RestWebServices/Recall?ProductName=${encodeURIComponent(keyword)}&Format=json`;
  try {
    const res = await fetch(url, {
      headers: { Accept: 'application/json', 'User-Agent': 'agent-meta-api/1.0' },
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as unknown;
    if (!Array.isArray(data)) return null;

    const hazards: string[] = [];
    for (const item of data.slice(0, 12)) {
      if (item && typeof item === 'object' && Array.isArray((item as { Hazards?: unknown[] }).Hazards)) {
        for (const h of (item as { Hazards: Array<{ Name?: string }> }).Hazards) {
          const name = String(h?.Name ?? '').trim();
          if (name && !hazards.includes(name)) {
            hazards.push(name.slice(0, 110));
            if (hazards.length >= 2) break;
          }
        }
      }
      if (hazards.length >= 2) break;
    }

    return {
      count: data.length,
      topHazards: hazards,
    };
  } catch {
    // Graceful timeout/network fallback per Phase 1 spec: never block primary landed-cost response
    return null;
  }
}

function deriveCpscQueryKeyword(record: HtsRecord): string | null {
  const d = record.hts_digits;
  if (d.startsWith('9503')) {
    if (/plush|stuffed/i.test(record.full_description)) return 'plush';
    return 'toy';
  }
  if (d.startsWith('9504')) return 'board game';
  if (d.startsWith('8504')) return 'charger';
  if (d.startsWith('8507')) return 'lithium battery';
  if (d.startsWith('7117')) return 'jewelry';
  if (d.startsWith('61') || d.startsWith('62')) return 'children clothing';
  return null;
}

export async function evaluateCompliance(params: {
  record: HtsRecord;
  targetAudience: TargetAudience;
  materialFlags: MaterialFlag[];
  includeCpscRecalls: boolean;
  rules: PgaTriggerRules;
  recallCache: BoundedTtlCache<CpscRecallSummary>;
  recallTimeoutMs: number;
  recallFetcher?: CpscRecallFetcher;
}): Promise<ComplianceEvaluation> {
  const {
    record,
    targetAudience,
    materialFlags,
    includeCpscRecalls,
    rules,
    recallCache,
    recallTimeoutMs,
    recallFetcher = fetchCpscRecallsLive,
  } = params;

  const digits = record.hts_digits;
  const flags: ComplianceFlag[] = [];
  const seenCodes = new Set<string>();
  const agencies = new Set<string>();

  const addFlag = (flag: ComplianceFlag) => {
    if (seenCodes.has(flag.code)) return;
    seenCodes.add(flag.code);
    agencies.add(flag.agency);
    flags.push(flag);
  };

  // 1. HTS chapter/heading PGA rules
  for (const rule of rules.hts_rules) {
    if (rule.prefixes.some((p) => digits.startsWith(p))) {
      addFlag({
        code: rule.code,
        agency: rule.agency,
        severity: rule.severity,
        summary: rule.summary,
      });
    }
  }

  // 2. Specialized CPSC 16 CFR Part 1200 plush / soft toy substantive review override
  const isPlushOrStuffed =
    digits.startsWith('9503') && /plush|stuffed|animal|doll/i.test(record.full_description);
  if (isPlushOrStuffed && targetAudience === 'adult_collectible_14plus') {
    addFlag({
      code: 'CPSC_PLUSH_AGE_DETERMINATION',
      agency: 'CPSC',
      severity: 'HIGH',
      summary:
        'Plush/stuffed figures marked 14+ still face CPSC 16 CFR Part 1200 4-factor substantive review; budget CPSIA + ASTM F963 lab testing ($500-$1,200/SKU) for US retail.',
    });
  } else if (targetAudience === 'children_under_12') {
    addFlag({
      code: 'CPSC_CHILDRENS_PRODUCT_CERT',
      agency: 'CPSC',
      severity: 'HIGH',
      summary:
        'Products targeted at children <=12 yrs require Children’s Product Certificate (CPC), CPSC-accepted lab test (lead/phthalates), and permanent tracking label.',
    });
  }

  // 3. Explicit material flag triggers
  for (const mat of materialFlags) {
    const rule = rules.material_flag_rules[mat];
    if (rule) {
      addFlag({
        code: rule.code,
        agency: rule.agency,
        severity: rule.severity,
        summary: rule.summary,
      });
    }
  }

  // 4. Optional $0 CPSC Recalls lookup (24h bounded cache, strict timeout fallback)
  let recallCount: number | null = null;
  let topHazards: string[] = [];

  if (includeCpscRecalls && agencies.has('CPSC')) {
    const keyword = deriveCpscQueryKeyword(record);
    if (keyword) {
      const cacheKey = `${record.heading4}|${keyword}`;
      const cached = recallCache.get(cacheKey);
      if (cached) {
        recallCount = cached.count;
        topHazards = cached.topHazards;
      } else {
        const fetched = await recallFetcher(keyword, recallTimeoutMs);
        if (fetched) {
          recallCache.set(cacheKey, fetched);
          recallCount = fetched.count;
          topHazards = fetched.topHazards;
        } else {
          // 3-minute negative cache prevents repeated timeout stalls when CPSC API is slow/unreachable
          recallCache.set(cacheKey, { count: null, topHazards: [] }, 180_000);
        }
      }
    }
  }

  const riskLevel: 'LOW' | 'MEDIUM' | 'HIGH' = flags.some((f) => f.severity === 'HIGH')
    ? 'HIGH'
    : flags.some((f) => f.severity === 'MEDIUM')
      ? 'MEDIUM'
      : 'LOW';

  return {
    risk_level: riskLevel,
    pga_agencies: Array.from(agencies),
    flags: flags.slice(0, 5), // Cap compact JSON output
    cpsc_recent_recalls_count: recallCount,
    top_recall_hazards: topHazards,
  };
}
