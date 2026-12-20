import { z } from 'zod';
import { ComboBadRequestError, ComboUpstreamError, measureJsonBytes } from '../orchestrator.js';
import type { ComboToolModule } from '../types.js';
import type { SanctionsStore } from '../../tools/china-supplier-audit/sanctions-store.js';

const LEI_RE = /^[A-Z0-9]{18}[0-9]{2}$/;

const InputBaseSchema = z.object({
  lei: z
    .string()
    .regex(/^[A-Z0-9]{20}$/i, 'LEI must be 20 alphanumeric characters')
    .optional()
    .describe('20-character ISO 17442 Legal Entity Identifier (LEI)'),
  entity_name: z
    .string()
    .min(2)
    .max(160)
    .optional()
    .describe('Legal entity name to search in GLEIF if LEI is unknown'),
  claimed_payee_name: z
    .string()
    .min(2)
    .max(160)
    .optional()
    .describe('Optional invoice/payee name claimed by counterparty to compare against official LEI names'),
  include_direct_parent: z
    .boolean()
    .default(true)
    .describe('Whether to follow GLEIF Level-2 direct-parent relationship and screen parent name'),
});

const InputSchema = InputBaseSchema.superRefine((val, ctx) => {
  if (!val.lei && !val.entity_name) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: 'Provide either lei (20 chars) or entity_name.',
    });
  }
});

interface GleifRecord {
  id?: string;
  attributes?: {
    entity?: {
      legalName?: { name?: string };
      otherNames?: Array<{ name?: string; type?: string }>;
      transliteratedOtherNames?: Array<{ name?: string }>;
      legalAddress?: { country?: string; city?: string };
      jurisdiction?: string;
      status?: string;
    };
    registration?: {
      status?: string;
      nextRenewalDate?: string;
      lastUpdateDate?: string;
    };
  };
}

