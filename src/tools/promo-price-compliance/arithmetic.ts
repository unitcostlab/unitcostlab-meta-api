import { currencyScale } from '../../core/currency.js';
import type { PromoPriceComplianceInput as Input, PromoPriceComplianceOutput as Output } from './schema.js';
import { firstRecheck } from './timeline.js';

type Display = Output['compliant_display_payload'];

// At most 10,000,000 major units × 10,000 minor units × 10,000 basis points < 2^53.
// Compare integers. Round the advertised percentage down, never the currency amount.
export function priceMath(input: Input) {
  const scale = currencyScale(input.currency);
  const units = (amount: number) => Math.round(amount * scale);
  const price = units(input.promo_price);
  const pct = Math.round((input.claimed_discount_pct ?? 0) * 100);
  const pctStep = pct % 100 === 0 ? 100 : pct % 10 === 0 ? 10 : 1;
  const amount = units(input.claimed_discount_amount ?? 0);
  function compare(reference: number) {
    const base = units(reference);
    const saving = Math.max(0, base - price);
    const cap = Math.floor(saving * 10_000 / base);
    return {
      pct: cap / 100,
      amount: saving / scale,
      pctOver: pct > cap ? (pct - cap) / 100 : null,
      amountOver: amount > saving,
      understated: (input.claimed_discount_amount !== undefined && amount < saving) ||
        (input.claimed_discount_pct !== undefined && pct < cap - cap % pctStep),
      cheaper: price < base,
    };
  }
  function patches(reference: number, prices?: number[]): Partial<Display> {
    const at = compare(reference);
    const patch: Partial<Display> = {};
    if (at.cheaper) {
      patch.keep_price_patch = {
        claimed_reference_price: reference,
        claimed_discount_pct: at.pct,
        claimed_discount_amount: at.amount,
      };
    }
    if (pct || amount) {
      const base = units(reference);
      const target = Math.min(Math.floor(base * (10_000 - pct) / 10_000), base - amount);
      if (target > 0 && target < price) {
        patch.keep_discount_patch = {
          promo_price: target / scale,
          claimed_reference_price: reference,
          claimed_discount_pct: Math.floor((base - target) * 10_000 / base) / 100,
          claimed_discount_amount: (base - target) / scale,
        };
      }
    }
    if (prices) {
      patch.recheck_if_price_unchanged = firstRecheck(input, prices, base => {
        if (input.claimed_reference_price !== undefined && input.claimed_reference_price !== base) return false;
        const result = compare(base);
        return result.cheaper && !result.pctOver && !result.amountOver && !result.understated;
      });
    }
    return patch;
  }
  const money = (value: number) => input.currency + ' ' + value.toFixed(Math.log10(scale));
  return { compare, patches, money };
}
