import { z } from 'zod';

const DEFAULT_CLIENT_ORIGIN = 'http://localhost:5173';
const UNREPLACED_PLACEHOLDER = /<[^<>]*>/;
const LOOPBACK_HOSTS: readonly string[] = ['127.0.0.1', '::1', 'localhost'];

export function isOrigin(value: string): boolean {
  if (!URL.canParse(value)) return false;
  const url = new URL(value);
  return (url.protocol === 'http:' || url.protocol === 'https:') && url.origin === value;
}

/** A trimmed, non-empty value that is not a leftover `<placeholder>` from .env.example. */
const text = z
  .string()
  .trim()
  .min(1, 'must not be empty')
  .refine((value) => !UNREPLACED_PLACEHOLDER.test(value), 'contains an unreplaced placeholder');

const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production'], {
      error: 'is required and must be "development", "test", or "production"',
    }),
    HOST: text.default('127.0.0.1'),
    PORT: text
      .refine((value) => /^\d{1,5}$/.test(value), 'must be a whole number')
      .transform(Number)
      .refine((port) => port >= 1 && port <= 65_535, 'must be between 1 and 65535')
      .default(3000),
    LOG_LEVEL: z
      .enum(['debug', 'info', 'warn', 'error', 'silent'], {
        error: 'must be "debug", "info", "warn", "error", or "silent"',
      })
      .default('info'),
    CLIENT_ORIGIN: text
      .refine(isOrigin, 'must be an http(s) origin without a path or trailing slash')
      .optional(),
    // The portfolio live demo (docs/demo/DEMO_ARCHITECTURE.md). Only "demo" changes behavior.
    DEPLOYMENT_PROFILE: z
      .enum(['standard', 'demo'], { error: 'must be "standard" or "demo" when it is set' })
      .default('standard'),
    // The number of reverse-proxy hops in front of the server; demo profile only.
    TRUSTED_PROXY_HOPS: text
      .refine((value) => /^[1-3]$/.test(value), 'must be 1, 2, or 3')
      .transform(Number)
      .optional(),
  })
  .superRefine((env, context) => {
    // Development and test servers have no deployment hardening, so they stay local.
    if (env.NODE_ENV !== 'production' && !LOOPBACK_HOSTS.includes(env.HOST)) {
      context.addIssue({
        code: 'custom',
        path: ['HOST'],
        message: 'must be a loopback address outside production',
      });
    }
    if (env.DEPLOYMENT_PROFILE === 'demo' && env.NODE_ENV !== 'production') {
      context.addIssue({
        code: 'custom',
        path: ['DEPLOYMENT_PROFILE'],
        message: 'the demo profile runs only with NODE_ENV=production',
      });
    }
    if (env.DEPLOYMENT_PROFILE !== 'demo' && env.TRUSTED_PROXY_HOPS !== undefined) {
      context.addIssue({
        code: 'custom',
        path: ['TRUSTED_PROXY_HOPS'],
        message: 'is accepted only with the demo profile',
      });
    }
    if (env.NODE_ENV === 'production' && env.CLIENT_ORIGIN === undefined) {
      context.addIssue({
        code: 'custom',
        path: ['CLIENT_ORIGIN'],
        message: 'is required in production',
      });
    }
  })
  .transform((env) => ({
    nodeEnv: env.NODE_ENV,
    host: env.HOST,
    port: env.PORT,
    logLevel: env.LOG_LEVEL,
    clientOrigin: env.CLIENT_ORIGIN ?? DEFAULT_CLIENT_ORIGIN,
    deploymentProfile: env.DEPLOYMENT_PROFILE,
    /** 0: no proxy is trusted (the default everywhere except the hosted demo). */
    trustedProxyHops: env.DEPLOYMENT_PROFILE === 'demo' ? (env.TRUSTED_PROXY_HOPS ?? 1) : 0,
  }));

export type AppConfig = z.output<typeof envSchema>;

/** Raised for invalid configuration. The message names variables and never includes values. */
export class EnvValidationError extends Error {
  override readonly name = 'EnvValidationError';
}

export function parseEnv(source: Readonly<Record<string, string | undefined>>): AppConfig {
  const result = envSchema.safeParse(source);
  if (result.success) return result.data;

  const lines = result.error.issues.map((issue) => `  - ${issue.path.join('.')}: ${issue.message}`);
  throw new EnvValidationError(`Invalid environment configuration:\n${lines.join('\n')}`);
}
