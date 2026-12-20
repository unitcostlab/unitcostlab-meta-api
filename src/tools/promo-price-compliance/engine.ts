import { releaseGate } from '../../core/release-gate.js';
import {
  daysBetweenIsoDates,
  evaluateTemporalRule,
  resolveAsOfDate,
  subtractDaysFromIsoDate,
  type TemporalRuleMeta,
} from '../../core/temporal-rules.js';
import { priceMath } from './arithmetic.js';
import type {
  PromoComplianceFinding as Finding,
  PromoJurisdiction,
  PromoPriceComplianceInput as Input,
  PromoPriceComplianceOutput as Output,
} from './schema.js';
import { priceWindow, selectHistory, shiftMonths } from './timeline.js';

export interface PromoJurisdictionRule {
  name: string;
  regime: 'EU_OMNIBUS' | 'UK_DMCC' | 'US_FTC' | 'US_CA_17501';
  effective_from: string;
  citation: string;
  source_url: string;
  lookback_days?: number;
  lookback_months?: number;
  enforces_aldi_sud_discount_base: boolean;
  progressive?: 'COUNTRY_REQUIRED' | 'CONTINUOUS' | 'DEFINED_PERIOD' | 'THREE_MONTHS' | 'THIRTY_DAYS' | 'ROLLING';
  new_product?: 'VERIFY' | 'MIN_SEVEN_DAYS' | 'SHOW_PERIOD' | 'SINCE_LAUNCH';
  perishable?: 'VERIFY' | 'DISCLOSED_EXPIRY' | 'CHECK_EXCEPTION' | 'EXCLUDE_EXPIRY' | 'BEFORE_FIRST_REDUCTION';
  applies_to_services_or_digital: boolean;
}

export interface PromoTemporalAlertRule extends TemporalRuleMeta {
  code: string;
}

export interface PromoPriceRules {
  version: string;
  effective_as_of: string;
  source_note: string;
  temporal_alerts: PromoTemporalAlertRule[];
  jurisdictions: Record<PromoJurisdiction, PromoJurisdictionRule>;
}

type Effect = 'INFO' | 'REVIEW' | 'BLOCK';
type RecordFinding = (
  code: string, effect: Effect, message: string, severity?: Finding['severity'], citation?: string,
) => void;

function outsideScope(input: Input, rule: PromoJurisdictionRule): string | null {
  if (input.offer_type === 'rrp_comparison') {
    return 'Verify a genuine RRP comparison separately. A disguised former-price reduction requires a new check.';
  }
  if (rule.regime !== 'EU_OMNIBUS') return null;
  if (!rule.applies_to_services_or_digital &&
      (input.product_type === 'service' || input.product_type === 'digital_content_or_service')) {
    return 'Outside the goods price-reduction rule. Check general misleading-pricing rules.';
  }
  if (input.is_personalized_or_loyalty_only && input.offer_type !== 'sitewide_promo_code') {
    return 'Verify genuine personalisation. Widely available loyalty discounts remain in scope.';
  }
  if (input.product_type === 'perishable_goods') {
    if (rule.perishable === 'DISCLOSED_EXPIRY' && input.expiry_clearance_disclosed !== false) {
      return 'Exemption requires imminent spoilage or expiry identified to consumers. Confirm expiry_clearance_disclosed.';
    }
    if (rule.perishable === 'CHECK_EXCEPTION') {
      return 'Verify eligibility under the national rapid-deterioration exception before using another price basis.';
    }
  }
  return null;
}

function subscriptionAlerts(input: Input, rules: PromoPriceRules, asOf: string): Output['temporal_alerts'] {
  if (input.offer_type !== 'subscription_intro' || !input.jurisdiction.startsWith('US_')) return [];
  return rules.temporal_alerts.map(alert => {
    const status = evaluateTemporalRule(alert, asOf).status;
    const vacated = status === 'VACATED_OR_REPEALED';
    return {
      code: alert.code,
      status,
      superseded_by: vacated ? alert.superseded_by ?? null : null,
      note: vacated ? alert.status_note ?? '' : 'Check separate commencement and enforcement dates for each provision.',
    };
  });
}

