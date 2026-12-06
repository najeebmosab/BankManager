import { createSecretKey, type KeyObject } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { parseEnv as parseEnvFile } from 'node:util';
import { z } from 'zod';
import { type AppConfig, EnvValidationError, isOrigin } from './env.js';
import { authSecretFile, REPOSITORY_ROOT } from './local-files.js';

/** Each signing secret, measured as the UTF-8 bytes used as the key (S4-12). */
export const MIN_SECRET_BYTES = 32;

/** S4-13: the floor applies everywhere except isolated tests. */
export const MIN_BCRYPT_COST = 12;
export const MIN_TEST_BCRYPT_COST = 4;
export const MAX_BCRYPT_COST = 15;
export const DEFAULT_BCRYPT_COST = 12;

export function bcryptCostFloor(nodeEnv: AppConfig['nodeEnv']): number {
  return nodeEnv === 'test' ? MIN_TEST_BCRYPT_COST : MIN_BCRYPT_COST;
}

export const AUTH_SECRET_VARIABLES = ['JWT_ACCESS_SECRET', 'REFRESH_TOKEN_HMAC_SECRET'] as const;

const DEFAULT_ISSUER = 'bankmanager-api';
const DEFAULT_AUDIENCE = 'bankmanager-client';
export const LOOPBACK_URL_HOSTS: readonly string[] = ['127.0.0.1', '[::1]', 'localhost'];
/** The development mail outbox must resolve inside this Git-ignored folder (BR-AUTH-10). */
const LOCAL_ONLY_DIRECTORY = path.join(REPOSITORY_ROOT, '.local');

export type BlocklistConfig =
  { readonly mode: 'rules-only' } | { readonly mode: 'index'; readonly indexPath: string };

export type MailConfig =
  | { readonly transport: 'file'; readonly outboxDirectory: string }
  /** The demo profile sends no mail at all; every flow that needs it is disabled. */
  | { readonly transport: 'disabled' };

/**
 * Authentication settings. The secrets are key objects, so serializing or printing the
 * configuration cannot reveal them.
 */
export interface AuthConfig {
  readonly nodeEnv: AppConfig['nodeEnv'];
  readonly deploymentProfile: AppConfig['deploymentProfile'];
  readonly appBaseUrl: string;
  /** False only for explicit loopback HTTP in development or test (11, section 5). */
  readonly secureCookies: boolean;
  readonly accessTokenSecret: KeyObject;
  readonly refreshTokenSecret: KeyObject;
  readonly issuer: string;
  readonly audience: string;
  readonly bcryptCost: number;
  readonly blocklist: BlocklistConfig;
  readonly mail: MailConfig;
}

const text = z
  .string({ error: 'is required' })
  .trim()
  .min(1, 'must not be empty')
  .refine((value) => !/<[^<>]*>/.test(value), 'contains an unreplaced placeholder');

const secret = text.refine(
  (value) => Buffer.byteLength(value, 'utf8') >= MIN_SECRET_BYTES,
  `must be at least ${String(MIN_SECRET_BYTES)} bytes`,
);

function authSchema(nodeEnv: AppConfig['nodeEnv']) {
  const floor = bcryptCostFloor(nodeEnv);
  const costRange = `must be a whole number from ${String(floor)} to ${String(MAX_BCRYPT_COST)}`;
  const isProduction = nodeEnv === 'production';

  return z.object({
    APP_BASE_URL: text.refine(
      isOrigin,
      'must be an http(s) origin without a path or trailing slash',
    ),
    JWT_ACCESS_SECRET: secret,
    REFRESH_TOKEN_HMAC_SECRET: secret,
    JWT_ISSUER: isProduction ? text : text.default(DEFAULT_ISSUER),
    JWT_AUDIENCE: isProduction ? text : text.default(DEFAULT_AUDIENCE),
    BCRYPT_COST: text
      .refine((value) => /^\d{1,2}$/.test(value), costRange)
      .transform(Number)
      .refine((cost) => cost >= floor && cost <= MAX_BCRYPT_COST, costRange)
      .default(DEFAULT_BCRYPT_COST),
    PASSWORD_BLOCKLIST_MODE: z
      .enum(['rules-only'], { error: 'must be "rules-only" when it is set' })
      .optional(),
    PASSWORD_BLOCKLIST_PATH: text
      .refine((value) => path.isAbsolute(value), 'must be an absolute path')
      .optional(),
    MAIL_TRANSPORT: z.enum(['file', 'disabled'], {
      error: 'is required and must be "file" (or "disabled" in the demo profile)',
    }),
    MAIL_OUTBOX_DIR: text.optional(),
  });
}

