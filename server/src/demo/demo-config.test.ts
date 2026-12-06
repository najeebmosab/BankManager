import { randomBytes } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { parseAuthEnv } from '../config/auth-env.js';
import { parseDatabaseEnv, parseDemoDatabaseEnv } from '../config/database-env.js';
import { EnvValidationError, parseEnv } from '../config/env.js';

type Env = Record<string, string | undefined>;
const ORIGIN = 'https://bankmanager-demo.example.test';

const appEnv = (changes: Env = {}): Env => ({
  NODE_ENV: 'production',
  DEPLOYMENT_PROFILE: 'demo',
  HOST: '0.0.0.0',
  CLIENT_ORIGIN: ORIGIN,
  ...changes,
});

const authEnv = (changes: Env = {}): Env => ({
  APP_BASE_URL: ORIGIN,
  JWT_ACCESS_SECRET: randomBytes(32).toString('base64url'),
  REFRESH_TOKEN_HMAC_SECRET: randomBytes(32).toString('base64url'),
  JWT_ISSUER: 'bankmanager-demo',
  JWT_AUDIENCE: 'bankmanager-demo-client',
  PASSWORD_BLOCKLIST_MODE: 'rules-only',
  MAIL_TRANSPORT: 'disabled',
  ...changes,
});

function refusal(run: () => unknown): string {
  try {
    run();
  } catch (error) {
    expect(error).toBeInstanceOf(EnvValidationError);
    return (error as EnvValidationError).message;
  }
  throw new Error('Accepted.');
}

describe('demo profile: application settings', () => {
  it('is production with one trusted proxy hop', () => {
    expect(parseEnv(appEnv())).toMatchObject({
      nodeEnv: 'production',
      deploymentProfile: 'demo',
      trustedProxyHops: 1,
    });
  });

  it.each(['development', 'test'])('is refused with NODE_ENV=%s', (nodeEnv) => {
    expect(refusal(() => parseEnv(appEnv({ NODE_ENV: nodeEnv })))).toContain('DEPLOYMENT_PROFILE');
  });

  it('refuses a proxy hop count outside the demo profile', () => {
    expect(
      refusal(() =>
        parseEnv({ ...appEnv(), DEPLOYMENT_PROFILE: undefined, TRUSTED_PROXY_HOPS: '1' }),
      ),
    ).toContain('TRUSTED_PROXY_HOPS');
  });

  it('never trusts a proxy by default', () => {
    expect(parseEnv({ NODE_ENV: 'development' }).trustedProxyHops).toBe(0);
  });
});

describe('demo profile: authentication settings', () => {
  it('accepts the demo settings and sends no mail', () => {
    const config = parseAuthEnv(authEnv(), 'production', 'demo');
    expect(config.mail).toStrictEqual({ transport: 'disabled' });
    expect(config.deploymentProfile).toBe('demo');
    expect(config.secureCookies).toBe(true);
  });

  it('still requires https, distinct secrets, and an explicit blocklist mode', () => {
    expect(
      refusal(() => parseAuthEnv(authEnv({ APP_BASE_URL: 'http://x.test' }), 'production', 'demo')),
    ).toContain('https');
    const same = randomBytes(32).toString('base64url');
    expect(
      refusal(() =>
        parseAuthEnv(
          authEnv({ JWT_ACCESS_SECRET: same, REFRESH_TOKEN_HMAC_SECRET: same }),
          'production',
          'demo',
        ),
      ),
    ).toContain('must differ');
    expect(
      refusal(() =>
        parseAuthEnv(authEnv({ PASSWORD_BLOCKLIST_MODE: undefined }), 'production', 'demo'),
      ),
    ).toContain('PASSWORD_BLOCKLIST');
  });

  it('refuses a mail transport in the demo profile', () => {
    expect(
      refusal(() =>
        parseAuthEnv(
          authEnv({ MAIL_TRANSPORT: 'file', MAIL_OUTBOX_DIR: '.local/mail' }),
          'production',
          'demo',
        ),
      ),
    ).toContain('MAIL_TRANSPORT');
  });

  it('keeps ordinary production closed: no blocklist source, no mail transport', () => {
    const message = refusal(() =>
      parseAuthEnv(authEnv({ MAIL_TRANSPORT: 'file', MAIL_OUTBOX_DIR: '.local/m' }), 'production'),
    );
    expect(message).toContain('no approved compromised-password source exists');
    expect(refusal(() => parseAuthEnv(authEnv(), 'production'))).toContain('MAIL_TRANSPORT');
  });

  it('refuses the disabled transport in development', () => {
    expect(
      refusal(() =>
        parseAuthEnv(authEnv({ APP_BASE_URL: 'http://localhost:5173' }), 'development'),
      ),
    ).toContain('MAIL_TRANSPORT');
  });
});

describe('demo profile: database settings', () => {
  const dbEnv = (changes: Env = {}): Env => ({
    MONGODB_DEMO_SRV_HOST: 'cluster0.abcde.mongodb.net',
    MONGODB_DEMO_DATABASE: 'bankmanager_demo',
    MONGODB_DEMO_USERNAME: 'bankmanager_demo_app',
    MONGODB_DEMO_PASSWORD: randomBytes(18).toString('base64url'),
    ...changes,
  });

  it('builds a hosted configuration without a connection string', () => {
    const config = parseDemoDatabaseEnv(dbEnv());
    expect(config).toMatchObject({ srv: true, replicaSet: '', database: 'bankmanager_demo' });
    expect(JSON.stringify({ ...config, password: '' })).not.toContain('mongodb+srv');
  });

  it.each([['bankmanager_dev'], ['bankmanager_test'], ['bankmanager'], ['_demo']])(
    'refuses the database name %s',
    (database) => {
      expect(
        refusal(() => parseDemoDatabaseEnv(dbEnv({ MONGODB_DEMO_DATABASE: database }))),
      ).toContain('MONGODB_DEMO_DATABASE');
    },
  );

  it('refuses a host that is not an Atlas cluster name', () => {
    expect(
      refusal(() => parseDemoDatabaseEnv(dbEnv({ MONGODB_DEMO_SRV_HOST: 'evil.example.com' }))),
    ).toContain('SRV_HOST');
  });

  it('keeps remote hosts refused for every other mode', () => {
    expect(
      refusal(() =>
        parseDatabaseEnv(
          {
            MONGODB_HOST: 'cluster0.abcde.mongodb.net',
            MONGODB_PORT: '27017',
            MONGODB_DATABASE: 'bankmanager_dev',
            MONGODB_REPLICA_SET: 'rs0',
            MONGODB_USERNAME: 'u',
            MONGODB_PASSWORD: 'p',
          },
          'production',
        ),
      ),
    ).toContain('remote hosts are refused');
  });
});
