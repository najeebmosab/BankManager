import { describe, expect, it } from 'vitest';
import { parseClientEnv } from './env';

describe('client environment validation', () => {
  it('defaults to the same-origin versioned path', () => {
    expect(parseClientEnv({})).toStrictEqual({ apiBaseUrl: '/api/v1' });
  });

  it('accepts an absolute URL and removes trailing slashes', () => {
    expect(parseClientEnv({ VITE_API_BASE_URL: 'http://localhost:3000/api/v1/' })).toStrictEqual({
      apiBaseUrl: 'http://localhost:3000/api/v1',
    });
  });

  it.each([null, 0, true, {}])('rejects the non-string %o', (value) => {
    expect(() => parseClientEnv({ VITE_API_BASE_URL: value })).toThrow(
      'VITE_API_BASE_URL: must be a string',
    );
  });

  it.each([
    '',
    'api/v1',
    '//evil.example/api',
    '/\\evil.example',
    '/\t/evil.example/api',
    '/\n/evil.example',
    '/api/v1?x=1',
    '/api/v1#x',
    'http://user@evil.example/x',
    'javascript:alert(1)',
  ])('rejects %o', (value) => {
    expect(() => parseClientEnv({ VITE_API_BASE_URL: value })).toThrow('VITE_API_BASE_URL');
  });
});
