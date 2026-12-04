/**
 * The sending logic of the financial screens over the real transport (ADR-014 B+):
 * every answer maps to one outcome, an uncertain registration never executes (R8,
 * T-OPS-11), a lost answer is never a rejection (T-UI-09), and the same key is used
 * throughout. All data is synthetic.
 */
import { describe, expect, it } from 'vitest';
import { createApiClient } from '@/lib/api-client';
import {
  cancelById,
  cancelByKey,
  executeById,
  executeByKey,
  isOutcomeUnknown,
  newIdempotencyKey,
  register,
  registerAndExecute,
} from './financial-flow';
import type { FinancialRequest } from './transaction-model';
import { ApiError } from '@/lib/api-error';

const ID = (n: number) => n.toString(16).padStart(24, '0');
const KEY = '6f1c2a5e-8d4b-4c3a-9e2f-0a1b2c3d4e5f';

const WITHDRAWAL: FinancialRequest = {
  operation: 'withdrawal',
  sourceAccountId: ID(0x101),
  amountMinor: 125_000,
  description: 'Synthetic withdrawal',
};

function operationDto(status: string, overrides: Record<string, unknown> = {}) {
  return {
    id: ID(0x300),
    operation: 'withdrawal',
    source: { id: ID(0x101), accountNumber: 'ACC-TEST0001' },
    amountMinor: 125_000,
    currency: 'ILS',
    description: 'Synthetic withdrawal',
    status,
    createdAt: '2026-12-04T10:00:00.000Z',
    resolvedAt: status === 'pending' ? null : '2026-12-04T10:00:01.000Z',
    ...overrides,
  };
}

const TRANSACTION = {
  id: ID(0x200),
  transactionNumber: 'TXN-TEST0001',
  type: 'withdrawal',
  source: { id: ID(0x101), accountNumber: 'ACC-TEST0001' },
  amountMinor: 125_000,
  currency: 'ILS',
  description: 'Synthetic withdrawal',
  performedBy: {
    id: ID(1),
    employeeNumber: 'EMP-000001',
    firstName: 'First1',
    lastName: 'Sample1',
  },
  createdAt: '2026-12-04T10:00:01.000Z',
};

const json = (status: number, payload: unknown, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(payload), {
    status,
    headers: { 'Content-Type': 'application/json', ...headers },
  });
const success = (data: unknown, status = 201, headers: Record<string, string> = {}) =>
  json(status, { success: true, data }, headers);
const failure = (status: number, code: string, requestId = 'req-1') =>
  json(status, { success: false, error: { code, message: code, requestId } });
const networkError = (): Response => {
  throw new TypeError('Failed to fetch');
};

interface Sent {
  method: string;
  path: string;
  key: string | null;
  body: unknown;
}

/** A transport whose answers come from `script`, in order, recording every request. */
function scripted(...script: (() => Response)[]) {
  const sent: Sent[] = [];
  const fetchImpl: typeof fetch = (input, init) => {
    if (typeof input !== 'string') throw new Error('The transport sends string addresses.');
    const headers = new Headers(init?.headers);
    sent.push({
      method: init?.method ?? 'GET',
      path: input,
      key: headers.get('Idempotency-Key'),
      body: typeof init?.body === 'string' ? JSON.parse(init.body) : undefined,
    });
    const next = script.shift();
    if (!next) throw new Error(`Unscripted request ${input}`);
    return Promise.resolve().then(next);
  };
  return { api: createApiClient('', fetchImpl), sent };
}

describe('classification', () => {
  it('treats a lost, unreadable, or 5xx answer as unknown, and a 4xx as an answer', () => {
    expect(isOutcomeUnknown(new ApiError(0, 'NETWORK_ERROR', 'x'))).toBe(true);
    expect(isOutcomeUnknown(new ApiError(503, 'TRANSACTION_OUTCOME_UNKNOWN', 'x'))).toBe(true);
    expect(isOutcomeUnknown(new ApiError(500, 'INTERNAL_ERROR', 'x'))).toBe(true);
    expect(isOutcomeUnknown(new ApiError(201, 'INVALID_RESPONSE', 'x'))).toBe(true);
    expect(isOutcomeUnknown(new Error('defect'))).toBe(true);
    expect(isOutcomeUnknown(new ApiError(422, 'INSUFFICIENT_BALANCE', 'x'))).toBe(false);
    expect(isOutcomeUnknown(new ApiError(409, 'CONCURRENT_MODIFICATION', 'x'))).toBe(false);
  });

  it('creates a distinct UUID key for every confirmation', () => {
    const keys = new Set(Array.from({ length: 50 }, () => newIdempotencyKey()));
    expect(keys.size).toBe(50);
    for (const key of keys) expect(key).toMatch(/^[0-9a-f-]{36}$/);
  });
});

