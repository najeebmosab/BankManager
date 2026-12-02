/**
 * Sessions that can never be used again: missing, revoked, expired, or owned by another
 * employee. Only refusals are remembered, so this can deny but never allow. In memory,
 * per application instance, for as long as an access token can name the session.
 */
import { ACCESS_TOKEN_LIFETIME_SECONDS, type AccessTokenSubject } from './access-token.js';

/** Past this the oldest entry is forgotten, which only costs one more lookup. */
export const ENDED_SESSIONS_LIMIT = 10_000;

export interface EndedSessions {
  has(subject: AccessTokenSubject, now: Date): boolean;
  add(subject: AccessTokenSubject, now: Date): void;
}

export function createEndedSessions(limit = ENDED_SESSIONS_LIMIT): EndedSessions {
  /** Key to the time after which the entry is dropped. Oldest first. */
  const entries = new Map<string, number>();
  // With the owner, so that a refusal for one employee says nothing about another.
  const keyOf = ({ employeeId, sessionId }: AccessTokenSubject) => `${employeeId}.${sessionId}`;

  return {
    has(subject, now) {
      const until = entries.get(keyOf(subject));
      return until !== undefined && until > now.getTime();
    },
    add(subject, now) {
      for (const [key, until] of entries) {
        if (until > now.getTime() && entries.size < limit) break;
        entries.delete(key);
      }
      entries.set(keyOf(subject), now.getTime() + ACCESS_TOKEN_LIFETIME_SECONDS * 1000);
    },
  };
}
