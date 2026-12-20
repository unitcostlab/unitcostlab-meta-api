import { decodeHtmlEntities, stripHtmlToText } from '../../core/text-extract.js';
import { applicationUrl, postingUrlId } from './engine.js';
import { countryName } from './remote.js';
import { OfficialJobRecordSchema, type AtsProvider, type OfficialJobRecord } from './schema.js';

export type Provider = Exclude<AtsProvider, 'auto' | 'careers_page'>;
export const BOARD_LIMIT = 200;
type Row = Record<string, unknown>;
function row(value: unknown): Row {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Row : {};
}
function list(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}
function text(value: unknown, limit = 240): string | undefined {
  return typeof value === 'string' ? value.trim().slice(0, limit) || undefined : undefined;
}
function country(value: unknown): string | undefined {
  const code = text(value, 80);
  return code && /^[a-z]{2}$/i.test(code) ? countryName(code.toUpperCase()) : code;
}
function location(...parts: unknown[]) {
  return [...new Set(parts.map(p => text(p)).filter(Boolean))].join(' | ').slice(0, 240) || undefined;
}
function description(...parts: unknown[]) {
  const html = parts.map(p => text(p, 32_000)).filter(Boolean).join('\n');
  return html ? stripHtmlToText(decodeHtmlEntities(html), { maxChars: 12_000 }) : undefined;
}
function id(value: unknown) {
  if (typeof value === 'number' && Number.isSafeInteger(value)) return String(value);
  if (typeof value === 'string' && value.trim().length <= 120) return value.trim() || undefined;
  return;
}

// The public board may expose custom fields in metadata. A closing instant is
// not guaranteed. Never substitute updated_at, first_published or a date's midnight.
function closingTime(job: Row) {
  const values = [job.application_deadline, job.valid_through, job.validThrough];
  for (const item of list(job.metadata)) {
    const field = row(item);
    if ([field.name, field.id].some(key => typeof key === 'string' && /^(?:application[ _]deadline|valid[ _]through)$/i.test(key)))
      values.push(field.value);
  }
  const distinct = new Set<string>();
  for (const value of values) {
    if (value == null) continue;
    const parsed = OfficialJobRecordSchema.shape.valid_through.safeParse(value);
    if (!parsed.success || !parsed.data || !Number.isFinite(Date.parse(parsed.data))) return '';
    distinct.add(parsed.data.length === 10 ? parsed.data : new Date(parsed.data).toISOString());
  }
  return distinct.size > 1 ? '' : distinct.values().next().value;
}

export function boardUrl(provider: Provider, token: string): string {
  const slug = encodeURIComponent(token);
  switch (provider) {
    case 'greenhouse': return 'https://boards-api.greenhouse.io/v1/boards/' + slug + '/jobs';
    case 'lever': return 'https://api.lever.co/v0/postings/' + slug + '?mode=json&limit=' + (BOARD_LIMIT + 1);
    case 'ashby': return 'https://api.ashbyhq.com/posting-api/job-board/' + slug;
    case 'smartrecruiters': return 'https://api.smartrecruiters.com/v1/companies/' + slug + '/postings?limit=100';
  }
}

// Never dereference a URL from a listing. Build one same-provider, same-board detail
// request from the matched public ID. Greenhouse list pages omit role descriptions.
export function detailUrl(provider: Provider, token: string, postingId?: string) {
  if ((provider !== 'greenhouse' && provider !== 'smartrecruiters') || !postingId || !/^[0-9]{1,32}$/.test(postingId)) return;
  const url = new URL(boardUrl(provider, token));
  url.search = '';
  url.pathname += '/' + postingId;
  return url.href;
}

