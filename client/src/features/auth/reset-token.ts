import { createContext, useContext } from 'react';

/** `undefined` means that no `ResetTokenBoundary` is above. */
export const ResetTokenContext = createContext<string | null | undefined>(undefined);

/**
 * The token of a reset or activation link, or `null` when the page was opened without
 * one (the generic invalid state). It is held in memory only: send it in the request
 * body and never put it in an address, storage, or a report.
 */
export function useResetToken(): string | null {
  const token = useContext(ResetTokenContext);
  if (token === undefined) throw new Error('ResetTokenBoundary is missing.');
  return token;
}
