import { existsSync } from 'node:fs';
import path from 'node:path';
import { createApp } from './app.js';
import { type AppConfig, EnvValidationError, parseEnv } from './config/env.js';
import { createLogger } from './shared/logger.js';

const SHUTDOWN_TIMEOUT_MS = 5_000;

/** Reads the untracked root .env file if present. Existing variables take precedence. */
function loadConfig(): AppConfig {
  const envFile = path.resolve(import.meta.dirname, '../../.env');
  if (existsSync(envFile)) process.loadEnvFile(envFile);

  try {
    return parseEnv(process.env);
  } catch (error) {
    if (!(error instanceof EnvValidationError)) throw error;
    process.stderr.write(`${error.message}\nSee .env.example.\n`);
    process.exit(1);
  }
}

const config = loadConfig();
const logger = createLogger(config.logLevel);

const server = createApp(config, logger).listen(config.port, config.host, (error) => {
  if (error) {
    logger.error('server failed to start', { reason: error.message });
    process.exit(1);
  }
  logger.info('server listening', { url: `http://${config.host}:${config.port}` });
});

function shutdown(signal: NodeJS.Signals): void {
  logger.info('shutting down', { signal });
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(1), SHUTDOWN_TIMEOUT_MS).unref();
}

process.once('SIGINT', shutdown);
process.once('SIGTERM', shutdown);
