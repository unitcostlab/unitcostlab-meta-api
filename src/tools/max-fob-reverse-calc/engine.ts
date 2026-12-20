import type { CbpFeesRules } from '../cn-us-landed-cost/cbp-engine.js';
import type { Chapter99Rules } from '../cn-us-landed-cost/duty-engine.js';
import type { HtsStore } from '../cn-us-landed-cost/hts-store.js';
import { amountCents, maxUnitFobCents, percentCents, usd } from '../cn-us-landed-cost/money.js';
import { SHIPPING_MODES } from '../cn-us-landed-cost/schema.js';
import { PackagingFeeCliffInputSchema } from '../packaging-fee-cliff/schema.js';
import type { PackagingFeeCliffService } from '../packaging-fee-cliff/service.js';
import type {
  MaxFobReverseCalcInput as Input, MaxFobReverseCalcOutput as Output, QuoteTierEvaluation,
} from './schema.js';
import { resolveTariff, shipmentFor } from './shipment.js';

export interface MaxFobEngineDeps {
  htsStore: HtsStore;
  chapter99Rules: Chapter99Rules;
  cbpRules: CbpFeesRules;
  packagingCliffService: PackagingFeeCliffService;
}

const RULES_VERSION = '2026-max-fob-reverse-v2';
const SCALE = 1_000_000n;
const rate = (pct: number) => BigInt(Math.round(pct * 10_000));
const round = (n: number, digits = 2) => Number(n.toFixed(digits));

// Round the display value only, symmetrically for positive and negative
// half cents (for example the $34.58 MPF floor across four pieces).
function perUnit(cents: number | bigint, units: number, scale = 1n): number {
  const value = BigInt(cents);
  const denominator = BigInt(units) * scale;
  return usd(Number((value + (value < 0n ? -1n : 1n) * (denominator / 2n)) / denominator));
}

// Keep all fractions through the order-level comparison. A rounded fee per
// piece can otherwise authorize a bid that misses the requested margin.
function economics(input: Input, fulfillment: number, sold: number) {
  const revenue = BigInt(amountCents(input.retail_price_usd, sold));
  const fixed = amountCents(fulfillment, sold) + amountCents(input.other_variable_cost_usd, sold);
  const beforeAds = SCALE - rate(input.platform_referral_fee_pct) - rate(input.returns_allowance_pct);
  const retained = beforeAds - rate(input.target_acos_pct);
  const target = rate(input.target_net_margin_pct);
  const share = retained - target;
  const budget = Number(revenue * share / SCALE) - fixed;
  const profit = (landed: number, share = retained) => revenue * share - BigInt(landed + fixed) * SCALE;
  const margin = (landed: number) => round(Number(profit(landed)) / Number(revenue) / 10_000, 4);
  const maxAcos = (landed: number) => {
    const left = profit(landed, beforeAds - target);
    return left < 0n ? null : Number(left / (revenue * 100n)) / 100;
  };
  const breakEvenRoas = (landed: number) => {
    const available = profit(landed, beforeAds);
    return available <= 0n ? null : Number((revenue * SCALE * 100n + available - 1n) / available) / 100;
  };
  return { budget, revenue, sold, share, fixed, profit, margin, maxAcos, breakEvenRoas };
}

// Keep the entire landed invoice, even for unsold units. For sub-cent fees
// search only if the worst possible one-sale rounding step is nonnegative.
function salesFloor(input: Input, fulfillment: number, share: bigint, landed: number, qty: number) {
  const proceeds = BigInt(amountCents(input.retail_price_usd)) * share;
  const fees = [fulfillment, input.other_variable_cost_usd];
  if (fees.every(fee => usd(amountCents(fee)) === fee)) {
    const unit = proceeds - BigInt(amountCents(fulfillment) + amountCents(input.other_variable_cost_usd)) * SCALE;
    if (unit <= 0n) return null;
    const units = (BigInt(landed) * SCALE + unit - 1n) / unit;
    return units > BigInt(qty) ? null : Number(units);
  }
  // A failed sell-out is conclusive even when rounding prevents us from
  // claiming a monotone minimum. Null is distinct from an omitted threshold.
  const fits = (n: number) => economics(input, fulfillment, n).budget >= landed;
  if (!fits(qty)) return null;
  // Ceil in decimal cents. Multiplying $0.07 by 100 in binary can yield
  // 7.000000000000001 and falsely classify a monotone order as ambiguous.
  const step = fees.reduce((sum, fee) => {
    const cents = amountCents(fee);
    return sum + cents + Number(fee > usd(cents));
  }, 0);
  if (proceeds < BigInt(step) * SCALE) return undefined;
  let low = 1, high = qty;
  while (low < high) {
    const mid = (low + high) >>> 1;
    if (fits(mid)) high = mid;
    else low = mid + 1;
  }
  return low;
}