/** Whether the path, as written, is below the directory. Links are not resolved. */
export function isInside(directory: string, candidate: string): boolean {
  const relative = path.relative(directory, candidate);
  return (
    relative !== '' &&
    relative !== '..' &&
    !relative.startsWith(`..${path.sep}`) &&
    !path.isAbsolute(relative)
  );
}

type Problem = readonly [variable: string, message: string];

/** Exactly one blocklist setting, with no default (S4-9). */
function blocklistChoice(mode: string | undefined, indexPath: string | undefined): Problem[] {
  if (mode !== undefined && indexPath !== undefined) {
    return [['PASSWORD_BLOCKLIST_PATH', 'must not be set together with the mode']];
  }
  if (mode === undefined && indexPath === undefined) {
    return [['PASSWORD_BLOCKLIST_MODE', 'set it, or PASSWORD_BLOCKLIST_PATH; there is no default']];
  }
  return [];
}

const blocklistOf = (indexPath: string | undefined): BlocklistConfig =>
  indexPath === undefined ? { mode: 'rules-only' } : { mode: 'index', indexPath };

/** Rules that involve more than one variable, including the production refusals. */
function crossChecks(
  env: z.output<ReturnType<typeof authSchema>>,
  nodeEnv: AppConfig['nodeEnv'],
  profile: AppConfig['deploymentProfile'],
): Problem[] {
  const problems: Problem[] = [];
  const url = new URL(env.APP_BASE_URL);
  const mode = env.PASSWORD_BLOCKLIST_MODE;
  const indexPath = env.PASSWORD_BLOCKLIST_PATH;

  if (env.JWT_ACCESS_SECRET === env.REFRESH_TOKEN_HMAC_SECRET) {
    problems.push(['REFRESH_TOKEN_HMAC_SECRET', 'must differ from JWT_ACCESS_SECRET']);
  }
  problems.push(...blocklistChoice(mode, indexPath));

  if (profile === 'demo') return [...problems, ...demoChecks(env, url)];
  if (env.MAIL_TRANSPORT !== 'file' || env.MAIL_OUTBOX_DIR === undefined) {
    problems.push([
      'MAIL_TRANSPORT',
      'must be "file" with MAIL_OUTBOX_DIR outside the demo profile',
    ]);
    return problems;
  }

  if (nodeEnv === 'production') {
    // S4-9 is deferred: no approved source exists, so no variable or file can satisfy
    // this check. Approving a source must add its digest verification here.
    problems.push([
      mode === undefined ? 'PASSWORD_BLOCKLIST_PATH' : 'PASSWORD_BLOCKLIST_MODE',
      'no approved compromised-password source exists; production startup is refused',
    ]);
    problems.push([
      'MAIL_TRANSPORT',
      'the file transport is refused in production, and no production transport exists',
    ]);
    if (url.protocol !== 'https:') problems.push(['APP_BASE_URL', 'must use https in production']);
    return problems;
  }

  if (!LOOPBACK_URL_HOSTS.includes(url.hostname)) {
    problems.push(['APP_BASE_URL', 'must be a loopback address with the file mail transport']);
  }
  if (!isInside(LOCAL_ONLY_DIRECTORY, path.resolve(REPOSITORY_ROOT, env.MAIL_OUTBOX_DIR))) {
    problems.push(['MAIL_OUTBOX_DIR', 'must be a folder inside .local/']);
  }
  return problems;
}

/**
 * The demo profile (docs/demo/DEMO_SECURITY_REVIEW.md). It is production with exactly
 * three differences: no mail, rules-only password screening, and no password a visitor
 * could set. Every other production requirement stays: https, secrets, issuer, audience.
 */
function demoChecks(env: z.output<ReturnType<typeof authSchema>>, url: URL): Problem[] {
  const problems: Problem[] = [];
  if (url.protocol !== 'https:') problems.push(['APP_BASE_URL', 'must use https in production']);
  if (env.MAIL_TRANSPORT !== 'disabled') {
    problems.push(['MAIL_TRANSPORT', 'must be "disabled" in the demo profile']);
  }
  if (env.MAIL_OUTBOX_DIR !== undefined) {
    problems.push(['MAIL_OUTBOX_DIR', 'must not be set in the demo profile']);
  }
  if (env.PASSWORD_BLOCKLIST_MODE !== 'rules-only') {
    problems.push(['PASSWORD_BLOCKLIST_MODE', 'must be "rules-only" in the demo profile']);
  }
  return problems;
}

