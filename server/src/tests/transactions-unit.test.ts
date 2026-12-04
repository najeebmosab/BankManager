/**
 * Stage 08 pure units: request normalization and fingerprinting (BR-LIM-01, BR-IDM-02,
 * BR-FIN-07), the strict request schemas (10 §6), the fixed rejection wording (10 §6),
 * and the FinancialOperation DTO (FD-01). No database is used.
 */
import { describe, expect, it } from 'vitest';
import { Types } from '../shared/odm.js';
import { FINAL_REJECTION_CODES } from '../modules/transactions/financial-operation.model.js';
import {
  financialOperationSchema,
  type StoredOperation,
  toFinancialOperation,
} from '../modules/transactions/financial-operation.dto.js';
import {
  normalizeRequest,
  OPERATION_PERMISSIONS,
  rejectionError,
} from '../modules/transactions/financial.service.js';
import {
  depositBodySchema,
  registerOperationBodySchema,
  transactionListQuerySchema,
  transferBodySchema,
} from '../modules/transactions/transaction.schemas.js';
import { AppError } from '../shared/errors.js';

const first = new Types.ObjectId().toHexString();
const second = new Types.ObjectId().toHexString();

function failure(action: () => unknown): AppError {
  try {
    action();
  } catch (error) {
    if (error instanceof AppError) return error;
    throw error;
  }
  throw new Error('Expected a failure.');
}

describe('normalizeRequest', () => {
  it('normalizes the description to NFC and trims it before fingerprinting', () => {
    const composed = normalizeRequest({
      operation: 'deposit',
      destinationAccountId: first,
      amountMinor: 100,
      description: '  Café  ',
    });
    const decomposed = normalizeRequest({
      operation: 'deposit',
      destinationAccountId: first,
      amountMinor: 100,
      description: 'Café',
    });
    expect(composed.description).toBe('Café');
    expect(decomposed.fingerprint).toBe(composed.fingerprint);
    expect(composed.fingerprint).toMatch(/^[0-9a-f]{64}$/);
  });

  it('fingerprints every field that changes the movement', () => {
    const base = {
      operation: 'transfer' as const,
      sourceAccountId: first,
      destinationAccountId: second,
      amountMinor: 100,
      description: 'Rent',
    };
    const reference = normalizeRequest(base).fingerprint;
    for (const change of [
      { amountMinor: 101 },
      { description: 'Rent.' },
      { sourceAccountId: second, destinationAccountId: first },
    ]) {
      expect(normalizeRequest({ ...base, ...change }).fingerprint).not.toBe(reference);
    }
    expect(
      normalizeRequest({
        operation: 'deposit',
        destinationAccountId: second,
        amountMinor: 100,
        description: 'Rent',
      }).fingerprint,
    ).not.toBe(reference);
  });

  it('ignores the account a single-sided operation does not use', () => {
    const deposit = normalizeRequest({
      operation: 'deposit',
      sourceAccountId: second,
      destinationAccountId: first,
      amountMinor: 1,
      description: 'x',
    });
    expect(deposit.sourceAccountId).toBeNull();
    expect(deposit.destinationAccountId?.toHexString()).toBe(first);
  });

  it.each([
    [0, 400, 'VALIDATION_ERROR'],
    [-1, 400, 'VALIDATION_ERROR'],
    [1.5, 400, 'VALIDATION_ERROR'],
    [100_000_001, 422, 'AMOUNT_EXCEEDS_LIMIT'],
  ])('refuses the amount %s with %s %s', (amountMinor, status, code) => {
    const error = failure(() =>
      normalizeRequest({
        operation: 'deposit',
        destinationAccountId: first,
        amountMinor,
        description: 'x',
      }),
    );
    expect({ status: error.status, code: error.code }).toStrictEqual({ status, code });
  });

  it('accepts exactly the limit of 100,000,000 agorot', () => {
    expect(
      normalizeRequest({
        operation: 'deposit',
        destinationAccountId: first,
        amountMinor: 100_000_000,
        description: 'x',
      }).amountMinor,
    ).toBe(100_000_000);
  });

  it.each(['', '   ', 'x'.repeat(201)])('refuses the description %j', (description) => {
    const error = failure(() =>
      normalizeRequest({
        operation: 'deposit',
        destinationAccountId: first,
        amountMinor: 1,
        description,
      }),
    );
    expect(error.code).toBe('VALIDATION_ERROR');
  });

  it('refuses a transfer to the same account with 422 SAME_ACCOUNT_TRANSFER', () => {
    const error = failure(() =>
      normalizeRequest({
        operation: 'transfer',
        sourceAccountId: first,
        destinationAccountId: first,
        amountMinor: 1,
        description: 'x',
      }),
    );
    expect({ status: error.status, code: error.code }).toStrictEqual({
      status: 422,
      code: 'SAME_ACCOUNT_TRANSFER',
    });
  });
});

