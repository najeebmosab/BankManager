/**
 * The guard in front of every destructive test operation. It combines what the process
 * claims (environment and configuration) with what the server itself proves (replica
 * set, member address, and the marker role of the disposable test database).
 */
import type { Connection } from 'mongoose';
import type { DatabaseConfig } from '../../../config/database-env.js';
import {
  DATABASE_TARGETS,
  LOOPBACK_HOST,
  REPLICA_SET_NAME,
} from '../../../config/database-targets.js';

type Env = Readonly<Record<string, string | undefined>>;

export interface RoleGrant {
  readonly role?: unknown;
  readonly db?: unknown;
}

export interface SafetyFacts {
  readonly nodeEnv: string | undefined;
  readonly resetFlag: string | undefined;
  readonly host: string;
  readonly port: number;
  readonly database: string;
  readonly testPort: number;
  readonly developmentPorts: readonly number[];
  readonly serverSetName: unknown;
  readonly serverMember: unknown;
  readonly roles: readonly RoleGrant[];
  readonly connectedDatabase: string | undefined;
}

function configuredPort(env: Env, variable: string, fallback: number): number {
  const value = env[variable];
  return value === undefined || value === '' ? fallback : Number(value);
}

export function testInstancePort(env: Env = process.env): number {
  return configuredPort(env, 'BANKMANAGER_TEST_DB_PORT', DATABASE_TARGETS.test.defaultPort);
}

export function developmentPorts(env: Env = process.env): number[] {
  const { defaultPort } = DATABASE_TARGETS.development;
  return [defaultPort, configuredPort(env, 'BANKMANAGER_DEV_DB_PORT', defaultPort)];
}

/** Every reason why destructive cleanup must be refused. Empty means safe. */
export function findUnsafeConditions(facts: SafetyFacts): string[] {
  const expected = DATABASE_TARGETS.test;
  const problems: string[] = [];
  if (facts.nodeEnv !== 'test') problems.push('NODE_ENV');
  if (facts.resetFlag !== 'true') problems.push('reset flag');
  if (facts.database !== expected.database || !facts.database.endsWith('_test')) {
    problems.push('database name');
  }
  if (facts.host !== LOOPBACK_HOST) problems.push('host');
  if (facts.port !== facts.testPort) problems.push('port is not the test port');
  if (facts.developmentPorts.includes(facts.port)) problems.push('port is the development port');
  if (facts.serverSetName !== REPLICA_SET_NAME) problems.push('replica set');
  if (facts.serverMember !== `${facts.host}:${String(facts.port)}`) problems.push('member');
  if (
    !facts.roles.some((entry) => entry.role === expected.ownerRole && entry.db === facts.database)
  ) {
    problems.push('marker role');
  }
  if (facts.connectedDatabase !== facts.database) problems.push('connected database');
  return problems;
}

interface ConnectionStatus {
  readonly authInfo?: { readonly authenticatedUserRoles?: readonly RoleGrant[] };
}

export async function collectSafetyFacts(
  connection: Connection,
  config: DatabaseConfig,
  env: Env = process.env,
): Promise<SafetyFacts> {
  const { db } = connection;
  if (db === undefined) throw new Error('Cleanup refused: the connection is not open.');
  const hello = await db.admin().command({ hello: 1 });
  const status = (await db.command({ connectionStatus: 1 })) as ConnectionStatus;
  return {
    nodeEnv: env['NODE_ENV'],
    resetFlag: env['BANKMANAGER_ALLOW_TEST_DATABASE_RESET'],
    host: config.host,
    port: config.port,
    database: config.database,
    testPort: testInstancePort(env),
    developmentPorts: developmentPorts(env),
    serverSetName: hello['setName'],
    serverMember: hello['me'],
    roles: status.authInfo?.authenticatedUserRoles ?? [],
    connectedDatabase: db.databaseName,
  };
}

export async function assertSafeTestDatabase(
  connection: Connection,
  config: DatabaseConfig,
  env: Env = process.env,
): Promise<void> {
  const problems = findUnsafeConditions(await collectSafetyFacts(connection, config, env));
  if (problems.length > 0) {
    throw new Error(`Destructive test cleanup refused: ${problems.join(', ')}.`);
  }
}