// At a rejected quote solve only upward. A price crossing $10 or $50 can
// change the FBA fee; reprice that band before promising a viable shelf price.
function retailFloor(input: Input, deps: MaxFobEngineDeps, pack: ReturnType<typeof packaging>,
  model: ReturnType<typeof economics>, landed: number) {
  const denominator = model.share * BigInt(model.sold);
  const solve = (fixed: number) =>
    Number((BigInt(landed + fixed) * SCALE + denominator - 1n) / denominator);
  let cents = solve(model.fixed);
  if (pack.source === 'fba_2026_dims') {
    for (const boundary of [1000, 5001]) {
      if (amountCents(input.retail_price_usd) >= boundary || cents < boundary) continue;
      const { fulfillment } = packaging({ ...input, retail_price_usd: usd(boundary) }, deps, new Set());
      cents = Math.max(boundary, solve(economics(input, fulfillment, model.sold).fixed));
    }
  }
  return cents <= 10_000_000 ? usd(cents) : null;
}

function packaging(input: Input, deps: MaxFobEngineDeps, warnings: Set<string>) {
  const dims = input.package_dims;
  const explicit = input.fulfillment_fee_usd !== undefined;
  const info: Output['packaging_headroom_opportunity'] = {
    evaluated: !!dims, current_fba_tier: null, target_fba_tier: null, fba_fee_savings_usd: 0,
    unlocked_extra_fob_usd: 0, max_fob_after_trim_usd: null, summary: 'Supply package_dims to test a resize.',
  };
  let fulfillment = input.fulfillment_fee_usd ?? 4.25;
  let source: Output['unit_economics']['fulfillment_source'] = explicit ? 'user_provided' : 'default_estimate';

  if (dims) {
    const { meta, channels, best_action: best } = deps.packagingCliffService.evaluate(PackagingFeeCliffInputSchema.parse({
      ...dims, channels: ['amazon_fba_us'], annual_units: input.quantity,
      // All retail prices above $50 use the same FBA band.
      unit_price_usd: Math.min(50_000, input.retail_price_usd),
    })).output;
    const fba = channels[0]!;
    info.current_fba_tier = fba.current_tier;
    if (explicit) {
      info.summary = 'Custom fulfillment fee. Confirm a revised quote before counting savings.';
    } else {
      warnings.add('FBA_MODELED');
      info.rate_period = meta.rate_period;
      info.fba_rules_version = meta.rules_version;
      source = 'fba_2026_dims';
      fulfillment = fba.current_fee_usd;
      if (fba.current_tier === 'extra_large_over_150') warnings.add('CHECK_FBA_ACCEPTANCE');
      if (fba.resize_effective && best.factory_outer_mm && best.max_packed_mm) {
        info.target_fba_tier = fba.target_tier;
        info.fba_fee_savings_usd = fba.savings_per_unit_usd;
        info.factory_outer_mm = best.factory_outer_mm;
        info.max_packed_mm = best.max_packed_mm;
        info.summary = dims.min_inner_mm ? 'Test packed units at full tolerance.' : 'Confirm fit before resizing.';
      } else {
        info.summary = fba.blocked_reason ?? 'No cheaper tier.';
      }
    }
  } else if (!explicit) {
    warnings.add('FULFILLMENT_ASSUMED');
  }
  const savings = (quantity: number, sold: number) =>
    amountCents(info.fba_fee_savings_usd, sold) - amountCents(dims?.carton_change_usd_per_unit ?? 0, quantity)
      - amountCents(dims?.tooling_cost_usd ?? 0);
  return { info, fulfillment, source, savings };
}