describe('request schemas', () => {
  it('accept no currency, balance, status, number, or unknown field', () => {
    for (const extra of [
      'currency',
      'balanceMinor',
      'status',
      'transactionNumber',
      'performedBy',
    ]) {
      expect(
        depositBodySchema.safeParse({
          destinationAccountId: first,
          amountMinor: 1,
          description: 'x',
          [extra]: 'x',
        }).success,
        extra,
      ).toBe(false);
    }
  });

  it('refuse operator objects, strings, and floats as amounts', () => {
    for (const amountMinor of [{ $gt: 0 }, '100', 1.25, 0, Number.MAX_SAFE_INTEGER + 1]) {
      expect(
        transferBodySchema.safeParse({
          sourceAccountId: first,
          destinationAccountId: second,
          amountMinor,
          description: 'x',
        }).success,
      ).toBe(false);
    }
  });

  it('registers exactly the three operations, each with its own accounts', () => {
    expect(
      registerOperationBodySchema.safeParse({
        operation: 'deposit',
        destinationAccountId: first,
        amountMinor: 1,
        description: 'x',
      }).success,
    ).toBe(true);
    for (const body of [
      { operation: 'refund', destinationAccountId: first, amountMinor: 1, description: 'x' },
      { operation: 'withdrawal', destinationAccountId: first, amountMinor: 1, description: 'x' },
      { operation: 'deposit', sourceAccountId: first, amountMinor: 1, description: 'x' },
      { operation: 'transfer', sourceAccountId: first, amountMinor: 1, description: 'x' },
    ]) {
      expect(registerOperationBodySchema.safeParse(body).success, JSON.stringify(body)).toBe(false);
    }
  });

  it('pages API-23 with the shared defaults and refuses unknown sorts', () => {
    expect(transactionListQuerySchema.parse({})).toMatchObject({ page: 1, pageSize: 20 });
    expect(transactionListQuerySchema.safeParse({ sort: 'balanceMinor' }).success).toBe(false);
  });
});

describe('fixed rejection answers', () => {
  it('maps every final code to a fixed message without figures, and permissions per operation', () => {
    for (const code of FINAL_REJECTION_CODES) {
      const error = rejectionError(code);
      expect(error.code).toBe(code);
      expect(error.message).not.toMatch(/\d/);
      expect([404, 409, 422]).toContain(error.status);
    }
    expect(OPERATION_PERMISSIONS).toStrictEqual({
      deposit: 'transactions.deposit',
      withdrawal: 'transactions.withdraw',
      transfer: 'transactions.transfer',
    });
  });
});

describe('toFinancialOperation', () => {
  const created = new Date('2026-12-04T10:00:00.000Z');
  const stored = (overrides: Partial<StoredOperation>): StoredOperation => ({
    _id: new Types.ObjectId(),
    performedBy: new Types.ObjectId(),
    operation: 'transfer',
    sourceAccountId: new Types.ObjectId(first),
    destinationAccountId: new Types.ObjectId(second),
    amountMinor: 1_250n,
    currency: 'ILS',
    description: 'Rent',
    status: 'pending',
    transactionId: null,
    rejectionCode: null,
    createdAt: created,
    resolvedAt: null,
    ...overrides,
  });

  it('names accounts only when the numbers are given, and fits the strict schema', () => {
    const blind = toFinancialOperation(stored({}), {});
    expect(blind.source).toStrictEqual({ id: first });
    expect(blind.amountMinor).toBe(1_250);
    const named = toFinancialOperation(stored({}), {
      accountNumbers: new Map([[first, 'ACC-10000001']]),
    });
    expect(named.source).toStrictEqual({ id: first, accountNumber: 'ACC-10000001' });
    expect(named.destination).toStrictEqual({ id: second });
    expect(financialOperationSchema.safeParse(named).success).toBe(true);
  });

  it('presents an executed record with its transaction, and a rejection with its code', () => {
    const transactionId = new Types.ObjectId();
    const executed = toFinancialOperation(
      stored({ status: 'executed', transactionId, resolvedAt: created }),
      { transactionNumber: 'TRX-10000001' },
    );
    expect(executed.transaction).toStrictEqual({
      id: transactionId.toHexString(),
      transactionNumber: 'TRX-10000001',
    });
    const rejected = toFinancialOperation(
      stored({ status: 'rejected', rejectionCode: 'INSUFFICIENT_BALANCE', resolvedAt: created }),
      {},
    );
    expect(rejected.rejectionCode).toBe('INSUFFICIENT_BALANCE');
    expect(financialOperationSchema.safeParse(rejected).success).toBe(true);
  });

  it('presents a tombstone without any payload', () => {
    const tombstone = toFinancialOperation(
      stored({
        operation: null,
        sourceAccountId: null,
        destinationAccountId: null,
        amountMinor: null,
        currency: null,
        description: null,
        status: 'cancelled',
        resolvedAt: created,
      }),
      {},
    );
    expect(Object.keys(tombstone).sort()).toStrictEqual([
      'amountMinor',
      'createdAt',
      'currency',
      'description',
      'id',
      'operation',
      'resolvedAt',
      'status',
    ]);
    expect(financialOperationSchema.safeParse(tombstone).success).toBe(true);
  });
});
