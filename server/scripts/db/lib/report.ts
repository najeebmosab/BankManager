import { DatabaseStartupError } from '../../../src/config/database.js';
import { EnvValidationError } from '../../../src/config/env.js';
import { describeDatabaseError } from '../../../src/shared/database-errors.js';

const OWN_ERRORS = [
  'Error',
  'AdministratorSeedError',
  'IdentifierGenerationError',
  'SeedError',
  'SeedTargetError',
  'TransactionError',
];

/** Driver messages can contain values; only project messages are shown. */
export function safeMessage(error: unknown): string {
  const own =
    error instanceof EnvValidationError ||
    error instanceof DatabaseStartupError ||
    (error instanceof Error && OWN_ERRORS.includes(error.name));
  return own ? error.message : `Failed: ${JSON.stringify(describeDatabaseError(error))}`;
}
