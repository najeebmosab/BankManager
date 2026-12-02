/**
 * Marks a navigation that leaves the reset page. Its link may have been opened on a
 * browser where a colleague is signed in, and the destination must not hand that
 * session over without saying so.
 */
export const FROM_RESET_LINK = { fromResetLink: true } as const;

export function isFromResetLink(state: unknown): boolean {
  return typeof state === 'object' && state !== null && 'fromResetLink' in state;
}
