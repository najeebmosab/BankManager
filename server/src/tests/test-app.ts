import { createApp } from '../app.js';
import { parseEnv } from '../config/env.js';
import { createLogger } from '../shared/logger.js';

export const TEST_ORIGIN = 'http://localhost:5173';

export function buildTestApp(env: Record<string, string> = {}) {
  const logLines: string[] = [];
  const config = parseEnv({ NODE_ENV: 'test', CLIENT_ORIGIN: TEST_ORIGIN, ...env });
  const logger = createLogger('debug', (line) => logLines.push(line));
  return { app: createApp(config, logger), logLines };
}
