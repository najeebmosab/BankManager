import { describe, expect, it } from 'vitest';
import type { PermissionKey } from '@/lib/permissions';
import { authFailureOf, policyMessage } from './auth-failure';
import { ApiError } from '@/lib/api-error';
import { findReturnTarget, readReturnTo, resolveReturnPath } from './return-path';

const granted = (...keys: PermissionKey[]) => {
  const set = new Set(keys);
  return (key: PermissionKey) => set.has(key);
};

describe('return paths (S4-4)', () => {
  it.each([
    ['/', '/', 'Overview'],
    ['/customers', '/customers', 'Customers'],
    ['/customers?page=2#top', '/customers?page=2#top', 'Customers'],
    ['/accounts/abc123', '/accounts/abc123', 'Account details'],
    ['/profile', '/profile', 'My profile'],
    ['/settings/../reports', '/reports', 'Reports'],
  ])('accepts %s', (value, path, title) => {
    expect(findReturnTarget(value)).toMatchObject({ path, page: { handle: { title } } });
  });

  it.each([
    undefined,
    null,
    42,
    '',
    'customers',
    'https://attacker.example/customers',
    '//attacker.example',
    '//attacker.example/customers',
    '/customers//x',
    '/customers?next=//attacker.example',
    '/\\attacker.example',
    '\\/attacker.example',
    '/\t/attacker.example',
    '/\n/attacker.example',
    '/customers\u0000',
    'javascript:alert(1)',
    '/login',
    '/reset-password',
    '/forgot-password',
    '/403',
    '/no-such-page',
    '/showcase',
    '/api/v1/auth/me',
    '/accounts/abc/extra',
  ])('ignores %j', (value) => {
    expect(findReturnTarget(value)).toBeNull();
  });

  it('opens the intended page only with its permission, else the first permitted one', () => {
    const can = granted('accounts.view', 'reports.view');

    expect(resolveReturnPath('/reports', can)).toBe('/reports');
    expect(resolveReturnPath('/profile', can)).toBe('/profile');
    expect(resolveReturnPath('/settings', can)).toBe('/accounts');
    expect(resolveReturnPath('/', can)).toBe('/accounts');
    expect(resolveReturnPath('//attacker.example', can)).toBe('/accounts');
    expect(resolveReturnPath(undefined, granted())).toBe('/profile');
  });

  it('reads the value only from a state object', () => {
    expect(readReturnTo({ returnTo: '/reports' })).toBe('/reports');
    expect(readReturnTo(null)).toBeUndefined();
    expect(readReturnTo('/reports')).toBeUndefined();
  });
});

describe('authentication failures', () => {
  it.each([
    [401, 'INVALID_CREDENTIALS', 'invalid-credentials'],
    [400, 'INVALID_OR_EXPIRED_TOKEN', 'invalid-link'],
    [400, 'PASSWORD_POLICY_VIOLATION', 'password-policy'],
    [429, 'RATE_LIMITED', 'rate-limited'],
    [0, 'NETWORK_ERROR', 'unavailable'],
    [503, 'SERVICE_UNAVAILABLE', 'unavailable'],
    [500, 'INVALID_RESPONSE', 'unavailable'],
    [403, 'CSRF_REJECTED', 'unexpected'],
  ])('reads %i %s as %s', (status, code, failure) => {
    expect(authFailureOf(new ApiError(status, code, 'synthetic'))).toBe(failure);
  });

  it('finds the policy message of the new password only', () => {
    const error = new ApiError(400, 'PASSWORD_POLICY_VIOLATION', 'synthetic', undefined, [
      { field: 'newPassword', message: 'Use at least 15 characters.' },
    ]);

    expect(policyMessage(error)).toBe('Use at least 15 characters.');
    expect(policyMessage(new Error('x'))).toBeUndefined();
    expect(authFailureOf(new Error('x'))).toBe('unexpected');
  });
});
