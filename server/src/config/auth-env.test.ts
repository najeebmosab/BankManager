import { randomBytes } from 'node:crypto';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { inspect } from 'node:util';
import { afterEach, describe, expect, it } from 'vitest';
import { authTestEnv } from '../tests/support/auth-env.js';
import { assertSameClientOrigin, loadAuthSecretFile, parseAuthEnv } from './auth-env.js';
import { type AppConfig, EnvValidationError } from './env.js';
import { REPOSITORY_ROOT } from './local-files.js';

type Env = Record<string, string | undefined>;

/** The valid test settings with some variables replaced, or removed by `undefined`. */
const settings = (changes: Env = {}): Env => ({
  ...authTestEnv(),
  BCRYPT_COST: '12',
  ...changes,
});

function refusal(env: Env, nodeEnv: AppConfig['nodeEnv']): string {
  try {
    parseAuthEnv(env, nodeEnv);
  } catch (error) {
    expect(error).toBeInstanceOf(EnvValidationError);
    return (error as EnvValidationError).message;
  }
  throw new Error('The configuration was accepted.');
}

const indexPath = path.join(tmpdir(), 'bankmanager-synthetic-index.txt');

describe('authentication configuration', () => {
  it('reads valid development settings and applies the approved defaults', () => {
    const env = settings({ BCRYPT_COST: undefined });
    const config = parseAuthEnv(env, 'development');

    expect(config).toMatchObject({
      nodeEnv: 'development',
      appBaseUrl: 'http://localhost:5173',
      secureCookies: false,
      issuer: 'bankmanager-api',
      audience: 'bankmanager-client',
      bcryptCost: 12,
      blocklist: { mode: 'rules-only' },
      mail: {
        transport: 'file',
        outboxDirectory: path.join(REPOSITORY_ROOT, '.local', 'mail-outbox', 'unit-tests'),
      },
    });
    expect(config.accessTokenSecret.export().toString('utf8')).toBe(env['JWT_ACCESS_SECRET']);
    expect(config.refreshTokenSecret.export().toString('utf8')).toBe(
      env['REFRESH_TOKEN_HMAC_SECRET'],
    );
  });

  it('cannot reveal a secret by serializing or printing the configuration', () => {
    const env = settings();
    const config = parseAuthEnv(env, 'test');
    const shown = JSON.stringify(config) + inspect(config, { depth: 5, showHidden: true });

    expect(shown).not.toContain(env['JWT_ACCESS_SECRET']);
    expect(shown).not.toContain(env['REFRESH_TOKEN_HMAC_SECRET']);
  });

  it('keeps cookies secure for an https application URL', () => {
    const env = settings({ APP_BASE_URL: 'https://127.0.0.1:5173' });
    expect(parseAuthEnv(env, 'development').secureCookies).toBe(true);
  });

  it('requires the application URL to have the client origin', () => {
    expect(() => {
      assertSameClientOrigin('http://localhost:5173', 'http://localhost:5173');
    }).not.toThrow();
    for (const other of ['http://127.0.0.1:5173', 'http://localhost:4173']) {
      expect(() => {
        assertSameClientOrigin(other, 'http://localhost:5173');
      }, other).toThrow(/APP_BASE_URL: must have the origin of CLIENT_ORIGIN/);
    }
  });

  it.each(['http://localhost:5173', 'http://127.0.0.1:4173', 'http://[::1]:5173'])(
    'accepts the loopback application URL %s',
    (url) => {
      expect(parseAuthEnv(settings({ APP_BASE_URL: url }), 'test').appBaseUrl).toBe(url);
    },
  );

  it.each([
    'APP_BASE_URL',
    'JWT_ACCESS_SECRET',
    'REFRESH_TOKEN_HMAC_SECRET',
    'MAIL_TRANSPORT',
    'MAIL_OUTBOX_DIR',
  ])('requires %s', (variable) => {
    expect(refusal(settings({ [variable]: undefined }), 'development')).toContain(variable);
  });

  it.each(['development', 'test'] as const)('has no silent blocklist fallback in %s', (nodeEnv) => {
    const message = refusal(settings({ PASSWORD_BLOCKLIST_MODE: undefined }), nodeEnv);
    expect(message).toContain('PASSWORD_BLOCKLIST_MODE');
    expect(message).toContain('no default');
  });

  it('accepts a configured index instead of the mode outside production', () => {
    const env = settings({
      PASSWORD_BLOCKLIST_MODE: undefined,
      PASSWORD_BLOCKLIST_PATH: indexPath,
    });
    expect(parseAuthEnv(env, 'test').blocklist).toEqual({ mode: 'index', indexPath });
  });

  it.each<[string, Env]>([
    ['both the mode and a path', { PASSWORD_BLOCKLIST_PATH: indexPath }],
    ['a relative path', { PASSWORD_BLOCKLIST_MODE: undefined, PASSWORD_BLOCKLIST_PATH: 'x.txt' }],
    ['an empty path', { PASSWORD_BLOCKLIST_MODE: undefined, PASSWORD_BLOCKLIST_PATH: '' }],
    ['an unknown mode', { PASSWORD_BLOCKLIST_MODE: 'off' }],
    ['an empty mode', { PASSWORD_BLOCKLIST_MODE: '' }],
  ])('refuses %s', (_label, changes) => {
    expect(refusal(settings(changes), 'development')).toContain('PASSWORD_BLOCKLIST_');
  });

  it.each(['JWT_ACCESS_SECRET', 'REFRESH_TOKEN_HMAC_SECRET'])(
    'refuses a placeholder, short, or empty %s',
    (variable) => {
      for (const value of [
        '<generate-a-random-value-of-at-least-32-bytes>',
        'x'.repeat(31),
        `   ${'x'.repeat(31)}   `,
        '',
      ]) {
        expect(refusal(settings({ [variable]: value }), 'test')).toContain(variable);
      }
    },
  );

  it('measures a secret in bytes', () => {
    expect(() =>
      parseAuthEnv(settings({ JWT_ACCESS_SECRET: 'x'.repeat(32) }), 'test'),
    ).not.toThrow();
    // Sixteen two-byte characters are 32 bytes.
    expect(() =>
      parseAuthEnv(settings({ JWT_ACCESS_SECRET: 'é'.repeat(16) }), 'test'),
    ).not.toThrow();
  });

  it('refuses identical secrets, also when they differ only by surrounding space', () => {
    const value = randomBytes(32).toString('base64url');
    const env = settings({ JWT_ACCESS_SECRET: value, REFRESH_TOKEN_HMAC_SECRET: ` ${value} ` });

    expect(refusal(env, 'test')).toContain('must differ');
  });

  it('never puts a value into the message', () => {
    const marker = 'Zq9-marker-value';
    const bad: Env = {
      APP_BASE_URL: `http://user:${marker}@localhost`,
      JWT_ACCESS_SECRET: marker,
      REFRESH_TOKEN_HMAC_SECRET: `${marker}<x>`,
      JWT_ISSUER: `<${marker}>`,
      BCRYPT_COST: marker,
      PASSWORD_BLOCKLIST_MODE: marker,
      PASSWORD_BLOCKLIST_PATH: marker,
      MAIL_TRANSPORT: marker,
      MAIL_OUTBOX_DIR: `<${marker}>`,
    };
    for (const nodeEnv of ['development', 'test', 'production'] as const) {
      expect(refusal(bad, nodeEnv)).not.toContain(marker);
    }
    // The same for the rules that involve several variables.
    const secretValue = `${marker}-${'x'.repeat(32)}`;
    const crossed = settings({
      JWT_ACCESS_SECRET: secretValue,
      REFRESH_TOKEN_HMAC_SECRET: secretValue,
      MAIL_OUTBOX_DIR: marker,
    });
    expect(refusal(crossed, 'development')).not.toContain(marker);
  });

  it.each<[AppConfig['nodeEnv'], string]>([
    ['development', '11'],
    ['development', '4'],
    ['development', '16'],
    ['production', '11'],
    ['production', '4'],
    ['test', '3'],
    ['test', '16'],
    ['test', '12.5'],
    ['test', '-12'],
    ['test', '1e1'],
    ['test', ''],
  ])('refuses the bcrypt cost in %s: "%s"', (nodeEnv, cost) => {
    expect(refusal(settings({ BCRYPT_COST: cost }), nodeEnv)).toContain('BCRYPT_COST');
  });

  it.each<[AppConfig['nodeEnv'], string]>([
    ['development', '12'],
    ['development', '15'],
    ['test', '4'],
    ['test', '15'],
  ])('accepts the bcrypt cost in %s: %s', (nodeEnv, cost) => {
    expect(parseAuthEnv(settings({ BCRYPT_COST: cost }), nodeEnv).bcryptCost).toBe(Number(cost));
  });

  it.each([
    'localhost:5173',
    'ftp://localhost',
    'http://localhost:5173/',
    'http://localhost:5173/app',
    'http://localhost:5173?x=1',
    'http://localhost:5173#x',
    'http://user@localhost:5173',
    'not a url',
    '<public-client-origin>',
  ])('refuses the application URL "%s"', (url) => {
    expect(refusal(settings({ APP_BASE_URL: url }), 'development')).toContain('APP_BASE_URL');
  });

  it.each(['http://192.0.2.10:5173', 'https://bank.example', 'http://localhost.evil.example'])(
    'refuses the file mail transport with the non-loopback URL %s',
    (url) => {
      expect(refusal(settings({ APP_BASE_URL: url }), 'development')).toContain('loopback');
    },
  );

  it.each([
    '.local',
    '.local/..',
    '.local/../outbox',
    '.localoutbox',
    'mail-outbox',
    '../.local/mail-outbox',
    path.join(tmpdir(), 'mail-outbox'),
  ])('refuses the mail outbox "%s"', (directory) => {
    expect(refusal(settings({ MAIL_OUTBOX_DIR: directory }), 'test')).toContain('MAIL_OUTBOX_DIR');
  });

  it('refuses an unknown mail transport', () => {
    expect(refusal(settings({ MAIL_TRANSPORT: 'smtp' }), 'test')).toContain('MAIL_TRANSPORT');
  });
});

