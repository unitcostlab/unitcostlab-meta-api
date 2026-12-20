export type Window = [number, number];

function parseClock(raw: string, allowEnd = false): number | null {
  const m = raw.trim().match(/^(\d{1,2})(?::(\d{2})(?::00)?)?\s*(am|pm)?$/i);
  if (!m) return null;
  let hour = Number(m[1]);
  const min = Number(m[2] ?? 0);
  const meridiem = m[3]?.toLowerCase();
  if (min > 59 || hour > 24 || (hour === 24 && (!allowEnd || min > 0))) return null;
  if (meridiem) {
    if (hour < 1 || hour > 12) return null;
    hour = hour % 12 + (meridiem === 'pm' ? 12 : 0);
  }
  return hour * 60 + min;
}

export function clock(minutes: number): string {
  return String(Math.floor(minutes / 60)).padStart(2, '0') + ':' + String(minutes % 60).padStart(2, '0');
}
export function rangeText([start, end]: Window): string {
  return clock(start) + '-' + clock(end > 1440 ? end - 1440 : end);
}
export function mergeWindows(windows: Window[]): Window[] {
  const merged: Window[] = [];
  for (const [start, end] of windows.sort((a, b) => a[0] - b[0])) {
    const last = merged.at(-1);
    if (last && start <= last[1]) last[1] = Math.max(last[1], end);
    else merged.push([start, end]);
  }
  return merged;
}

// null is missing/unreadable. [] is an explicit closure. Overnight endpoints
// exceed 1440 until the schedule is projected onto a specific local date.
export function parseWindows(raw?: string | null): Window[] | null {
  if (raw && raw.length > 180) return null;
  const value = raw?.trim().toLowerCase();
  if (!value) return null;
  if (/^(?:closed|off|none|closed all day|00:00(?::00)?\s*[-–—]\s*00:00(?::00)?)$/.test(value)) return [];
  if (/^(?:open\s*)?24\s*(?:h|hr|hrs|hours?|\/7)(?: a day)?$/.test(value)) return [[0, 1440]];
  const ranges = value.split(/[,;，、\n]/);
  if (ranges.length > 8) return null;
  const result: Window[] = [];
  for (const segment of ranges) {
    const parts = segment.split(/\s*(?:-|–|—|to)\s*/);
    if (parts.length !== 2) return null;
    const start = parseClock(parts[0]!);
    const end = parseClock(parts[1]!, true);
    if (start === null || end === null || start === end) return null;
    result.push([start, end < start ? end + 1440 : end]);
  }
  return mergeWindows(result);
}

export function normalizeHoursWindow(raw?: string | null): string | null {
  const ranges = parseWindows(raw);
  return ranges === null ? null : ranges.map(rangeText).join(',') || 'closed';
}

export function projectDay(today?: string, previous?: string, override?: string): Window[] | null {
  const current = parseWindows(override ?? today);
  if (override !== undefined) return current?.map(([from, to]) => [from, Math.min(1440, to)] as Window) ?? null;
  const spill: Window[] = [];
  for (const [, end] of parseWindows(previous) ?? []) if (end > 1440) spill.push([0, end - 1440]);
  if (current === null && !spill.length) return null;
  const windows = (current ?? []).map(([from, to]) => [from, Math.min(1440, to)] as Window);
  return mergeWindows([...spill, ...windows]);
}

// One clock per visit. Resolve the arrival AND both boundaries of each opening
// with the same possible offsets, then do duration arithmetic on instants.
export function dayClock(date: string, zone?: string) {
  if (!zone) return {
    instant: (minute: number) => minute * 60_000,
    display: (ms: number) => clock(ms / 60_000),
  };
  const midnight = Date.parse(date + 'T00:00Z');
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  });
  const localMs = (utcMs: number) => {
    const values = Object.fromEntries(formatter.formatToParts(utcMs).map(p => [p.type, p.value]));
    return Date.UTC(+values.year!, +values.month! - 1, +values.day!, +values.hour!, +values.minute!);
  };
  const offsets = new Set([-24, 12, 48].map(hours => {
    const sample = midnight + hours * 3_600_000;
    return localMs(sample) - sample;
  }));
  return {
    instant(minute: number): 'GAP' | 'FOLD' | number {
      const wanted = midnight + minute * 60_000;
      const instants = [...offsets].map(offset => wanted - offset).filter(candidate => localMs(candidate) === wanted);
      return instants.length === 0 ? 'GAP' : instants.length === 1 ? instants[0]! : 'FOLD';
    },
    display: (ms: number) => clock((localMs(ms) - midnight) / 60_000),
  };
}

export function localInstant(date: string, zone: string, minute: number) {
  return dayClock(date, zone).instant(minute);
}
