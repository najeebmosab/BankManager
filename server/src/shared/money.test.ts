import { describe, expect, it } from 'vitest';
import {
  assertCurrency,
  fromStoredMinor,
  MoneyError,
  parseBalance,
  parseTransactionAmount,
  sumMinor,
  toStoredMinor,
} from './money.js';

const NOT_INTEGERS: unknown[] = [
  1.5,
  0.1,
  '100',
  null,
  undefined,
  Number.NaN,
  Number.POSITIVE_INFINITY,
  Number.MAX_SAFE_INTEGER + 1,
  100n,
  {},
  [1],
  true,
];

const codeOf = (attempt: () => unknown) => {
  try {
    attempt();
  } catch (error) {
    return error instanceof MoneyError ? error.code : 'other';
  }
  return 'accepted';
};

describe('T-DB-06 transaction amount limits', () => {
  it.each([1, 2, 99_999_999, 100_000_000])('accepts %d', (value) => {
    expect(parseTransactionAmount(value)).toBe(value);
  });

  it.each([
    [0, 'VALIDATION_ERROR'],
    [-1, 'VALIDATION_ERROR'],
    [100_000_001, 'AMOUNT_EXCEEDS_LIMIT'],
    [Number.MAX_SAFE_INTEGER, 'AMOUNT_EXCEEDS_LIMIT'],
  ])('rejects %d with %s', (value, code) => {
    expect(codeOf(() => parseTransactionAmount(value))).toBe(code);
  });

  it.each(NOT_INTEGERS)('rejects the non-integer %s', (value) => {
    expect(codeOf(() => parseTransactionAmount(value))).toBe('VALIDATION_ERROR');
  });
});

describe('T-DB-06 balance limits', () => {
  it.each([0, 1, 1_000_000_000])('accepts %d', (value) => {
    expect(parseBalance(value)).toBe(value);
  });

  it.each([
    [-1, 'VALIDATION_ERROR'],
    [1_000_000_001, 'BALANCE_LIMIT_EXCEEDED'],
  ])('rejects %d with %s', (value, code) => {
    expect(codeOf(() => parseBalance(value))).toBe(code);
  });

  it.each(NOT_INTEGERS)('rejects the non-integer %s', (value) => {
    expect(codeOf(() => parseBalance(value))).toBe('VALIDATION_ERROR');
  });
});

describe('T-DB-06 storage conversion and aggregates', () => {
  it('converts safe integers in both directions', () => {
    expect(toStoredMinor(1_000_000_000)).toBe(1_000_000_000n);
    expect(fromStoredMinor(1_000_000_000n)).toBe(1_000_000_000);
    expect(fromStoredMinor(BigInt(Number.MAX_SAFE_INTEGER))).toBe(Number.MAX_SAFE_INTEGER);
    expect(codeOf(() => toStoredMinor(0.5))).toBe('VALIDATION_ERROR');
  });

  it.each([1n, -1n])('never rounds a stored value beyond the safe range (%s)', (sign) => {
    const beyond = sign * (BigInt(Number.MAX_SAFE_INTEGER) + 1n);
    expect(codeOf(() => fromStoredMinor(beyond))).toBe('AGGREGATE_OUT_OF_RANGE');
  });

  it('adds exactly and fails instead of approximating', () => {
    expect(sumMinor([])).toBe(0);
    expect(sumMinor([100_000_000, 1, 2])).toBe(100_000_003);
    expect(codeOf(() => sumMinor([Number.MAX_SAFE_INTEGER, 1]))).toBe('AGGREGATE_OUT_OF_RANGE');
    expect(sumMinor([Number.MAX_SAFE_INTEGER, 1, -1])).toBe(Number.MAX_SAFE_INTEGER);
    expect(codeOf(() => sumMinor([1, 1.5]))).toBe('VALIDATION_ERROR');
  });

  it('accepts only ILS and does not echo rejected values', () => {
    expect(assertCurrency('ILS')).toBe('ILS');
    for (const value of ['USD', 'ils', '', null]) {
      expect(codeOf(() => assertCurrency(value))).toBe('VALIDATION_ERROR');
    }
    expect(() => parseTransactionAmount(987_654_321)).not.toThrow(/987654321/);
  });
});