describe('production refusals', () => {
  /** Everything a production start would need, apart from what does not exist yet. */
  const production = (changes: Env = {}) =>
    settings({
      APP_BASE_URL: 'https://bank.example',
      JWT_ISSUER: 'issuer',
      JWT_AUDIENCE: 'audience',
      ...changes,
    });

  it.each<[string, Env, string]>([
    ['rules-only mode', {}, 'PASSWORD_BLOCKLIST_MODE: no approved compromised-password source'],
    [
      'a synthetic index path',
      { PASSWORD_BLOCKLIST_MODE: undefined, PASSWORD_BLOCKLIST_PATH: indexPath },
      'PASSWORD_BLOCKLIST_PATH: no approved compromised-password source',
    ],
    ['no source at all', { PASSWORD_BLOCKLIST_MODE: undefined }, 'PASSWORD_BLOCKLIST_'],
    ['both settings', { PASSWORD_BLOCKLIST_PATH: indexPath }, 'must not be set together'],
    ['the file mail transport', {}, 'MAIL_TRANSPORT: the file transport is refused'],
    ['no mail transport', { MAIL_TRANSPORT: undefined }, 'MAIL_TRANSPORT'],
    ['a low cost', { BCRYPT_COST: '4' }, 'BCRYPT_COST'],
    ['an http application URL', { APP_BASE_URL: 'http://localhost:5173' }, 'must use https'],
    ['a missing issuer', { JWT_ISSUER: undefined }, 'JWT_ISSUER'],
    ['a missing audience', { JWT_AUDIENCE: undefined }, 'JWT_AUDIENCE'],
  ])('refuses %s', (_label, changes, expected) => {
    expect(refusal(production(changes), 'production')).toContain(expected);
  });

  it('refuses an empty index file as it refuses any other', () => {
    const folder = mkdtempSync(path.join(tmpdir(), 'bankmanager-blocklist-'));
    const file = path.join(folder, 'empty.txt');
    writeFileSync(file, '');
    try {
      const env = production({
        PASSWORD_BLOCKLIST_MODE: undefined,
        PASSWORD_BLOCKLIST_PATH: file,
      });
      expect(refusal(env, 'production')).toContain('production startup is refused');
    } finally {
      rmSync(folder, { recursive: true, force: true });
    }
  });
});