/** Choose a supported anchor before doing discount arithmetic. Never iterate over a caller-supplied date span. */
function campaign(
  input: Input, rule: PromoJurisdictionRule, selected: ReturnType<typeof selectHistory>,
  asOf: string, record: RecordFinding,
) {
  const start = input.progressive_campaign_start_date;
  const day = input.promo_start_date;
  if (!input.is_progressive_reduction || start === day) return;
  if (rule.progressive === 'ROLLING') {
    record('MEMBER_STATE_PROGRESSIVE_REDUCTION_DISALLOWED', 'INFO', 'Use the rolling low at each reduction.');
    return;
  }
  if (rule.progressive === 'COUNTRY_REQUIRED') {
    record('PROGRESSIVE_REDUCTION_MEMBER_STATE_VERIFY', 'REVIEW', 'Choose the country.');
    return;
  }
  if (!start || start < rule.effective_from) {
    record('PROGRESSIVE_START_UNVERIFIED', 'REVIEW', 'Supply a first reduction within the rule period.');
    return;
  }
  if (rule.progressive === 'DEFINED_PERIOD' && !input.progressive_campaign_end_date) {
    // Legacy code refers to this unsupported freeze, never to a blanket ban in France.
    record('MEMBER_STATE_PROGRESSIVE_REDUCTION_DISALLOWED', 'REVIEW',
      'Rolling estimate. Confirm French campaign end.');
    return;
  }
  if ((rule.progressive === 'THREE_MONTHS' && day >= shiftMonths(start, 3)) ||
      (rule.progressive === 'THIRTY_DAYS' && daysBetweenIsoDates(start, day) >= 30)) {
    record('PROGRESSIVE_LIMIT_EXPIRED', 'INFO', 'Limit reached. Use rolling low.');
    return;
  }
  const steps = selected.rows.filter(row => row.date >= start);
  const first = steps[0];
  if (!first || first.date !== start || steps.some(step => !step.is_promo)) {
    record('PROGRESSIVE_CONTINUITY_UNVERIFIED', 'REVIEW', 'Supply all promotion steps.');
    return;
  }
  const preStart = subtractDaysFromIsoDate(start, 30);
  const prior = priceWindow(input, selected, preStart, subtractDaysFromIsoDate(start, 1), asOf);
  const rises = steps.some((step, i) => i > 0 && step.price > steps[i - 1]!.price);
  if (rises || (prior.low !== null && first.price >= prior.low)) {
    record('PROGRESSIVE_CHAIN_BROKEN', 'INFO', 'Interrupted. Using rolling low.');
    return;
  }
  const previous = steps.at(-1)!.price;
  if (input.promo_price >= previous) {
    record('PROGRESSIVE_STEP_NOT_LOWER', 'INFO', 'A further reduction must be below ' + previous + '.');
    // A lower replacement price can reactivate the frozen anchor. Do not price that option on the rolling low.
    return { retry: { previous, prior } };
  }
  if (input.history_mode !== 'complete_changes' || asOf < subtractDaysFromIsoDate(day, 1)) {
    record('PROGRESSIVE_CONTINUITY_UNVERIFIED', 'REVIEW', 'Verify all changes through yesterday.');
  }
  record('PROGRESSIVE_REDUCTION_ANCHOR_APPLIED', 'INFO', 'Window before ' + start + '.');
  return { start };
}

