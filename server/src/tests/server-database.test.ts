/** The real server process with an unreachable database. Needs no database. */
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { freePort, startServer } from './support/server-process.js';

const SECRET = 'unit-test-only-secret-value';

describe('T-DB-01 server startup without a database', () => {
  it('exits 1 with a sanitized message and never listens', async () => {
    const server = startServer({
      NODE_ENV: 'test',
      PORT: String(await freePort()),
      LOG_LEVEL: 'info',
      // No generated credential file can be picked up from here.
      BANKMANAGER_DB_HOME: path.join(tmpdir(), 'bankmanager-no-such-home'),
      TEST_MONGODB_HOST: '127.0.0.1',
      TEST_MONGODB_PORT: String(await freePort()),
      TEST_MONGODB_DATABASE: 'bankmanager_test',
      TEST_MONGODB_REPLICA_SET: 'rs0',
      TEST_MONGODB_USERNAME: 'someone',
      TEST_MONGODB_PASSWORD: SECRET,
      TEST_MONGODB_AUTH_SOURCE: 'bankmanager_test',
      TEST_MONGODB_CONNECT_TIMEOUT_MS: '500',
      TEST_MONGODB_SERVER_SELECTION_TIMEOUT_MS: '1000',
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
