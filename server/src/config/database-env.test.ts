import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { parseDatabaseEnv } from './database-env.js';
import { EnvValidationError } from './env.js';
import { databaseHome, REPOSITORY_ROOT } from './local-files.js';

const SECRET = 'unit-test-only-secret-value';
const variables = (prefix: string, overrides: Record<string, string | undefined> = {}) => {
  const base: Record<string, string | undefined> = {
    PORT: '27118',
    DATABASE: prefix.startsWith('TEST') ? 'bankmanager_test' : 'bankmanager_dev',
    REPLICA_SET: 'rs0',
    USERNAME: 'someone',
    PASSWORD: SECRET,
    ...overrides,
  };
  return Object.fromEntries(Object.entries(base).map(([key, value]) => [prefix + key, value]));
};
const testEnv = (overrides: Record<string, string | undefined> = {}) =>
  variables('TEST_MONGODB_', overrides);

const messageOf = (attempt: () => unknown): string => {
  try {
    attempt();
  } catch (error) {
    if (error instanceof EnvValidationError) return error.message;
    throw error;
  }
  return '';
};

describe('T-DB-10 database environment', () => {
  it('applies the documented defaults', () => {
    expect(parseDatabaseEnv(testEnv(), 'test')).toStrictEqual({
      host: '127.0.0.1',
      port: 27_118,
      database: 'bankmanager_test',
      replicaSet: 'rs0',
      username: 'someone',
      password: SECRET,
      authSource: 'bankmanager_test',
      connectTimeoutMs: 5_000,
      serverSelectionTimeoutMs: 5_000,
    });
  });

  it('reads only TEST_MONGODB_ variables in test mode', () => {
    const message = messageOf(() => parseDatabaseEnv(variables('MONGODB_'), 'test'));
    expect(message).toContain('TEST_MONGODB_DATABASE: is required');
  });

  it.each(['development', 'production'] as const)('reads only MONGODB_ in %s', (mode) => {
    expect(parseDatabaseEnv({ ...testEnv(), ...variables('MONGODB_') }, mode).database).toBe(
      'bankmanager_dev',
    );
    expect(() => parseDatabaseEnv(testEnv(), mode)).toThrow(EnvValidationError);
  });

  it('requires a _test database in test mode and forbids it elsewhere', () => {
    expect(
      messageOf(() => parseDatabaseEnv(testEnv({ DATABASE: 'bankmanager_dev' }), 'test')),
    ).toContain('must end with "_test"');
    expect(
      messageOf(() =>
        parseDatabaseEnv(variables('MONGODB_', { DATABASE: 'bankmanager_test' }), 'development'),
      ),
    ).toContain('must not name a test database');
  });

  it.each([
    ['HOST', 'localhost'],
    ['HOST', '10.1.2.3'],
    ['HOST', 'mongodb://user:pw@host'],
    ['PORT', '0'],
    ['PORT', '65536'],
    ['PORT', '27.5'],
    ['PORT', undefined],
    ['DATABASE', undefined],
    ['DATABASE', 'bad name_test'],
    ['DATABASE', 'a/b_test'],
    ['REPLICA_SET', undefined],
    ['USERNAME', ''],
    ['USERNAME', '<username>'],
    ['PASSWORD', undefined],
    ['PASSWORD', '   '],
    ['PASSWORD', '<replace-me>'],
    ['AUTH_SOURCE', '$external'],
    ['CONNECT_TIMEOUT_MS', '499'],
    ['SERVER_SELECTION_TIMEOUT_MS', '60001'],
  ])('rejects %s = %s, naming the variable only', (key, value) => {
    const message = messageOf(() => parseDatabaseEnv(testEnv({ [key]: value }), 'test'));
    expect(message).toContain(`TEST_MONGODB_${key}`);
    expect(message).not.toContain(SECRET);
    if (value !== undefined && value.trim() !== '' && value.length > 3) {
      expect(message).not.toContain(value);
    }
  });
});

describe('T-DB-10 database home', () => {
  it.each(['.', './local-database', 'server/data'])(
    'refuses a database home inside the repository: %s',
    (inside) => {
      const home = path.resolve(REPOSITORY_ROOT, inside);
      expect(() => databaseHome({ BANKMANAGER_DB_HOME: home })).toThrow('outside the repository');
    },
  );

  it('accepts a home beside the repository', () => {
    const home = path.resolve(REPOSITORY_ROOT, '../data/bankmanager');
    expect(databaseHome({})).toBe(home);
    expect(databaseHome({ BANKMANAGER_DB_HOME: home })).toBe(home);
  });
});
