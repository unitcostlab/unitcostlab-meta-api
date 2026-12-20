import { z } from 'zod';
import { canonical, excerptTable, fieldKey, labelPairs, type RecordPairs } from './certificate-tables.js';
export { canonical } from './certificate-tables.js';

function redacted(text: string) {
  if (text.length > 1800 || text.split(/\r\n?|\n/).length > 60) return false;
  const raw = text.normalize('NFKC');
  if (/[@\u0000-\u0008\u000b\u000c\u000e-\u001f\u202a-\u202e\u2066-\u2069]/u.test(raw)) return false;
  const sensitive = /(?:\b(?:iban|account(?:[ _-]*(?:number|no\.?|#))?|a\/c|phone|telephone|fax|password|api key|contact|mobile|email)|银行账号|收款账号|账号|账户号码|电话号码|联系人|手机)\s*["']?\s*(?:[,:=\t\n<]|$)/iu;
  if (sensitive.test(raw)) return false;
  if (/<\/?table\b/i.test(raw)) {
    return !excerptTable(raw)?.some(record => record.some(([key, value]) =>
      sensitive.test(key.normalize('NFKC')) || /@/.test(value.normalize('NFKC'))));
  }
  return true;
}

// Bounded, redacted business-document excerpts. Field names can differ between
// documents. Never concatenate records, guess a date locale or use last-value-wins.
export const excerpt = z.string().trim().min(1).max(1800)
  .refine(redacted,
  'Only redacted excerpts up to 60 lines. Omit contacts, credentials and bank account numbers.');

export const today = () => new Date(Date.now()).toISOString().slice(0, 10);

const months = 'JANUARY FEBRUARY MARCH APRIL MAY JUNE JULY AUGUST SEPTEMBER OCTOBER NOVEMBER DECEMBER'.split(' ');
export function isoDay(text: string) {
  let raw = text.replace(/^(\d{4})年(\d{1,2})月(\d{1,2})日$/, '$1-$2-$3')
    .replace(/^(\d{4})(\d{2})(\d{2})$/, '$1-$2-$3');
  const named = /^(?:(\d{1,2}) ([A-Z]{3,9})|([A-Z]{3,9}) (\d{1,2}),?) (\d{4})$/.exec(raw);
  if (named) {
    const name = named[2] || named[3];
    const month = 1 + months.findIndex(m => m === name || m.slice(0, 3) === name);
    if (!month) return '';
    raw = [named[5], month, named[1] || named[4]].join('-');
  }
  const parts = /^((?:19|20)\d\d)([-/.])(\d{1,2})\2(\d{1,2})$/.exec(raw);
  if (!parts) return '';
  const value = [parts[1], parts[3]!.padStart(2, '0'), parts[4]!.padStart(2, '0')].join('-');
  return Number.isFinite(Date.parse(value)) && new Date(value).toISOString().startsWith(value) ? value : '';
}

export function current(day: string, maxDays: number) {
  const age = Date.parse(today()) - Date.parse(day);
  return isoDay(day) === day && age >= 0 && age <= maxDays * 86400_000;
}

export interface DocumentGaps {
  gaps: string[];
  more?: number;
}

export const productRevision = 'product revision|product version|hardware revision|hardware version|model revision|产品版本|硬件版本';
export const restrictions = 'conditions of acceptability|conditions of use|conditions|limitations|restrictions|限制条件|使用条件';
export function hasRestrictions(doc: { values: (keys: string) => string[] }, names = restrictions) {
  return doc.values(names).some(v => !/^(?:NONE|N\/?A|NO RESTRICTIONS|NOT APPLICABLE|无)$/.test(v));
}
export const expiry = 'valid until|valid to|expires|expires on|expiry|expiry date|expiration|expiration date|date of expiry|valid through|有效期至|有效截止日期|截止日期|到期日';
export const effective = 'valid from|effective from|effective date|start date|生效日期|有效期自';
export const certificateRevision = 'certificate revision|certificate version|certificate rev|certificate revision number|证书版本|证书修订号';
export const reportRevision = 'report revision|report version|report rev|report revision number|报告版本|报告修订号';
const docStatus = 'status|document status|certificate status|report status|mandate status|payment status|invoice status|bank status|状态|证书状态|付款状态';
export type SelectRecord = (records: RecordPairs[]) => RecordPairs | undefined;

export function takeValues(record: RecordPairs, labels: string) {
  const names = new Set(labels.split('|').map(fieldKey));
  return record.filter(([key]) => names.has(fieldKey(key))).map(([, value]) => canonical(value));
}

export class DocumentReview {
  readonly issues = new Set<string>();
  private readonly seen = new Set<string>();

  add(issue: string) {
    this.issues.add(issue);
  }

  summary(limit = 6): DocumentGaps {
    const gaps = [...this.issues].slice(0, limit);
    const more = this.issues.size - gaps.length;
    return { gaps, ...(more && { more }) };
  }

  // A revision qualifier on one source narrows the applicable population.
  // An unversioned model or invoice number elsewhere no longer suffices.
  bindRevision(name: string, aliases: string, documents: Record<string, { field: (keys: string, required: boolean) => string }>) {
    const values = Object.entries(documents).map(([key, doc]) => [key, doc.field(aliases, false)] as const);
    const seen = new Set(values.map(([, value]) => value).filter(Boolean));
    if (!seen.size) return;
    if (seen.size > 1) this.add(name + '.conflict');
    for (const [source, value] of values) if (!value) this.add(source + '.' + name + '.missing');
  }

  read(source: string, text?: string, required = true, select?: SelectRecord) {
    if (!text && required) this.add(source + '.missing');
    let pairs: RecordPairs = [];
    if (text) {
      const raw = canonical(text);
      if (this.seen.has(raw)) this.add(source + '.duplicate_document');
      this.seen.add(raw);
      const rows = excerptTable(text);
      if (!rows) pairs = labelPairs(text);
      else if (!rows.length) this.add(source + '.invalid_table');
      else if (rows.length === 1) pairs = rows[0]!;
      else if (select) pairs = select(rows) ?? [];
      else {
        this.add(source + '.ambiguous_rows');
        pairs = rows.flat(); // preserve all candidates for sanctions screening
      }
      if (!rows && !pairs.length) this.add(source + '.unreadable');
    }
    return this.fields(source, pairs, !!text);
  }

  fields(source: string, pairs: RecordPairs, present = true) {
    const fields = new Map<string, string[]>();
    for (const [name, value] of pairs) {
      const key = fieldKey(name);
      const list = fields.get(key) ?? [];
      list.push(canonical(value));
      fields.set(key, list);
    }
    // Gather every candidate even for ambiguous names so that an earlier
    // sanctioned party cannot be obscured by a second name on the same page.
    const values = (labels: string) => [...new Set(labels.split('|').map(fieldKey))].flatMap(k => fields.get(k) ?? []);
    const field = (labels: string, mandatory = true) => {
      const entries = values(labels);
      const ref = source + '.' + labels.split('|')[0];
      if (entries.length > 1) this.add(ref + '.duplicate');
      const value = entries[0] ?? '';
      if (!value || /^(?:N\/?A|NOT (?:KNOWN|AVAILABLE)|UNKNOWN|TBD|NONE|NULL|[-?*]+|未提供|未知)$/.test(value)) {
        if (present && (mandatory || entries.length)) this.add(ref + '.missing');
        return '';
      }
      return value;
    };
    const date = (labels: string, mandatory = true) => {
      const value = field(labels, mandatory);
      const day = isoDay(value);
      if (value && !day) this.add(source + '.' + labels.split('|')[0] + '.invalid');
      return day;
    };
    const checkStatus = (allowed: string[]) => {
      const status = field(docStatus, false);
      if (status && !allowed.includes(status)) this.add(source + '.not_current');
      return status;
    };
    const checkWindow = (through = today()) => {
      const start = date(effective, false);
      if (start && (start > through || start > today())) this.add(source + '.not_effective');
      for (const aliases of [
        'revocation date|revoked on|撤销日期', 'withdrawal date|withdrawn on|撤回日期',
        'suspension date|suspended on|暂停日期', 'termination date|terminated on|终止日期',
      ]) {
        const inactive = date(aliases, false);
        if (inactive && inactive <= through) this.add(source + '.not_current');
      }
    };
    return { field, date, values, checkStatus, checkWindow };
  }
}
