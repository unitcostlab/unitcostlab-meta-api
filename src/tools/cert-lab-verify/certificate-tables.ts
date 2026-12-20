import { Parser } from 'htmlparser2';

export type RecordPairs = [key: string, value: string][] & { sourceRow?: number; context?: RecordPairs };
export const canonical = (text: string) => text.normalize('NFKC').trim().toUpperCase().replace(/\s+/g, ' ');
export const fieldKey = (text: string) => canonical(text).replace(/[\s._#()/:,-]/g, '');

// The three document routes also accept vertical key/value tables, quoted
// identifiers and repeated rows. Do not flatten them into a single JS object.
export function delimitedRow(line: string, sep: string): string[] | undefined {
  const cells: string[] = [];
  let quoted = false, closed = false, value = '';
  for (let i = 0; i <= line.length; i++) {
    const c = line[i] ?? sep;
    if (quoted) {
      if (c !== '"') value += c;
      else if (line[i + 1] === '"') { value += '"'; i++; }
      else { quoted = false; closed = true; }
    } else if (c === sep) {
      if (cells.length === 32) return;
      cells.push(value.trim());
      value = '';
      closed = false;
    } else if (c === '"' && !value && !closed) quoted = true;
    else if (closed || c === '"') return;
    else value += c;
  }
  if (!quoted) return cells; // one physical line per row
}

// Parse one inert, rectangular HTML table. No fetching, scripting, hidden
// text, merged cells or nested tables. Only explicitly closed cells/rows.
function htmlRows(text: string, context: RecordPairs) {
  const rows: string[][] = [];
  let row: string[] | undefined, cell: string | undefined;
  let key = '', content = '', metadata = '', definitionList = false;
  let invalid = false, tables = 0, depth = 0, inside = false;
  const parser = new Parser({
    onopentag(tag, attrs) {
      if (++depth > 10 || ['hidden', 'style', 'rowspan', 'colspan', 'aria-hidden'].some(key => Object.hasOwn(attrs, key))) invalid = true;
      if (!inside && !tables && ['section', 'article', 'header', 'div'].includes(tag) && !metadata) return;
      if (!inside && !tables && tag === 'dl' && !definitionList) { definitionList = true; return; }
      if (!inside && !tables && (tag === 'dt' || tag === 'dd' || /^h[1-3]$/.test(tag))) {
        if (metadata || ((tag === 'dt' || tag === 'dd') && !definitionList)) invalid = true;
        metadata = tag;
        content = '';
        return;
      }
      if (tag === 'table') {
        if (metadata || definitionList || key) invalid = true;
        tables++;
        inside = true;
      }
      else if (!inside) invalid = true;
      else if (tag === 'tr') {
        if (row || rows.length >= 60) invalid = true;
        row = [];
      } else if (tag === 'td' || tag === 'th') {
        if (!row || cell !== undefined || row.length >= 32) invalid = true;
        cell = '';
      } else if (tag === 'br' && cell !== undefined) cell += ' ';
      else if (!['thead', 'tbody', 'tfoot', 'b', 'strong', 'span', 'a', 'em'].includes(tag)) invalid = true;
    },
    ontext(value) {
      if (metadata) content += value;
      else if (cell !== undefined) cell += value;
      else if (value.trim()) invalid = true;
    },
    onclosetag(tag, implied) {
      depth--;
      if (implied && tag !== 'br') invalid = true;
      if (tag === metadata) {
        if (!content.trim()) invalid = true;
        if (tag === 'dt') {
          if (key || content.length > 60) invalid = true;
          key = content.trim();
        } else if (tag === 'dd') {
          if (!key) invalid = true;
          context.push([key, content.trim()]);
          key = '';
        } else context.push(['source title', content.trim()]);
        metadata = '';
      } else if (tag === 'dl') {
        if (key) invalid = true;
        definitionList = false;
      } else if (tag === 'td' || tag === 'th') {
        row?.push(cell?.trim() ?? '');
        cell = undefined;
      } else if (tag === 'tr' && row) {
        rows.push(row);
        row = undefined;
      } else if (tag === 'table') inside = false;
    },
    onerror() { invalid = true; },
  }, { decodeEntities: true });
  parser.end(text);
  return invalid || tables !== 1 || depth || row || key || metadata || cell !== undefined ? [] : rows;
}

// Preserve shared statement/issuer fields alongside (never instead of) row
// fields. Duplicate or contrary qualifiers must be visible to the reviewer.
function withContext(pairs: RecordPairs, context: RecordPairs, sourceRow?: number): RecordPairs {
  const merged: RecordPairs = [...context, ...pairs];
  if (sourceRow) merged.sourceRow = sourceRow;
  if (context.length) merged.context = context;
  return merged;
}

// undefined means labelled text. [] is a table that cannot be safely read.
export function excerptTable(text: string): RecordPairs[] | undefined {
  const rows: string[][] = [];
  const context: RecordPairs = [];
  const positions: number[] = [];
  if (/<\/?table\b/i.test(text)) rows.push(...htmlRows(text, context));
  else {
    const lines = text.split(/\r\n?|\n/);
    const start = lines.findIndex(line => /^\s*\|.*\|\s*$/.test(line) ||
      (!/[:：=]/.test(line) && (line.includes('\t') || line.includes(','))));
    if (start < 0) return;
    const first = lines[start]!;
    const markdown = first.trim().startsWith('|');
    const sep = first.includes('\t') ? '\t' : ',';
    // A comma in a single company name or date copied below a PDF heading
    // is not the beginning of a new header.
    if (start && !markdown && (first.split(sep).length < 3 ||
        (sep === ',' && headings.has(fieldKey(lines[start - 1]!))))) return;
    // Mixed label/value lines may use tabs on only some lines.
    if (sep === '\t' && first.split('\t').length === 2 && lines.some(line => !line.includes('\t'))) return;
    for (let i = 0; i < start; i++) {
      const line = lines[i]!.trim();
      if (!line) continue;
      if (/^#{1,3}\s+/.test(line)) context.push(['source title', line.replace(/^#{1,3}\s+/, '')]);
      else {
        const pair = /^([^:：=\t]{1,60})[:：=\t]\s*(.+)$/.exec(line);
        if (!pair) return [];
        context.push([pair[1]!, pair[2]!]);
      }
    }
    let separator = false;
    for (let i = start; i < lines.length; i++) {
      const line = lines[i]!;
      if (!line.trim()) continue;
      if (markdown && (!/^\s*\|.*\|\s*$/.test(line) || line.includes('\\|'))) return [];
      const row = markdown ? line.trim().slice(1, -1).split('|').map(v => v.trim()) : delimitedRow(line, sep);
      if (!row) return [];
      if (markdown && rows.length === 1 && !separator) {
        if (rows[0]!.length !== row.length || !row.every(v => /^:?-{3,}:?$/.test(v))) return [];
        separator = true;
        continue;
      }
      positions.push(i + 1);
      rows.push(row);
    }
  }
  const head = rows[0];
  if (!head || head.length < 2 || head.length > 32 || context.length > 20 || rows.some(r => r.length !== head.length)) return [];
  if (head.length === 2) {
    if (rows.some(r => !r[0] || r[0].length > 60)) return [];
    return [withContext(rows.map(r => [r[0]!, r[1]!]), context)];
  }
  const keys = head.map(fieldKey);
  if (keys.some(k => !k || k.length > 60) || new Set(keys).size !== keys.length || rows.length > 17) return [];
  return rows.slice(1).map((row, i) => withContext(head.map((name, j) => [name, row[j]!]), context, positions[i + 1] ?? i + 2));
}

// Standalone headings commonly copied from certificates/PDF text. Require
// an explicit heading instead of dividing arbitrary prose into pairs.
const headings = new Set([
  'Certificate Number', 'Certificate No', 'Issue Date', 'Date of Issue', 'Issued to', 'Report Reference',
  'Report Number', 'File Number', 'UL File Number', 'Models', 'Model', 'Model Number', 'Product Name',
  'Standard', 'Standards', 'Standard for Safety', 'Standards for Safety', 'Standard Edition',
  'Certificate Revision', 'Certificate Version', 'Report Revision', 'Hardware Revision', 'CCN',
  'Category Control Number', 'Conditions of Use', 'Conditions of Acceptability', 'Limitations',
  'Manufacturer', 'Company Name', 'Status', 'Certification Status', 'Expiration Date', 'Valid Until',
  'FCC Identifier', 'FCC ID', 'Date of Grant', 'Grant Date', 'Grant Status', 'Grant Notes', 'Grant Conditions',
  'Grantee Name', 'Grantee', 'Name of Grantee', 'Application ID', 'Modular Type', 'Equipment Class', 'As Of', 'Retrieved On',
  '收款人名称', '收款行SWIFT代码', '收款人编号', '开户名称', '统一社会信用代码', '出具日期',
].map(fieldKey));

export function labelPairs(text: string) {
  const lines = text.normalize('NFKC').split(/\r\n?|\n/).map(s => s.trim()).filter(Boolean);
  const fields: RecordPairs = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!;
    if (headings.has(fieldKey(line))) {
      const next = lines[i + 1] ?? '';
      const missing = headings.has(fieldKey(next)) || /^[^\t:=]{1,60}[:=\t]/.test(next) && !/^UL\s*\d/i.test(next);
      fields.push([line, missing ? '' : next]);
      if (!missing) i++;
      continue;
    }
    const row = line.match(/^([^:=\t]{1,60})[:=\t]+(.*)$/)
      ?? line.match(/^([^:=\t]{1,60}?)(?:\s+#\s*|\s{2,})(.*)$/);
    if (row) fields.push([row[1]!, row[2]!]);
  }
  return fields;
}
