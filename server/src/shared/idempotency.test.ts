import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import {
  compareFingerprint,
  isIdempotencyKeyCollision,
  normalizeDescription,
  parseIdempotencyKey,
  requestFingerprint,
} from './idempotency.js';

const KEY = '3f2504e0-4f89-41d3-9a0c-0305e82c3301';
const A = '65a1b2c3d4e5f60718293a4b';
const B = '65a1b2c3d4e5f60718293a4c';
const transfer = {
  operation: 'transfer',
  sourceAccountId: A,
  destinationAccountId: B,
  amountMinor: 500,
  description: 'Rent',
} as const;

describe('T-DB-09 idempotency keys', () => {
  it('normalizes a UUID to lowercase', () => {
    expect(parseIdempotencyKey(KEY.toUpperCase())).toBe(KEY);
    expect(parseIdempotencyKey(KEY)).toBe(KEY);
  });

  it.each([undefined, ''])('requires a key (%s)', (value) => {
    expect(() => parseIdempotencyKey(value)).toThrow(
      expect.objectContaining({ code: 'IDEMPOTENCY_KEY_REQUIRED' }) as Error,
    );
  });

  it.each([null, 5, 'abc', `${KEY} `, KEY.replaceAll('-', ''), [KEY], `{${KEY}}`])(
    'rejects the malformed key %s',
    (value) => {
      expect(() => parseIdempotencyKey(value)).toThrow(
        expect.objectContaining({ code: 'VALIDATION_ERROR' }) as Error,
      );
    },
  );
});

describe('T-DB-09 request fingerprint', () => {
  it('is SHA-256 over the canonical serialization with a fixed key order', () => {
    const canonical =
      `{"operation":"transfer","sourceAccountId":"${A}","destinationAccountId":"${B}",` +
      '"amountMinor":500,"currency":"ILS","description":"Rent"}';
    expect(requestFingerprint(transfer)).toBe(
      createHash('sha256').update(canonical, 'utf8').digest('hex'),
    );
  });

  it('ignores account ID case, surrounding space, and Unicode composition', () => {
    const base = requestFingerprint({ ...transfer, description: 'Café' });
    expect(
      requestFingerprint({
        ...transfer,
        sourceAccountId: A.toUpperCase(),
        description: '  Café  ',
      }),
    ).toBe(base);
  });

  it.each([
    ['amount', { amountMinor: 501 }],
    ['description', { description: 'rent' }],
    ['source', { sourceAccountId: B }],
    ['direction', { sourceAccountId: B, destinationAccountId: A }],
  ])('changes with the %s', (_label, change) => {
    expect(requestFingerprint({ ...transfer, ...change })).not.toBe(requestFingerprint(transfer));
  });

  it('differs between operations on the same account', () => {
    const shared = { amountMinor: 500, description: 'Rent' };
    expect(
      requestFingerprint({ operation: 'deposit', destinationAccountId: A, ...shared }),
    ).not.toBe(requestFingerprint({ operation: 'withdrawal', sourceAccountId: A, ...shared }));
  });

  it('rejects an invalid account, amount, or description', () => {
    expect(() => requestFingerprint({ ...transfer, sourceAccountId: 'abc' })).toThrow();
    expect(() => requestFingerprint({ ...transfer, amountMinor: 0 })).toThrow();
    expect(() => requestFingerprint({ ...transfer, description: '   ' })).toThrow();
  });

  it('bounds the description to 1..200 code points', () => {
    expect(normalizeDescription('x'.repeat(200))).toHaveLength(200);
    expect(Array.from(normalizeDescription('\u{1F4B0}'.repeat(200)))).toHaveLength(200);
    expect(() => normalizeDescription('x'.repeat(201))).toThrow();
    expect(() => normalizeDescription('')).toThrow();
  });

  it('replays an equal fingerprint and reports any other as a conflict', () => {
    expect(compareFingerprint('a', 'a')).toBe('replay');
    expect(compareFingerprint('a', 'b')).toBe('conflict');
  });

  it('recognizes only a collision on the employee-scoped key index', () => {
    const error = (keyPattern: object) => ({ code: 11_000, keyPattern });
    expect(isIdempotencyKeyCollision(error({ performedBy: 1, idempotencyKey: 1 }))).toBe(true);
    expect(isIdempotencyKeyCollision(error({ transactionNumber: 1 }))).toBe(false);
    expect(isIdempotencyKeyCollision(error({ performedBy: 1, createdAt: 1 }))).toBe(false);
    expect(isIdempotencyKeyCollision(new Error('x'))).toBe(false);
  });
});