// Price cuts round UP to 0.01 percentage point, so a buyer applying the
// displayed discount cannot accidentally counter above the whole-cent cap.
function requiredDiscount(quote: number, capCents: number): number {
  if (!capCents) return 100;
  // A failed bid with a positive cent ceiling is >= $0.01, hence no exponent.
  const [whole, fraction = ''] = quote.toString().split('.');
  const retained = BigInt(capCents) * 100n * (10n ** BigInt(fraction.length)) / BigInt(whole! + fraction);
  return (10_000 - Number(retained)) / 100;
}

function compareTiers(
  input: Input, deps: MaxFobEngineDeps, tariff: ReturnType<typeof resolveTariff>,
  pack: ReturnType<typeof packaging>, feasible: boolean,
) {
  const comparisons: QuoteTierEvaluation[] = [];
  let decision: Output['decision'] = { action: feasible ? 'REQUEST_QUOTES' : 'REWORK_COSTS' };
  let best: { rank: number; profit: bigint; revenue: bigint; cost: number } | undefined;
  input.supplier_quotes.forEach((tier, index) => {
    const qty = tier.moq;
    const sold = tier.sellable_units ?? (qty === input.quantity ? input.sellable_units : undefined) ?? qty;
    const model = economics(input, pack.fulfillment, sold);
    const order = shipmentFor(input, deps, tariff, qty, input.shipping_mode, tier.freight_usd);
    const cap = order.solve(model.budget);
    const actual = order.landed(amountCents(tier.quoted_fob_usd, qty)).total;
    const left = model.budget - actual;
    const cut = left >= 0 ? 0 : requiredDiscount(tier.quoted_fob_usd, cap);
    const verdict = left >= 0 ? 'PASS' : cut <= 15 ? 'NEGOTIATE' : 'REJECT';
    const profit = model.profit(actual);
    comparisons.push({
      label: tier.label ?? `MOQ ${qty} (#${index + 1})`, moq: qty,
      quoted_fob_usd: tier.quoted_fob_usd, max_fob_usd: usd(cap), landed_order_usd: usd(actual),
      projected_landed_unit_usd: perUnit(actual, qty),
      projected_net_profit_usd: perUnit(profit, sold, SCALE),
      projected_net_margin_pct: model.margin(actual),
      min_units_to_sell: salesFloor(input, pack.fulfillment, model.share, actual, qty),
      gap_vs_max_fob_usd: round(tier.quoted_fob_usd - usd(cap), 10),
      required_fob_discount_pct: cut, verdict,
    });

    // Prefer a viable order within plan over taking extra inventory solely
    // for a lower unit price. Then compare exact margins and cash committed.
    const extra = Math.max(0, qty - input.quantity);
    const rank = (verdict === 'PASS' ? 0 : verdict === 'NEGOTIATE' ? 1 : 4) + (extra ? 2 : 0);
    if (best) {
      const delta = profit * best.revenue - best.profit * model.revenue;
      if (rank > best.rank || (rank === best.rank && (delta < 0n || (delta === 0n && actual >= best.cost)))) return;
    }
    best = { rank, profit, revenue: model.revenue, cost: actual };
    const freightBudget = left + order.freight.cents;
    decision = {
      action: verdict === 'REJECT' ? 'REPRICE' : extra ? 'CHECK_DEMAND' : verdict === 'PASS' ? 'SHORTLIST' : 'COUNTER',
      quote_index: index, ...(extra && { extra_units: extra }),
      ...(verdict === 'NEGOTIATE' && { counter_fob_usd: usd(cap) }),
      budget_left_usd: usd(left),
      max_acos_pct: model.maxAcos(actual),
      max_freight_usd: freightBudget < 0 ? null : usd(freightBudget),
      ...(left < 0 && pack.info.fba_fee_savings_usd > 0 && { trim_can_meet_target: left + pack.savings(qty, sold) >= 0 }),
    };
  });
  if (decision.quote_index !== undefined && (decision.budget_left_usd ?? 0) < 0) {
    const tier = input.supplier_quotes[decision.quote_index]!;
    const sold = tier.sellable_units ?? (tier.moq === input.quantity ? input.sellable_units : undefined) ?? tier.moq;
    decision.min_retail_price_usd = retailFloor(input, deps, pack, economics(input, pack.fulfillment, sold), best!.cost);
  }
  return { comparisons, decision };
}

