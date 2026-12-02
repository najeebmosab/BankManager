/** Synthetic authentication settings, generated in memory for each test run. */
import { randomBytes } from 'node:crypto';

export function authTestEnv(): Record<string, string> {
  return {
    APP_BASE_URL: 'http://localhost:5173',
    JWT_ACCESS_SECRET: randomBytes(32).toString('base64url'),
    REFRESH_TOKEN_HMAC_SECRET: randomBytes(32).toString('base64url'),
    BCRYPT_COST: '4',
    PASSWORD_BLOCKLIST_MODE: 'rules-only',
    MAIL_TRANSPORT: 'file',
    MAIL_OUTBOX_DIR: '.local/mail-outbox/unit-tests',
  };
}
