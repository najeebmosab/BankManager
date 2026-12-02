// Separate from the API client, so that the safe error reporter can recognise these
// errors without depending on the transport or the schema library.

/** A field and the server's fixed message; never a submitted value. */
export interface ApiErrorDetail {
  readonly field: string;
  readonly message: string;
}

/** A failed API call. `status` is 0 when no response was received. */
export class ApiError extends Error {
  override readonly name = 'ApiError';

  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly requestId?: string,
    readonly details?: readonly ApiErrorDetail[],
  ) {
    super(message);
  }
}

/**
 * A client-side code: the session ended, or another employee signed in, while a request
 * was waiting, so its result is discarded. For a change that was already sent, the
 * outcome is unknown to the caller.
 */
export const SESSION_CHANGED = 'SESSION_CHANGED';

export const sessionChangedError = () =>
  new ApiError(0, SESSION_CHANGED, 'The session changed while the request was running.');
