/** Request schemas, filters, and sorts of API-14 and API-16 to 22 (Stage 07). */
import { describe, expect, it } from 'vitest';
import { Types } from '../../shared/odm.js';
import {
  accountHistoryQuerySchema,
  accountListQuerySchema,
  customerAccountListQuerySchema,
  openAccountBodySchema,
} from './account.schemas.js';
import { accountHistoryFilter, accountListFilter, accountListSort } from './account.service.js';

const ID = '0123456789abcdef01234567';

describe('API-18 body (BR-ACC-02)', () => {
  it('accepts the customer and the type only', () => {
    expect(openAccountBodySchema.parse({ customerId: ID, accountType: 'savings' })).toStrictEqual({
      customerId: ID,
      accountType: 'savings',
    });
  });

  it.each([
    { customerId: ID, accountType: 'current', balanceMinor: 0 },
    { customerId: ID, accountType: 'current', currency: 'ILS' },
    { customerId: ID, accountType: 'current', status: 'active' },
    { customerId: ID, accountType: 'current', accountNumber: 'ACC-00000001' },
    { customerId: ID, accountType: 'checking' },
    { customerId: ID.toUpperCase(), accountType: 'current' },
    { customerId: { $ne: null }, accountType: 'current' },
    { accountType: 'current' },
    { customerId: ID },
  ])('refuses %o', (body) => {
    expect(openAccountBodySchema.safeParse(body).success).toBe(false);
  });
});

describe('list queries', () => {
  it('defaults the page and refuses what is not allowlisted', () => {
    expect(accountListQuerySchema.parse({})).toStrictEqual({ page: 1, pageSize: 20 });
    for (const query of [
      { sort: 'customerId' },
      { status: 'open' },
      { accountType: ['current', 'savings'] },
      { customerId: 'x' },
      { from: '2026-01-01' },
    ]) {
      expect(accountListQuerySchema.safeParse(query).success).toBe(false);
    }
  });

  it('accepts no search on API-14 and API-22 (D7-12)', () => {
    expect(customerAccountListQuerySchema.safeParse({ search: 'ACC' }).success).toBe(false);
    expect(customerAccountListQuerySchema.safeParse({ sort: 'balanceMinor' }).success).toBe(false);
    expect(accountHistoryQuerySchema.safeParse({ search: 'TRX' }).success).toBe(false);
    expect(
      accountHistoryQuerySchema.safeParse({ from: '2026-02-02', to: '2026-02-01' }).success,
    ).toBe(false);
    expect(accountHistoryQuerySchema.parse({ type: 'deposit', sort: 'amountMinor' })).toMatchObject(
      {
        type: 'deposit',
        sort: 'amountMinor',
      },
    );
  });
});

describe('API-16 filter and sorts (D7-08)', () => {
  it('upper-cases an ASCII number prefix and escapes it', () => {
    const filter = accountListFilter({ page: 1, pageSize: 20, search: 'acc-0a.*' });
    expect(filter['accountNumber']).toMatchObject({ $regex: String.raw`^ACC\-0A\.\*` });
  });

  it('keeps a non-ASCII term as it is, so that it matches nothing', () => {
    const filter = accountListFilter({ page: 1, pageSize: 20, search: 'ß' });
    expect(filter['accountNumber']).toMatchObject({ $regex: '^ß' });
  });

  it('orders by the unique number alone, and every other key with _id', () => {
    expect(accountListSort({ sort: 'accountNumber' })).toStrictEqual({ accountNumber: 1 });
    expect(accountListSort({ sort: 'accountNumber', order: 'desc' })).toStrictEqual({
      accountNumber: -1,
    });
    expect(accountListSort({})).toStrictEqual({ createdAt: -1, _id: -1 });
    expect(accountListSort({ sort: 'balanceMinor' })).toStrictEqual({ balanceMinor: 1, _id: 1 });
    expect(accountListSort({ sort: 'amountMinor', order: 'desc' })).toStrictEqual({
      amountMinor: -1,
      _id: -1,
    });
  });

  it('finds an account on either side of a movement (API-22)', () => {
    const id = new Types.ObjectId(ID);
    expect(accountHistoryFilter(id, { page: 1, pageSize: 20 })).toStrictEqual({
      $or: [{ sourceAccountId: id }, { destinationAccountId: id }],
    });
  });
});
