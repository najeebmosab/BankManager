/** Local database tooling rules that need no server. */
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { loadToolingSettings } from '../../scripts/db/lib/environment.js';
import { isExternalInstance } from '../../scripts/db/lib/layout.js';

describe('external instance', () => {
  it.each<[string, Record<string, string>, boolean]>([
    ['nothing is set', {}, false],
    ['the flag is another value', { BANKMANAGER_DB_EXTERNAL: '1', CI: 'true' }, false],
    ['CI declares it', { BANKMANAGER_DB_EXTERNAL: 'true', CI: 'true' }, true],
  ])('is decided when %s', (_label, env, expected) => {
    expect(isExternalInstance(env)).toBe(expected);
  });

  it('cannot be declared outside CI', () => {
    expect(() => isExternalInstance({ BANKMANAGER_DB_EXTERNAL: 'true' })).toThrow('only in CI');
  });
});

describe('tooling settings from the root environment file', () => {
  it('takes only instance settings and never replaces a variable', () => {
    const folder = mkdtempSync(path.join(tmpdir(), 'bankmanager-settings-'));
    const file = path.join(folder, 'settings.env');
    writeFileSync(
      file,
      [
        'BANKMANAGER_TEST_DB_PORT=30001',
        'BANKMANAGER_DEV_DB_PORT=30002',
        'BANKMANAGER_ALLOW_TEST_DATABASE_RESET=true',
        'BANKMANAGER_DB_EXTERNAL=true',
        'TEST_MONGODB_DATABASE=other_test',
        'NODE_ENV=development',
      ].join('\n'),
    );
    const env: Record<string, string | undefined> = { BANKMANAGER_DEV_DB_PORT: '30003' };

    try {
      loadToolingSettings(env, file);
    } finally {
      rmSync(folder, { recursive: true, force: true });
    }

    expect(env).toStrictEqual({
      BANKMANAGER_DEV_DB_PORT: '30003',
      BANKMANAGER_TEST_DB_PORT: '30001',
    });
  });
});