describe('confirm: register, then execute (T-UI-09)', () => {
  it('registers, then executes once with the same key and exactly the reviewed body', async () => {
    const { api, sent } = scripted(
      () => success(operationDto('pending')),
      () => success(TRANSACTION),
    );
    const outcome = await registerAndExecute(api, KEY, WITHDRAWAL);
    expect(outcome).toMatchObject({ kind: 'executed', replayed: false });
    expect(sent.map(({ method, path, key }) => [method, path, key])).toStrictEqual([
      ['POST', '/transactions/operations', KEY],
      ['POST', '/transactions/withdraw', KEY],
    ]);
    expect(sent[0]?.body).toStrictEqual(WITHDRAWAL);
    expect(sent[1]?.body).toStrictEqual({
      sourceAccountId: WITHDRAWAL.sourceAccountId,
      amountMinor: 125_000,
      description: 'Synthetic withdrawal',
    });
  });

  it('reads the replay header of the execution', async () => {
    const { api } = scripted(
      () => success(operationDto('pending')),
      () => success(TRANSACTION, 201, { 'Idempotent-Replayed': 'true' }),
    );
    expect(await registerAndExecute(api, KEY, WITHDRAWAL)).toMatchObject({
      kind: 'executed',
      replayed: true,
    });
  });

  it('never executes after a lost registration answer (R8, T-OPS-11)', async () => {
    for (const answer of [
      networkError,
      () => failure(503, 'TRANSACTION_OUTCOME_UNKNOWN'),
      () => failure(500, 'INTERNAL_ERROR'),
      () => new Response('not json', { status: 201 }),
      () => failure(409, 'CONCURRENT_MODIFICATION'),
      // A 4xx that is not the server's envelope (for example from a proxy), G2-04.
      () => new Response('<html>Bad gateway page</html>', { status: 400 }),
    ]) {
      const { api, sent } = scripted(answer);
      expect(await registerAndExecute(api, KEY, WITHDRAWAL)).toMatchObject({
        kind: 'registration-unknown',
      });
      expect(sent).toHaveLength(1);
    }
  });

  it('shows a terminal record and never executes a rejected or cancelled one', async () => {
    const rejected = scripted(() =>
      success(operationDto('rejected', { rejectionCode: 'INSUFFICIENT_BALANCE' })),
    );
    expect(await registerAndExecute(rejected.api, KEY, WITHDRAWAL)).toStrictEqual({
      kind: 'rejected',
      code: 'INSUFFICIENT_BALANCE',
    });
    expect(rejected.sent).toHaveLength(1);
    const cancelled = scripted(() => success(operationDto('cancelled')));
    expect(await registerAndExecute(cancelled.api, KEY, WITHDRAWAL)).toStrictEqual({
      kind: 'cancelled',
    });
    expect(cancelled.sent).toHaveLength(1);
  });

  it('maps registration refusals: blocked, not registered, cancelled key', async () => {
    const blocked = scripted(() => failure(409, 'UNRESOLVED_OPERATION_EXISTS'));
    expect(await registerAndExecute(blocked.api, KEY, WITHDRAWAL)).toStrictEqual({
      kind: 'blocked',
    });
    const limit = scripted(() => failure(422, 'AMOUNT_EXCEEDS_LIMIT'));
    expect(await registerAndExecute(limit.api, KEY, WITHDRAWAL)).toMatchObject({
      kind: 'not-registered',
      error: { code: 'AMOUNT_EXCEEDS_LIMIT' },
    });
    const forbidden = scripted(() => failure(403, 'FORBIDDEN'));
    expect(await registerAndExecute(forbidden.api, KEY, WITHDRAWAL)).toMatchObject({
      kind: 'not-registered',
    });
    const tombstone = scripted(() => failure(409, 'OPERATION_CANCELLED'));
    expect(await registerAndExecute(tombstone.api, KEY, WITHDRAWAL)).toStrictEqual({
      kind: 'cancelled',
    });
  });

  it('maps execution answers: stored rejection, cancelled, unknown, refused', async () => {
    const cases: [() => Response, string][] = [
      [() => failure(422, 'INSUFFICIENT_BALANCE'), 'rejected'],
      [() => failure(409, 'ACCOUNT_NOT_ACTIVE'), 'rejected'],
      [() => failure(409, 'OPERATION_CANCELLED'), 'cancelled'],
      [() => failure(503, 'TRANSACTION_OUTCOME_UNKNOWN'), 'unknown'],
      [networkError, 'unknown'],
      [() => failure(409, 'CONCURRENT_MODIFICATION'), 'refused'],
      [() => failure(429, 'RATE_LIMITED'), 'refused'],
      [() => failure(403, 'FORBIDDEN'), 'refused'],
      [() => failure(409, 'OPERATION_NOT_REGISTERED'), 'refused'],
    ];
    for (const [answer, kind] of cases) {
      const { api } = scripted(answer);
      expect((await executeByKey(api, KEY, WITHDRAWAL)).kind).toBe(kind);
    }
  });
});

