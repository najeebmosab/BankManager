import { describe, expect, it } from 'vitest';
import { systemCode } from './recovery.service.js';

describe('the logged cause of a mail failure', () => {
  it.each(['EACCES', 'ENOSPC', 'EPERM'])('keeps the system code %s', (code) => {
    expect(systemCode(Object.assign(new Error('a path'), { code }))).toBe(code);
  });

  it.each([
    ['no cause', undefined],
    ['no code', new Error('a path')],
    ['a number', { code: 13 }],
    ['free text', { code: 'C:/secret/outbox' }],
    ['an unexpected shape', { code: 'E secret' }],
  ])('drops %s', (_label, cause) => {
    expect(systemCode(cause)).toBeUndefined();
  });
});
