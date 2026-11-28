import { z } from 'zod';
import type { AppConfig } from './env.js';
import { EnvValidationError } from './env.js';
import { LOOPBACK_HOST } from './database-targets.js';

/**
 * Database settings. Test mode reads only `TEST_MONGODB_*` variables, so it can never
 * pick up the development or production connection. Credentials are separate variables:
 * no connection string containing them is ever built, stored, or logged.
 */
export interface DatabaseConfig {
  readonly host: string;
  readonly port: number;
  readonly database: string;
  readonly replicaSet: string;
  readonly username: string;
  readonly password: string;
  readonly authSource: string;
  readonly connectTimeoutMs: number;
  readonly serverSelectionTimeoutMs: number;
}

export const TEST_DATABASE_SUFFIX = '_test';

export function databaseVariablePrefix(nodeEnv: AppConfig['nodeEnv']): string {
  return nodeEnv === 'test' ? 'TEST_MONGODB_' : 'MONGODB_';
}

const text = z
  .string({ error: 'is required' })
  .trim()
  .min(1, 'must not be empty')
  .refine((value) => !/<[^<>]*>/.test(value), 'contains an unreplaced placeholder');

const name = text.regex(/^[A-Za-z0-9_-]{1,63}$/, 'may contain letters, digits, "_" and "-"');

const wholeNumber = (minimum: number, maximum: number) =>
  text
    .refine((value) => /^\d{1,6}$/.test(value), 'must be a whole number')
    .transform(Number)
    .refine(
      (value) => value >= minimum && value <= maximum,
      `must be between ${String(minimum)} and ${String(maximum)}`,
    );

const schema = z.object({
  // Remote databases need TLS and a deployment design that are not approved yet.
  HOST: text
    .refine(
      (value) => value === LOOPBACK_HOST,
      `must be ${LOOPBACK_HOST}; remote hosts are refused`,
    )
    .default(LOOPBACK_HOST),
  PORT: wholeNumber(1, 65_535),
  DATABASE: name,
  REPLICA_SET: name,
  USERNAME: name,
  PASSWORD: text,
  AUTH_SOURCE: name.optional(),
  CONNECT_TIMEOUT_MS: wholeNumber(500, 60_000).default(5_000),
  SERVER_SELECTION_TIMEOUT_MS: wholeNumber(500, 60_000).default(5_000),
});

export function parseDatabaseEnv(
  source: Readonly<Record<string, string | undefined>>,
  nodeEnv: AppConfig['nodeEnv'],
): DatabaseConfig {
  const prefix = databaseVariablePrefix(nodeEnv);
  const input = Object.fromEntries(
    Object.keys(schema.shape).map((key) => [key, source[`${prefix}${key}`]]),
  );
  const result = schema.safeParse(input);
  const problems = result.success
    ? []
    : result.error.issues.map((issue) => `${prefix}${issue.path.join('.')}: ${issue.message}`);

  if (result.success) {
    const isTestName = result.data.DATABASE.endsWith(TEST_DATABASE_SUFFIX);
    if (nodeEnv === 'test' && !isTestName) {
      problems.push(`${prefix}DATABASE: must end with "${TEST_DATABASE_SUFFIX}" in test mode`);
    }
    if (nodeEnv !== 'test' && isTestName) {
      problems.push(`${prefix}DATABASE: must not name a test database outside test mode`);
    }
  }

  if (!result.success || problems.length > 0) {
    const lines = problems.map((problem) => `  - ${problem}`).join('\n');
    throw new EnvValidationError(`Invalid database configuration:\n${lines}`);
  }

  const env = result.data;
  return {
    host: env.HOST,
    port: env.PORT,
    database: env.DATABASE,
    replicaSet: env.REPLICA_SET,
    username: env.USERNAME,
    password: env.PASSWORD,
    authSource: env.AUTH_SOURCE ?? env.DATABASE,
    connectTimeoutMs: env.CONNECT_TIMEOUT_MS,
    serverSelectionTimeoutMs: env.SERVER_SELECTION_TIMEOUT_MS,
  };
}
