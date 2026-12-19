import type { HtsRecord } from './hts-store.js';
import { percentCents, usd } from './money.js';
import type { CnUsLandedCostOutput } from './schema.js';

interface HeadingRate { heading: string; rate_pct: number }
export interface Chapter99Config {
  version: string;
  release: string;
  as_of_date: string;
  ieepa: { status: 'TERMINATED_2026_02_20'; rate_pct: number };
  section_301_forced_labor: { effective_from: string; CN: HeadingRate; HK: HeadingRate };
  section_301_rates: Record<string, number>;
  section_301_exclusions: { last_entry: string };
}

export interface Chapter99Index {
  release: string;
  lists: Record<string, string[]>;
  except_suffixes: Record<string, Record<string, string[]>>;
  review_exclusions: string[];
  whole_line_exclusions: string[];
  scope_review: string[];
  metal_50: string[];
  metal_25: string[];
  metal_floor_15: string[];
  note_52b: string[];
  note_52c_review: string[];
}

export interface Chapter99Rules extends Chapter99Config {
  lists: Map<string, string>;
  conditional: Map<string, { heading: string; except: string[] }[]>;
  reviewExclusions: Set<string>;
  excludedLines: Set<string>;
  scopeReview: Set<string>;
  metals: Map<string, 50 | 25 | 15>;
  exempt52b: Set<string>;
  review52c: Set<string>;
}

// Build once per runtime. Matching a product takes at most four prefix lookups,
// regardless of how many statistical suffixes appear in the printed schedule.
export function compileChapter99Rules(config: Chapter99Config, index: Chapter99Index): Chapter99Rules {
  if (index.release !== config.release) throw new Error('Chapter 99 configuration and index disagree');
  const lists = new Map<string, string>();
  const conditional: Chapter99Rules['conditional'] = new Map();
  for (const [heading, codes] of Object.entries(index.lists)) {
    for (const code of codes) {
      if (!config.section_301_rates[heading] || lists.has(code)) throw new Error(`Invalid 301 mapping: ${code}`);
      lists.set(code, heading);
    }
  }
  for (const [heading, rows] of Object.entries(index.except_suffixes)) {
    if (!config.section_301_rates[heading]) throw new Error(`Missing rate for ${heading}`);
    for (const [code, except] of Object.entries(rows)) {
      conditional.set(code, [...(conditional.get(code) ?? []), { heading, except }]);
    }
  }
  const metals: Chapter99Rules['metals'] = new Map();
  for (const rate of [50, 25, 15] as const) {
    const codes = rate === 50 ? index.metal_50 : rate === 25 ? index.metal_25 : index.metal_floor_15;
    for (const code of codes) metals.set(code, rate);
  }
  return {
    ...config, lists, conditional, metals,
    reviewExclusions: new Set(index.review_exclusions),
    excludedLines: new Set(index.whole_line_exclusions),
    scopeReview: new Set(index.scope_review),
    exempt52b: new Set(index.note_52b),
    review52c: new Set(index.note_52c_review),
  };
}

export class DutyBasisError extends Error {
  constructor(readonly code: string, message: string) { super(message); }
}

interface MfnRate {
  pct: number;
  specificCents: number;
  specificNote: string | null;
}

// Match the entire expression. Watch parts, quotas, sets and value-dependent
// alternatives cannot be priced by applying the first percentage to full FOB.
export function parseMfnRate(raw: string, quantity: number, netKg?: number): MfnRate {
  const text = raw.trim().replace(/\s+/g, ' ');
  if (/^free$/i.test(text)) return { pct: 0, specificCents: 0, specificNote: null };
  const pct = /^(\d+(?:\.\d+)?)\s*%$/.exec(text);
  if (pct) return { pct: Number(pct[1]), specificCents: 0, specificNote: null };
  const specific = /^(?:\$(\d+(?:\.\d+)?)|(\d+(?:\.\d+)?)\s*¢)\s*(?:\/\s*)?(each|kg|pr\.?|pair|doz\.?|1000)(?:\s*\+\s*(\d+(?:\.\d+)?)\s*%)?$/i.exec(text);
  if (!specific) {
    throw new DutyBasisError('MFN_REVIEW_REQUIRED', `MFN needs a separate assessment: ${text.slice(0, 135) || 'missing rate'}. Check the tariff line with a broker.`);
  }
  const unit = specific[3]!.toLowerCase();
  if (unit === 'kg' && !netKg) {
    throw new DutyBasisError('NET_WEIGHT_REQUIRED', `Provide net_weight_kg for the entire shipment to apply ${text}. Gross weight includes packaging.`);
  }
  // Each quantity represents one retail unit (one pair for rates per pair).
  const divisor = unit.startsWith('doz') ? 12 : unit === '1000' ? 1000 : 1;
  const base = unit === 'kg' ? netKg! : quantity / divisor;
  const cents = specific[1] ? Number(specific[1]) * 100 : Number(specific[2]);
  const total = cents * base;
  return {
    pct: Number(specific[4] ?? 0),
    specificCents: Math.round(total + Number.EPSILON * total),
    specificNote: unit === 'kg' ? `Net ${netKg} kg` : `${quantity} ${unit.startsWith('p') ? 'pairs' : 'items'}`,
  };
}

export type DutyStackResult = CnUsLandedCostOutput['duty_stack'] & {
  section_301_applies: boolean;
  adValoremPct: number;
  specificCents: number;
  warnings: string[];
};

