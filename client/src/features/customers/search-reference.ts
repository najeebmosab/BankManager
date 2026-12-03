/** Kept apart from the API module so that the session can reset it without loading the customers chunk. */
/**
 * An opaque number for the current search term, so that query keys never hold the term.
 * Only the latest term is kept, and it is forgotten when the user changes (G3-CS-2); a
 * previous term searched again gets a new number, which only costs a cache miss.
 */
let currentTerm: string | undefined;
let currentReference = 0;

export function searchReference(search: string): number {
  const term = search.trim();
  if (term === '') return 0;
  if (term !== currentTerm) {
    currentTerm = term;
    currentReference += 1;
  }
  return currentReference;
}

/** Forgets the search term held for query keys (sign-out and user change). */
export function forgetSearchReference(): void {
  currentTerm = undefined;
}
