import type { Connection } from 'mongoose';
import {
  connectDatabase,
  connectionOptions,
  connectionUri,
  disconnectDatabase,
  toStartupError,
} from '../../../src/config/database.js';
import type { DatabaseConfig } from '../../../src/config/database-env.js';
import { LOOPBACK_HOST } from '../../../src/config/database-targets.js';
import { mongo, odm } from '../../../src/shared/odm.js';
import type { InstanceLayout } from './layout.js';
import { readAdmin } from './secrets.js';

const SELECTION_TIMEOUT_MS = 5_000;

export function directClient(
  layout: InstanceLayout,
  auth?: { username: string; password: string },
) {
  return new mongo.MongoClient(connectionUri({ host: LOOPBACK_HOST, port: layout.port }), {
    directConnection: true,
    serverSelectionTimeoutMS: SELECTION_TIMEOUT_MS,
    connectTimeoutMS: SELECTION_TIMEOUT_MS,
    ...(auth === undefined ? {} : { auth, authSource: 'admin' }),
  });
}

export const adminClient = (layout: InstanceLayout) => directClient(layout, readAdmin(layout));

/** Used only for the first bootstrap, through MongoDB's localhost exception. */
export const anonymousClient = (layout: InstanceLayout) => directClient(layout);

/** A separate connection for one command, closed afterwards. */
export async function withConnection<T>(
  config: DatabaseConfig,
  use: (connection: Connection) => Promise<T>,
): Promise<T> {
  const connection = odm.createConnection(connectionUri(config), connectionOptions(config));
  try {
    await connection.asPromise();
  } catch (error) {
    await connection.close().catch(() => undefined);
    throw toStartupError(error);
  }
  try {
    return await use(connection);
  } finally {
    await connection.close();
  }
}

/** The application's default connection, which the models use, for one command. */
export async function withModelConnection<T>(
  config: DatabaseConfig,
  use: (connection: Connection) => Promise<T>,
): Promise<T> {
  await connectDatabase(config);
  try {
    return await use(odm.connection);
  } finally {
    await disconnectDatabase();
  }
}
