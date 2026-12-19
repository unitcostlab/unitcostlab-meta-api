const ISO_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const MS_PER_DAY = 86_400_000;

export type TemporalRuleStatus = 'ACTIVE' | 'UPCOMING' | 'EXPIRED' | 'VACATED_OR_REPEALED';

export interface TemporalRuleMeta {
  effective_from?: string | null;
  effective_until?: string | null;
  superseded_by?: string | null;
  status_override?: 'vacated' | 'repealed' | 'enjoined' | null;
  status_note?: string | null;
}

export interface TemporalEvaluation {
  as_of_date: string;
  status: TemporalRuleStatus;
  is_active: boolean;
  effective_from: string | null;
  effective_until: string | null;
  days_until_effective: number | null;
  superseded_by: string | null;
  note: string | null;
}

export function isValidIsoDate(value: string): boolean {
  const match = ISO_DATE_RE.exec(value);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return false;
  const dt = new Date(Date.UTC(year, month - 1, day));
  return (
    dt.getUTCFullYear() === year &&
    dt.getUTCMonth() === month - 1 &&
    dt.getUTCDate() === day
  );
}

export function isoDateToUtcMs(isoDate: string): number {
  const match = ISO_DATE_RE.exec(isoDate);
  if (!match) {
    throw new Error(`Invalid ISO date: ${isoDate}`);
  }
  return Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
}

export function daysBetweenIsoDates(startIso: string, endIso: string): number {
  return Math.round((isoDateToUtcMs(endIso) - isoDateToUtcMs(startIso)) / MS_PER_DAY);
}

export function subtractDaysFromIsoDate(isoDate: string, days: number): string {
  const utcMs = isoDateToUtcMs(isoDate) - days * MS_PER_DAY;
  return new Date(utcMs).toISOString().slice(0, 10);
}

export function resolveAsOfDate(inputDate?: string | null, fallbackNow: Date = new Date()): string {
  if (inputDate && isValidIsoDate(inputDate)) {
    return inputDate;
  }
  return fallbackNow.toISOString().slice(0, 10);
}

export function evaluateTemporalRule(
  rule: TemporalRuleMeta,
  asOfDate: string,
): TemporalEvaluation {
  const effectiveFrom = rule.effective_from ?? null;
  const effectiveUntil = rule.effective_until ?? null;
  const supersededBy = rule.superseded_by ?? null;
  const note = rule.status_note ?? null;

  if (
    rule.status_override === 'vacated' ||
    rule.status_override === 'repealed' ||
    rule.status_override === 'enjoined'
  ) {
    if (!effectiveUntil || asOfDate >= effectiveUntil) {
      return {
        as_of_date: asOfDate,
        status: 'VACATED_OR_REPEALED',
        is_active: false,
        effective_from: effectiveFrom,
        effective_until: effectiveUntil,
        days_until_effective: null,
        superseded_by: supersededBy,
        note,
      };
    }
  }

  if (effectiveFrom && asOfDate < effectiveFrom) {
    return {
      as_of_date: asOfDate,
      status: 'UPCOMING',
      is_active: false,
      effective_from: effectiveFrom,
      effective_until: effectiveUntil,
      days_until_effective: daysBetweenIsoDates(asOfDate, effectiveFrom),
      superseded_by: supersededBy,
      note,
    };
  }

  if (effectiveUntil && asOfDate > effectiveUntil) {
    return {
      as_of_date: asOfDate,
      status: 'EXPIRED',
      is_active: false,
      effective_from: effectiveFrom,
      effective_until: effectiveUntil,
      days_until_effective: null,
      superseded_by: supersededBy,
      note,
    };
  }

  return {
    as_of_date: asOfDate,
    status: 'ACTIVE',
    is_active: true,
    effective_from: effectiveFrom,
    effective_until: effectiveUntil,
    days_until_effective: null,
    superseded_by: supersededBy,
    note,
  };
}
