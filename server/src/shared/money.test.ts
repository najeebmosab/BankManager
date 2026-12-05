import { describe, expect, it } from 'vitest';
import { mongo } from './odm.js';
import {
  aggregateToBigInt,
  assertCurrency,
  fromAggregateMinor,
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

describe('T-FIN-17 database aggregates (BR-LIM-03, BR-RPT-06, D9-04)', () => {
  const MAX = BigInt(Number.MAX_SAFE_INTEGER);

  it('accepts an int64 sum as bigint and an int32 sum or count as a safe number', () => {
    expect(fromAggregateMinor(0)).toBe(0);
    expect(fromAggregateMinor(0n)).toBe(0);
    expect(fromAggregateMinor(2_147_483_647)).toBe(2_147_483_647);
    expect(fromAggregateMinor(1_000_000_000_000n)).toBe(1_000_000_000_000);
    expect(fromAggregateMinor(MAX)).toBe(Number.MAX_SAFE_INTEGER);
    expect(aggregateToBigInt(MAX + 1n)).toBe(MAX + 1n);
  });

  it('refuses an int64 sum beyond the safe range, without a partial figure', () => {
    expect(codeOf(() => fromAggregateMinor(MAX + 1n))).toBe('AGGREGATE_OUT_OF_RANGE');
    expect(codeOf(() => fromAggregateMinor(9_223_372_036_854_775_807n))).toBe(
      'AGGREGATE_OUT_OF_RANGE',
    );
  });

  it.each<[string, unknown]>([
    // The database answers a double when an int64 sum overflows.
    ['an overflowed double', 2 ** 63],
    ['an unsafe number', Number.MAX_SAFE_INTEGER + 1],
    ['a fraction', 0.5],
    ['NaN', Number.NaN],
    ['infinity', Number.POSITIVE_INFINITY],
    // A driver Long (no useBigInt64) is not trusted to be exact here.
    ['a driver Long', mongo.Long.fromNumber(5)],
    ['a decimal', mongo.Decimal128.fromString('5')],
    ['a string', '5'],
    ['null', null],
    ['undefined', undefined],
  ])('refuses %s as AGGREGATE_OUT_OF_RANGE', (_label, value) => {
    expect(codeOf(() => aggregateToBigInt(value))).toBe('AGGREGATE_OUT_OF_RANGE');
    expect(codeOf(() => fromAggregateMinor(value))).toBe('AGGREGATE_OUT_OF_RANGE');
  });

  it('never puts the refused value in the message', () => {
    expect(() => fromAggregateMinor(9_876_543_210_987_654_321n)).not.toThrow(/9876543210/);
    expect(() => fromAggregateMinor(MAX + 1n)).toThrow(MoneyError);
  });
});
