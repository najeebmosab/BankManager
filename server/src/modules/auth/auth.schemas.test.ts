/**
 * The cost of checking request input: lengths are bounded before anything looks at a
 * value, and no check grows faster than its input.
 */
import { describe, expect, it, vi } from 'vitest';
import { findAuditChangeViolations } from '../audit-logs/audit-changes.js';
import { EMPLOYEE_NAME_MAX_LENGTH } from '../employees/employee.model.js';
import {
  changePasswordBodySchema,
  forgotPasswordBodySchema,
  loginBodySchema,
  normalizeEmail,
  profileBodySchema,
  resetPasswordBodySchema,
} from './auth.schemas.js';
import { checkPasswordRules } from './password-policy.js';
import { createRefreshTokenService } from './refresh-token.js';
import { createRefreshCookie } from './refresh-cookie.js';
import { createSecretKey, randomBytes } from 'node:crypto';

vi.mock('../audit-logs/audit-changes.js', async (importOriginal) => {
  const original = await importOriginal<typeof import('../audit-logs/audit-changes.js')>();
  return { ...original, findAuditChangeViolations: vi.fn(original.findAuditChangeViolations) };
});

/** A little under the 100 KB body limit. */
const SIZE = 100_000;
const filled = (unit: string) => unit.repeat(Math.ceil(SIZE / unit.length)).slice(0, SIZE);

/**
 * Far above what a linear check needs for this size, and far below the seconds that the
 * quadratic expression needed.
 */
const LIMIT_MS = 500;

function timed(work: () => unknown): number {
  const startedAt = performance.now();
  work();
  return performance.now() - startedAt;
}

const ADVERSARIAL = [
  'eyJ-',
  'eyJ-.',
  'eyJaaaaa.',
  '.',
  'a.',
  'a',
  'a@',
  '@a.',
  ' ',
  ' a',
  '-----BEGIN ',
  '-----BEGIN A ',
  'mongodb',
  '?token',
  '$2b$',
  '1',
  '+1',
  'é',
  'é',
  '\u{1F4B0}',
  '=',
  ';',
  'bm_refresh=',
  'a=b;',
];

describe('profile names', () => {
  it('never scans a name of the wrong length for secrets', () => {
    const guard = vi.mocked(findAuditChangeViolations);
    guard.mockClear();

    for (const firstName of ['', '   ', 'a'.repeat(EMPLOYEE_NAME_MAX_LENGTH + 1), filled('eyJ-')]) {
      expect(profileBodySchema.safeParse({ firstName }).success).toBe(false);
    }

    expect(guard).not.toHaveBeenCalled();
    expect(
      profileBodySchema.safeParse({ firstName: 'a'.repeat(EMPLOYEE_NAME_MAX_LENGTH) }).success,
    ).toBe(true);
    expect(guard).toHaveBeenCalledTimes(1);
  });

  it('still refuses a name that holds a secret', () => {
    const token = 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.sig';
    expect(profileBodySchema.safeParse({ lastName: token }).success).toBe(false);
  });
});

describe('email input', () => {
  it('checks the length before the form', () => {
    const result = forgotPasswordBodySchema.safeParse({ email: filled('a@') });

    expect(result.error?.issues.map((issue) => issue.code)).toStrictEqual(['too_big']);
  });
});

describe('cost of request input', () => {
  const context = { email: 'dana.levi@bank.example', bankName: 'Harbor Trust Bank' };
  const refreshTokens = createRefreshTokenService(createSecretKey(randomBytes(32)));
  const cookie = createRefreshCookie({ nodeEnv: 'test', secureCookies: false });

  it.each<[string, (value: string) => unknown]>([
    ['sign-in', (value) => loginBodySchema.safeParse({ email: value, password: value })],
    ['the sign-in limit key', (value) => normalizeEmail(value)],
    ['forgot password', (value) => forgotPasswordBodySchema.safeParse({ email: value })],
    ['reset password', (v) => resetPasswordBodySchema.safeParse({ token: v, newPassword: v })],
    [
      'change password',
      (v) => changePasswordBodySchema.safeParse({ currentPassword: v, newPassword: v }),
    ],
    ['the profile', (v) => profileBodySchema.safeParse({ firstName: v, lastName: v, phone: v })],
    ['the audit guard', (value) => findAuditChangeViolations({ name: { to: value } })],
    ['the password policy', (value) => checkPasswordRules(value, context)],
    // The transport bounds headers; the parsers are given more here.
    ['the refresh token', (value) => refreshTokens.verify(value)],
    ['the cookie header', (value) => cookie.read(value)],
  ])('stays short for %s, whatever the value', (_label, check) => {
    for (const unit of ADVERSARIAL) {
      const value = filled(unit);

      expect(
        timed(() => check(value)),
        JSON.stringify(unit),
      ).toBeLessThan(LIMIT_MS);
    }
  });
});
