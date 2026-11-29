// Separate from the API client, so that the code that runs at startup can recognise
// these errors without downloading the schema library.

/** A failed API call. `status` is 0 when no response was received. */
export class ApiError extends Error {
  override readonly name = 'ApiError';

  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly requestId?: string,
  ) {
    super(message);
  }
}
