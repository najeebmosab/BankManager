import { type AppDependencies, createApp } from '../app.js';
import { parseEnv } from '../config/env.js';
import { createLogger } from '../shared/logger.js';
import { buildTestAuth } from './support/auth-app.js';

export const TEST_ORIGIN = 'http://localhost:5173';

/** Built once per test file; every application still has its own limit counters. */
const { auth: sharedAuth } = await buildTestAuth();

export function buildTestApp(
  env: Record<string, string> = {},
  dependencies: Partial<AppDependencies> = {},
) {
  const logLines: string[] = [];
  const config = parseEnv({ NODE_ENV: 'test', CLIENT_ORIGIN: TEST_ORIGIN, ...env });
  const logger = createLogger('debug', (line) => logLines.push(line));
  const auth = dependencies.auth ?? sharedAuth;
  return { app: createApp(config, logger, { ...dependencies, auth }), logLines, auth };
}
