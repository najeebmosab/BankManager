import { describe, expect, it } from 'vitest';
import { EnvValidationError, parseEnv } from './env.js';

function errorMessage(source: Record<string, string>): string {
  try {
    parseEnv(source);
  } catch (error) {
    if (error instanceof EnvValidationError) return error.message;
    throw error;
  }
  throw new Error('Expected the configuration to be rejected.');
}

describe('environment validation', () => {
  it('applies safe local defaults', () => {
    expect(parseEnv({ NODE_ENV: 'development' })).toStrictEqual({
      nodeEnv: 'development',
      host: '127.0.0.1',
      port: 3000,
      logLevel: 'info',
      clientOrigin: 'http://localhost:5173',
      deploymentProfile: 'standard',
      trustedProxyHops: 0,
    });
  });

  it('accepts explicit values', () => {
    const config = parseEnv({
      NODE_ENV: 'production',
      HOST: '0.0.0.0',
      PORT: '8080',
      LOG_LEVEL: 'warn',
      CLIENT_ORIGIN: 'https://bank.example',
    });

    expect(config).toMatchObject({ port: 8080, clientOrigin: 'https://bank.example' });
  });

  it.each(['127.0.0.1', '::1', 'localhost'])('accepts the loopback host %s locally', (host) => {
    expect(parseEnv({ NODE_ENV: 'development', HOST: host })).toMatchObject({ host });
  });

  it('ignores variables that belong to later stages', () => {
    const config = parseEnv({ NODE_ENV: 'test', MONGODB_URI: '<set-locally>' });

    expect(config).not.toHaveProperty('MONGODB_URI');
  });

  it.each<[string, Record<string, string>]>([
    ['NODE_ENV', {}],
    ['NODE_ENV', { NODE_ENV: 'staging' }],
    ['NODE_ENV', { NODE_ENV: '' }],
    ['PORT', { NODE_ENV: 'test', PORT: '0' }],
    ['PORT', { NODE_ENV: 'test', PORT: '65536' }],
    ['PORT', { NODE_ENV: 'test', PORT: '3000.5' }],
    ['PORT', { NODE_ENV: 'test', PORT: '0x10' }],
    ['PORT', { NODE_ENV: 'test', PORT: '' }],
    ['PORT', { NODE_ENV: 'test', PORT: '<port>' }],
    ['HOST', { NODE_ENV: 'test', HOST: '  ' }],
    ['HOST', { NODE_ENV: 'development', HOST: '0.0.0.0' }],
    ['HOST', { NODE_ENV: 'test', HOST: '::' }],
    ['HOST', { NODE_ENV: 'development', HOST: '192.168.1.10' }],
    ['LOG_LEVEL', { NODE_ENV: 'test', LOG_LEVEL: 'verbose' }],
    ['CLIENT_ORIGIN', { NODE_ENV: 'test', CLIENT_ORIGIN: '*' }],
    ['CLIENT_ORIGIN', { NODE_ENV: 'test', CLIENT_ORIGIN: 'http://localhost:5173/' }],
    ['CLIENT_ORIGIN', { NODE_ENV: 'test', CLIENT_ORIGIN: 'http://localhost:5173/app' }],
    ['CLIENT_ORIGIN', { NODE_ENV: 'test', CLIENT_ORIGIN: 'ftp://localhost' }],
    ['CLIENT_ORIGIN', { NODE_ENV: 'test', CLIENT_ORIGIN: '<client-origin>' }],
    ['CLIENT_ORIGIN', { NODE_ENV: 'production' }],
  ])('rejects an invalid %s (%o)', (variable, source) => {
    expect(errorMessage(source)).toContain(`- ${variable}:`);
  });

  describe('the demo profile', () => {
    it('is off unless it is named explicitly, even in production', () => {
      expect(
        parseEnv({ NODE_ENV: 'production', CLIENT_ORIGIN: 'https://bank.example.test' })
          .deploymentProfile,
      ).toBe('standard');
      expect(
        parseEnv({
          NODE_ENV: 'production',
          CLIENT_ORIGIN: 'https://bank.example.test',
          DEPLOYMENT_PROFILE: 'standard',
        }),
      ).toMatchObject({
        deploymentProfile: 'standard',
        trustedProxyHops: 0,
      });
    });

    it('runs only with NODE_ENV=production', () => {
      for (const nodeEnv of ['development', 'test']) {
        expect(errorMessage({ NODE_ENV: nodeEnv, DEPLOYMENT_PROFILE: 'demo' })).toContain(
          'only with NODE_ENV=production',
        );
      }
      expect(
        parseEnv({
          NODE_ENV: 'production',
          CLIENT_ORIGIN: 'https://bank.example.test',
          DEPLOYMENT_PROFILE: 'demo',
        }),
      ).toMatchObject({
        deploymentProfile: 'demo',
        trustedProxyHops: 1,
      });
    });

    it('is the only profile that accepts a trusted proxy', () => {
      expect(
        errorMessage({
          NODE_ENV: 'production',
          CLIENT_ORIGIN: 'https://bank.example.test',
          TRUSTED_PROXY_HOPS: '1',
        }),
      ).toContain('accepted only with the demo profile');
    });

    it('rejects an unknown profile name', () => {
      expect(
        errorMessage({
          NODE_ENV: 'production',
          CLIENT_ORIGIN: 'https://bank.example.test',
          DEPLOYMENT_PROFILE: 'Demo',
        }),
      ).toContain('must be "standard" or "demo"');
    });
  });

  it('never includes a rejected value in the message', () => {
    const message = errorMessage({
      NODE_ENV: 'secret-mode',
      PORT: 'secret-port',
      LOG_LEVEL: 'secret-level',
      CLIENT_ORIGIN: 'secret-origin',
    });

    expect(message).not.toContain('secret-');
  });
});
