import type { TargetAudience } from '../cn-us-landed-cost/schema.js';

export type ListingViolationCategory = 'EPA_FIFRA' | 'FDA_CLAIM' | 'FTC_CERT_CLAIM' | 'MARKETPLACE_POLICY';

export interface ListingClaimRuleConfig {
  code: string;
  category: ListingViolationCategory;
  severity: 'LOW' | 'MEDIUM' | 'HIGH';
  pattern: string;
  rule_citation: string;
  safe_rewrite: string;
  require_non_us_origin?: boolean;
  require_adult_collectible?: boolean;
}

export interface Prop65MaterialRuleConfig {
  material_key: string;
  label: string;
  pattern: string;
  chemical_name: string;
  endpoint: string;
  notice_frequency: 'MEDIUM' | 'HIGH' | 'VERY_HIGH';
  oehha_short_form: string;
}

export interface ListingComplianceRules {
  version: string;
  effective_as_of: string;
  oehha_short_form_rule_note: string;
  claim_rules: ListingClaimRuleConfig[];
  prop65_bounty_materials: Prop65MaterialRuleConfig[];
}

export interface CompiledListingComplianceRules {
  raw: ListingComplianceRules;
  claimRules: Array<ListingClaimRuleConfig & { regex: RegExp }>;
  prop65Rules: Array<Prop65MaterialRuleConfig & { regex: RegExp }>;
}

export interface ListingCopyViolation {
  code: string;
  category: ListingViolationCategory;
  severity: 'LOW' | 'MEDIUM' | 'HIGH';
  field: string;
  matched_phrase: string;
  rule_citation: string;
  safe_rewrite: string;
}

export interface Prop65ExposureSummary {
  ca_targeted: boolean;
  risk_level: 'LOW' | 'MEDIUM' | 'HIGH';
  matched_materials: string[];
  named_chemicals: string[];
  oehha_short_form_warning: string | null;
  oehha_rule_note: string | null;
}

export interface ListingCopyAuditOutput {
  audited: boolean;
  fields_scanned: string[];
  verdict: 'PASS' | 'REWRITE_BEFORE_LISTING' | 'BLOCK_HIGH_RISK_CLAIMS';
  violation_count: number;
  violations: ListingCopyViolation[];
  prop65_exposure: Prop65ExposureSummary;
}

export function compileListingComplianceRules(raw: ListingComplianceRules): CompiledListingComplianceRules {
  return {
    raw,
    claimRules: raw.claim_rules.map((r) => ({
      ...r,
      regex: new RegExp(r.pattern, 'gi'),
    })),
    prop65Rules: raw.prop65_bounty_materials.map((m) => ({
      ...m,
      regex: new RegExp(m.pattern, 'gi'),
    })),
  };
}

