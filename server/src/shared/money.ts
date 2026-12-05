/**
 * Money is integer agorot (1 ILS = 100 agorot). Application code uses safe-integer
 * `number`; storage uses BSON int64, read and written as `bigint`. The two functions
 * `toStoredMinor` and `fromStoredMinor` are the only conversion boundary.
 * See docs/decisions/ADR-005-integer-minor-unit-money.md.
 */
export const CURRENCY = 'ILS';

export const MIN_TRANSACTION_MINOR = 1;
export const MAX_TRANSACTION_MINOR = 100_000_000;
export const MIN_BALANCE_MINOR = 0;
export const MAX_BALANCE_MINOR = 1_000_000_000;

export type MoneyErrorCode =
  'VALIDATION_ERROR' | 'AMOUNT_EXCEEDS_LIMIT' | 'BALANCE_LIMIT_EXCEEDED' | 'AGGREGATE_OUT_OF_RANGE';

/** Carries a stable code and a message that never contains the rejected value. */
export class MoneyError extends Error {
  override readonly name = 'MoneyError';

  constructor(
    readonly code: MoneyErrorCode,
    message: string,
  ) {
    super(message);
  }
}

function requireSafeInteger(value: unknown): number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value)) {
    throw new MoneyError('VALIDATION_ERROR', 'The amount must be a whole number of agorot.');
  }
  return value;
}

/** BR-LIM-01: an integer from 1 to 100,000,000 agorot. */
export function parseTransactionAmount(value: unknown): number {
  const amount = requireSafeInteger(value);
  if (amount < MIN_TRANSACTION_MINOR) {
    throw new MoneyError('VALIDATION_ERROR', 'The amount must be at least one agora.');
  }
  if (amount > MAX_TRANSACTION_MINOR) {
    throw new MoneyError('AMOUNT_EXCEEDS_LIMIT', 'The amount exceeds the transaction limit.');
  }
  return amount;
}

/** BR-LIM-02: an integer from 0 to 1,000,000,000 agorot. */
export function parseBalance(value: unknown): number {
  const balance = requireSafeInteger(value);
  if (balance < MIN_BALANCE_MINOR) {
    throw new MoneyError('VALIDATION_ERROR', 'A balance cannot be negative.');
  }
  if (balance > MAX_BALANCE_MINOR) {
    throw new MoneyError('BALANCE_LIMIT_EXCEEDED', 'The balance exceeds the balance limit.');
  }
  return balance;
}

export function assertCurrency(value: unknown): typeof CURRENCY {
  if (value !== CURRENCY) {
    throw new MoneyError('VALIDATION_ERROR', 'Only ILS is supported.');
  }
  return CURRENCY;
}

export function toStoredMinor(value: number): bigint {
  return BigInt(requireSafeInteger(value));
}

const MAX_SAFE = BigInt(Number.MAX_SAFE_INTEGER);

/** Converts a stored int64 (or an aggregate of them) without ever losing precision. */
export function fromStoredMinor(value: bigint): number {
  if (value > MAX_SAFE || value < -MAX_SAFE) {
    throw new MoneyError('AGGREGATE_OUT_OF_RANGE', 'The amount is outside the supported range.');
  }
  return Number(value);
}

const aggregateOutOfRange = () =>
  new MoneyError('AGGREGATE_OUT_OF_RANGE', 'The aggregate is outside the supported range.');

/**
 * A database sum (`$sum` of int64 values, or a count) as an exact `bigint`. The driver
 * reads int64 as `bigint` and int32 as a safe integer `number`; the database answers a
 * double only when an int64 sum overflows, so any other value is refused
 * (BR-LIM-03, BR-RPT-06: never an approximate figure).
 */
export function aggregateToBigInt(value: unknown): bigint {
  if (typeof value === 'bigint') return value;
  if (typeof value === 'number' && Number.isSafeInteger(value)) return BigInt(value);
  throw aggregateOutOfRange();
}

/** A database sum as a safe-integer amount, or `AGGREGATE_OUT_OF_RANGE`. */
export function fromAggregateMinor(value: unknown): number {
  return fromStoredMinor(aggregateToBigInt(value));
}

/** BR-LIM-03: exact integer addition that fails instead of approximating. */
export function sumMinor(values: readonly number[]): number {
  let total = 0n;
  for (const value of values) total += toStoredMinor(value);
  return fromStoredMinor(total);
}
