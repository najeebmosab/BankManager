/** Refusals of the administrator seed that need no database. */
import { randomBytes } from 'node:crypto';
import path from 'node:path';
import { tmpdir } from 'node:os';
import { describe, expect, it } from 'vitest';
import { appRole, ownerRole } from '../../scripts/db/lib/roles.js';
import { parsePasswordEnv } from '../config/auth-env.js';
import type { DatabaseConfig } from '../config/database-env.js';
import { EnvValidationError } from '../config/env.js';
import { readAdministratorCredentials, seedDevelopmentAdministrator } from './administrator.js';
import { SeedTargetError } from './seed-guard.js';

const password = randomBytes(24).toString('base64url');
const credentials = { email: 'admin@example.test', password };

const config = (database: string, overrides: Partial<DatabaseConfig> = {}): DatabaseConfig => ({
  host: '127.0.0.1',
  port: 27_118,
  database,
  replicaSet: 'rs0',
  username: 'someone',
  password: 'unit-test-only',
  authSource: database,
  connectTimeoutMs: 1_000,
  serverSelectionTimeoutMs: 1_000,
  ...overrides,
});

describe('T-SEC-25 seed credentials', () => {
  it('reads both variables, normalizing the email and keeping the password verbatim', () => {
    expect(
      readAdministratorCredentials({
        SEED_ADMIN_EMAIL: '  Admin@Example.TEST ',
        SEED_ADMIN_PASSWORD: ` ${password} `,
      }),
    ).toStrictEqual({ email: 'admin@example.test', password: ` ${password} ` });
  });

  it.each([
    ['neither', {}],
    ['no email', { SEED_ADMIN_PASSWORD: password }],
    ['no password', { SEED_ADMIN_EMAIL: 'admin@example.test' }],
    ['an empty email', { SEED_ADMIN_EMAIL: ' ', SEED_ADMIN_PASSWORD: password }],
    ['an empty password', { SEED_ADMIN_EMAIL: 'admin@example.test', SEED_ADMIN_PASSWORD: '' }],
  ])('has no default: refuses %s', (_label, source) => {
    expect(() => readAdministratorCredentials(source)).toThrow(
      expect.objectContaining({ code: 'MISSING_CREDENTIALS' }) as Error,
    );
  });

  it.each(['admin', 'admin@localhost', 'a b@example.test', `${'a'.repeat(250)}@example.test`])(
    'refuses the email "%s" without repeating it',
    (address) => {
      expect(() =>
        readAdministratorCredentials({
          SEED_ADMIN_EMAIL: address,
          SEED_ADMIN_PASSWORD: password,
        }),
      ).toThrow(
        expect.objectContaining({
          code: 'INVALID_EMAIL',
          message: 'SEED_ADMIN_EMAIL is not a valid address.',
        }) as Error,
      );
    },
  );
});

describe('T-SEC-25 seed modes, refused before any database use', () => {
  it.each<[string, string | undefined, DatabaseConfig]>([
    ['unset NODE_ENV', undefined, config('bankmanager_dev')],
    ['empty NODE_ENV', '', config('bankmanager_dev')],
    ['production', 'production', config('bankmanager_dev')],
    ['an unknown mode', 'staging', config('bankmanager_dev')],
    ['development against test data', 'development', config('bankmanager_test')],
    ['test against development data', 'test', config('bankmanager_dev')],
    ['a remote host', 'development', config('bankmanager_dev', { host: 'db.example.test' })],
    ['another replica set', 'test', config('bankmanager_test', { replicaSet: 'prod' })],
  ])('refuses %s', async (_label, nodeEnv, target) => {
    await expect(
      seedDevelopmentAdministrator({
        nodeEnv,
        config: target,
        credentials,
        bcryptCost: 12,
        blocklist: { mode: 'rules-only' },
      }),
    ).rejects.toThrow(SeedTargetError);
  });
});

describe('password settings of a command', () => {
  const rules = { PASSWORD_BLOCKLIST_MODE: 'rules-only' };
  const indexPath = path.join(tmpdir(), 'synthetic-index.txt');

  it('applies the default cost and the explicit mode without any secret', () => {
    expect(parsePasswordEnv(rules, 'development')).toStrictEqual({
      bcryptCost: 12,
      blocklist: { mode: 'rules-only' },
    });
    expect(
      parsePasswordEnv({ PASSWORD_BLOCKLIST_PATH: indexPath, BCRYPT_COST: '4' }, 'test'),
    ).toStrictEqual({ bcryptCost: 4, blocklist: { mode: 'index', indexPath } });
  });

  it.each<[string, Record<string, string>, string]>([
    ['no blocklist setting', {}, 'there is no default'],
    ['both settings', { ...rules, PASSWORD_BLOCKLIST_PATH: indexPath }, 'must not be set'],
    ['a relative index path', { PASSWORD_BLOCKLIST_PATH: 'index.txt' }, 'absolute path'],
    ['an unknown mode', { PASSWORD_BLOCKLIST_MODE: 'off' }, 'PASSWORD_BLOCKLIST_MODE'],
    ['a low cost in development', { ...rules, BCRYPT_COST: '11' }, 'BCRYPT_COST'],
  ])('refuses %s', (_label, source, expected) => {
    expect(() => parsePasswordEnv(source, 'development')).toThrow(EnvValidationError);
    expect(() => parsePasswordEnv(source, 'development')).toThrow(expected);
  });
});

describe('C7 what the administrator seed relies on in the development roles', () => {
  const granted = (definition: ReturnType<typeof appRole>, collection: string) =>
    definition.privileges.find((privilege) => privilege.resource.collection === collection)
      ?.actions ?? [];

  it('gives the application role the writes of the seed, as in the test database', () => {
    const development = appRole('bankmanager_dev');
    expect(granted(development, 'employees')).toStrictEqual(['find', 'insert', 'update']);
    expect(granted(development, 'auditLogs')).toStrictEqual(['find', 'insert']);
    expect(granted(development, 'roles')).toContain('update');
    expect(granted(development, 'settings')).toContain('find');
    expect(JSON.stringify(development).replaceAll('bankmanager_dev', 'bankmanager_test')).toBe(
      JSON.stringify(appRole('bankmanager_test')),
    );
  });

  it('gives the development maintenance role no write to employees or audit logs', () => {
    const maintenance = ownerRole('development');
    expect(granted(maintenance, 'employees')).toStrictEqual([]);
    expect(granted(maintenance, 'auditLogs')).toStrictEqual([]);
  });
});