describe('authentication secret file', () => {
  const folders: string[] = [];
  afterEach(() => {
    for (const folder of folders.splice(0)) rmSync(folder, { recursive: true, force: true });
  });

  function home(content: string): string {
    const folder = mkdtempSync(path.join(tmpdir(), 'bankmanager-auth-home-'));
    folders.push(folder);
    mkdirSync(path.join(folder, 'secrets'));
    writeFileSync(path.join(folder, 'secrets', 'test.auth.env'), content);
    return folder;
  }

  const content = [
    'JWT_ACCESS_SECRET=from-file-access',
    'REFRESH_TOKEN_HMAC_SECRET=from-file-refresh',
    'BCRYPT_COST=4',
    'NODE_ENV=development',
  ].join('\n');

  it('adds only the two secrets of the named environment', () => {
    const folder = home(content);
    const env: Env = { BANKMANAGER_DB_HOME: folder };

    loadAuthSecretFile(env, 'test');

    expect(env).toStrictEqual({
      BANKMANAGER_DB_HOME: folder,
      JWT_ACCESS_SECRET: 'from-file-access',
      REFRESH_TOKEN_HMAC_SECRET: 'from-file-refresh',
    });
  });

  it('never replaces a variable that is already set, even an empty one', () => {
    const env: Env = {
      BANKMANAGER_DB_HOME: home(content),
      JWT_ACCESS_SECRET: 'already-set',
      REFRESH_TOKEN_HMAC_SECRET: '',
    };

    loadAuthSecretFile(env, 'test');

    expect(env['JWT_ACCESS_SECRET']).toBe('already-set');
    expect(env['REFRESH_TOKEN_HMAC_SECRET']).toBe('');
  });

  it.each(['production', 'development'] as const)('reads nothing from it in %s', (nodeEnv) => {
    // Production reads the environment only; development has its own file.
    const env: Env = { BANKMANAGER_DB_HOME: home(content) };

    loadAuthSecretFile(env, nodeEnv);

    expect(Object.keys(env)).toEqual(['BANKMANAGER_DB_HOME']);
  });
});
