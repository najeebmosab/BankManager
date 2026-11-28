import { createHash } from 'node:crypto';
import { z } from 'zod';
import { duplicateKeyFields } from './database-errors.js';
import { CURRENCY, parseTransactionAmount } from './money.js';

/**
 * Foundation for financial idempotency (BR-IDM, ADR-007). The request handling, the
 * authorization-before-replay order, and the recovery of unresolved operations belong
 * to Stage 08.
 */
export type IdempotencyErrorCode = 'IDEMPOTENCY_KEY_REQUIRED' | 'VALIDATION_ERROR';

export class IdempotencyError extends Error {
  override readonly name = 'IdempotencyError';

  constructor(
    readonly code: IdempotencyErrorCode,
    message: string,
  ) {
    super(message);
  }
}

const uuid = z.uuid();

/** Validates a UUID key and normalizes it to lowercase for storage and comparison. */
export function parseIdempotencyKey(value: unknown): string {
  if (value === undefined || value === '') {
    throw new IdempotencyError('IDEMPOTENCY_KEY_REQUIRED', 'An idempotency key is required.');
  }
  const result = uuid.safeParse(value);
  if (!result.success) {
    throw new IdempotencyError('VALIDATION_ERROR', 'The idempotency key must be a UUID.');
  }
  return result.data.toLowerCase();
}

export const DESCRIPTION_MAX_LENGTH = 200;

/** Unicode NFC and surrounding whitespace removed; 1 to 200 characters. */
export function normalizeDescription(value: string): string {
  const normalized = value.normalize('NFC').trim();
  const length = Array.from(normalized).length;
  if (length < 1 || length > DESCRIPTION_MAX_LENGTH) {
    throw new IdempotencyError(
      'VALIDATION_ERROR',
      'The description must have 1 to 200 characters.',
    );
  }
  return normalized;
}

export type FinancialRequest =
  | { readonly operation: 'deposit'; readonly destinationAccountId: string }
  | { readonly operation: 'withdrawal'; readonly sourceAccountId: string }
  | {
      readonly operation: 'transfer';
      readonly sourceAccountId: string;
      readonly destinationAccountId: string;
    };

const OBJECT_ID = /^[0-9a-f]{24}$/;

function accountId(value: string): string {
  const normalized = value.toLowerCase();
  if (!OBJECT_ID.test(normalized)) {
    throw new IdempotencyError('VALIDATION_ERROR', 'An account identifier is invalid.');
  }
  return normalized;
}

/** BR-IDM-02: SHA-256 over a JSON serialization with a fixed key order. */
export function requestFingerprint(
  request: FinancialRequest & { readonly amountMinor: number; readonly description: string },
): string {
  const canonical = JSON.stringify({
    operation: request.operation,
    sourceAccountId: 'sourceAccountId' in request ? accountId(request.sourceAccountId) : null,
    destinationAccountId:
      'destinationAccountId' in request ? accountId(request.destinationAccountId) : null,
    amountMinor: parseTransactionAmount(request.amountMinor),
    currency: CURRENCY,
    description: normalizeDescription(request.description),
  });
  return createHash('sha256').update(canonical, 'utf8').digest('hex');
}

/** True only for a collision on the employee-scoped key index. */
export function isIdempotencyKeyCollision(error: unknown): boolean {
  const fields = duplicateKeyFields(error);
  return (
    fields?.length === 2 && fields.includes('performedBy') && fields.includes('idempotencyKey')
  );
}

/** BR-IDM-04 and 05: the same fingerprint replays, a different one conflicts. */
export function compareFingerprint(stored: string, presented: string): 'replay' | 'conflict' {
  return stored === presented ? 'replay' : 'conflict';
}
