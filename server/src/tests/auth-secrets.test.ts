/** The secrets tooling (S4-2), run only against temporary database homes. */
import { mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { parseEnv as parseEnvFile } from 'node:util';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { generateAuthSecrets, runAuthSecretsCommand } from '../../scripts/auth/lib/secrets.js';
import { loadAuthSecretFile, parseAuthEnv } from '../config/auth-env.js';
import { REPOSITORY_ROOT } from '../config/local-files.js';
import { authTestEnv } from './support/auth-env.js';

let home: string;
let env: Record<string, string | undefined>;

beforeEach(() => {
  home = mkdtempSync(path.join(tmpdir(), 'bankmanager-auth-secrets-'));
  env = { BANKMANAGER_DB_HOME: home };
});
afterEach(() => {
  rmSync(home, { recursive: true, force: true });
});

const values = (file: string) => parseEnvFile(readFileSync(file, 'utf8'));

describe('authentication secrets tooling', () => {
  it('creates two different 32-byte secrets in the secrets folder', () => {
    const { result, file } = generateAuthSecrets(env, 'development', { rotate: false });
    const { JWT_ACCESS_SECRET: access = '', REFRESH_TOKEN_HMAC_SECRET: refresh = '' } =
      values(file);

    expect(result).toBe('created');
    expect(file).toBe(path.join(home, 'secrets', 'development.auth.env'));
    expect(Object.keys(values(file))).toHaveLength(2);
    expect(Buffer.from(access, 'base64url')).toHaveLength(32);
    expect(Buffer.from(refresh, 'base64url')).toHaveLength(32);
    expect(access).not.toBe(refresh);
    if (process.platform !== 'win32') {
      expect(statSync(file).mode & 0o077).toBe(0);
      expect(statSync(path.dirname(file)).mode & 0o077).toBe(0);
    }
  });

  it('keeps separate values per environment', () => {
    const development = generateAuthSecrets(env, 'development', { rotate: false }).file;
    const test = generateAuthSecrets(env, 'test', { rotate: false }).file;

    expect(values(test)['JWT_ACCESS_SECRET']).not.toBe(values(development)['JWT_ACCESS_SECRET']);
  });

  it('never overwrites an existing file without rotate', () => {
    const { file } = generateAuthSecrets(env, 'test', { rotate: false });
    writeFileSync(file, 'untouched');

    expect(generateAuthSecrets(env, 'test', { rotate: false }).result).toBe('present');
    expect(readFileSync(file, 'utf8')).toBe('untouched');
  });

  it('replaces both secrets on rotate and leaves no other file', () => {
    const { file } = generateAuthSecrets(env, 'test', { rotate: false });
    const before = values(file);

    expect(generateAuthSecrets(env, 'test', { rotate: true }).result).toBe('rotated');
    expect(values(file)['JWT_ACCESS_SECRET']).not.toBe(before['JWT_ACCESS_SECRET']);
    expect(values(file)['REFRESH_TOKEN_HMAC_SECRET']).not.toBe(before['REFRESH_TOKEN_HMAC_SECRET']);
    expect(readdirSync(path.dirname(file))).toEqual(['test.auth.env']);
  });

  it('refuses to rotate what does not exist', () => {
    expect(() => generateAuthSecrets(env, 'test', { rotate: true })).toThrow('to rotate');
    expect(readdirSync(home)).toEqual([]);
  });

  it('refuses production and writes nothing', () => {
    env['NODE_ENV'] = 'production';

    expect(() => runAuthSecretsCommand(env, ['development'])).toThrow('production');
    expect(readdirSync(home)).toEqual([]);
  });

  it('refuses a database home inside the repository', () => {
    const inside = { BANKMANAGER_DB_HOME: path.join(REPOSITORY_ROOT, '.local', 'home') };

    expect(() => generateAuthSecrets(inside, 'test', { rotate: false })).toThrow('outside');
  });

  it.each([['production'], ['rotate'], ['test', 'force'], ['test', 'rotate', 'extra']])(
    'refuses the arguments %s %s',
    (...args) => {
      expect(() => runAuthSecretsCommand(env, args)).toThrow('Usage');
      expect(readdirSync(home)).toEqual([]);
    },
  );

  it('defaults to development and never prints a value', () => {
    const messages = [
      runAuthSecretsCommand(env, []),
      runAuthSecretsCommand(env, []),
      runAuthSecretsCommand(env, ['development', 'rotate']),
    ];
    const file = path.join(home, 'secrets', 'development.auth.env');

    expect(messages[0]).toContain('created');
    expect(messages[1]).toContain('Nothing was overwritten');
    expect(messages[2]).toContain('rotated');
    for (const value of Object.values(values(file))) {
      expect(messages.join('\n')).not.toContain(value);
    }
  });

  it('produces a file the server configuration accepts', () => {
    generateAuthSecrets(env, 'test', { rotate: false });
    const server: Record<string, string | undefined> = {
      ...authTestEnv(),
      JWT_ACCESS_SECRET: undefined,
      REFRESH_TOKEN_HMAC_SECRET: undefined,
      BANKMANAGER_DB_HOME: home,
    };

    loadAuthSecretFile(server, 'test');

    expect(() => parseAuthEnv(server, 'test')).not.toThrow();
  });
});
