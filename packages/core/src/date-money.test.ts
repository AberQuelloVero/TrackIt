import { describe, expect, it } from 'vitest';
import { addDays, diffDays, isValidISODate, shiftMonth } from './date';
import { formatMoney, parseAmountToMinor } from './money';

describe('date helpers', () => {
  it('validates real calendar dates only', () => {
    expect(isValidISODate('2024-02-29')).toBe(true);
    expect(isValidISODate('2025-02-29')).toBe(false);
    expect(isValidISODate('2025-13-01')).toBe(false);
    expect(isValidISODate('2025-1-1')).toBe(false);
  });

  it('adds days across month and year boundaries', () => {
    expect(addDays('2025-12-31', 1)).toBe('2026-01-01');
    expect(addDays('2024-03-01', -1)).toBe('2024-02-29');
    expect(diffDays('2025-01-01', '2026-01-01')).toBe(365);
  });

  it('shifts months to the first day of the target month', () => {
    expect(shiftMonth('2025-01-31', 1)).toBe('2025-02-01');
    expect(shiftMonth('2025-12-15', 1)).toBe('2026-01-01');
    expect(shiftMonth('2026-01-15', -2)).toBe('2025-11-01');
  });
});

describe('money', () => {
  it.each([
    ['12', 1200],
    ['12.5', 1250],
    ['12,50', 1250],
    ['0,99', 99],
    ['1.234,56', 123456],
    ['1,234.56', 123456],
    ['1.234', 123400],
    ['1.234.567', 123456700],
    ['12.345,6', 1234560],
    ['.5', 50],
  ])('parses %s', (input, expected) => {
    expect(parseAmountToMinor(input, 'EUR')).toBe(expected);
  });

  it.each(['', 'abc', '0', '-5', '1.234,5,6', '1.2.3,4', '12.345678', '1,23.456,78'])('rejects %j', (input) => {
    expect(parseAmountToMinor(input, 'EUR')).toBeUndefined();
  });

  it('respects the currency decimals', () => {
    expect(parseAmountToMinor('1.234', 'KWD')).toBe(1234);
    expect(parseAmountToMinor('500', 'JPY')).toBe(500);
    expect(parseAmountToMinor('5.5', 'JPY')).toBeUndefined();
  });

  it('formats minor units', () => {
    expect(formatMoney(123456, 'EUR', 'en')).toBe('€1,234.56');
  });
});