export function evaluateMaxFobReverse(input: Input, deps: MaxFobEngineDeps): Output {
  const started = performance.now();
  const warnings = new Set<string>();
  const tariff = resolveTariff(input, deps, warnings);
  const pack = packaging(input, deps, warnings);
  const qty = input.quantity;
  const model = economics(input, pack.fulfillment, input.sellable_units ?? qty);
  const order = shipmentFor(input, deps, tariff, qty, input.shipping_mode);
  if (order.freight.source === 'default_estimate') warnings.add('FREIGHT_ASSUMED');
  if (order.freight.source === 'benchmark') warnings.add('FREIGHT_BENCHMARK');
  if (input.material_flags.includes('lithium_battery')) warnings.add('CHECK_DG_ACCEPTANCE_FEES');
  if (input.material_flags.includes('steel') || input.material_flags.includes('aluminum')) warnings.add('VERIFY_METAL_ORIGIN_USE');

  const limit = order.solve(model.budget);
  const feasible = limit > 0;
  // A lot of low-value pieces may fit the order budget even when a bid of
  // one cent per piece cannot. Give the buyer a cap on the extended invoice.
  const subcent = feasible ? 0 : maxUnitFobCents(model.budget, 1, fob => order.landed(fob).total);
  if (subcent > 0) warnings.add('SUBCENT_BID_ONLY');
  let exclusion: Output['duty_and_clearance_basis']['section_301_exclusion'];
  if (tariff.exclusion) {
    const unclaimed = { ...tariff, chapter99: true, rate: tariff.rate + tariff.exclusion.rate_pct };
    const ceiling = shipmentFor(input, deps, unclaimed, qty, input.shipping_mode).solve(model.budget);
    exclusion = { ...tariff.exclusion, max_fob_without_exclusion_usd: usd(ceiling) };
  }
  const atMax = feasible ? order.landed(limit * qty) : null;
  const next = order.landed((limit + 1) * qty);
  const clearance = atMax?.clearance;
  const proof = next.total - model.budget;
  if (proof <= 0 || (atMax && atMax.total > model.budget)) {
    throw new Error('FOB boundary does not reconcile with the shipment quote.');
  }
  if (pack.info.fba_fee_savings_usd > 0) {
    const saved = pack.savings(qty, model.sold);
    pack.info.net_order_savings_usd = usd(saved);
    if (saved > 0) {
      const resized = order.solve(model.budget + saved);
      pack.info.max_fob_after_trim_usd = resized ? usd(resized) : null;
      pack.info.unlocked_extra_fob_usd = usd(resized - limit);
    } else {
      pack.info.summary = 'Resize costs consume this order’s savings.';
    }
  }
  const { comparisons, decision } = compareTiers(input, deps, tariff, pack, feasible);
  let shipping: Output['shipping_comparison'];
  if (input.freight_quotes_usd || input.compare_shipping) {
    // A shipping alternative can remove the need for a counteroffer. Test
    // the supplier's unchanged invoice, including mode-specific CBP fees.
    const tier = decision.quote_index === undefined ? undefined : input.supplier_quotes[decision.quote_index];
    const invoice = tier && tier.moq === qty && (tier.sellable_units ?? model.sold) === model.sold &&
      tier.freight_usd === undefined && (decision.budget_left_usd ?? 0) < 0
      ? amountCents(tier.quoted_fob_usd, qty) : undefined;
    const original = invoice === undefined ? 0 : order.landed(invoice).total;
    let lowestQuote = original;
    shipping = { best_mode: input.shipping_mode, max_fob_usd: { [input.shipping_mode]: usd(limit) } };
    let highest = limit;
    let lowest = atMax?.total ?? next.total;
    for (const mode of SHIPPING_MODES) {
      if (mode === input.shipping_mode || (input.freight_quotes_usd && input.freight_quotes_usd[mode] === undefined)) continue;
      const alternative = shipmentFor(input, deps, tariff, qty, mode);
      const ceiling = alternative.solve(model.budget);
      const cost = alternative.landed((ceiling || 1) * qty).total;
      if (invoice !== undefined && (alternative.freight.source === 'carrier_quote' || alternative.freight.source === 'benchmark')) {
        const total = alternative.landed(invoice).total;
        if (total <= model.budget && total < lowestQuote) {
          lowestQuote = total;
          decision.action = 'CHECK_FREIGHT';
          decision.shipping_option = {
            mode, source: alternative.freight.source, freight_usd: usd(alternative.freight.cents),
            landed_savings_usd: usd(original - total), margin_pct: model.margin(total),
          };
        }
      }
      shipping.max_fob_usd[mode] = usd(ceiling);
      if (ceiling > highest || (ceiling === highest && cost < lowest)) {
        shipping.best_mode = mode;
        highest = ceiling;
        lowest = cost;
      }
    }
  }
  const fee = (pct: number) => usd(percentCents(amountCents(input.retail_price_usd), pct));
  const illustrative = tariff.source === 'default_cn_baseline' || order.freight.source === 'default_estimate' ||
    pack.source === 'default_estimate';
  if (subcent && (decision.quote_index === undefined || comparisons[decision.quote_index]!.moq === qty)) {
    decision.action = 'VERIFY_SUBCENT';
  }
  if (illustrative || exclusion) decision.action = 'VERIFY_INPUTS';
  return {
    meta: {
      schema_version: '1.0', rules_version: RULES_VERSION,
      tariff_schedule_version: deps.htsStore.meta.releaseName, effective_as_of: deps.chapter99Rules.as_of_date,
      status: illustrative ? 'illustrative' : warnings.size ? 'review' : 'estimate',
      warnings: [...warnings], latency_ms: Math.max(1, Math.round(performance.now() - started)),
    },
    verdict: feasible ? 'FEASIBLE' : 'UNFEASIBLE_NEGATIVE_HEADROOM',
    unit_economics: {
      retail_price_usd: input.retail_price_usd,
      target_net_margin_pct: input.target_net_margin_pct,
      target_net_profit_usd: fee(input.target_net_margin_pct),
      platform_referral_fee_usd: fee(input.platform_referral_fee_pct),
      fulfillment_fee_usd: pack.fulfillment, fulfillment_source: pack.source,
      ads_budget_usd: fee(input.target_acos_pct), returns_allowance_usd: fee(input.returns_allowance_pct),
      other_variable_cost_usd: input.other_variable_cost_usd,
      max_landed_cost_usd: perUnit(model.budget, qty),
      break_even_roas: atMax ? model.breakEvenRoas(atMax.total) : null,
      sellable_units: model.sold,
    },
    duty_and_clearance_basis: {
      hts_code: tariff.code,
      effective_total_duty_pct: round(tariff.rate + (limit ? order.specific * 100 / (limit * qty) : 0), 4),
      duty_source: tariff.source, chapter99_applies: tariff.chapter99,
      ...(order.specific !== 0 && { specific_duty_usd: usd(order.specific), ad_valorem_pct: tariff.rate }),
      ...(tariff.headings.length > 0 && { headings: tariff.headings }),
      ...(exclusion && { section_301_exclusion: exclusion }),
      mpf_per_unit_at_max_fob_usd: perUnit(amountCents(clearance?.mpf_usd ?? 0), qty),
      hmf_per_unit_at_max_fob_usd: perUnit(amountCents(clearance?.hmf_usd ?? 0), qty),
      freight_per_unit_usd: round(usd(order.freight.cents) / qty, 6),
      freight_source: order.freight.source, freight_usd: usd(order.freight.cents),
    },
    max_fob_result: {
      max_unit_fob_usd: usd(limit), max_order_fob_usd: usd(limit * qty),
      landed_multiplier_at_max_fob: atMax ? round(atMax.total / (limit * qty)) : null,
      total_landed_cost_at_max_fob_usd: usd(atMax?.total ?? 0),
      landed_budget_usd: usd(model.budget), margin_at_max_pct: atMax ? model.margin(atMax.total) : null,
      next_cent_over_budget_usd: usd(proof),
      ...(subcent && { subcent_order_cap_usd: usd(subcent) }),
      entry_at_max: clearance?.entry_type ?? null,
      ...(clearance?.entry_type === 'INFORMAL_ENTRY' && next.clearance.entry_type === 'FORMAL_ENTRY' &&
        { next_cent_triggers_formal: true }),
    },
    ...(shipping && { shipping_comparison: shipping }),
    packaging_headroom_opportunity: pack.info,
    quote_tier_comparisons: comparisons,
    decision,
    disclaimer: 'Modeled USD. Verify duty, freight and demand. AD/CVD excluded.',
  };
}
