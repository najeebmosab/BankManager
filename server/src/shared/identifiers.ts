import { randomInt } from 'node:crypto';
import { duplicateKeyFields } from './database-errors.js';
import {
  runInTransaction,
  type SessionProvider,
  type TransactionRunnerOptions,
  type TransactionSession,
} from './transaction-runner.js';

/**
 * Business identifiers (BR-ID-01, 08 §3): a prefix and 8 Crockford Base32 characters
 * from a cryptographically secure source. They are never an authorization mechanism.
 */
export const IDENTIFIER_ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
export const IDENTIFIER_BODY_LENGTH = 8;
/** Total attempts, the first one included. */
export const MAX_IDENTIFIER_ATTEMPTS = 5;

export const IDENTIFIER_FIELDS = {
  CUS: 'customerNumber',
  ACC: 'accountNumber',
  EMP: 'employeeNumber',
  TRX: 'transactionNumber',
} as const;

export type IdentifierPrefix = keyof typeof IDENTIFIER_FIELDS;

export function identifierPattern(prefix: IdentifierPrefix): RegExp {
  return new RegExp(`^${prefix}-[0-9A-HJKMNP-TV-Z]{${IDENTIFIER_BODY_LENGTH}}$`);
}

export function generateIdentifier(
  prefix: IdentifierPrefix,
  pick: (exclusiveMaximum: number) => number = randomInt,
): string {
  let body = '';
  for (let index = 0; index < IDENTIFIER_BODY_LENGTH; index += 1) {
    body += IDENTIFIER_ALPHABET.charAt(pick(IDENTIFIER_ALPHABET.length));
  }
  return `${prefix}-${body}`;
}

export class IdentifierGenerationError extends Error {
  override readonly name = 'IdentifierGenerationError';
  readonly code = 'IDENTIFIER_GENERATION_FAILED';

  constructor(options: { cause: unknown }) {
    super('A unique identifier could not be generated.', options);
  }
}

/** True only for a collision on the unique index of this identifier. */
export function isIdentifierCollision(error: unknown, prefix: IdentifierPrefix): boolean {
  const fields = duplicateKeyFields(error);
  return fields?.length === 1 && fields[0] === IDENTIFIER_FIELDS[prefix];
}

type Generator = (prefix: IdentifierPrefix) => string;

/** For a single insert outside a transaction. Other errors propagate unchanged. */
export async function insertWithIdentifier<T>(
  prefix: IdentifierPrefix,
  insert: (identifier: string) => Promise<T>,
  generate: Generator = generateIdentifier,
): Promise<T> {
  for (let attempt = 1; ; attempt += 1) {
    try {
      return await insert(generate(prefix));
    } catch (error) {
      if (!isIdentifierCollision(error, prefix)) throw error;
      if (attempt >= MAX_IDENTIFIER_ATTEMPTS) {
        throw new IdentifierGenerationError({ cause: error });
      }
    }
  }
}

/**
 * Inside a transaction a duplicate key aborts everything, so the whole unit of work runs
 * again with a new identifier. A collision consumes both an identifier attempt and a
 * transaction-body attempt; a transient conflict keeps the same identifier.
 */
export function runTransactionWithIdentifier<S extends TransactionSession, T>(
  provider: SessionProvider<S>,
  prefix: IdentifierPrefix,
  work: (session: S, identifier: string) => Promise<T>,
  options: Omit<TransactionRunnerOptions, 'retryOn'> & { readonly generate?: Generator } = {},
): Promise<T> {
  const { generate = generateIdentifier, ...runnerOptions } = options;
  let identifier = generate(prefix);
  let identifiersUsed = 1;

  return runInTransaction(provider, (session) => work(session, identifier), {
    ...runnerOptions,
    retryOn: (error) => {
      if (!isIdentifierCollision(error, prefix)) return undefined;
      const exhausted = new IdentifierGenerationError({ cause: error });
      if (identifiersUsed >= MAX_IDENTIFIER_ATTEMPTS) throw exhausted;
      identifier = generate(prefix);
      identifiersUsed += 1;
      return exhausted;
    },
  });
}
