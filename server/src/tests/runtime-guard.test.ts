import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { assertSupportedRuntime, satisfiesRuntime } from '../../../runtime-guard.mjs';

const root = new URL('../../../', import.meta.url);
const readText = (file: string) => readFileSync(new URL(file, root), 'utf8');

interface Manifest {
  engines: { node: string };
  devEngines: { runtime: { name: string; version: string; onFail: string } };
}
const manifest = JSON.parse(readText('package.json')) as Manifest;

describe('project runtime guard', () => {
  it.each(['24.22.3', '24.22.4', '24.23.0', '24.100.0'])('accepts Node.js %s', (version) => {
    expect(satisfiesRuntime(version, '^24.22.3')).toBe(true);
  });

  it.each(['24.8.0', '24.22.2', '22.23.0', '23.99.99', '25.0.0', '26.1.0', '24.22.3-nightly', ''])(
    'refuses Node.js "%s"',
    (version) => {
      expect(satisfiesRuntime(version, '^24.22.3')).toBe(false);
    },
  );

  it.each(['>=24', '24.22.3', '^24', '*', '', undefined, '^24.22.3 || ^22.0.0'])(
    'fails closed for the unsupported range form %s',
    (range) => {
      expect(satisfiesRuntime('24.22.3', range)).toBe(false);
    },
  );

  it('names both versions and the remedy', () => {
    expect(() => {
      assertSupportedRuntime('24.8.0', '^24.22.3');
    }).toThrow(/24\.8\.0.*\^24\.22\.3.*Activate the project runtime/);
  });

  it('keeps one required version across the manifest and .nvmrc', () => {
    const { runtime } = manifest.devEngines;
    expect(runtime).toEqual({ name: 'node', version: manifest.engines.node, onFail: 'error' });
    expect(`^${readText('.nvmrc').trim()}`).toBe(manifest.engines.node);
    expect(readText('.github/workflows/ci.yml')).toContain(
      `node: ['${readText('.nvmrc').trim()}', '24']`,
    );
  });

  it.each([
    'client/vite.config.ts',
    'server/vitest.config.ts',
    'server/vitest.db.config.ts',
    'server/scripts/db/cli.ts',
    'server/scripts/db/with-database.ts',
    'server/scripts/auth/cli.ts',
    'server/scripts/atlas/check.ts',
    'playwright.config.ts',
    'playwright.ui.config.ts',
  ])('is imported by %s', (file) => {
    expect(readText(file)).toMatch(
      /^import '(\.\.\/|\.\.\/\.\.\/\.\.\/|\.\/)runtime-guard\.mjs';$/m,
    );
  });

  it('stops a process before any later code when the runtime is too old', () => {
    // Imitates an old release: the version is overridden before the guard is evaluated.
    const guard = new URL('runtime-guard.mjs', root).href;
    const result = spawnSync(
      process.execPath,
      [
        '--input-type=module',
        '--eval',
        `Object.defineProperty(process.versions, 'node', { value: '24.8.0' });
         await import(${JSON.stringify(guard)});
         process.stdout.write('reached');`,
      ],
      { cwd: fileURLToPath(root), encoding: 'utf8' },
    );
    expect(result.status).not.toBe(0);
    expect(result.stdout).toBe('');
    expect(result.stderr).toContain('Unsupported Node.js 24.8.0');
  });
});
