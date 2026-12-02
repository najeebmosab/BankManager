/**
 * Safe inspection of driver and Mongoose errors. Their messages can contain submitted
 * values (a duplicate national ID, for example), so only names, codes, and field names
 * are ever extracted for logs and diagnostics.
 */
const DUPLICATE_KEY_CODE = 11000;

export interface SafeDatabaseError {
  readonly name: string;
  readonly code?: number | undefined;
  readonly codeName?: string | undefined;
  readonly fields?: readonly string[] | undefined;
}

function property(value: unknown, key: string): unknown {
  return typeof value === 'object' && value !== null && key in value
    ? (value as Readonly<Record<string, unknown>>)[key]
    : undefined;
}

function errorCode(error: unknown): number | undefined {
  const code = property(error, 'code');
  if (typeof code === 'number') return code;
  return typeof code === 'bigint' ? Number(code) : undefined;
}

/** The indexed field names of a duplicate-key error, or `undefined` for any other error. */
export function duplicateKeyFields(error: unknown): readonly string[] | undefined {
  if (errorCode(error) !== DUPLICATE_KEY_CODE) return undefined;
  const pattern = property(error, 'keyPattern');
  return typeof pattern === 'object' && pattern !== null ? Object.keys(pattern) : [];
}

export function describeDatabaseError(error: unknown): SafeDatabaseError {
  const codeName = property(error, 'codeName');
  const validationErrors = property(error, 'errors');
  const fields =
    duplicateKeyFields(error) ??
    (typeof validationErrors === 'object' && validationErrors !== null
      ? Object.keys(validationErrors)
      : undefined);

  return {
    name: error instanceof Error ? error.name : typeof error,
    code: errorCode(error),
    codeName: typeof codeName === 'string' ? codeName : undefined,
    fields,
  };
}

/** Driver and Mongoose errors that mean the database could not be used just now. */
const UNAVAILABLE_NAMES: ReadonlySet<string> = new Set([
  'MongoNetworkError',
  'MongoNetworkTimeoutError',
  'MongoServerSelectionError',
  'MongooseServerSelectionError',
  'MongoNotConnectedError',
  'MongoTopologyClosedError',
  'MongoClientClosedError',
  'MongoPoolClosedError',
  'MongoPoolClearedError',
  'MongoWaitQueueTimeoutError',
]);

/** Server codes for a member that is shutting down or is no longer the primary. */
const UNAVAILABLE_CODES: ReadonlySet<number> = new Set([
  91, 189, 10107, 11600, 11602, 13435, 13436,
]);

export function isDatabaseUnavailable(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  const code = errorCode(error);
  return UNAVAILABLE_NAMES.has(error.name) || (code !== undefined && UNAVAILABLE_CODES.has(code));
}
