/** Stable error codes. See docs/specifications/10_API_CONTRACTS.md, section 1.3. */
export type ErrorCode =
  'MALFORMED_REQUEST' | 'PAYLOAD_TOO_LARGE' | 'ROUTE_NOT_FOUND' | 'INTERNAL_ERROR';

/** An expected failure whose message is safe to return to the client. */
export class AppError extends Error {
  override readonly name = 'AppError';

  constructor(
    readonly status: number,
    readonly code: ErrorCode,
    message: string,
  ) {
    super(message);
  }
}
