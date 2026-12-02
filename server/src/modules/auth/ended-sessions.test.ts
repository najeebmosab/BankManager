import { describe, expect, it } from 'vitest';
import { createEndedSessions } from './ended-sessions.js';

const subject = (employee: string, session: string) => ({
  employeeId: employee.repeat(24),
  sessionId: session.repeat(24),
});
const at = (milliseconds: number) => new Date(milliseconds);
const LIFETIME = 15 * 60 * 1000;

describe('remembered ended sessions', () => {
  it('knows only what was added, for that employee', () => {
    const ended = createEndedSessions();
    ended.add(subject('a', '1'), at(0));

    expect(ended.has(subject('a', '1'), at(1))).toBe(true);
    expect(ended.has(subject('a', '2'), at(1))).toBe(false);
    expect(ended.has(subject('b', '1'), at(1))).toBe(false);
  });

  it('forgets an entry once no access token can name the session', () => {
    const ended = createEndedSessions();
    ended.add(subject('a', '1'), at(0));

    expect(ended.has(subject('a', '1'), at(LIFETIME - 1))).toBe(true);
    expect(ended.has(subject('a', '1'), at(LIFETIME))).toBe(false);
  });

  it('keeps no more than its limit, dropping the oldest first', () => {
    const ended = createEndedSessions(2);
    for (const [index, session] of ['1', '2', '3'].entries()) {
      ended.add(subject('a', session), at(index));
    }

    expect(['1', '2', '3'].map((s) => ended.has(subject('a', s), at(5)))).toStrictEqual([
      false,
      true,
      true,
    ]);
  });
});
