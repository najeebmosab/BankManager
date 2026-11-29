import { describe, expect, it } from 'vitest';
import { formatCount, formatMoney, parseAmount } from './money';

describe('formatMoney', () => {
  it.each([
    [0, '₪0.00'],
    [5, '₪0.05'],
    [125_000, '₪1,250.00'],
    [1_000_000_000, '₪10,000,000.00'],
    [-125_000, '−₪1,250.00'],
  ])('formats %i agorot', (minor, text) => {
    expect(formatMoney(minor)).toBe(text);
  });

  it('signs a positive amount only on request, never zero', () => {
    expect(formatMoney(100, { signed: true })).toBe('+₪1.00');
    expect(formatMoney(0, { signed: true })).toBe('₪0.00');
  });

  it('refuses fractional and unsafe amounts', () => {
    expect(() => formatMoney(1.5)).toThrow(RangeError);
    expect(() => formatMoney(Number.MAX_SAFE_INTEGER + 1)).toThrow(RangeError);
    expect(() => formatMoney(Number.NaN)).toThrow(RangeError);
  });

  it('groups counts', () => {
    expect(formatCount(1234567)).toBe('1,234,567');
  });
});

describe('parseAmount', () => {
  it.each([
    ['1', 100],
    ['0.01', 1],
    ['1250.5', 125_050],
    ['1,250.50', 125_050],
    ['₪ 19.99', 1999],
    ['007', 700],
    ['12.', 1200],
    ['1,000,000.00', 100_000_000],
  ])('parses %s', (text, minor) => {
    expect(parseAmount(text)).toEqual({ ok: true, minor });
  });

  it.each([
    '',
    '0',
    '0.00',
    '-1',
    '+1',
    '1e3',
    '1.234',
    '1,25',
    '.5',
    '1 000',
    'abc',
    '1000000.01',
    '99999999999999999999',
  ])('rejects "%s"', (text) => {
    expect(parseAmount(text).ok).toBe(false);
  });
});
