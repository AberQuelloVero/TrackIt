/**
 * Money is stored as integer minor units (cents) to avoid floating point drift.
 * Each movement carries its own ISO-4217 currency; v1 performs no FX conversion.
 */

export function currencyDigits(currency: string): number {
  try {
    return new Intl.NumberFormat('en', { style: 'currency', currency }).resolvedOptions().maximumFractionDigits ?? 2;
  } catch {
    return 2;
  }
}

/**
 * Parses user input such as `12`, `12.5`, `12,50`, `1.234,56` or `1,234.56`
 * into minor units. Returns `undefined` for anything that is not a positive amount.
 *
 * Rules: when both `.` and `,` appear, the last one is the decimal mark. A separator
 * that repeats is a thousands mark. A single separator is the decimal mark, unless it is
 * followed by exactly three digits and the currency has fewer decimals (`1.234` = 1234 EUR).
 */
export function parseAmountToMinor(input: string, currency = 'EUR'): number | undefined {
  const digits = currencyDigits(currency);
  const text = input.replace(/\s+/g, '');
  if (!text || !/^[\d.,]+$/.test(text)) return undefined;

  const decimalIndex = Math.max(text.lastIndexOf('.'), text.lastIndexOf(','));
  let integerPart = text;
  let fractionPart = '';

  if (decimalIndex >= 0) {
    const separator = text.charAt(decimalIndex);
    const other = separator === '.' ? ',' : '.';
    const repeated = text.split(separator).length > 2;
    const after = text.slice(decimalIndex + 1);
    const hasOther = text.includes(other);

    if (repeated && hasOther) return undefined; // e.g. 1.2.3,4 is not a number we understand
    const thousandsOnly = repeated;
    const singleThousands = !repeated && !hasOther && after.length === 3 && digits < 3;

    if (!thousandsOnly && !singleThousands) {
      integerPart = text.slice(0, decimalIndex);
      fractionPart = after;
    }
    // Whatever stands before the decimal mark may only be well-formed thousands groups.
    const groupMark = thousandsOnly || singleThousands ? separator : other;
    if (integerPart.includes(groupMark) && !isGrouped(integerPart, groupMark)) return undefined;
    if (integerPart.includes(separator) && groupMark !== separator) return undefined;
  }

  const integerDigits = integerPart.replace(/[.,]/g, '');
  if (integerDigits === '' && fractionPart === '') return undefined;
  if (fractionPart.length > digits) return undefined;

  const major = integerDigits === '' ? 0 : Number(integerDigits);
  const minor = fractionPart === '' ? 0 : Number(fractionPart.padEnd(digits, '0'));
  const total = major * 10 ** digits + minor;
  return Number.isSafeInteger(total) && total > 0 ? total : undefined;
}

function isGrouped(value: string, mark: string): boolean {
  const groups = value.split(mark);
  return groups[0]!.length >= 1 && groups[0]!.length <= 3 && groups.slice(1).every((g) => g.length === 3);
}

export function minorToNumber(amountMinor: number, currency = 'EUR'): number {
  return amountMinor / 10 ** currencyDigits(currency);
}

export function formatMoney(amountMinor: number, currency = 'EUR', locale = 'en'): string {
  const digits = currencyDigits(currency);
  return new Intl.NumberFormat(locale, {
    style: 'currency',
    currency,
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(amountMinor / 10 ** digits);
}

/** Formats an amount for an editable input (no symbol, `.` as decimal mark). */
export function formatAmountInput(amountMinor: number, currency = 'EUR'): string {
  const digits = currencyDigits(currency);
  return (amountMinor / 10 ** digits).toFixed(digits);
}
