/**
 * The sending logic of the financial dialogs and the recovery page (ADR-014 B+, R8;
 * design delta 0.2.0 + B+ §2 and §3). Pure functions over the session's API client,
 * so that every answer maps to exactly one state and can be tested without a screen.
 *
 * Classification is conservative: only an authoritative server answer is final. A lost
 * answer, a 5xx, `TRANSACTION_OUTCOME_UNKNOWN`, an unreadable success, a session change,
 * and anything unexpected are an unknown outcome, never a rejection.
 */
import type { ApiClient } from '@/lib/api-client';
import { ApiError } from '@/lib/api-error';
import { reportUnexpectedError } from '@/lib/error-reporting';
import {
  EXECUTION_PATH,
  type FinalRejectionCode,
  type FinancialOperation,
  financialOperationSchema,
  type FinancialRequest,
  isFinalRejectionCode,
  requestBody,
  type Transaction,
  transactionSchema,
} from './transaction-model';

export const IDEMPOTENCY_KEY_HEADER = 'Idempotency-Key';
export const REPLAYED_HEADER = 'Idempotent-Replayed';

/** A new key per reviewed payload (BR-IDM-01); held in memory only. */
export function newIdempotencyKey(): string {
  return crypto.randomUUID();
}

/** True when the server may have acted on the request without the answer arriving. */
export function isOutcomeUnknown(error: unknown): boolean {
  if (!(error instanceof ApiError)) return true;
  if (error.code === 'TRANSACTION_OUTCOME_UNKNOWN') return true;
  // 0: no answer, or the session changed while waiting; 2xx: an unreadable success.
  return error.status < 400 || error.status >= 500;
}

function noteUnexpected(error: unknown): void {
  if (!(error instanceof ApiError)) reportUnexpectedError('mutation', error);
}

const apiErrorOf = (error: unknown): ApiError | undefined =>
  error instanceof ApiError ? error : undefined;

export type ExecutionOutcome =
  | { kind: 'executed'; transaction: Transaction; replayed: boolean }
  /** A stored, definitive rejection: the operation is closed and no money moved. */
  | { kind: 'rejected'; code: FinalRejectionCode; requestId?: string | undefined }
  /** Cancelled, possibly on another device: it will never be performed. */
  | { kind: 'cancelled' }
  /** No answer: the operation stays pending on the server. */
  | { kind: 'unknown'; error: ApiError | undefined }
  /** Answered without a result (409, 429, 403, 401, ...): the operation stays pending. */
  | { kind: 'refused'; error: ApiError };

export type SendOutcome =
  | ExecutionOutcome
  /** Refused at registration: nothing was stored for this key, so it is discarded. */
  | { kind: 'not-registered'; error: ApiError }
  /** Another operation of this employee is pending (FD-02). Nothing new was stored. */
  | { kind: 'blocked' }
  /** The registration answer was lost: only API-55 can settle it (delta §2). */
  | { kind: 'registration-unknown'; error: ApiError | undefined };

function keyHeaders(key: string) {
  return { [IDEMPOTENCY_KEY_HEADER]: key };
}

/** API-25 to 27 with the same key and payload. Safe to repeat (BR-IDM-04). */
export async function executeByKey(
  api: ApiClient,
  key: string,
  request: FinancialRequest,
): Promise<ExecutionOutcome> {
  let replayed = false;
  try {
    const transaction = await api.request(EXECUTION_PATH[request.operation], {
      schema: transactionSchema,
      method: 'POST',
      headers: keyHeaders(key),
      body: requestBody(request),
      onHeaders: (headers) => {
        replayed = headers.get(REPLAYED_HEADER) === 'true';
      },
    });
    return { kind: 'executed', transaction, replayed };
  } catch (error) {
    return executionFailure(error);
  }
}

function executionFailure(error: unknown): ExecutionOutcome {
  noteUnexpected(error);
  if (!(error instanceof ApiError) || isOutcomeUnknown(error)) {
    return { kind: 'unknown', error: apiErrorOf(error) };
  }
  const known = error;
  if (isFinalRejectionCode(known.code)) {
    return { kind: 'rejected', code: known.code, requestId: known.requestId };
  }
  if (known.code === 'OPERATION_CANCELLED') return { kind: 'cancelled' };
  return { kind: 'refused', error: known };
}

/** The outcome a registered record already holds; `undefined` while it is pending. */
function settledOutcome(
  operation: FinancialOperation,
): { kind: 'rejected'; code: FinalRejectionCode } | { kind: 'cancelled' } | undefined {
  if (operation.status === 'rejected' && operation.rejectionCode !== undefined) {
    return { kind: 'rejected', code: operation.rejectionCode };
  }
  if (operation.status === 'cancelled') return { kind: 'cancelled' };
  return undefined;
}

export type RegistrationOutcome =
  | Exclude<SendOutcome, ExecutionOutcome>
  /** Stored and pending: nothing was performed yet. */
  | { kind: 'registered' }
  /** The record of this key is already executed: its execution replays, moving no money. */
  | { kind: 'already-executed' }
  | { kind: 'rejected'; code: FinalRejectionCode }
  | { kind: 'cancelled' };

/**
 * API-51 alone. `afterUncertainRegistration`: an earlier registration of this key may be
 * stored, so a refusal of this one does not prove that nothing exists for the key.
 */
