import { existsSync } from 'node:fs';
import path from 'node:path';
import { createApp } from './app.js';
import {
  assertSameClientOrigin,
  type AuthConfig,
  loadAuthSecretFile,
  parseAuthEnv,
} from './config/auth-env.js';
import { connectDatabase, disconnectDatabase, DatabaseStartupError } from './config/database.js';
import {
  type DatabaseConfig,
  parseDatabaseEnv,
  parseDemoDatabaseEnv,
} from './config/database-env.js';
import { type AppConfig, EnvValidationError, parseEnv } from './config/env.js';
import { credentialFile, REPOSITORY_ROOT } from './config/local-files.js';
import { bootstrapDemoDatabase, startDemoMaintenance } from './demo/bootstrap.js';
import { openApplicationDatabase } from './database/startup.js';
import { type AuthDependencies, createAuthDependencies } from './modules/auth/dependencies.js';
import { createFileMailSender, MailError } from './modules/auth/file-mail.js';
import { disabledMailSender } from './modules/auth/mail.js';
import { createLogger } from './shared/logger.js';
import { closeServer, drainAndDisconnect, SHUTDOWN_TIMEOUT_MS } from './shutdown.js';

/** Loads an environment file if present. Existing variables take precedence. */
function loadEnvFileIfPresent(file: string): void {
  if (existsSync(file)) process.loadEnvFile(file);
}

/**
 * Reads the untracked root .env file and, in development and test, the files that the
 * local tooling generated: the application database credentials and the authentication
 * secrets. Production uses only the environment.
 */
function loadConfig(): { app: AppConfig; database: DatabaseConfig; auth: AuthConfig } {
  loadEnvFileIfPresent(path.join(REPOSITORY_ROOT, '.env'));

  try {
    const app = parseEnv(process.env);
    if (app.nodeEnv !== 'production') {
      loadEnvFileIfPresent(credentialFile(process.env, app.nodeEnv, 'app'));
    }
    const database =
      app.deploymentProfile === 'demo'
        ? parseDemoDatabaseEnv(process.env)
        : parseDatabaseEnv(process.env, app.nodeEnv);
    loadAuthSecretFile(process.env, app.nodeEnv);
    const auth = parseAuthEnv(process.env, app.nodeEnv, app.deploymentProfile);
    assertSameClientOrigin(auth.appBaseUrl, app.clientOrigin);
    return { app, database, auth };
  } catch (error) {
    if (!(error instanceof EnvValidationError)) throw error;
    process.stderr.write(
      `${error.message}\nSee .env.example, npm run db:setup, and npm run auth:secrets.\n`,
    );
    process.exit(1);
  }
}

const config = loadConfig();
const logger = createLogger(config.app.logLevel);

// S4-9 is deferred: say so at every start, whatever the configured mode.
logger.warn('compromised-password screening is not provided', {
  blocklistMode: config.auth.blocklist.mode,
});
if (config.app.deploymentProfile === 'demo') {
  logger.warn('demo profile: no password can be set; sign-in is by seeded persona only', {});
}

/** A refusal of the mail adapter (BR-AUTH-10) ends startup before any connection. */
async function buildAuthDependencies(auth: AuthConfig): Promise<AuthDependencies> {
  try {
    if (auth.mail.transport === 'disabled') {
      return await createAuthDependencies(auth, { mail: disabledMailSender });
    }
    const mail = await createFileMailSender({
      config: auth.mail,
      appBaseUrl: auth.appBaseUrl,
      nodeEnv: config.app.nodeEnv,
    });
    return await createAuthDependencies(auth, { mail });
  } catch (error) {
    if (!(error instanceof MailError)) throw error;
    logger.error('server failed to start', { reason: error.message });
    process.exit(1);
  }
}

const auth = await buildAuthDependencies(config.auth);

let stopMaintenance: () => void = () => undefined;
try {
  if (config.app.deploymentProfile === 'demo') {
    // The demo database is prepared by the server itself: there is no separate step.
    await connectDatabase(config.database);
    await bootstrapDemoDatabase(config.database, auth, logger);
    stopMaintenance = startDemoMaintenance({ config: config.database, auth, logger });
  } else {
    await openApplicationDatabase(config.database, logger);
  }
} catch (error) {
  if (!(error instanceof DatabaseStartupError)) throw error;
  logger.error('server failed to start', { code: error.code, reason: error.message });
  process.exit(1);
}

const app = createApp(config.app, logger, { auth });
const server = app.listen(config.app.port, config.app.host, (error) => {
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
  stopMaintenance();
  setTimeout(() => process.exit(1), SHUTDOWN_TIMEOUT_MS).unref();
  closeServer({ server, logger })
    // Accepted recovery requests finish first, within their own limit.
    .then(() => drainAndDisconnect({ tasks: auth.tasks, disconnect: disconnectDatabase, logger }))
    .then(
      () => process.exit(0),
      () => process.exit(1),
    );
}

process.once('SIGINT', shutdown);
process.once('SIGTERM', shutdown);
