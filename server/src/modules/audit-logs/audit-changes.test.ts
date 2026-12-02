import { describe, expect, it } from 'vitest';
import { findAuditChangeViolations } from './audit-changes.js';

describe('T-DB-12 audit change guard', () => {
  it.each([
    ['no changes', null],
    ['an empty object', {}],
    ['allowed values', { status: ['active', 'suspended'], amountMinor: 5, flag: true }],
    ['a bank name', { bankName: { from: 'A', to: 'B' } }],
    ['permission keys', { permissions: ['customers.view'] }],
    ['dates and nulls', { closedAt: new Date(), previous: null }],
    [
      'redacted personal data',
      {
        nationalId: '[REDACTED]',
        email: '[REDACTED]',
        phone: '[REDACTED]',
        dateOfBirth: '[REDACTED]',
        address: '[REDACTED]',
      },
    ],
  ])('accepts %s', (_label, changes) => {
    expect(findAuditChangeViolations(changes)).toStrictEqual([]);
  });

  it.each(['nationalId', 'email', 'phone', 'dateOfBirth', 'address'])(
    'requires %s to be redacted at any depth and spelling',
    (field) => {
      expect(findAuditChangeViolations({ [field]: 'value' })).toStrictEqual([field]);
      expect(findAuditChangeViolations({ a: [{ [field]: 'value' }] })).toStrictEqual([
        `a.0.${field}`,
      ]);
      expect(findAuditChangeViolations({ [field.toUpperCase()]: 'value' })).toHaveLength(1);
      expect(
        findAuditChangeViolations({ [field]: { from: '[REDACTED]', to: '[REDACTED]' } }),
      ).toHaveLength(1);
    },
  );

  it.each([
    'password',
    'passwordHash',
    'new_password',
    'token',
    'refresh-token',
    'accessToken',
    'cookie',
    'Authorization',
    'credentialToken',
    'idempotencyKey',
    'idempotency_key',
    'requestFingerprint',
    'clientSecret',
    'connectionString',
    'MONGODB_URI',
    'privateKey',
    'resetLink',
    'activationLink',
  ])('forbids the key %s even when redacted', (key) => {
    expect(findAuditChangeViolations({ nested: { [key]: '[REDACTED]' } })).toStrictEqual([
      `nested.${key}`,
    ]);
  });

  it.each([
    ['a connection string', 'mongodb://user:pw@127.0.0.1/db'],
    ['an SRV connection string', 'mongodb+srv://cluster.example.test'],
    ['a password hash', `$2b$12$${'a'.repeat(53)}`],
    ['a JWT', 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.signature'],
    ['a private key', '-----BEGIN PRIVATE KEY-----'],
    ['a token link', 'http://localhost/reset?token=abc'],
  ])('forbids %s as a value', (_label, value) => {
    expect(findAuditChangeViolations({ note: value })).toStrictEqual(['note']);
  });

  it.each(['text', 5, ['a']])('requires an object or null, not %s', (changes) => {
    expect(findAuditChangeViolations(changes)).not.toStrictEqual([]);
  });

  it('refuses class instances, functions, undefined, and excessive depth', () => {
    expect(findAuditChangeViolations({ a: new Map() })).toStrictEqual(['a']);
    expect(findAuditChangeViolations({ a: () => undefined })).toStrictEqual(['a']);
    expect(findAuditChangeViolations({ a: undefined })).toStrictEqual(['a']);
    expect(findAuditChangeViolations({ a: { b: { c: { d: { e: 1 } } } } })).not.toStrictEqual([]);
  });
});

describe('T-DB-12 prefixed and dotted keys', () => {
  it.each(['newEmail', 'customerNationalId', 'customer.email', 'previous_phone'])(
    'requires redaction for %s',
    (key) => {
      expect(findAuditChangeViolations({ [key]: 'synthetic value' })).toStrictEqual([key]);
      expect(findAuditChangeViolations({ [key]: '[REDACTED]' })).toStrictEqual([]);
    },
  );

  it('refuses a dotted secret key', () => {
    expect(findAuditChangeViolations({ 'credential.value': 'x' })).toHaveLength(1);
  });
});

describe('T-DB-12 secrets in long values', () => {
  const jwt = 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.signature';
  const filler = 'x'.repeat(100_000);

  it.each([
    ['a JWT', jwt],
    ['a JWT after a hyphen', `eyJ-${jwt}`],
    ['a connection string', 'mongodb://user:pw@127.0.0.1/db'],
    ['a password hash', '$2b$12$'],
    ['a private key', '-----BEGIN RSA PRIVATE KEY-----'],
    ['a token link', '?token=abc'],
  ])('finds %s inside a long value', (_label, secret) => {
    for (const value of [`${filler} ${secret}`, `${secret} ${filler}`]) {
      expect(findAuditChangeViolations({ note: value })).toStrictEqual(['note']);
    }
  });

  it('finds a JWT whose parts are long', () => {
    const value = `eyJ${filler}.${filler}.x`;
    expect(findAuditChangeViolations({ note: value })).toStrictEqual(['note']);
  });

  it('accepts exactly what the one-expression form of the JWT pattern accepts', () => {
    const expression = /\beyJ[\w-]{5,}\.[\w-]{5,}\./;
    // The parts of a token are listed more often, so that many values hold one.
    const often = ['eyJ', 'aaaaa', '.'].flatMap((piece) => [piece, piece, piece, piece]);
    const pieces = [...often, 'ey', 'aa', '_', '-', ' ', 'é', '='];
    // A fixed sequence, so that a failure can be repeated.
    let seed = 1;
    const next = (limit: number) => {
      seed = (seed * 48_271) % 2_147_483_647;
      return seed % limit;
    };
    let matches = 0;
    for (let round = 0; round < 50_000; round += 1) {
      const value = Array.from({ length: next(10) }, () => pieces[next(pieces.length)]).join('');
      const expected = expression.test(value);
      if (expected) matches += 1;
      expect(findAuditChangeViolations({ note: value }).length === 1, value).toBe(expected);
    }
    expect(matches).toBeGreaterThan(100);
  });

  it.each(['eyJ-', 'eyJ-.', 'eyJaaaaa.', '-----BEGIN ', '.'])(
    'takes time in proportion to the length of a run of "%s"',
    (unit) => {
      const value = unit.repeat(Math.floor(100_000 / unit.length));
      const startedAt = performance.now();

      findAuditChangeViolations({ note: value });

      expect(performance.now() - startedAt).toBeLessThan(500);
    },
  );
});
