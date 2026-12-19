/** ISO currency metadata from Node's ICU data. No FX conversion. */
export const supportedCurrencies: ReadonlySet<string> = new Set(Intl.supportedValuesOf('currency'));

export function currencyScale(code: string): number {
  const digits = new Intl.NumberFormat('en', { style: 'currency', currency: code })
    .resolvedOptions().maximumFractionDigits;
  return 10 ** (digits ?? 2);
}