function formerPriceAudit(
  input: Input, facts: ReturnType<typeof priceWindow>, selected: ReturnType<typeof selectHistory>,
  math: ReturnType<typeof priceMath>, record: RecordFinding,
): NonNullable<Output['reference_audit']> {
  const ca = input.jurisdiction === 'US_CA';
  const reference = input.claimed_reference_price;
  const from = reference === undefined ? null : math.compare(reference);
  // A price observed intraday may differ from that day's low. For change logs count days in force.
  const matchingDays = input.history_mode === 'complete_changes'
    ? facts.prices.filter(price => price === reference).length
    : new Set(selected.rows.filter(row => row.price === reference &&
      row.date >= facts.audit.window_start_date && row.date <= facts.audit.window_end_date).map(row => row.date)).size;
  const disclosed = input.disclosed_former_price_date;
  const disclosedMatch = disclosed && disclosed <= (input.as_of_date ?? input.promo_start_date) &&
    (input.history_mode === 'complete_changes'
      ? selected.rows.findLast(row => row.date <= disclosed)?.price === reference
      : selected.rows.some(row => row.date === disclosed && row.price === reference));
  if (from && !from.cheaper) {
    record('NO_GENUINE_PRICE_REDUCTION', 'BLOCK', 'Offer is not below its claimed former price.', 'HIGH');
  } else if (from && (from.pctOver || from.amountOver)) {
    record('CLAIMED_DISCOUNT_MATH_MISMATCH', 'BLOCK', 'Claimed savings exceed the former-price calculation.', 'HIGH');
  }
  if (reference !== undefined && !matchingDays && !disclosed) {
    if (facts.highest !== null && reference > facts.highest) {
      record(ca ? 'US_CA_17501_INFLATED_FORMER_PRICE' : 'FICTITIOUS_REFERENCE_PRICE_RISK',
        'REVIEW', 'Reference exceeds all channel observations. Verify independent evidence.', 'HIGH');
    }
    // Preserve the existing code. The actual CA window is three calendar months, not 90 days.
    record(ca ? 'US_CA_90DAY_PREVAILING_PRICE_GAP' : 'REFERENCE_PRICE_UNSUBSTANTIATED_IN_WINDOW', 'REVIEW',
      ca ? 'Show local prevalence within three months or disclose the exact date it prevailed.'
        : 'No recorded reference match in the screening window. Request offer records.', 'HIGH');
  } else {
    record(ca ? 'LOCAL_PREVAILING_PRICE_REVIEW' : 'GENUINE_FORMER_PRICE_REVIEW', 'REVIEW',
      ca ? 'Verify local market prevalence and any exact-date disclosure independently.'
        : 'Confirm a genuine, sustained public offer and the overall ad presentation.');
  }
  return {
    window_type: ca ? 'THREE_CALENDAR_MONTHS' : 'SCREEN_ONLY',
    matching_days: matchingDays,
    observed_low: facts.low,
    discount_pct_from_claimed_price: from?.pct ?? null,
    savings_from_claimed_price: from?.amount ?? null,
    ...(disclosed ? { disclosed_date_match: Boolean(disclosedMatch) } : {}),
  };
}

type Assessment = Omit<Output, 'meta' | 'disclaimer'> & { as_of_date: string };

export function evaluatePromoPriceCompliance(input: Input, rules: PromoPriceRules): Assessment {
  const asOf = resolveAsOfDate(input.as_of_date ?? input.promo_start_date);
  const selected = selectHistory(input, asOf);
  const ad = assessClaim(input, rules, asOf, selected);
  const page = input.landing_snapshot;
  if (!page) return ad;

  // The two surfaces share the same offer history, never the claims displayed on them.
  // A new price would also require a new observed page, so do not offer an ad-only price change.
  delete ad.compliant_display_payload.keep_discount_patch;
  const mismatch = page.currency !== input.currency ? 'LANDING_CURRENCY_MISMATCH'
    : page.actual_price !== input.promo_price ? 'LANDING_PRICE_MISMATCH' : undefined;
  const observed = mismatch ? undefined : assessClaim({
    ...input, landing_snapshot: undefined, disclosed_former_price_date: undefined,
    claimed_reference_price: page.displayed_reference_price,
    claimed_discount_pct: page.displayed_discount_pct,
    claimed_discount_amount: page.displayed_discount_amount,
  }, rules, asOf, selected);
  const pageGate = observed?.release_gate ?? releaseGate('BLOCK', [mismatch!]);
  const repair = observed?.compliant_display_payload.keep_price_patch;
  const adGate = ad.release_gate;
  ad.landing_audit = {
    ad_decision: adGate.decision, release_gate: pageGate,
    ...(repair ? { keep_price_patch: {
      actual_price: page.actual_price, currency: page.currency,
      displayed_reference_price: repair.claimed_reference_price,
      displayed_discount_pct: repair.claimed_discount_pct,
      displayed_discount_amount: repair.claimed_discount_amount,
    } } : {}),
  };
  if (pageGate.decision === 'PASS') return ad;
  const blocked = pageGate.decision === 'BLOCK';
  const code = mismatch ?? (blocked ? 'LANDING_CLAIM_BLOCKED' : 'LANDING_CLAIM_REVIEW');
  ad.release_gate = releaseGate(blocked || adGate.decision === 'BLOCK' ? 'BLOCK' : 'REVIEW', [...adGate.reason_codes, code]);
  ad.compliant_display_payload.can_advertise_price_reduction = false;
  if (blocked) {
    ad.verdict = 'NON_COMPLIANT';
    ad.risk_level = 'CRITICAL';
  } else if (ad.risk_level === 'LOW') {
    ad.risk_level = 'MEDIUM';
  }
  ad.findings.push({
    code, severity: blocked ? 'CRITICAL' : 'MEDIUM', citation: 'Offer consistency',
    message: mismatch ? 'Confirm the same offer, price and currency.' : 'Check landing_audit before publishing.',
  });
  return ad;
}