export async function register(
  api: ApiClient,
  key: string,
  request: FinancialRequest,
  { afterUncertainRegistration = false }: { afterUncertainRegistration?: boolean } = {},
): Promise<RegistrationOutcome> {
  let operation: FinancialOperation;
  try {
    operation = await api.request('/transactions/operations', {
      schema: financialOperationSchema,
      method: 'POST',
      headers: keyHeaders(key),
      body: request,
    });
  } catch (error) {
    noteUnexpected(error);
    if (!(error instanceof ApiError) || isOutcomeUnknown(error)) {
      return { kind: 'registration-unknown', error: apiErrorOf(error) };
    }
    const known = error;
    if (known.code === 'OPERATION_CANCELLED') return { kind: 'cancelled' };
    // An unreadable answer (for example from a proxy) is not the server's refusal (G2-04).
    if (known.code === 'INVALID_RESPONSE') return { kind: 'registration-unknown', error: known };
    // A key collision with a concurrent registration of the same key: that registration
    // may be stored.
    if (afterUncertainRegistration || known.code === 'CONCURRENT_MODIFICATION') {
      return { kind: 'registration-unknown', error: known };
    }
    if (known.code === 'UNRESOLVED_OPERATION_EXISTS') return { kind: 'blocked' };
    return { kind: 'not-registered', error: known };
  }
  const settled = settledOutcome(operation);
  if (settled) return settled;
  return operation.status === 'executed' ? { kind: 'already-executed' } : { kind: 'registered' };
}

/**
 * Confirm: register (API-51), then execute. The execution follows automatically only
 * because the employee has just confirmed this request and its first registration answer
 * was received (R8). A record already executed is executed again by key, which replays
 * its transaction and moves no money.
 */
export async function registerAndExecute(
  api: ApiClient,
  key: string,
  request: FinancialRequest,
): Promise<SendOutcome> {
  const registered = await register(api, key, request);
  if (registered.kind === 'registered' || registered.kind === 'already-executed') {
    return executeByKey(api, key, request);
  }
  return registered;
}

export type CancelOutcome =
  | { kind: 'cancelled' }
  /** Execution won: cancelling never reverses it (FD-03). */
  | { kind: 'executed'; transaction: { id: string; transactionNumber: string } | undefined }
  | { kind: 'rejected'; code: FinalRejectionCode }
  /** Resolved elsewhere, or not this employee's (OPERATION_NOT_FOUND). */
  | { kind: 'gone' }
  /** No authoritative answer: the operation, if any, stays as it was. */
  | { kind: 'unconfirmed'; error: ApiError | undefined };

function cancelAnswer(operation: FinancialOperation): CancelOutcome {
  switch (operation.status) {
    case 'cancelled':
      return { kind: 'cancelled' };
    case 'executed':
      return { kind: 'executed', transaction: operation.transaction };
    case 'rejected':
      return operation.rejectionCode === undefined
        ? { kind: 'unconfirmed', error: undefined }
        : { kind: 'rejected', code: operation.rejectionCode };
    case 'pending':
      // A cancellation never answers pending; treat it as not settled.
      return { kind: 'unconfirmed', error: undefined };
  }
}

function cancelFailure(error: unknown): CancelOutcome {
  noteUnexpected(error);
  const known = apiErrorOf(error);
  if (known?.code === 'OPERATION_NOT_FOUND') return { kind: 'gone' };
  return { kind: 'unconfirmed', error: known };
}

/** API-55: settles a key whose registration answer was lost (R7). Idempotent. */
export async function cancelByKey(api: ApiClient, key: string): Promise<CancelOutcome> {
  try {
    return cancelAnswer(
      await api.request('/transactions/operations/cancel', {
        schema: financialOperationSchema,
        method: 'POST',
        headers: keyHeaders(key),
      }),
    );
  } catch (error) {
    return cancelFailure(error);
  }
}

const operationPath = (id: string, action: 'execute' | 'cancel'): `/${string}` =>
  `/transactions/operations/${encodeURIComponent(id)}/${action}`;

/** API-54: the employee's own operation; authentication only (FD-03). */
export async function cancelById(api: ApiClient, id: string): Promise<CancelOutcome> {
  try {
    return cancelAnswer(
      await api.request(operationPath(id, 'cancel'), {
        schema: financialOperationSchema,
        method: 'POST',
      }),
    );
  } catch (error) {
    return cancelFailure(error);
  }
}

export type RecoveryOutcome =
  | ExecutionOutcome
  | { kind: 'gone' }
  /** The role no longer holds the operation's permission (403). */
  | { kind: 'forbidden'; error: ApiError };

/** API-53: retries the stored request after the employee's confirmation (FD-04). */
export async function executeById(api: ApiClient, id: string): Promise<RecoveryOutcome> {
  let replayed = false;
  try {
    const transaction = await api.request(operationPath(id, 'execute'), {
      schema: transactionSchema,
      method: 'POST',
      onHeaders: (headers) => {
        replayed = headers.get(REPLAYED_HEADER) === 'true';
      },
    });
    return { kind: 'executed', transaction, replayed };
  } catch (error) {
    const known = apiErrorOf(error);
    if (known?.code === 'OPERATION_NOT_FOUND') return { kind: 'gone' };
    if (known?.status === 403) return { kind: 'forbidden', error: known };
    return executionFailure(error);
  }
}
