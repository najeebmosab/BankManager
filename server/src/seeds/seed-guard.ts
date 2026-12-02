/**
 * Seeding runs only against the expected local database of an explicit development or
 * test mode. `NODE_ENV` is one condition among several, never the only one.
 */
import type { Connection } from 'mongoose';
import type { DatabaseConfig } from '../config/database-env.js';
import {
  APP_ROLE_NAME,
  DATABASE_TARGETS,
  LOOPBACK_HOST,
  REPLICA_SET_NAME,
} from '../config/database-targets.js';

export class SeedTargetError extends Error {
  override readonly name = 'SeedTargetError';

  constructor(reason: string) {
    super(`Seeding refused: ${reason}.`);
  }
}

/** Checks that need no connection. */
export function assertSeedConfiguration(nodeEnv: string | undefined, config: DatabaseConfig): void {
  if (nodeEnv !== 'development' && nodeEnv !== 'test') {
    throw new SeedTargetError('NODE_ENV must be explicitly "development" or "test"');
  }
  if (config.host !== LOOPBACK_HOST) throw new SeedTargetError('the database host is not local');
  if (config.database !== DATABASE_TARGETS[nodeEnv].database) {
    throw new SeedTargetError(`the database is not the permitted ${nodeEnv} database`);
  }
  if (config.replicaSet !== REPLICA_SET_NAME) {
    throw new SeedTargetError('the replica set is not the local one');
  }
}

interface ConnectionStatus {
  readonly authInfo?: {
    readonly authenticatedUserRoles?: readonly { readonly role?: unknown; readonly db?: unknown }[];
  };
}

const targetOf = (nodeEnv: string | undefined) =>
  DATABASE_TARGETS[nodeEnv === 'test' ? 'test' : 'development'];

/** The configuration checks, then proof from the server itself. */
async function assertServerTarget(
  nodeEnv: string | undefined,
  config: DatabaseConfig,
  connection: Connection,
  requiredRole: string,
): Promise<void> {
  assertSeedConfiguration(nodeEnv, config);
  const target = targetOf(nodeEnv);
  const { db } = connection;
  if (db === undefined || db.databaseName !== target.database) {
    throw new SeedTargetError('the connection does not use the expected database');
  }
  const hello = await db.admin().command({ hello: 1 });
  if (
    hello['setName'] !== config.replicaSet ||
    hello['me'] !== `${LOOPBACK_HOST}:${String(config.port)}`
  ) {
    throw new SeedTargetError('the server is not the expected local replica set');
  }
  const status = (await db.command({ connectionStatus: 1 })) as ConnectionStatus;
  const permitted = status.authInfo?.authenticatedUserRoles?.some(
    (entry) => entry.role === requiredRole && entry.db === target.database,
  );
  if (permitted !== true) {
    throw new SeedTargetError(`the user does not hold the ${requiredRole} role`);
  }
}

/** The reference-data seed runs as the maintenance user of the target. */
export function assertSeedTarget(
  nodeEnv: string | undefined,
  config: DatabaseConfig,
  connection: Connection,
): Promise<void> {
  return assertServerTarget(nodeEnv, config, connection, targetOf(nodeEnv).ownerRole);
}

/** The administrator seed runs as the application user of the target (S4-14). */
export function assertAdministratorSeedTarget(
  nodeEnv: string | undefined,
  config: DatabaseConfig,
  connection: Connection,
): Promise<void> {
  return assertServerTarget(nodeEnv, config, connection, APP_ROLE_NAME);
}