function invalidConfiguration(problems: readonly Problem[]): EnvValidationError {
  const lines = problems.map(([variable, message]) => `  - ${variable}: ${message}`);
  return new EnvValidationError(`Invalid environment configuration:\n${lines.join('\n')}`);
}

/**
 * The mailed links open the client at `APP_BASE_URL`, and the server accepts the
 * recovery routes only from `CLIENT_ORIGIN`: different values would make every link
 * unusable.
 */
export function assertSameClientOrigin(appBaseUrl: string, clientOrigin: string): void {
  if (new URL(appBaseUrl).origin !== clientOrigin) {
    throw invalidConfiguration([['APP_BASE_URL', 'must have the origin of CLIENT_ORIGIN']]);
  }
}

export function parseAuthEnv(
  source: Readonly<Record<string, string | undefined>>,
  nodeEnv: AppConfig['nodeEnv'],
  profile: AppConfig['deploymentProfile'] = 'standard',
): AuthConfig {
  const result = authSchema(nodeEnv).safeParse(source);
  if (!result.success) {
    throw invalidConfiguration(
      result.error.issues.map((issue) => [issue.path.join('.'), issue.message]),
    );
  }

  const env = result.data;
  const problems = crossChecks(env, nodeEnv, profile);
  if (problems.length > 0) throw invalidConfiguration(problems);

  return {
    nodeEnv,
    deploymentProfile: profile,
    appBaseUrl: env.APP_BASE_URL,
    secureCookies: new URL(env.APP_BASE_URL).protocol === 'https:' || nodeEnv === 'production',
    accessTokenSecret: createSecretKey(env.JWT_ACCESS_SECRET, 'utf8'),
    refreshTokenSecret: createSecretKey(env.REFRESH_TOKEN_HMAC_SECRET, 'utf8'),
    issuer: env.JWT_ISSUER,
    audience: env.JWT_AUDIENCE,
    bcryptCost: env.BCRYPT_COST,
    blocklist: blocklistOf(env.PASSWORD_BLOCKLIST_PATH),
    mail:
      env.MAIL_TRANSPORT === 'file' && env.MAIL_OUTBOX_DIR !== undefined
        ? {
            transport: 'file',
            outboxDirectory: path.resolve(REPOSITORY_ROOT, env.MAIL_OUTBOX_DIR),
          }
        : { transport: 'disabled' },
  };
}

/**
 * Only the password settings, for a development or test command that sets a password
 * and signs nothing, such as the administrator seed. The same rules as the server.
 */
export function parsePasswordEnv(
  source: Readonly<Record<string, string | undefined>>,
  nodeEnv: 'development' | 'test',
): Pick<AuthConfig, 'bcryptCost' | 'blocklist'> {
  const result = authSchema(nodeEnv)
    .pick({ BCRYPT_COST: true, PASSWORD_BLOCKLIST_MODE: true, PASSWORD_BLOCKLIST_PATH: true })
    .safeParse(source);
  if (!result.success) {
    throw invalidConfiguration(
      result.error.issues.map((issue) => [issue.path.join('.'), issue.message]),
    );
  }
  const env = result.data;
  const problems = blocklistChoice(env.PASSWORD_BLOCKLIST_MODE, env.PASSWORD_BLOCKLIST_PATH);
  if (problems.length > 0) throw invalidConfiguration(problems);
  return { bcryptCost: env.BCRYPT_COST, blocklist: blocklistOf(env.PASSWORD_BLOCKLIST_PATH) };
}

/**
 * Takes the two secrets from the file that `server/scripts/auth` generates, in
 * development and test only. Variables already set win; nothing else is read from it.
 */
export function loadAuthSecretFile(
  env: Record<string, string | undefined>,
  nodeEnv: AppConfig['nodeEnv'],
): void {
  if (nodeEnv === 'production') return;
  const file = authSecretFile(env, nodeEnv);
  if (!existsSync(file)) return;

  const values = parseEnvFile(readFileSync(file, 'utf8'));
  for (const name of AUTH_SECRET_VARIABLES) {
    if (env[name] === undefined && values[name] !== undefined) env[name] = values[name];
  }
}
