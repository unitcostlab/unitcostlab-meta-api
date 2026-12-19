import {
  daysBetweenIsoDates,
  evaluateTemporalRule,
  resolveAsOfDate,
  subtractDaysFromIsoDate,
  type TemporalRuleMeta,
} from '../../core/temporal-rules.js';
import type {
  PromoComplianceFinding,
  PromoJurisdiction,
  PromoPriceComplianceInput,
  PromoPriceComplianceOutput,
} from './schema.js';

export interface PromoJurisdictionRule {
  name: string;
  regime: 'EU_OMNIBUS' | 'UK_DMCC' | 'US_FTC' | 'US_CA_17501';
  effective_from: string;
  citation: string;
  lookback_days: number;
  enforces_aldi_sud_discount_base: boolean;
  allows_progressive_reduction_anchor: boolean | null;
  short_history_rule: string;
  perishable_exempt: boolean;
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

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export function evaluatePromoPriceCompliance(
  input: PromoPriceComplianceInput,
  rules: PromoPriceRules,
): Omit<PromoPriceComplianceOutput, 'meta' | 'disclaimer'> & { as_of_date: string } {
  const asOfDate = resolveAsOfDate(input.as_of_date ?? input.promo_start_date);
  const rule = rules.jurisdictions[input.jurisdiction];
  const findings: PromoComplianceFinding[] = [];
  const temporalAlerts: PromoPriceComplianceOutput['temporal_alerts'] = [];

  // Emit FTC 2024 vacated Negative Option alert when evaluating US subscription intro promos
  if (
    input.offer_type === 'subscription_intro' &&
    (input.jurisdiction === 'US_FEDERAL' || input.jurisdiction === 'US_CA' || input.jurisdiction === 'US_NY')
  ) {
    for (const alert of rules.temporal_alerts) {
      if (alert.code === 'FTC_2024_NEGATIVE_OPTION_VACATED') {
        const evalRes = evaluateTemporalRule(alert, asOfDate);
        temporalAlerts.push({
          code: alert.code,
          status: evalRes.status,
          superseded_by: evalRes.superseded_by,
          note: evalRes.note ?? '',
        });
      }
    }
  }

  // Channel isolation: strictly keep points matching channel_id (or unlabeled channel_id)
  const normalizedTargetChannel = input.channel_id.trim().toLowerCase();
  const matchingChannelHistory = input.price_history.filter(
    (pt) => !pt.channel_id || pt.channel_id.trim().toLowerCase() === normalizedTargetChannel,
  );
  const ignoredOtherChannelPoints = input.price_history.length - matchingChannelHistory.length;

  // Determine statutory lookback anchor date
  let anchorEndDate = subtractDaysFromIsoDate(input.promo_start_date, 1);
  let windowStartDate = subtractDaysFromIsoDate(input.promo_start_date, rule.lookback_days);

  if (input.is_progressive_reduction) {
    if (rule.regime === 'EU_OMNIBUS' && rule.allows_progressive_reduction_anchor === false) {
      findings.push({
        code: 'MEMBER_STATE_PROGRESSIVE_REDUCTION_DISALLOWED',
        severity: 'HIGH',
        citation: rule.citation,
        message: `${rule.name} does not permit freezing the pre-campaign price across general progressive reductions; rolling 30-day prior lowest price still applies.`,
      });
    } else if (rule.regime === 'EU_OMNIBUS' && rule.allows_progressive_reduction_anchor === null) {
      findings.push({
        code: 'PROGRESSIVE_REDUCTION_MEMBER_STATE_VERIFY',
        severity: 'MEDIUM',
        citation: rule.citation,
        message:
          'Progressive reduction derogation (Art. 6a(4)) varies by EU Member State (allowed in DE/NL/IT/ES/BE; disallowed in FR/PL). Select a specific country jurisdiction.',
      });
    } else if (
      rule.regime === 'EU_OMNIBUS' &&
      rule.allows_progressive_reduction_anchor === true &&
      input.progressive_campaign_start_date
    ) {
      anchorEndDate = subtractDaysFromIsoDate(input.progressive_campaign_start_date, 1);
      windowStartDate = subtractDaysFromIsoDate(input.progressive_campaign_start_date, rule.lookback_days);
      findings.push({
        code: 'PROGRESSIVE_REDUCTION_ANCHOR_APPLIED',
        severity: 'INFO',
        citation: rule.citation,
        message: `${rule.name} permits uninterrupted progressive reduction anchored to the 30-day window preceding ${input.progressive_campaign_start_date}.`,
      });
    }
  }

  // Check scope exemptions BEFORE price violations
  let scopeStatus: 'IN_SCOPE' | 'EXEMPT_OR_OUT_OF_SCOPE' = 'IN_SCOPE';
  let scopeReason = `${rule.name} price reduction transparency rules apply to this offer.`;

  if (rule.regime === 'EU_OMNIBUS') {
    if (!rule.applies_to_services_or_digital && (input.product_type === 'service' || input.product_type === 'digital_content_or_service')) {
      scopeStatus = 'EXEMPT_OR_OUT_OF_SCOPE';
      scopeReason = `${rule.name} Art. 6a applies to tangible goods only (excluded for ${input.product_type}); general UCPD misleading-price prohibitions still apply.`;
    } else if (rule.perishable_exempt && input.product_type === 'perishable_goods') {
      scopeStatus = 'EXEMPT_OR_OUT_OF_SCOPE';
      scopeReason = `${rule.name} exempts perishable / short-shelf-life goods from the 30-day prior lowest price requirement (Art. 6a(3)).`;
    } else if (input.is_personalized_or_loyalty_only) {
      scopeStatus = 'EXEMPT_OR_OUT_OF_SCOPE';
      scopeReason =
        'Truly individualized/personalized offers or closed loyalty rewards are outside Directive 98/6/EC Art. 6a (EC Guidance 2021/C 526/01 § 2.1), whereas general promo codes remain in scope.';
    } else if (input.offer_type === 'rrp_comparison') {
      scopeStatus = 'EXEMPT_OR_OUT_OF_SCOPE';
      scopeReason =
        'Pure manufacturer RRP or competitor comparison without announcing a "price reduction" is outside Art. 6a, but must not be disguised as a strikethrough discount (UCPD).';
    }
  }

  // Filter history points strictly within [windowStartDate, anchorEndDate]
  const pointsInWindow = matchingChannelHistory.filter(
    (pt) => pt.date >= windowStartDate && pt.date <= anchorEndDate,
  );

  // If product launched < lookback_days ago, check shorter history rule
  if (input.product_launch_date) {
    const daysOnMarket = daysBetweenIsoDates(input.product_launch_date, input.promo_start_date);
    if (daysOnMarket >= 0 && daysOnMarket < rule.lookback_days) {
      findings.push({
        code: 'SHORT_MARKET_HISTORY_UNDER_LOOKBACK',
        severity: 'INFO',
        citation: rule.citation,
        message: `Product on market ${daysOnMarket} days (< ${rule.lookback_days}-day window). ${rule.short_history_rule}`,
      });
    }
  }

  if (ignoredOtherChannelPoints > 0) {
    findings.push({
      code: 'CROSS_CHANNEL_PRICES_ISOLATED',
      severity: 'INFO',
      citation: rule.regime === 'EU_OMNIBUS' ? 'EC Guidance 2021/C 526/01 § 2.3' : rule.citation,
      message: `Isolated ${ignoredOtherChannelPoints} price history record(s) from other sales channels; only '${input.channel_id}' prices govern this calculation.`,
    });
  }

  // Compute lowest & highest prior price in window
  let priorLowestPrice: number | null = null;
  let priorLowestDate: string | null = null;
  let highestInWindow: number | null = null;

  for (const pt of pointsInWindow) {
    if (priorLowestPrice === null || pt.price < priorLowestPrice) {
      priorLowestPrice = pt.price;
      priorLowestDate = pt.date;
    }
    if (highestInWindow === null || pt.price > highestInWindow) {
      highestInWindow = pt.price;
    }
  }

  const maxLegalDiscountAmount =
    priorLowestPrice !== null ? round2(Math.max(0, priorLowestPrice - input.promo_price)) : null;
  const maxLegalDiscountPct =
    priorLowestPrice !== null && priorLowestPrice > 0
      ? round2(Math.max(0, ((priorLowestPrice - input.promo_price) / priorLowestPrice) * 100))
      : null;

  const discountPctOverstatement =
    input.claimed_discount_pct !== undefined && maxLegalDiscountPct !== null && input.claimed_discount_pct > maxLegalDiscountPct
      ? round2(input.claimed_discount_pct - maxLegalDiscountPct)
      : null;

  // Early return for exempt / out-of-scope offers
  if (scopeStatus === 'EXEMPT_OR_OUT_OF_SCOPE') {
    findings.push({
      code: 'STATUTORY_SCOPE_EXEMPTION',
      severity: 'INFO',
      citation: rule.citation,
      message: scopeReason,
    });
    return {
      as_of_date: asOfDate,
      verdict: 'EXEMPT_OR_OUT_OF_SCOPE',
      risk_level: 'LOW',
      regime_summary: {
        jurisdiction: input.jurisdiction,
        jurisdiction_name: rule.name,
        regime: rule.regime,
        citation: rule.citation,
        lookback_days: rule.lookback_days,
        aldi_sud_discount_base_enforced: rule.enforces_aldi_sud_discount_base,
        scope_status: scopeStatus,
        scope_reason: scopeReason,
      },
      channel_audit: {
        channel_id: input.channel_id,
        total_history_points: input.price_history.length,
        matching_channel_points: matchingChannelHistory.length,
        ignored_other_channel_points: ignoredOtherChannelPoints,
        window_start_date: windowStartDate,
        window_end_date: anchorEndDate,
        points_in_window: pointsInWindow.length,
      },
      price_math: {
        currency: input.currency,
        promo_price: round2(input.promo_price),
        statutory_prior_lowest_price: priorLowestPrice !== null ? round2(priorLowestPrice) : null,
        statutory_prior_lowest_date: priorLowestDate,
        highest_price_in_window: highestInWindow !== null ? round2(highestInWindow) : null,
        max_legal_discount_pct: maxLegalDiscountPct,
        max_legal_discount_amount: maxLegalDiscountAmount,
        claimed_reference_price: input.claimed_reference_price ?? null,
        claimed_discount_pct: input.claimed_discount_pct ?? null,
        claimed_discount_amount: input.claimed_discount_amount ?? null,
        discount_pct_overstatement: discountPctOverstatement,
      },
      compliant_display_payload: {
        can_advertise_price_reduction: true,
        recommended_reference_price: priorLowestPrice !== null ? round2(priorLowestPrice) : null,
        recommended_max_discount_pct: maxLegalDiscountPct,
        recommended_max_discount_amount: maxLegalDiscountAmount,
        copy_guidance: `${scopeReason} Avoid misleading price anchors under general consumer protection law.`,
      },
      findings,
      temporal_alerts: temporalAlerts,
    };
  }

  // Missing price history check
  if (pointsInWindow.length === 0 || priorLowestPrice === null) {
    findings.push({
      code: 'INSUFFICIENT_CHANNEL_PRICE_HISTORY',
      severity: 'HIGH',
      citation: rule.citation,
      message: `No price history points found for channel '${input.channel_id}' in the ${rule.lookback_days}-day window (${windowStartDate} to ${anchorEndDate}). Cannot substantiate a statutory prior price.`,
    });
    return {
      as_of_date: asOfDate,
      verdict: 'INSUFFICIENT_HISTORY',
      risk_level: 'HIGH',
      regime_summary: {
        jurisdiction: input.jurisdiction,
        jurisdiction_name: rule.name,
        regime: rule.regime,
        citation: rule.citation,
        lookback_days: rule.lookback_days,
        aldi_sud_discount_base_enforced: rule.enforces_aldi_sud_discount_base,
        scope_status: scopeStatus,
        scope_reason: scopeReason,
      },
      channel_audit: {
        channel_id: input.channel_id,
        total_history_points: input.price_history.length,
        matching_channel_points: matchingChannelHistory.length,
        ignored_other_channel_points: ignoredOtherChannelPoints,
        window_start_date: windowStartDate,
        window_end_date: anchorEndDate,
        points_in_window: 0,
      },
      price_math: {
        currency: input.currency,
        promo_price: round2(input.promo_price),
        statutory_prior_lowest_price: null,
        statutory_prior_lowest_date: null,
        highest_price_in_window: null,
        max_legal_discount_pct: null,
        max_legal_discount_amount: null,
        claimed_reference_price: input.claimed_reference_price ?? null,
        claimed_discount_pct: input.claimed_discount_pct ?? null,
        claimed_discount_amount: input.claimed_discount_amount ?? null,
        discount_pct_overstatement: null,
      },
      compliant_display_payload: {
        can_advertise_price_reduction: false,
        recommended_reference_price: null,
        recommended_max_discount_pct: null,
        recommended_max_discount_amount: null,
        copy_guidance: `Provide verified '${input.channel_id}' price history between ${windowStartDate} and ${anchorEndDate} before advertising any price reduction.`,
      },
      findings,
      temporal_alerts: temporalAlerts,
    };
  }

  // Regime-specific deterministic compliance checks
  const canAdvertiseReduction = input.promo_price < priorLowestPrice;

  if (rule.regime === 'EU_OMNIBUS') {
    if (!canAdvertiseReduction) {
      findings.push({
        code: 'PROMO_NOT_LOWER_THAN_PRIOR_30D_LOWEST',
        severity: 'CRITICAL',
        citation: `${rule.citation}; CJEU C-330/23`,
        message: `Promo price (${input.currency} ${round2(input.promo_price)}) is NOT lower than the 30-day prior lowest price (${input.currency} ${round2(priorLowestPrice)} on ${priorLowestDate}). Cannot advertise a price reduction or percentage discount.`,
      });
    }

    if (
      input.claimed_reference_price !== undefined &&
      Math.abs(input.claimed_reference_price - priorLowestPrice) > 0.01
    ) {
      findings.push({
        code: 'EU_OMNIBUS_PRIOR_PRICE_MISMATCH',
        severity: input.claimed_reference_price > priorLowestPrice ? 'CRITICAL' : 'MEDIUM',
        citation: rule.citation,
        message: `Claimed reference price (${input.currency} ${round2(input.claimed_reference_price)}) does not match mandatory 30-day lowest prior price (${input.currency} ${round2(priorLowestPrice)} on ${priorLowestDate}).`,
      });
    }

    if (
      input.claimed_discount_pct !== undefined &&
      maxLegalDiscountPct !== null &&
      input.claimed_discount_pct > maxLegalDiscountPct + 0.05
    ) {
      findings.push({
        code: 'CJEU_ALDI_SUD_DISCOUNT_BASE_VIOLATION',
        severity: 'CRITICAL',
        citation: 'CJEU Case C-330/23 (Aldi Süd, paras. 27, 29); Directive 98/6/EC Art. 6a',
        message: `Claimed discount (${round2(input.claimed_discount_pct)}%) exceeds maximum legal discount (${maxLegalDiscountPct}%) computed from 30-day lowest prior price (${input.currency} ${round2(priorLowestPrice)}). Computing % off a higher regular price violates Aldi Süd even if the 30-day lowest price is also printed.`,
      });
    }

    if (
      input.claimed_discount_amount !== undefined &&
      maxLegalDiscountAmount !== null &&
      input.claimed_discount_amount > maxLegalDiscountAmount + 0.01
    ) {
      findings.push({
        code: 'CJEU_ALDI_SUD_AMOUNT_OVERSTATEMENT',
        severity: 'CRITICAL',
        citation: 'CJEU Case C-330/23 (Aldi Süd); Directive 98/6/EC Art. 6a',
        message: `Claimed savings (${input.currency} ${round2(input.claimed_discount_amount)}) exceed maximum legal reduction (${input.currency} ${maxLegalDiscountAmount}) relative to prior 30-day lowest price.`,
      });
    }
  } else {
    // UK DMCC / US FTC / US CA § 17501 reference-price substantiation checks
    const referencePrice = input.claimed_reference_price;
    if (referencePrice !== undefined) {
      if (highestInWindow !== null && referencePrice > highestInWindow + 0.01) {
        findings.push({
          code: rule.regime === 'US_CA_17501' ? 'US_CA_17501_INFLATED_FORMER_PRICE' : 'FICTITIOUS_REFERENCE_PRICE_RISK',
          severity: 'CRITICAL',
          citation: rule.citation,
          message: `Claimed reference price (${input.currency} ${round2(referencePrice)}) exceeds every recorded offering price in the ${rule.lookback_days}-day window (max ${input.currency} ${round2(highestInWindow)}). High deceptive-pricing exposure.`,
        });
      }
      const matchingRefPoints = pointsInWindow.filter((pt) => Math.abs(pt.price - referencePrice) <= 0.01);
      if (matchingRefPoints.length === 0) {
        findings.push({
          code:
            rule.regime === 'US_CA_17501'
              ? 'US_CA_90DAY_PREVAILING_PRICE_GAP'
              : 'REFERENCE_PRICE_UNSUBSTANTIATED_IN_WINDOW',
          severity: 'HIGH',
          citation: rule.citation,
          message:
            rule.regime === 'US_CA_17501'
              ? `Claimed former price (${input.currency} ${round2(referencePrice)}) was not offered in the preceding 90 days; CA § 17501 requires either a genuine prevailing 90-day price or conspicuous disclosure of the exact date it prevailed.`
              : `Claimed reference price (${input.currency} ${round2(referencePrice)}) does not appear in the ${rule.lookback_days}-day channel history.`,
        });
      }
      if (input.claimed_discount_pct !== undefined && referencePrice > 0) {
        const expectedPct = round2(Math.max(0, ((referencePrice - input.promo_price) / referencePrice) * 100));
        if (input.claimed_discount_pct > expectedPct + 0.5) {
          findings.push({
            code: 'CLAIMED_DISCOUNT_MATH_MISMATCH',
            severity: 'HIGH',
            citation: rule.citation,
            message: `Claimed ${round2(input.claimed_discount_pct)}% off exceeds actual discount (${expectedPct}%) from reference price ${input.currency} ${round2(referencePrice)} to ${input.currency} ${round2(input.promo_price)}.`,
          });
        }
      }
    }
    if (input.promo_price >= (highestInWindow ?? input.promo_price)) {
      findings.push({
        code: 'NO_GENUINE_PRICE_REDUCTION',
        severity: 'HIGH',
        citation: rule.citation,
        message: `Promo price (${input.currency} ${round2(input.promo_price)}) is not below recent offering prices in the lookback window.`,
      });
    }
  }

  const hasCritical = findings.some((f) => f.severity === 'CRITICAL');
  const hasHigh = findings.some((f) => f.severity === 'HIGH');
  const hasMedium = findings.some((f) => f.severity === 'MEDIUM');

  const verdict: PromoPriceComplianceOutput['verdict'] =
    hasCritical || hasHigh ? 'NON_COMPLIANT' : 'COMPLIANT';
  const riskLevel: PromoPriceComplianceOutput['risk_level'] = hasCritical
    ? 'CRITICAL'
    : hasHigh
      ? 'HIGH'
      : hasMedium
        ? 'MEDIUM'
        : 'LOW';

  const copyGuidance =
    rule.regime === 'EU_OMNIBUS'
      ? canAdvertiseReduction
        ? `Display prior 30-day lowest price ${input.currency} ${round2(priorLowestPrice)} (recorded ${priorLowestDate}) and advertise at most ${maxLegalDiscountPct}% off (save ${input.currency} ${maxLegalDiscountAmount}) at ${input.currency} ${round2(input.promo_price)}.`
        : `Do not advertise a price reduction or strikethrough discount: promo price ${input.currency} ${round2(input.promo_price)} is not below the 30-day lowest price ${input.currency} ${round2(priorLowestPrice)}.`
      : `Substantiate former price with verified '${input.channel_id}' offering history (${windowStartDate} to ${anchorEndDate}); lowest recent price is ${input.currency} ${round2(priorLowestPrice)}, highest is ${input.currency} ${round2(highestInWindow ?? priorLowestPrice)}.`;

  return {
    as_of_date: asOfDate,
    verdict,
    risk_level: riskLevel,
    regime_summary: {
      jurisdiction: input.jurisdiction,
      jurisdiction_name: rule.name,
      regime: rule.regime,
      citation: rule.citation,
      lookback_days: rule.lookback_days,
      aldi_sud_discount_base_enforced: rule.enforces_aldi_sud_discount_base,
      scope_status: scopeStatus,
      scope_reason: scopeReason,
    },
    channel_audit: {
      channel_id: input.channel_id,
      total_history_points: input.price_history.length,
      matching_channel_points: matchingChannelHistory.length,
      ignored_other_channel_points: ignoredOtherChannelPoints,
      window_start_date: windowStartDate,
      window_end_date: anchorEndDate,
      points_in_window: pointsInWindow.length,
    },
    price_math: {
      currency: input.currency,
      promo_price: round2(input.promo_price),
      statutory_prior_lowest_price: round2(priorLowestPrice),
      statutory_prior_lowest_date: priorLowestDate,
      highest_price_in_window: highestInWindow !== null ? round2(highestInWindow) : null,
      max_legal_discount_pct: maxLegalDiscountPct,
      max_legal_discount_amount: maxLegalDiscountAmount,
      claimed_reference_price: input.claimed_reference_price ?? null,
      claimed_discount_pct: input.claimed_discount_pct ?? null,
      claimed_discount_amount: input.claimed_discount_amount ?? null,
      discount_pct_overstatement: discountPctOverstatement,
    },
    compliant_display_payload: {
      can_advertise_price_reduction: rule.regime === 'EU_OMNIBUS' ? canAdvertiseReduction : !hasCritical && !hasHigh,
      recommended_reference_price: round2(priorLowestPrice),
      recommended_max_discount_pct: maxLegalDiscountPct,
      recommended_max_discount_amount: maxLegalDiscountAmount,
      copy_guidance: copyGuidance,
    },
    findings,
    temporal_alerts: temporalAlerts,
  };
}
