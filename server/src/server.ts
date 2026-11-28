import { existsSync } from 'node:fs';
import path from 'node:path';
import { createApp } from './app.js';
import { disconnectDatabase, DatabaseStartupError } from './config/database.js';
import { type DatabaseConfig, parseDatabaseEnv } from './config/database-env.js';
import { type AppConfig, EnvValidationError, parseEnv } from './config/env.js';
import { credentialFile, REPOSITORY_ROOT } from './config/local-files.js';
import { openApplicationDatabase } from './database/startup.js';
import { createLogger } from './shared/logger.js';

const SHUTDOWN_TIMEOUT_MS = 5_000;

/** Loads an environment file if present. Existing variables take precedence. */
function loadEnvFileIfPresent(file: string): void {
  if (existsSync(file)) process.loadEnvFile(file);
}

/**
 * Reads the untracked root .env file and, in development and test, the application
 * credential file that the local database tooling generated. Production uses only the
 * environment.
 */
function loadConfig(): { app: AppConfig; database: DatabaseConfig } {
  loadEnvFileIfPresent(path.join(REPOSITORY_ROOT, '.env'));

  try {
    const app = parseEnv(process.env);
    if (app.nodeEnv !== 'production') {
      loadEnvFileIfPresent(credentialFile(process.env, app.nodeEnv, 'app'));
    }
    return { app, database: parseDatabaseEnv(process.env, app.nodeEnv) };
  } catch (error) {
    if (!(error instanceof EnvValidationError)) throw error;
    process.stderr.write(`${error.message}\nSee .env.example and npm run db:setup.\n`);
    process.exit(1);
  }
}

const config = loadConfig();
const logger = createLogger(config.app.logLevel);

try {
  await openApplicationDatabase(config.database, logger);
} catch (error) {
  if (!(error instanceof DatabaseStartupError)) throw error;
  logger.error('server failed to start', { code: error.code, reason: error.message });
  process.exit(1);
}

const server = createApp(config.app, logger).listen(config.app.port, config.app.host, (error) => {
  if (error) {
    logger.error('server failed to start', { reason: error.message });
    void disconnectDatabase().finally(() => process.exit(1));
    return;
  }
  logger.info('server listening', {
    url: `http://${config.app.host}:${config.app.port}`,
  });
});

function shutdown(signal: NodeJS.Signals): void {
  logger.info('shutting down', { signal });
  setTimeout(() => process.exit(1), SHUTDOWN_TIMEOUT_MS).unref();
  server.close(() => {
    disconnectDatabase().then(
      () => process.exit(0),
      () => process.exit(1),
    );
  });
}

process.once('SIGINT', shutdown);
process.once('SIGTERM', shutdown);
