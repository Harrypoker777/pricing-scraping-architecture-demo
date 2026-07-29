/**
 * Normalizes vendor price representations into a single numeric shape.
 * Real adapters feed this from wildly inconsistent inputs: strings with
 * thousands separators in either convention ("1.234,56" vs "1,234.56"),
 * tax-inclusive vs tax-exclusive fields, and currency-coded objects.
 * This normalizer is intentionally vendor-agnostic — adapters are
 * responsible for extracting the raw value; this only makes it comparable.
 */
export interface RawPrice {
  value: string | number;
  /** True if the source already includes tax in `value`. */
  taxIncluded: boolean;
  taxRate?: number;
}

export function normalizePrice(input: RawPrice): number {
  const numeric =
    typeof input.value === 'number' ? input.value : parseLocaleNumber(input.value);

  if (input.taxIncluded || !input.taxRate) {
    return roundToCents(numeric);
  }

  return roundToCents(numeric * (1 + input.taxRate));
}

function parseLocaleNumber(raw: string): number {
  const cleaned = raw.replace(/[^\d.,-]/g, '');
  const lastComma = cleaned.lastIndexOf(',');
  const lastDot = cleaned.lastIndexOf('.');

  // Whichever separator appears last is the decimal separator; the other,
  // if present, is a thousands separator and gets stripped.
  if (lastComma > lastDot) {
    return Number(cleaned.replace(/\./g, '').replace(',', '.'));
  }
  return Number(cleaned.replace(/,/g, ''));
}

function roundToCents(value: number): number {
  return Math.round(value * 100) / 100;
}
