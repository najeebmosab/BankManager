import { spawnSync } from 'node:child_process';
import net from 'node:net';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';

describe('application and startup separation', () => {
  it('imports and builds the application without listening or opening a connection', async () => {
    const listen = vi.spyOn(net.Server.prototype, 'listen');
    const connect = vi.spyOn(net.Socket.prototype, 'connect');

    // Imported after the spies exist, so import-time side effects are observed.
    const { buildTestApp } = await import('./test-app.js');
    buildTestApp();

    expect(listen).not.toHaveBeenCalled();
    expect(connect).not.toHaveBeenCalled();
    // The cold import of the whole application can pass 5 s when all files run at once.
  }, 30_000);

  it('exits with a clear message when the configuration is invalid', () => {
    const result = spawnSync(process.execPath, ['--import', 'tsx', 'src/server.ts'], {
      cwd: path.resolve(import.meta.dirname, '../..'),
      env: { ...process.env, NODE_ENV: 'invalid' },
      encoding: 'utf8',
      timeout: 20_000,
    });

    expect(result.status).toBe(1);
    expect(result.stderr).toContain('Invalid environment configuration');
    expect(result.stderr).toContain('NODE_ENV');
    expect(result.stderr).not.toContain('    at ');
  }, 30_000);
});
