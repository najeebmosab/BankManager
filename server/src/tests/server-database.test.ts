/** The real server process with an unreachable database. Needs no database. */
import { randomUUID } from 'node:crypto';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { REPOSITORY_ROOT } from '../config/local-files.js';
import { authTestEnv } from './support/auth-env.js';
import { freePort, startServer } from './support/server-process.js';

const SECRET = 'unit-test-only-secret-value';

/** Complete synthetic settings for a database that nothing listens on. */
const unreachableDatabase = async (prefix: string, database: string) => ({
  [`${prefix}HOST`]: '127.0.0.1',
  [`${prefix}PORT`]: String(await freePort()),
  [`${prefix}DATABASE`]: database,
  [`${prefix}REPLICA_SET`]: 'rs0',
  [`${prefix}USERNAME`]: 'someone',
  [`${prefix}PASSWORD`]: SECRET,
  [`${prefix}AUTH_SOURCE`]: database,
  [`${prefix}CONNECT_TIMEOUT_MS`]: '500',
  [`${prefix}SERVER_SELECTION_TIMEOUT_MS`]: '1000',
});

describe('T-DB-01 server startup without a database', () => {
  it('exits 1 with a sanitized message and never listens', async () => {
    const server = startServer({
      ...authTestEnv(),
      NODE_ENV: 'test',
      PORT: String(await freePort()),
      LOG_LEVEL: 'info',
      // No generated credential file can be picked up from here.
      BANKMANAGER_DB_HOME: path.join(tmpdir(), 'bankmanager-no-such-home'),
      ...(await unreachableDatabase('TEST_MONGODB_', 'bankmanager_test')),
    });

    expect(await server.exitCode()).toBe(1);
    expect(server.output()).toContain('DATABASE_UNREACHABLE');
    expect(server.output()).not.toContain('server listening');
    expect(server.output()).not.toContain(SECRET);
    expect(server.output()).not.toContain('mongodb://');
    expect(server.output()).not.toContain('    at ');
  }, 40_000);

  it('exits 1 naming the missing variables when no configuration exists', async () => {
    const server = startServer({
      NODE_ENV: 'test',
      BANKMANAGER_DB_HOME: path.join(tmpdir(), 'bankmanager-no-such-home'),
      TEST_MONGODB_PORT: '',
      TEST_MONGODB_DATABASE: '',
      TEST_MONGODB_PASSWORD: SECRET,
    });

    expect(await server.exitCode()).toBe(1);
    expect(server.output()).toContain('Invalid database configuration');
    expect(server.output()).toContain('TEST_MONGODB_DATABASE');
    expect(server.output()).not.toContain(SECRET);
  }, 40_000);
});

describe('server startup with authentication settings', () => {
  const noHome = path.join(tmpdir(), 'bankmanager-no-such-home');

  it('exits 1 without a blocklist mode: there is no silent fallback', async () => {
    const env = authTestEnv();
    const server = startServer({
      ...env,
      PASSWORD_BLOCKLIST_MODE: '',
      NODE_ENV: 'test',
      PORT: String(await freePort()),
      BANKMANAGER_DB_HOME: noHome,
      ...(await unreachableDatabase('TEST_MONGODB_', 'bankmanager_test')),
    });

    expect(await server.exitCode()).toBe(1);
    expect(server.output()).toContain('PASSWORD_BLOCKLIST_MODE');
    expect(server.output()).not.toContain(env['JWT_ACCESS_SECRET']);
    expect(server.output()).not.toContain('DATABASE_UNREACHABLE');
    expect(server.output()).not.toContain('    at ');
  }, 40_000);

  it('exits 1 when the mail adapter is refused, before connecting', async () => {
    // A file where the outbox folder should be, in this test's own place in .local/.
    const local = path.join(REPOSITORY_ROOT, '.local');
    const occupied = `startup-test-${randomUUID()}`;
    mkdirSync(local, { recursive: true });
    writeFileSync(path.join(local, occupied), 'synthetic');
    try {
      const env = authTestEnv();
      const server = startServer({
        ...env,
        MAIL_OUTBOX_DIR: `.local/${occupied}`,
        NODE_ENV: 'test',
        PORT: String(await freePort()),
        BANKMANAGER_DB_HOME: noHome,
        ...(await unreachableDatabase('TEST_MONGODB_', 'bankmanager_test')),
      });

      expect(await server.exitCode()).toBe(1);
      expect(server.output()).toContain('development mail adapter is refused');
      expect(server.output()).not.toContain('DATABASE_UNREACHABLE');
      expect(server.output()).not.toContain('server listening');
      expect(server.output()).not.toContain(env['JWT_ACCESS_SECRET']);
      expect(server.output()).not.toContain('    at ');
    } finally {
      rmSync(path.join(local, occupied), { force: true });
    }
  }, 40_000);

  it('refuses every production start before connecting or listening', async () => {
    const env = authTestEnv();
    const server = startServer({
      ...env,
      NODE_ENV: 'production',
      PORT: String(await freePort()),
      CLIENT_ORIGIN: 'https://bank.example',
      APP_BASE_URL: 'https://bank.example',
      JWT_ISSUER: 'issuer',
      JWT_AUDIENCE: 'audience',
      BCRYPT_COST: '12',
      ...(await unreachableDatabase('MONGODB_', 'bankmanager')),
    });

    expect(await server.exitCode()).toBe(1);
    expect(server.output()).toContain('production startup is refused');
    expect(server.output()).not.toContain('server listening');
    expect(server.output()).not.toContain('DATABASE_UNREACHABLE');
    expect(server.output()).not.toContain(env['JWT_ACCESS_SECRET']);
    expect(server.output()).not.toContain(SECRET);
  }, 40_000);
});
