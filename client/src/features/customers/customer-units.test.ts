import { describe, expect, it } from 'vitest';
import { ApiError, sessionChangedError } from '@/lib/api-error';
import {
  customerKeys,
  customerListPath,
  forgetSearchReference,
  searchReference,
} from './customer-api';
import { customerFailureOf } from './customer-failure';
import {
  businessToday,
  changedFields,
  customerFormSchema,
  type CustomerFormValues,
  recordShows,
} from './customer-form-schemas';
import { isAllowedTransition, statusActionsFor } from './customer-model';

const VALUES: CustomerFormValues = {
  firstName: 'Layla',
  lastName: 'Haddad',
  nationalId: '123456789',
  dateOfBirth: '1990-05-17',
  email: 'layla@example.test',
  phone: '+972500000100',
  address: '27 Test Avenue',
};

const params = {
  page: 1,
  pageSize: 20,
  sort: 'createdAt' as const,
  order: 'desc' as const,
  status: 'active' as const,
};

describe('customer query keys', () => {
  it('never contain the search term, a name, or a national ID', () => {
    const byName = customerKeys.list({ ...params, search: 'Haddad' });
    const byNationalId = customerKeys.list({ ...params, search: '123456789' });

    expect(JSON.stringify(byName)).not.toContain('Haddad');
    expect(JSON.stringify(byNationalId)).not.toContain('123456789');
    expect(byName).not.toEqual(byNationalId);
  });

  it('give one term one reference, and no search the reference 0', () => {
    expect(searchReference('Kfir')).toBe(searchReference(' Kfir '));
    expect(searchReference('')).toBe(0);
    expect(customerKeys.list({ ...params, search: '' })).toEqual([
      'customers',
      'list',
      { ...params, searchRef: 0 },
    ]);
  });

  it('give a new term a new number and keep it for the same term (G3-CS-2)', () => {
    const first = searchReference('Term A');
    const second = searchReference('Term B');
    expect(second).not.toBe(first);
    expect(searchReference('Term B')).toBe(second);
  });

  it('give the same term a new number once forgotten (G3-CS-2)', () => {
    const before = searchReference('Term C');
    forgetSearchReference();
    const after = searchReference('Term C');
    expect(after).not.toBe(before);
    expect(searchReference('Term C')).toBe(after);
  });

  it('send the term only in the request, with the filters', () => {
    expect(
      customerListPath({ ...params, search: ' Haddad ', from: '2026-01-01', to: '2026-02-01' }),
    ).toBe(
      '/customers?page=1&pageSize=20&sort=createdAt&order=desc&search=Haddad&status=active&from=2026-01-01&to=2026-02-01',
    );
  });
});

describe('customer form rules', () => {
  const schema = customerFormSchema('2026-12-03');

  it('accepts a complete customer and trims it', () => {
    const result = schema.safeParse({ ...VALUES, firstName: '  Layla  ' });
    expect(result.success && result.data.firstName).toBe('Layla');
  });

  it.each([
    ['a name over 50 characters', { firstName: 'x'.repeat(51) }],
    ['a national ID of 8 digits', { nationalId: '12345678' }],
    ['a national ID with letters', { nationalId: '12345678a' }],
    ['an impossible date', { dateOfBirth: '1990-02-30' }],
    ['today as date of birth', { dateOfBirth: '2026-12-03' }],
    ['a date more than 120 years ago', { dateOfBirth: '1906-12-02' }],
    ['a short phone', { phone: '123456' }],
    ['an address with a line break', { address: 'Line one\nLine two' }],
    ['an address over 200 characters', { address: 'a'.repeat(201) }],
    ['an email over 254 characters', { email: `${'a'.repeat(250)}@example.test` }],
  ])('refuses %s', (_, change) => {
    expect(schema.safeParse({ ...VALUES, ...change }).success).toBe(false);
  });

  it('accepts the earliest date exactly 120 years ago', () => {
    expect(schema.safeParse({ ...VALUES, dateOfBirth: '1906-12-03' }).success).toBe(true);
  });

  it('dates "today" in Asia/Jerusalem', () => {
    // 22:30 UTC on 2 December is already 3 December in Jerusalem.
    expect(businessToday(new Date('2026-12-02T22:30:00Z'))).toBe('2026-12-03');
  });

  it('finds only changed fields; a change of email case is none', () => {
    expect(changedFields(VALUES, { ...VALUES, email: 'LAYLA@example.test' })).toEqual({});
    expect(changedFields(VALUES, { ...VALUES, phone: '+972500000999' })).toEqual({
      phone: '+972500000999',
    });
  });

  it('tells whether a record already holds sent values', () => {
    const record = {
      id: 'x',
      customerNumber: 'CUS-1',
      status: 'active' as const,
      createdAt: '',
      updatedAt: '',
      ...VALUES,
    };
    expect(recordShows(record, { phone: '+972500000100' })).toBe(true);
    expect(recordShows(record, { phone: '+972500000999' })).toBe(false);
  });
});

describe('customer transitions (BR-CUS-04)', () => {
  it('offers suspend and deactivate from active, reactivate otherwise', () => {
    expect(statusActionsFor('active')).toEqual(['suspend', 'deactivate']);
    expect(statusActionsFor('suspended')).toEqual(['reactivate']);
    expect(statusActionsFor('inactive')).toEqual(['reactivate']);
    expect(isAllowedTransition('deactivate', 'suspended')).toBe(false);
    expect(isAllowedTransition('suspend', 'inactive')).toBe(false);
  });
});

describe('customer failures', () => {
  const refusal = (status: number, code: string) =>
    new ApiError(status, code, 'Server text that is never shown.', 'req_1');

  it.each([
    ['no answer', new ApiError(0, 'NETWORK_ERROR', 'Unreachable.')],
    ['an unknown outcome', refusal(503, 'TRANSACTION_OUTCOME_UNKNOWN')],
    ['a server failure', refusal(500, 'INTERNAL_ERROR')],
    ['a discarded answer', sessionChangedError()],
    ['a value that is not an API error', new Error('unexpected')],
  ])('never claims a result for %s', (_, error) => {
    expect(customerFailureOf(error).kind).toBe('unknown');
  });

  it('treats an unreadable 2xx answer as an unknown outcome (G3-CS-1)', () => {
    const failure = customerFailureOf(
      new ApiError(201, 'INVALID_RESPONSE', 'The server returned an unexpected response.'),
    );
    expect(failure.kind).toBe('unknown');
  });

  it('treats IDENTIFIER_GENERATION_FAILED as a definite failure that may be retried', () => {
    const failure = customerFailureOf(refusal(500, 'IDENTIFIER_GENERATION_FAILED'));
    expect(failure).toMatchObject({ kind: 'refused', retry: true });
  });

  it.each([
    ['DUPLICATE_NATIONAL_ID', 409, 'fields'],
    ['CONCURRENT_MODIFICATION', 409, 'concurrent'],
    ['INVALID_STATUS_TRANSITION', 409, 'invalidTransition'],
    ['CUSTOMER_HAS_OPEN_ACCOUNTS', 409, 'openAccounts'],
    ['FORBIDDEN', 403, 'refused'],
  ])('maps %s', (code, status, kind) => {
    const failure = customerFailureOf(refusal(status, code));
    expect(failure.kind).toBe(kind);
    expect(JSON.stringify(failure)).not.toContain('Server text');
  });
});
