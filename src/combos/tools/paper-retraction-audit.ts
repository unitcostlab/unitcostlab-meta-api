export const DOI_RE = /^10\.\d{4,9}\/[-._;()/:A-Z0-9]+$/i;

export function stripDoiPrefix(raw: string): string {
  return raw
    .trim()
    .replace(/^https?:\/\/(?:dx\.)?doi\.org\//i, '')
    .replace(/^doi:\s*/i, '')
    .trim();
}

type SourceVerdict = 'RETRACTED' | 'EXPRESSION_OF_CONCERN' | 'CORRECTION_OR_UPDATE' | 'NO_FLAG' | 'NOT_FOUND' | 'UNAVAILABLE';

// Require an exact DOI match before interpreting a registry signal.
export function classifyCrossref(data: unknown, doiLower: string): { verdict: SourceVerdict; title: string | null; details: string[]; isNotice?: boolean } {
  const msg = (data as { message?: Record<string, unknown> })?.message;
  if (typeof msg?.DOI !== 'string' || stripDoiPrefix(msg.DOI).toLowerCase() !== doiLower) {
    return { verdict: 'NOT_FOUND', title: null, details: ['Crossref returned no exact DOI match'] };
  }
  const titleArr = Array.isArray(msg.title) ? msg.title : [];
  const title = typeof titleArr[0] === 'string' ? titleArr[0] : null;
  const details: string[] = [];

  const updatedBy = Array.isArray(msg['updated-by']) ? (msg['updated-by'] as Array<Record<string, unknown>>) : [];
  const updateTo = Array.isArray(msg['update-to']) ? (msg['update-to'] as Array<Record<string, unknown>>) : [];
  const relation = (msg.relation && typeof msg.relation === 'object' ? msg.relation : {}) as Record<string, unknown>;

  let sawRetraction = false;
  let sawConcern = false;
  let sawCorrection = false;
  let isNotice = false;
  let incomplete = ['updated-by', 'update-to'].some(k => k in msg && !Array.isArray(msg[k])) ||
    ('relation' in msg && (!msg.relation || typeof msg.relation !== 'object' || Array.isArray(msg.relation))) ||
    ('is-retracted-by' in relation && !Array.isArray(relation['is-retracted-by']));

  for (const upd of updatedBy) {
    if (!upd || (typeof upd.type !== 'string' && typeof upd.label !== 'string')) { incomplete = true; continue; }
    const label = [upd.type, upd.label].filter(s => typeof s === 'string').join(' ').trim();
    const updDoi = typeof upd.DOI === 'string' ? upd.DOI : '';
    if (/reinstat|rescind|withdrawal of retraction|partial.retract/i.test(label)) {
      sawCorrection = true;
      details.push('scope or status of a retraction needs review');
    } else if (/retract/i.test(label)) {
      sawRetraction = true;
      details.push(`updated-by retraction${updDoi ? ` (${updDoi})` : ''}`);
    } else if (/concern/i.test(label)) {
      sawConcern = true;
      details.push(`updated-by expression of concern${updDoi ? ` (${updDoi})` : ''}`);
    } else if (label) {
      sawCorrection = true;
      details.push(`updated-by ${label || 'update'}${updDoi ? ` (${updDoi})` : ''}`);
    } else incomplete = true;
  }

  for (const upd of updateTo) {
    if (!upd || (typeof upd.type !== 'string' && typeof upd.label !== 'string')) { incomplete = true; continue; }
    const label = [upd.type, upd.label].filter(s => typeof s === 'string').join(' ').trim();
    if (/retract/i.test(label)) {
      details.push('record itself is a retraction notice (update-to)');
      const target = typeof upd.DOI === 'string' && stripDoiPrefix(upd.DOI).toLowerCase();
      if (target && DOI_RE.test(target) && target !== doiLower) isNotice = true;
      sawCorrection = true;
    } else if (label) {
      sawCorrection = true;
      details.push('record updates another work (update-to)');
    } else incomplete = true;
  }

  if (Array.isArray(relation['is-retracted-by']) && relation['is-retracted-by'].length > 0) {
    const valid = relation['is-retracted-by'].some(r => typeof r?.id === 'string' &&
      DOI_RE.test(stripDoiPrefix(r.id)) && stripDoiPrefix(r.id).toLowerCase() !== doiLower);
    if (valid) {
      sawRetraction = true;
      details.push('relation.is-retracted-by present');
    } else incomplete = true;
  }
  if (title && /^\s*retracted\b/i.test(title)) {
    sawRetraction = true;
    details.push('title carries RETRACTED prefix');
  }

  if (sawRetraction) return { verdict: 'RETRACTED', title, details };
  if (sawConcern) return { verdict: 'EXPRESSION_OF_CONCERN', title, details };
  if (sawCorrection) return { verdict: 'CORRECTION_OR_UPDATE', title, details, isNotice };
  if (incomplete) return { verdict: 'UNAVAILABLE', title, details: ['Incomplete Crossref update metadata'] };
  return { verdict: 'NO_FLAG', title, details: ['No Crossmark retraction or correction notice recorded'] };
}

export function classifyOpenAlex(data: unknown, doiLower: string): { verdict: SourceVerdict; title: string | null; details: string[] } {
  const rec = data as { doi?: unknown; title?: unknown; is_retracted?: unknown; publication_year?: unknown } | null;
  if (typeof rec?.doi !== 'string' || stripDoiPrefix(rec.doi).toLowerCase() !== doiLower) {
    return { verdict: 'NOT_FOUND', title: null, details: ['OpenAlex returned no exact DOI match'] };
  }
  const title = typeof rec.title === 'string' ? rec.title : null;
  if (typeof rec.is_retracted !== 'boolean') return { verdict: 'UNAVAILABLE', title, details: ['OpenAlex flag missing'] };
  if (rec.is_retracted === true) {
    return { verdict: 'RETRACTED', title, details: ['OpenAlex is_retracted=true'] };
  }
  return {
    verdict: 'NO_FLAG',
    title,
    details: [`OpenAlex is_retracted=false (year=${String(rec.publication_year ?? 'unknown')})`],
  };
}

export function classifyEuropePmc(data: unknown, doiLower: string): { verdict: SourceVerdict; title: string | null; details: string[]; isNotice?: boolean } {
  const results = (data as { resultList?: { result?: Array<Record<string, unknown>> } })?.resultList?.result;
  if (!Array.isArray(results) || results.length === 0) {
    return { verdict: 'NOT_FOUND', title: null, details: ['DOI not indexed in Europe PMC (non-biomedical or unindexed)'] };
  }
  const exact = results.find((r) => typeof r?.doi === 'string' && r.doi.trim().toLowerCase() === doiLower);
  if (!exact) {
    return { verdict: 'NOT_FOUND', title: null, details: ['Europe PMC returned no exact DOI match'] };
  }
  const title = typeof exact.title === 'string' ? exact.title : null;
  const pubTypesRaw = (exact.pubTypeList as { pubType?: unknown } | undefined)?.pubType;
  const pubTypes = [exact.pubType, ...(Array.isArray(pubTypesRaw) ? pubTypesRaw : [])]
    .filter((value): value is string => typeof value === 'string' && !!value.trim());
  const details: string[] = [];

  const isRetracted =
    pubTypes.some((t) => /retracted publication/i.test(t)) ||
    exact.isRetracted === 'Y';
  const hasConcern = pubTypes.some((t) => /expression of concern/i.test(t));
  const isNotice = pubTypes.some(t => /\bretraction (?:of publication|notice)\b/i.test(t));
  const hasErratum = pubTypes.some((t) => /\b(?:erratum|corrigendum|corrected and republished)\b/i.test(t));

  if (isRetracted) {
    details.push(`Europe PMC pubType indicates retraction (${pubTypes.join(', ')})`);
    return { verdict: 'RETRACTED', title, details };
  }
  if (hasConcern) {
    details.push(`Europe PMC pubType indicates concern (${pubTypes.join(', ')})`);
    return { verdict: 'EXPRESSION_OF_CONCERN', title, details };
  }
  if (isNotice) return { verdict: 'CORRECTION_OR_UPDATE', title, isNotice, details: ['Europe PMC identifies a retraction notice'] };
  if (hasErratum) {
    details.push(`Europe PMC pubType indicates erratum/correction (${pubTypes.join(', ')})`);
    return { verdict: 'CORRECTION_OR_UPDATE', title, details };
  }
  return {
    verdict: 'NO_FLAG',
    title,
    details: [`Indexed in Europe PMC (${pubTypes.slice(0, 3).join(', ') || 'article'}), no retraction pubType`],
  };
}