export function normName(s: string): string {
  return s.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

export function sanctionsSnapshotCurrent(store: SanctionsStore, now: number): boolean {
  const age = now - Date.parse(store.syncedAt);
  return Number.isFinite(age) && age >= -86_400_000 && age <= 7 * 86_400_000 &&
    store.totalEntries > 0 && Array.isArray(store.sources) &&
    store.sources.every(source => Number.isSafeInteger(source?.count) && source.count > 0) &&
    ['DHS', 'OFAC'].every(source => store.sources.some(row => row.name?.includes(source))) &&
    store.sources.reduce((sum, row) => sum + row.count, 0) === store.totalEntries;
}

export const gleifEntitySanctionsGraphTool: ComboToolModule<z.infer<typeof InputSchema>> = {
  slug: 'gleif-entity-sanctions-graph',
  routePath: '/v1/combos/gleif-entity-sanctions-graph',
  mcpName: 'gleif_entity_sanctions_graph',
  title: 'GLEIF Legal Entity Lineage, Former Names & Sanctions Cross-Graph',
  titleZh: '跨国法人 LEI 血缘穿透、曾用名与制裁交叉核验',
  group: 'trust-compliance-risk',
  breadth: 'BROAD',
  operator: 'R8_ENTITY_MONEY_GRAPH',
  entityKey: 'company_entity',
  creditsPerCall: 8,
  priceUsd: 0.08,
  upstreamCostCapUsd: 0.01,
  latencyTarget: '400-1800ms',
  openWorldHint: true,
  description:
    'Queries the official GLEIF ISO-17442 LEI registry (CC0) to extract legal status, former/alternative entity names, and Level-2 direct parent, then screens EVERY discovered name and parent against local DHS UFLPA & OFAC SDN sanctions snapshots.',
  cognitiveGap:
    'Screening only a supplier’s current invoice name misses sanctions hits attached to legal former names or direct parent entities.',
  sourcesSummary: ['GLEIF Official LEI API v1 (CC0, $0)', 'Local DHS UFLPA & OFAC SDN Sanctions Snapshot ($0)'],
  tags: ['gleif', 'lei', 'kyb', 'sanctions', 'ofac', 'uflpa', 'compliance', 'entity-lineage'],
  searchKeywords: ['lei', 'gleif', 'kyb', 'sanctions', 'ofac', 'uflpa', 'renamed', 'parent', '法人', '企业更名', '母公司', '制裁', '收款'],
  inputBaseSchema: InputBaseSchema,
  inputSchema: InputSchema,
  inputExample: {
    lei: 'HWUPKR0MPOU8FGXBT394',
    claimed_payee_name: 'Apple Inc.',
    include_direct_parent: true,
  },
  outputExample: {
    verdict: 'ACTIVE_ENTITY_NO_LOCAL_SANCTIONS_HIT',
    lei: 'HWUPKR0MPOU8FGXBT394',
    legal_name: 'Apple Inc.',
    sanctions_hits_count: 0,
  },
  scenarios: [
    {
      taskSlug: 'screen-lei-former-names-and-parent-sanctions',
      title: 'Verify LEI active status, former names & parent against DHS UFLPA/OFAC',
      searchIntentQuery: 'verify legal entity LEI former names and sanctions screening',
      summary: 'Cross-graphs official GLEIF corporate lineage & renames against local federal sanctions lists.',
      payload: { lei: 'HWUPKR0MPOU8FGXBT394', claimed_payee_name: 'Apple Inc.', include_direct_parent: true },
    },
  ],
  async execute(input, ctx) {
    if (!sanctionsSnapshotCurrent(ctx.sanctionsStore, Date.parse(ctx.nowIso()))) {
      throw new ComboUpstreamError('SANCTIONS_SNAPSHOT_UNAVAILABLE', 'Sanctions snapshot is missing, incomplete or stale. Refresh before screening.');
    }
    let record: GleifRecord | null = null;
    let searchCandidateCount = 0;

    if (input.lei) {
      const leiUpper = input.lei.toUpperCase();
      if (!LEI_RE.test(leiUpper)) {
        throw new ComboBadRequestError('INVALID_LEI_FORMAT', `LEI "${leiUpper}" does not match ISO-17442 format.`);
      }
      const res = await ctx.fetchJson(`https://api.gleif.org/api/v1/lei-records/${leiUpper}`, {
        cacheKey: `combo:gleif:lei:${leiUpper}`,
        cacheTtlMs: 6 * 60 * 60 * 1000,
      });
      if (res.status === 404) {
        record = null;
      } else if (!res.ok) {
        throw new ComboUpstreamError('GLEIF_API_UNAVAILABLE', `GLEIF lookup failed (${res.error}). Zero charge applied.`);
      } else {
        record = (res.data as { data?: GleifRecord })?.data ?? null;
        if (record?.id !== leiUpper) {
          throw new ComboUpstreamError('GLEIF_LEI_MISMATCH', 'The returned LEI did not match the request.');
        }
      }
    } else if (input.entity_name) {
      const query = input.entity_name.trim();
      const res = await ctx.fetchJson(
        `https://api.gleif.org/api/v1/lei-records?filter[fulltext]=${encodeURIComponent(query)}&page[size]=5`,
        {
          cacheKey: `combo:gleif:q:${query.toLowerCase()}`,
          cacheTtlMs: 3 * 60 * 60 * 1000,
        },
      );
      if (!res.ok) {
        throw new ComboUpstreamError('GLEIF_SEARCH_UNAVAILABLE', `GLEIF search failed (${res.error}). Zero charge applied.`);
      }
      const page = res.data as { data?: GleifRecord[]; links?: { next?: string | null } };
      const list = page?.data ?? [];
      searchCandidateCount = list.length;
      const targetNorm = normName(query);
      const exact = list.filter(r => targetNorm && normName(r.attributes?.entity?.legalName?.name ?? '') === targetNorm);
      if (exact.length === 1 && !page?.links?.next && LEI_RE.test(exact[0]?.id ?? '')) record = exact[0]!;
    }

    const screenedNames = new Set<string>();
    if (input.entity_name) screenedNames.add(input.entity_name.trim());
    if (input.claimed_payee_name) screenedNames.add(input.claimed_payee_name.trim());

    let parentInfo: { lei: string; legal_name: string | null; status: string | null } | null = null;
    const formerOrOtherNames: Array<{ name: string; type: string }> = [];

    if (record?.id) {
      const ent = record.attributes?.entity;
      if (ent?.legalName?.name) screenedNames.add(ent.legalName.name);
      for (const other of ent?.otherNames ?? []) {
        if (other.name) {
          screenedNames.add(other.name);
          formerOrOtherNames.push({ name: other.name, type: other.type ?? 'OTHER' });
        }
      }
      for (const tr of ent?.transliteratedOtherNames ?? []) {
        if (tr.name) {
          screenedNames.add(tr.name);
          formerOrOtherNames.push({ name: tr.name, type: 'TRANSLITERATED' });
        }
      }

      if (input.include_direct_parent) {
        const parentRes = await ctx.fetchJson(`https://api.gleif.org/api/v1/lei-records/${record.id}/direct-parent`, {
          cacheKey: `combo:gleif:parent:${record.id}`,
          cacheTtlMs: 6 * 60 * 60 * 1000,
        });
        if (parentRes.ok) {
          const pRec = (parentRes.data as { data?: GleifRecord })?.data;
          if (pRec?.id) {
            const pName = pRec.attributes?.entity?.legalName?.name ?? null;
            if (pName) screenedNames.add(pName);
            parentInfo = {
              lei: pRec.id,
              legal_name: pName,
              status: pRec.attributes?.entity?.status ?? null,
            };
          }
        }
      }
    }

    const namesArray = Array.from(screenedNames);
    const sanctionsHits = ctx.sanctionsStore.screen(namesArray);

    const legalName = record?.attributes?.entity?.legalName?.name ?? null;
    const entityStatus = record?.attributes?.entity?.status ?? null;
    const regStatus = record?.attributes?.registration?.status ?? null;

    let payeeNameMatch: 'EXACT_LEGAL_NAME' | 'MATCHES_FORMER_OR_OTHER_NAME' | 'MISMATCH_VERIFY_REBRAND' | 'NOT_PROVIDED' =
      'NOT_PROVIDED';
    if (input.claimed_payee_name && record) {
      const claimNorm = normName(input.claimed_payee_name);
      if (legalName && normName(legalName) === claimNorm) {
        payeeNameMatch = 'EXACT_LEGAL_NAME';
      } else if (formerOrOtherNames.some((n) => normName(n.name) === claimNorm)) {
        payeeNameMatch = 'MATCHES_FORMER_OR_OTHER_NAME';
      } else {
        payeeNameMatch = 'MISMATCH_VERIFY_REBRAND';
      }
    }

    let verdict:
      | 'SANCTIONS_HIT_HOLD_REVIEW'
      | 'AMBIGUOUS_ENTITY_REVIEW'
      | 'ENTITY_NOT_FOUND_IN_GLEIF'
      | 'INACTIVE_OR_LAPSED_ENTITY'
      | 'PAYEE_NAME_MISMATCH_REVIEW'
      | 'ACTIVE_ENTITY_NO_LOCAL_SANCTIONS_HIT';

    if (sanctionsHits.length > 0) {
      verdict = 'SANCTIONS_HIT_HOLD_REVIEW';
    } else if (!record) {
      verdict = searchCandidateCount ? 'AMBIGUOUS_ENTITY_REVIEW' : 'ENTITY_NOT_FOUND_IN_GLEIF';
    } else if (entityStatus !== 'ACTIVE' || (regStatus && !['ISSUED', 'PENDING_TRANSFER'].includes(regStatus))) {
      verdict = 'INACTIVE_OR_LAPSED_ENTITY';
    } else if (payeeNameMatch === 'MISMATCH_VERIFY_REBRAND') {
      verdict = 'PAYEE_NAME_MISMATCH_REVIEW';
    } else {
      verdict = 'ACTIVE_ENTITY_NO_LOCAL_SANCTIONS_HIT';
    }

    const output = {
      verdict,
      lei: record?.id ?? null,
      legal_name: legalName,
      entity_status: entityStatus,
      registration_status: regStatus,
      jurisdiction: record?.attributes?.entity?.jurisdiction ?? null,
      country: record?.attributes?.entity?.legalAddress?.country ?? null,
      city: record?.attributes?.entity?.legalAddress?.city ?? null,
      former_and_other_names: formerOrOtherNames,
      direct_parent: parentInfo,
      payee_name_alignment: payeeNameMatch,
      names_screened_against_sanctions: namesArray,
      sanctions_hits_count: sanctionsHits.length,
      sanctions_hits: sanctionsHits,
      sanctions_snapshot_meta: {
        version: ctx.sanctionsStore.version,
        synced_at: ctx.sanctionsStore.syncedAt,
        total_entries: ctx.sanctionsStore.totalEntries,
      },
      search_candidates_seen: searchCandidateCount,
      refusal_boundary:
        'Verifies GLEIF corporate registration & screens names against local DHS UFLPA / OFAC SDN snapshot only. Never proves bank-account ownership, ultimate beneficial owners beyond Level-2 LEI, or wire-transfer safety.',
      meta: {
        operator: 'R8_ENTITY_MONEY_GRAPH',
        upstream_cost_usd: 0,
        evaluated_at: ctx.nowIso(),
      },
    };

    return {
      output,
      upstreamCostUsd: 0,
      responseBytes: measureJsonBytes(output),
    };
  },
};