export function evaluateDutyStack(params: {
  record: HtsRecord;
  originCountry: 'CN' | 'HK';
  quantity: number;
  fobCents: number;
  netKg?: number;
  metalWeightPct?: number;
  informationalMaterial?: boolean;
  rules: Chapter99Rules;
}): DutyStackResult {
  const { record, originCountry, rules, quantity, fobCents, metalWeightPct } = params;
  const digits = record.hts_digits;
  const sub = digits.slice(0, 8);
  const mfn = parseMfnRate(record.general, quantity, params.netKg);
  const warnings: string[] = [];

  let list: string | null = null;
  let exclusion: DutyStackResult['section_301_exclusion'];
  if (originCountry === 'CN') {
    if (rules.scopeReview.has(digits)) {
      const issue = sub === '84261900' ? 'Verify ship-to-shore use under 9903.92.10' :
        'Resolve the note 20(g) statistical suffix against the USITC China Tariffs table';
      throw new DutyBasisError('DUTY_SCOPE_REQUIRED', `${issue} with a broker for HTS ${record.htsno}.`);
    }
    list = rules.lists.get(digits) ?? rules.lists.get(sub) ?? null;
    const conditional = rules.conditional.get(sub)?.filter((r) => !r.except.includes(digits));
    if (!list && conditional?.length) {
      list = conditional[0]!.heading;
      if (conditional.length > 1) warnings.push('VERIFY_301_SUFFIX');
    }
    if (list && rules.excludedLines.has(digits)) {
      const pct = rules.section_301_rates[list]!;
      exclusion = {
        heading: '9903.88.69', through: rules.section_301_exclusions.last_entry,
        saved_usd: usd(percentCents(fobCents, pct)), rate_pct: pct,
      };
      list = null;
      warnings.push('VERIFY_301_CLAIM');
    } else if (list && rules.reviewExclusions.has(digits)) {
      warnings.push('VERIFY_301_EXCLUSION');
    }
  }
  const listPct = list ? rules.section_301_rates[list]! : 0;

  // Note 16(c): standard treatment on full customs value, one heading only.
  // Do not infer coverage from words such as "steel" in a product description.
  const metal = rules.metals.get(digits) ?? rules.metals.get(sub) ??
    rules.metals.get(record.subheading6) ?? rules.metals.get(record.heading4);
  const thresholdApplies = !['72', '73', '74', '76'].includes(record.chapter);
  if (metal && thresholdApplies && metalWeightPct === undefined) {
    throw new DutyBasisError('METAL_SHARE_REQUIRED', `HTS ${record.htsno} is in note 16(c). Supply metal_weight_pct for the listed metals combined. The threshold is 15% by weight.`);
  }
  let sec232 = 0;
  let metalHeading: string | null = null;
  if (metal && metalWeightPct !== 0 && (!thresholdApplies || metalWeightPct! >= 15)) {
    if (metal === 15 && mfn.specificNote) {
      throw new DutyBasisError('MFN_REVIEW_REQUIRED', 'Verify the ad valorem equivalent for note 16(f) before applying the 15% floor.');
    }
    sec232 = metal === 15 ? Math.max(0, 15 - mfn.pct) : metal;
    metalHeading = metal === 50 ? '9903.82.02' : metal === 25 ? '9903.82.09' : sec232 ? '9903.82.10' : '9903.82.11';
    warnings.push('VERIFY_METAL_ORIGIN_USE');
  }
  // Sector-specific duties and exclusions outside the ordinary merchandise model.
  if (/^(?:44|87|30|88|85414[23]|9401(?:61|69)|940340|940360|7007|840[789]|850231)/.test(digits)) {
    warnings.push('VERIFY_SECTOR_DUTIES');
  }
  let exemption: string | null = null;
  if (rules.exempt52b.has(digits) || rules.exempt52b.has(sub)) exemption = '9903.05.86';
  else if (metalHeading) exemption = '9903.05.90';
  else if (record.chapter === '49' && (params.informationalMaterial !== undefined || /^490[1-5]|^491191/.test(digits))) {
    // Chapter 49 also covers merchandise and advertising. A printed surface
    // alone does not establish eligibility as informational material.
    if (params.informationalMaterial ?? /^490[1-5]/.test(digits)) exemption = '9903.05.92';
    warnings.push('VERIFY_INFORMATIONAL_USE');
  }
  if (rules.review52c.has(sub)) warnings.push('VERIFY_NOTE_52C');
  const fl = rules.section_301_forced_labor[originCountry];
  const flPct = exemption ? 0 : fl.rate_pct;
  const adValoremPct = Number((mfn.pct + listPct + flPct + sec232).toFixed(4));
  const equivalent = adValoremPct + (mfn.specificCents * 100) / fobCents;
  return {
    mfn_rate_pct: mfn.pct, mfn_raw: record.general,
    section_301_list_pct: listPct, section_301_list_heading: list,
    section_301_forced_labor_pct: flPct, section_301_forced_labor_heading: exemption ? null : fl.heading,
    section_232_pct: Number(sec232.toFixed(4)), section_232_heading: metalHeading,
    ieepa_status: rules.ieepa.status,
    effective_total_duty_pct: Number(equivalent.toFixed(4)),
    specific_duty_note: mfn.specificNote,
    ...(mfn.specificNote ? { specific_duty_usd: usd(mfn.specificCents) } : {}),
    ...(exemption ? { exemption_heading: exemption } : {}),
    ...(exclusion ? { section_301_exclusion: exclusion } : {}),
    section_301_applies: listPct > 0 || flPct > 0, adValoremPct,
    specificCents: mfn.specificCents, warnings,
  };
}
