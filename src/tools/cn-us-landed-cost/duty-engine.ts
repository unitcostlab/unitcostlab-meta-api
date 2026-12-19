import type { MaterialFlag } from './schema.js';
import type { HtsRecord } from './hts-store.js';

export interface Chapter99Rules {
  version: string;
  as_of_date: string;
  ieepa: {
    status: 'TERMINATED_2026_02_20';
    rate_pct: number;
    authority: string;
  };
  section_301_forced_labor: {
    effective_from: string;
    CN: { heading: string; rate_pct: number; note: string };
    HK: { heading: string; rate_pct: number; note: string };
    exempt_prefixes: string[];
  };
  section_301_lists: Array<{
    id: string;
    heading: string;
    rate_pct: number;
    prefixes: string[];
    label: string;
  }>;
  section_301_list_exempt_prefixes: string[];
  section_232: {
    steel: {
      heading: string;
      primary_prefixes: string[];
      derivative_prefixes: string[];
      primary_rate_pct: number;
      derivative_rate_pct: number;
      note: string;
    };
    aluminum: {
      heading: string;
      primary_prefixes: string[];
      derivative_prefixes: string[];
      primary_rate_pct: number;
      derivative_rate_pct: number;
      note: string;
    };
  };
}

export interface DutyStackResult {
  mfn_rate_pct: number;
  mfn_raw: string;
  section_301_list_pct: number;
  section_301_list_heading: string | null;
  section_301_forced_labor_pct: number;
  section_301_forced_labor_heading: string | null;
  section_232_pct: number;
  section_232_heading: string | null;
  ieepa_status: 'TERMINATED_2026_02_20';
  effective_total_duty_pct: number;
  specific_duty_note: string | null;
  section_301_applies: boolean;
}

function matchesAnyPrefix(digits: string, prefixes: string[]): boolean {
  for (const p of prefixes) {
    if (digits.startsWith(p)) return true;
  }
  return false;
}

/**
 * Parse official USITC Column 1 General (MFN) rate string.
 * Handles "Free", "2.9%", "17.6%", compound rates like "5¢/kg + 3.5%", and pure specific rates.
 */
export function parseMfnRate(raw: string): { pct: number; specificNote: string | null } {
  const text = (raw || '').trim();
  if (!text || /^free$/i.test(text)) {
    return { pct: 0, specificNote: null };
  }

  const pctMatch = text.match(/(\d+(?:\.\d+)?)\s*%/);
  const hasSpecific = /(?:¢|\$|cents)\s*\//i.test(text);

  const pct = pctMatch?.[1] ? Number.parseFloat(pctMatch[1]) : 0;
  const specificNote = hasSpecific
    ? `Compound/specific MFN component present ("${text}"); ad valorem portion included, verify unit/weight surcharge.`
    : null;

  return {
    pct: Number.isFinite(pct) ? Number(pct.toFixed(4)) : 0,
    specificNote,
  };
}

export function evaluateDutyStack(params: {
  record: HtsRecord;
  originCountry: 'CN' | 'HK';
  materialFlags: MaterialFlag[];
  rules: Chapter99Rules;
}): DutyStackResult {
  const { record, originCountry, materialFlags, rules } = params;
  const digits = record.hts_digits;

  // Layer 1: Base MFN (Column 1 General)
  const { pct: mfnPct, specificNote } = parseMfnRate(record.general);

  // Layer 2: Section 301 Lists 1-4A & 4-Year Review (CN origin; HK historically separate for 2018 301 lists unless CN-manufactured)
  let sec301ListPct = 0;
  let sec301ListHeading: string | null = null;
  if (originCountry === 'CN' && !matchesAnyPrefix(digits, rules.section_301_list_exempt_prefixes)) {
    // Check highest-priority / most-specific lists in configured order
    for (const list of rules.section_301_lists) {
      if (matchesAnyPrefix(digits, list.prefixes)) {
        sec301ListPct = list.rate_pct;
        sec301ListHeading = list.heading;
        break;
      }
    }
    // Also detect explicit USITC Chapter 99 footnote cross-reference if not in prefix table
    if (sec301ListPct === 0 && /9903\.88\.(01|02|03|04)|U\.S\.\s*note\s*20\((a|b|c|d|e|f)\)/i.test(record.footnotes_text)) {
      sec301ListPct = 25.0;
      sec301ListHeading = '9903.88.03';
    } else if (sec301ListPct === 0 && /9903\.88\.15|U\.S\.\s*note\s*20\(r\)/i.test(record.footnotes_text)) {
      sec301ListPct = 7.5;
      sec301ListHeading = '9903.88.15';
    }
  }

  // Layer 3: July 24, 2026 Section 301 Forced Labor Duty (+12.5% CN 9903.05.31 / HK 9903.05.43)
  let sec301FlPct = 0;
  let sec301FlHeading: string | null = null;
  if (!matchesAnyPrefix(digits, rules.section_301_forced_labor.exempt_prefixes)) {
    const flRule = rules.section_301_forced_labor[originCountry];
    sec301FlPct = flRule.rate_pct;
    sec301FlHeading = flRule.heading;
  }

  // Layer 4: Section 232 Steel / Aluminum (primary or derivative)
  let sec232Pct = 0;
  let sec232Heading: string | null = null;
  let sec232Note: string | null = null;
  const hasSteelFlag = materialFlags.includes('steel');
  const hasAlumFlag = materialFlags.includes('aluminum');

  if (matchesAnyPrefix(digits, rules.section_232.steel.primary_prefixes)) {
    sec232Pct = rules.section_232.steel.primary_rate_pct;
    sec232Heading = rules.section_232.steel.heading;
  } else if (
    matchesAnyPrefix(digits, rules.section_232.steel.derivative_prefixes) ||
    (hasSteelFlag && (digits.startsWith('73') || digits.startsWith('94')))
  ) {
    sec232Pct = rules.section_232.steel.derivative_rate_pct;
    sec232Heading = rules.section_232.steel.heading;
    sec232Note = rules.section_232.steel.note;
  } else if (matchesAnyPrefix(digits, rules.section_232.aluminum.primary_prefixes)) {
    sec232Pct = rules.section_232.aluminum.primary_rate_pct;
    sec232Heading = rules.section_232.aluminum.heading;
  } else if (
    matchesAnyPrefix(digits, rules.section_232.aluminum.derivative_prefixes) ||
    (hasAlumFlag && digits.startsWith('76'))
  ) {
    sec232Pct = rules.section_232.aluminum.derivative_rate_pct;
    sec232Heading = rules.section_232.aluminum.heading;
    sec232Note = rules.section_232.aluminum.note;
  }

  const totalPct = Number((mfnPct + sec301ListPct + sec301FlPct + sec232Pct).toFixed(4));
  const combinedNote = [specificNote, sec232Note].filter(Boolean).join(' ') || null;

  return {
    mfn_rate_pct: mfnPct,
    mfn_raw: record.general || 'Free',
    section_301_list_pct: sec301ListPct,
    section_301_list_heading: sec301ListHeading,
    section_301_forced_labor_pct: sec301FlPct,
    section_301_forced_labor_heading: sec301FlHeading,
    section_232_pct: sec232Pct,
    section_232_heading: sec232Heading,
    ieepa_status: rules.ieepa.status,
    effective_total_duty_pct: totalPct,
    specific_duty_note: combinedNote,
    section_301_applies: sec301ListPct > 0 || sec301FlPct > 0,
  };
}