function parseJob(provider: Provider, job: Row): OfficialJobRecord | null {
  const title = text(provider === 'lever' ? job.text : provider === 'smartrecruiters' ? job.name : job.title, 200);
  if (!title || job.active === false || job.isListed === false ||
    (typeof job.visibility === 'string' && job.visibility.toUpperCase() !== 'PUBLIC')) return null;
  const base = { job_id: id(job.id), title };
  const loc = row(job.location);
  switch (provider) {
    case 'greenhouse':
      return {
        ...base,
        employer_name: text(job.company_name, 160), location: text(loc.name),
        apply_url: applicationUrl(text(job.absolute_url, 601)), updated_at: text(job.updated_at, 40),
        description_text: description(job.content),
        valid_through: closingTime(job),
      };
    case 'lever': {
      const categories = row(job.categories);
      const created = typeof job.createdAt === 'number' ? new Date(job.createdAt) : undefined;
      return {
        ...base,
        location: location(job.workplaceType, categories.location, ...list(categories.allLocations).slice(0, 10), country(job.country)),
        apply_url: applicationUrl(text(job.applyUrl, 601)) ?? applicationUrl(text(job.hostedUrl, 601)),
        updated_at: created && Number.isFinite(created.getTime()) ? created.toISOString().slice(0, 10) : undefined,
        description_text: description(job.descriptionPlain ?? job.description, ...list(job.lists).slice(0, 10).map(x => row(x).content),
          job.additionalPlain ?? job.additional),
      };
    }
    case 'ashby': {
      const alternatives = list(job.secondaryLocations).slice(0, 15).map(item => {
        const loc = row(item);
        return country(row(row(loc.address).postalAddress).addressCountry) ?? loc.location;
      });
      return {
        ...base, location: location(job.workplaceType ?? (job.isRemote === true ? 'Remote' : undefined), job.location,
          country(row(row(job.address).postalAddress).addressCountry), ...alternatives),
        apply_url: applicationUrl(text(job.applyUrl, 601)) ?? applicationUrl(text(job.jobUrl, 601)),
        description_text: description(job.descriptionPlain ?? job.descriptionHtml), updated_at: text(job.publishedAt, 40),
      };
    }
    case 'smartrecruiters': {
      const sections = row(row(job.jobAd).sections);
      return {
        ...base, employer_name: text(row(job.company).name, 160),
        location: location(loc.hybrid === true ? 'Hybrid' : loc.remote === true ? 'Remote' : undefined, loc.fullLocation,
          loc.city, loc.region, country(loc.country)),
        // ref is the JSON resource, not an application link.
        apply_url: applicationUrl(text(job.applyUrl, 601)) ?? applicationUrl(text(job.postingUrl, 601)),
        updated_at: text(job.releasedDate, 40),
        description_text: description(row(sections.jobDescription).text, row(sections.qualifications).text, row(sections.additionalInformation).text),
      };
    }
  }
}

export function parseBoard(provider: Provider, payload: unknown) {
  const data = row(payload);
  const rows = provider === 'lever' ? payload : provider === 'smartrecruiters' ? data.content : data.jobs;
  if (!Array.isArray(rows)) throw new Error('Expected public board array');
  const jobs: OfficialJobRecord[] = [];
  const ids = new Set<string>();
  let missing = false;
  let missingOrRepeatedId = false;
  for (const raw of rows.slice(0, BOARD_LIMIT)) {
    const rec = row(raw);
    const job = parseJob(provider, rec);
    if (job) {
      const postingId = job.job_id ?? postingUrlId(job.apply_url);
      if (!postingId || ids.has(postingId)) missingOrRepeatedId = true;
      if (postingId) ids.add(postingId);
      jobs.push(job);
    }
    else if (rec.isListed !== false && rec.active !== false &&
      (typeof rec.visibility !== 'string' || rec.visibility.toUpperCase() === 'PUBLIC')) missing = true;
  }
  if (missing && !jobs.length) throw new Error('Unrecognized posting format');
  const total = provider === 'smartrecruiters' ? data.totalFound : row(data.meta).total;
  const meta = row(data.meta);
  const partial = [data, meta, row(data.pagination), row(meta.pagination), row(data.pageInfo), row(data.links)].some(p =>
    (p.offset != null && p.offset !== 0) || (p.total != null && p.total !== rows.length) ||
    (p.totalPages != null && p.totalPages !== 1) || (p.page != null && p.page !== 0 && p.page !== 1) ||
    Boolean(p.next || p.nextPage || p.next_page || p.nextCursor || p.next_cursor ||
      p.hasMore || p.has_more || p.hasNextPage || p.has_next_page || p.hasPreviousPage || p.truncated));
  // Some providers also return [] for a retired or unknown slug. Without an
  // explicit zero total that response alone cannot prove a verified empty board.
  const complete = !missing && !partial && !missingOrRepeatedId && (jobs.length > 0 || total === 0) &&
    rows.length <= BOARD_LIMIT && (total === undefined || total === rows.length) &&
    (provider !== 'smartrecruiters' || ((data.offset === 0 || data.offset === undefined) && total === rows.length));
  return { jobs, boardComplete: complete };
}

export function parseDetail(provider: Provider, payload: unknown, postingId: string) {
  const detail = parseJob(provider, row(payload));
  if (!detail || detail.job_id !== postingId) throw new Error('Inconsistent posting detail');
  return detail;
}