describe('lost registration: register again, and only that (R8)', () => {
  it('answers registered for a pending record and sends nothing else', async () => {
    const { api, sent } = scripted(() => success(operationDto('pending'), 201));
    expect(
      await register(api, KEY, WITHDRAWAL, { afterUncertainRegistration: true }),
    ).toStrictEqual({ kind: 'registered' });
    expect(sent).toHaveLength(1);
    expect(sent[0]?.key).toBe(KEY);
  });

  it('keeps the outcome unknown on any refusal, since a stored registration is not excluded', async () => {
    for (const code of ['FORBIDDEN', 'RATE_LIMITED', 'UNRESOLVED_OPERATION_EXISTS']) {
      const { api } = scripted(() => failure(code === 'RATE_LIMITED' ? 429 : 409, code));
      expect(
        await register(api, KEY, WITHDRAWAL, { afterUncertainRegistration: true }),
      ).toMatchObject({ kind: 'registration-unknown' });
    }
  });

  it('reports an executed record, whose execution by key only replays', async () => {
    const { api } = scripted(() =>
      success(
        operationDto('executed', {
          transaction: { id: TRANSACTION.id, transactionNumber: TRANSACTION.transactionNumber },
        }),
      ),
    );
    expect(
      await register(api, KEY, WITHDRAWAL, { afterUncertainRegistration: true }),
    ).toStrictEqual({ kind: 'already-executed' });
  });
});

describe('cancellation (FD-03)', () => {
  it('cancels by key with the same key and maps every authoritative answer', async () => {
    const cancelled = scripted(() => success(operationDto('cancelled'), 200));
    expect(await cancelByKey(cancelled.api, KEY)).toStrictEqual({ kind: 'cancelled' });
    expect(cancelled.sent[0]).toMatchObject({
      method: 'POST',
      path: '/transactions/operations/cancel',
      key: KEY,
    });

    const executed = scripted(() =>
      success(
        operationDto('executed', {
          transaction: { id: TRANSACTION.id, transactionNumber: TRANSACTION.transactionNumber },
        }),
        200,
      ),
    );
    expect(await cancelByKey(executed.api, KEY)).toStrictEqual({
      kind: 'executed',
      transaction: { id: TRANSACTION.id, transactionNumber: 'TXN-TEST0001' },
    });

    const rejected = scripted(() =>
      success(operationDto('rejected', { rejectionCode: 'ACCOUNT_NOT_ACTIVE' }), 200),
    );
    expect(await cancelByKey(rejected.api, KEY)).toStrictEqual({
      kind: 'rejected',
      code: 'ACCOUNT_NOT_ACTIVE',
    });
  });

  it('never treats a lost or refused cancellation as settled', async () => {
    for (const answer of [
      networkError,
      () => failure(503, 'TRANSACTION_OUTCOME_UNKNOWN'),
      () => failure(409, 'CONCURRENT_MODIFICATION'),
      () => success(operationDto('pending'), 200),
    ]) {
      const { api } = scripted(answer);
      expect((await cancelByKey(api, KEY)).kind).toBe('unconfirmed');
    }
  });

  it('cancels and retries by ID without a key; another employee’s ID is gone', async () => {
    const cancel = scripted(() => failure(404, 'OPERATION_NOT_FOUND'));
    expect(await cancelById(cancel.api, ID(0x300))).toStrictEqual({ kind: 'gone' });
    expect(cancel.sent[0]).toMatchObject({
      path: `/transactions/operations/${ID(0x300)}/cancel`,
      key: null,
    });

    const retry = scripted(() => success(TRANSACTION, 201));
    expect(await executeById(retry.api, ID(0x300))).toMatchObject({
      kind: 'executed',
      replayed: false,
    });
    expect(retry.sent[0]).toMatchObject({
      path: `/transactions/operations/${ID(0x300)}/execute`,
      key: null,
      body: undefined,
    });

    const forbidden = scripted(() => failure(403, 'FORBIDDEN'));
    expect((await executeById(forbidden.api, ID(0x300))).kind).toBe('forbidden');
    const unknown = scripted(() => failure(503, 'TRANSACTION_OUTCOME_UNKNOWN'));
    expect((await executeById(unknown.api, ID(0x300))).kind).toBe('unknown');
  });
});
