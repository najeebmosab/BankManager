import {
  connectDatabase,
  DatabaseStartupError,
  disconnectDatabase,
  toStartupError,
} from '../config/database.js';
import type { DatabaseConfig } from '../config/database-env.js';
import type { Logger } from '../shared/logger.js';
import { findSchemaProblems } from './schema.js';

/**
 * Everything the server needs from the database before it listens: a connection,
 * transaction support, and the expected collections, validators, and indexes (the
 * unique indexes carry financial guarantees). It never creates or changes anything.
 */
export async function openApplicationDatabase(
  config: DatabaseConfig,
  logger: Logger,
): Promise<void> {
  const connection = await connectDatabase(config);
  try {
    const problems = await findSchemaProblems(connection);
    if (problems.length > 0) {
      logger.error('database schema check failed', { problems: problems.join('; ') });
      throw new DatabaseStartupError('DATABASE_SCHEMA_NOT_INITIALIZED');
    }
  } catch (error) {
    await disconnectDatabase().catch(() => undefined);
    throw toStartupError(error);
  }
  logger.info('database ready', { database: config.database, replicaSet: config.replicaSet });
}