// Only suppress a local denial. A subsequent affirmative claim must still be screened.
export function affirmative(text: string, rule: RegExp, checkFreeSuffix = true): string | undefined {
  const normalized = text.normalize('NFKC').replace(/[‐‑‒–—]/g, '-').replace(/[’]/g, "'");
  for (const match of normalized.matchAll(rule)) {
    const start = match.index;
    const before = normalized.slice(Math.max(0, start - 60), start);
    const after = normalized.slice(start + match[0].length, start + match[0].length + 10);
    if (/\b(?:not|never|no|without|free (?:from|of)|doesn't|isn't|cannot|can't)\s+(?:(?:a|an|for|any|contain|include|intended to|intended for)\s+)?$/i.test(before)) continue;
    if (checkFreeSuffix && /^[- ]free\b/i.test(after)) continue;
    return match[0];
  }
  return undefined;
}

export function evaluateListingCopyCompliance(params: {
  productDescription: string;
  listingTitle?: string;
  bulletPoints?: string[];
  aPlusText?: string;
  bomMaterials?: string[];
  originCountry: string;
  targetAudience: TargetAudience;
  targetStates: string[];
  compiled: CompiledListingComplianceRules;
}): ListingCopyAuditOutput {
  const {
    productDescription,
    listingTitle,
    bulletPoints,
    aPlusText,
    bomMaterials,
    originCountry,
    targetAudience,
    targetStates,
    compiled,
  } = params;

  const textSegments: Array<{ field: string; text: string }> = [
    { field: 'product_description', text: productDescription },
  ];
  if (listingTitle) textSegments.push({ field: 'listing_title', text: listingTitle });
  if (bulletPoints && bulletPoints.length > 0) {
    bulletPoints.forEach((b, idx) => {
      if (b.trim()) textSegments.push({ field: `bullet_points[${idx}]`, text: b });
    });
  }
  if (aPlusText) textSegments.push({ field: 'a_plus_text', text: aPlusText });

  const fieldsScanned = Array.from(
    new Set([
      ...textSegments.map((s) => (s.field.startsWith('bullet_points') ? 'bullet_points' : s.field)),
      ...(bomMaterials && bomMaterials.length > 0 ? ['bom_materials'] : []),
    ]),
  );

  const isNonUsOrigin = originCountry.toUpperCase() !== 'US';
  const violations: ListingCopyViolation[] = [];
  const seenCodes = new Set<string>();

  for (const seg of textSegments) {
    for (const rule of compiled.claimRules) {
      if (rule.require_non_us_origin && !isNonUsOrigin) continue;
      if (rule.require_adult_collectible && targetAudience !== 'adult_collectible_14plus') continue;

      if (seenCodes.has(rule.code)) continue;
      const match = affirmative(seg.text, rule.regex, false);
      if (!match) continue;
      seenCodes.add(rule.code);

      violations.push({
        code: rule.code,
        category: rule.category,
        severity: rule.severity,
        field: seg.field,
        matched_phrase: match.trim().slice(0, 60),
        rule_citation: rule.rule_citation,
        safe_rewrite: rule.safe_rewrite,
      });
    }
  }
  violations.sort((a, b) => Number(b.severity === 'HIGH') - Number(a.severity === 'HIGH'));

  // California Prop 65 bounty-litigation material check (CA OAG 60-Day Notice patterns + OEHHA 2025-2028 short-form rule)
  const caTargeted = targetStates.some((s) => s.toUpperCase() === 'CA');
  const materialCorpus = [
    productDescription,
    listingTitle ?? '',
    aPlusText ?? '',
    ...(bulletPoints ?? []),
    ...(bomMaterials ?? []),
  ].join(' | ');

  const matchedMaterials: string[] = [];
  const namedChemicals: string[] = [];
  let prop65Risk: 'LOW' | 'MEDIUM' | 'HIGH' = 'LOW';
  let topShortForm: string | null = null;

  if (caTargeted) {
    for (const mat of compiled.prop65Rules) {
      if (affirmative(materialCorpus, mat.regex)) {
        matchedMaterials.push(mat.label);
        if (!namedChemicals.includes(mat.chemical_name)) {
          namedChemicals.push(mat.chemical_name);
        }
        if (!topShortForm) {
          topShortForm = mat.oehha_short_form;
        }
        if (mat.notice_frequency === 'VERY_HIGH') {
          prop65Risk = 'HIGH';
        } else if (mat.notice_frequency === 'HIGH' && prop65Risk !== 'HIGH') {
          prop65Risk = 'HIGH';
        } else if (prop65Risk === 'LOW') {
          prop65Risk = 'MEDIUM';
        }
      }
    }
  }

  const hasHighViolation = violations.some((v) => v.severity === 'HIGH');
  const verdict: ListingCopyAuditOutput['verdict'] = hasHighViolation
    ? 'BLOCK_HIGH_RISK_CLAIMS'
    : violations.length > 0 || prop65Risk === 'HIGH'
      ? 'REWRITE_BEFORE_LISTING'
      : 'PASS';

  return {
    audited: true,
    fields_scanned: fieldsScanned,
    verdict,
    violation_count: violations.length,
    violations,
    prop65_exposure: {
      ca_targeted: caTargeted,
      risk_level: prop65Risk,
      matched_materials: matchedMaterials.slice(0, 5),
      named_chemicals: namedChemicals.slice(0, 4),
      oehha_short_form_warning: topShortForm,
      oehha_rule_note: matchedMaterials.length > 0 ? compiled.raw.oehha_short_form_rule_note : null,
    },
  };
}
