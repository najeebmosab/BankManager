import { describe, expect, it } from 'vitest';
import type { DatabaseConfig } from '../config/database-env.js';
import { assertSeedConfiguration, SeedTargetError } from './seed-guard.js';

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

describe('T-DB-05 seed configuration guard', () => {
  it.each([
    ['development', 'bankmanager_dev'],
    ['test', 'bankmanager_test'],
  ])('permits %s with %s', (nodeEnv, database) => {
    expect(() => {
      assertSeedConfiguration(nodeEnv, config(database));
    }).not.toThrow();
  });

  it.each([
    ['unset NODE_ENV', undefined, config('bankmanager_dev')],
    ['empty NODE_ENV', '', config('bankmanager_dev')],
    ['production', 'production', config('bankmanager_dev')],
    ['an unknown mode', 'staging', config('bankmanager_dev')],
    ['different case', 'Test', config('bankmanager_test')],
    ['test against development data', 'test', config('bankmanager_dev')],
    ['development against test data', 'development', config('bankmanager_test')],
    ['another database', 'test', config('other_test')],
    ['a remote host', 'test', config('bankmanager_test', { host: 'db.example.test' })],
    ['localhost by name', 'test', config('bankmanager_test', { host: 'localhost' })],
    ['another replica set', 'test', config('bankmanager_test', { replicaSet: 'prod' })],
  ])('refuses %s', (_label, nodeEnv, target) => {
    expect(() => {
      assertSeedConfiguration(nodeEnv, target);
    }).toThrow(SeedTargetError);
  });
});