function assessClaim(input: Input, rules: PromoPriceRules, asOf: string, selected: ReturnType<typeof selectHistory>): Assessment {
  const day = input.promo_start_date;
  const rule = rules.jurisdictions[input.jurisdiction];
  const eu = rule.regime === 'EU_OMNIBUS';
  const findings: Finding[] = [];
  const blocks: string[] = [];
  const reviews: string[] = [];
  const record: RecordFinding = (code, effect, message, severity, citation = rule.citation) => {
    if (effect === 'BLOCK') blocks.push(code);
    if (effect === 'REVIEW') reviews.push(code);
    findings.push({
      code, message, citation,
      severity: severity ?? (effect === 'BLOCK' ? 'CRITICAL' : effect === 'REVIEW' ? 'MEDIUM' : 'INFO'),
    });
  };
  const inactive = asOf < rule.effective_from || day < rule.effective_from;
  const exempt = inactive ? 'Outside the covered rule period beginning ' + rule.effective_from + '.' : outsideScope(input, rule);
  const inScope = !exempt;
  const perish = eu && input.product_type === 'perishable_goods';
  const beforeFirst = perish && rule.perishable === 'BEFORE_FIRST_REDUCTION';
  if (exempt) {
    record(inactive ? 'RULE_NOT_YET_ACTIVE' : 'STATUTORY_SCOPE_EXEMPTION', 'REVIEW', exempt);
  } else {
    if (selected.counts.ambiguous_points) {
      record('AMBIGUOUS_PRICE_IDENTITY', 'REVIEW', 'Label missing feed identities.');
    }
    if (selected.counts.ignored_other_channel_points) {
      record('CROSS_CHANNEL_PRICES_ISOLATED', 'INFO', 'Other channels excluded.');
    }
    if (perish && rule.perishable === 'VERIFY') {
      record('PERISHABLE_RULE_REVIEW', 'REVIEW', 'Verify national perishables rule.');
    }
  }

  const plan = inScope && eu && !beforeFirst ? campaign(input, rule, selected, asOf, record) : undefined;
  const frozen = plan?.start;
  const anchor = frozen ?? (beforeFirst && input.is_progressive_reduction ? input.progressive_campaign_start_date : undefined) ?? day;
  const end = subtractDaysFromIsoDate(anchor, 1);
  let start = beforeFirst ? end : rule.lookback_months
    ? shiftMonths(anchor, -rule.lookback_months)
    : subtractDaysFromIsoDate(anchor, rule.lookback_days ?? 30);
  const lookback = daysBetweenIsoDates(start, anchor);
  const short = Boolean(inScope && eu && input.product_launch_date && input.product_launch_date > start);
  if (short && input.product_launch_date) {
    start = input.product_launch_date;
    const age = daysBetweenIsoDates(start, anchor);
    const review = rule.new_product === 'VERIFY' || (rule.new_product === 'MIN_SEVEN_DAYS' && age < 7);
    record('SHORT_MARKET_HISTORY_UNDER_LOOKBACK', review ? 'REVIEW' : 'INFO',
      review ? (rule.new_product === 'MIN_SEVEN_DAYS' ? 'Belgium requires at least seven days.' : 'Verify launch rule.')
        : 'Since launch, ' + age + ' days.');
  }
  if (inScope && beforeFirst && ((input.is_progressive_reduction && !input.progressive_campaign_start_date) ||
      input.history_mode !== 'complete_changes')) {
    record('FIRST_REDUCTION_PRICE_UNVERIFIED', 'REVIEW', 'Verify the price immediately before the first reduction.');
  }
  const facts = priceWindow(input, selected, start, end, asOf);
  const { low, lowDate, audit } = facts;
  if (inScope && low === null) {
    record('INSUFFICIENT_CHANNEL_PRICE_HISTORY', 'REVIEW', 'Supply comparable prices for the indicated window.', 'HIGH');
  } else if (inScope && eu && (audit.first_missing_date || input.history_mode === 'observations')) {
    record('INCOMPLETE_PRICE_WINDOW', 'REVIEW', 'Supply all daily lows or all changes.');
  }
  if (inScope && facts.excludedDays) {
    record('ES_EXPIRY_CLEARANCE_EXCLUDED', 'INFO', 'Qualifying food-waste markdowns excluded.');
  }
  const math = priceMath(input);
  const candidate = inScope && eu && low !== null ? math.compare(low) : null;
  const reference = input.claimed_reference_price;
  const aldi = rule.enforces_aldi_sud_discount_base && day >= '2024-09-26' && asOf >= '2024-09-26' && !beforeFirst;
  const referenceAudit = inScope && !eu ? formerPriceAudit(input, facts, selected, math, record) : undefined;
  const reliable = inScope && eu && !reviews.length && low !== null;
  if (candidate && low !== null) {
    // A partial history bounds the true minimum from above. It can refute an inflated claim,
    // never establish a lower reference, substantiate an exemption or justify publication.
    const uncertainBasis = reviews.some(code => code !== 'INCOMPLETE_PRICE_WINDOW' && code !== 'AMBIGUOUS_PRICE_IDENTITY');
    const excessEffect = uncertainBasis ? 'REVIEW' : 'BLOCK';
    const cite = aldi ? 'C-330/23 ¶27' : rule.citation;
    if (!candidate.cheaper) {
      record('PROMO_NOT_LOWER_THAN_PRIOR_30D_LOWEST', excessEffect, 'Offer must beat prior price.', 'CRITICAL', cite);
    }
    if (reference === undefined) {
      record('PRIOR_PRICE_DISCLOSURE_REQUIRED', 'REVIEW', 'Include the applicable prior price with the offer.');
    } else if (reference !== low) {
      const above = reference > low;
      record('EU_OMNIBUS_PRIOR_PRICE_MISMATCH', above || reliable ? excessEffect : 'REVIEW',
        'Prior price mismatch.', above ? 'CRITICAL' : 'HIGH');
    }
    if (candidate.pctOver) {
      record(aldi ? 'CJEU_ALDI_SUD_DISCOUNT_BASE_VIOLATION' : 'DISCOUNT_PERCENT_OVERSTATED',
        excessEffect, 'Percent exceeds cap.', 'CRITICAL', cite);
    }
    if (candidate.amountOver) {
      record(aldi ? 'CJEU_ALDI_SUD_AMOUNT_OVERSTATEMENT' : 'DISCOUNT_AMOUNT_OVERSTATED',
        excessEffect, 'Savings exceed cap.', 'CRITICAL', cite);
    }
  }
  if (inScope && eu && reference !== undefined && !blocks.length) {
    const submitted = math.compare(reference);
    if (!submitted.cheaper || submitted.pctOver || submitted.amountOver) {
      record('CLAIMED_DISCOUNT_MATH_MISMATCH', 'BLOCK', 'Ad prices contradict savings.', 'HIGH');
    } else if (submitted.understated && reliable) {
      record('CLAIMED_SAVINGS_INCONSISTENT', 'REVIEW', 'Confirm the lower savings claim or use the calculated value.');
    }
  }

  const gate = releaseGate(blocks.length ? 'BLOCK' : reviews.length ? 'REVIEW' : 'PASS', [...blocks, ...reviews]);
  const critical = findings.some(finding => finding.severity === 'CRITICAL');
  const high = findings.some(finding => finding.severity === 'HIGH');
  const risk = critical ? 'CRITICAL' : high ? 'HIGH' : reviews.length ? 'MEDIUM' : 'LOW';
  const verdict = exempt ? 'EXEMPT_OR_OUT_OF_SCOPE' : !blocks.length && low === null ? 'INSUFFICIENT_HISTORY'
    : critical || high ? 'NON_COMPLIANT' : reviews.length && !frozen ? 'INSUFFICIENT_HISTORY' : 'COMPLIANT';
  const basis = exempt ? 'OUT_OF_SCOPE' : !eu ? 'FORMER_PRICE' : beforeFirst ? 'BEFORE_FIRST_REDUCTION'
    : frozen ? 'PRE_CAMPAIGN_LOW' : short ? 'SINCE_LAUNCH_LOW' : 'ROLLING_LOW';
  const period = beforeFirst ? 'Before first reduction' : (frozen ? 'Pre-campaign' : 'Prior') + ' ' + audit.required_days + '-day low';
  const copy = reliable && low !== null && candidate?.cheaper
    ? 'Now ' + math.money(input.promo_price) + '. ' + period + ' ' + math.money(low) + '. Save ' + math.money(candidate.amount) + '.'
    : 'Show ' + math.money(input.promo_price) + ' alone pending review.';
  const patch = reliable && low !== null && gate.decision !== 'PASS'
    ? math.patches(low, gate.decision === 'BLOCK' && basis === 'ROLLING_LOW' &&
        !input.is_progressive_reduction ? facts.prices : undefined)
    : {};
  if (plan?.retry && patch.keep_discount_patch) {
    const { previous, prior } = plan.retry;
    const option = input.history_mode === 'complete_changes' && prior.audit.history_complete && prior.low !== null
      ? math.patches(prior.low).keep_discount_patch : undefined;
    if (option && option.promo_price < previous) patch.keep_discount_patch = option;
    else delete patch.keep_discount_patch;
  }
  return {
    as_of_date: asOf,
    verdict,
    release_gate: gate,
    risk_level: risk,
    regime_summary: {
      jurisdiction: input.jurisdiction,
      jurisdiction_name: rule.name,
      regime: rule.regime,
      citation: rule.citation,
      source_url: rule.source_url,
      lookback_days: lookback,
      aldi_sud_discount_base_enforced: inScope && aldi,
      scope_status: inScope ? 'IN_SCOPE' : 'EXEMPT_OR_OUT_OF_SCOPE',
      scope_reason: exempt ?? (eu ? 'Price reduction announcement.' : 'Former-price evidence screen. No statutory low.'),
    },
    channel_audit: audit,
    price_math: {
      currency: input.currency,
      promo_price: input.promo_price,
      basis,
      statutory_prior_lowest_price: candidate && !beforeFirst ? low : null,
      statutory_prior_lowest_date: candidate && !beforeFirst ? lowDate : null,
      highest_price_in_window: facts.highest,
      max_legal_discount_pct: candidate?.pct ?? null,
      max_legal_discount_amount: candidate?.amount ?? null,
      claimed_reference_price: reference ?? null,
      claimed_discount_pct: input.claimed_discount_pct ?? null,
      claimed_discount_amount: input.claimed_discount_amount ?? null,
      discount_pct_overstatement: candidate?.pctOver ?? null,
    },
    ...(referenceAudit ? { reference_audit: referenceAudit } : {}),
    compliant_display_payload: {
      can_advertise_price_reduction: gate.decision === 'PASS',
      recommended_reference_price: reliable ? low : null,
      recommended_max_discount_pct: reliable ? candidate?.pct ?? null : null,
      recommended_max_discount_amount: reliable ? candidate?.amount ?? null : null,
      copy_guidance: copy,
      ...patch,
    },
    findings,
    temporal_alerts: subscriptionAlerts(input, rules, asOf),
  };
}
