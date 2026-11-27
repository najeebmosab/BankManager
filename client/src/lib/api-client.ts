import { z } from 'zod';

const successEnvelopeSchema = z.object({ success: z.literal(true), data: z.unknown() });

const errorEnvelopeSchema = z.object({
  success: z.literal(false),
  error: z.object({
    code: z.string(),
    message: z.string(),
    requestId: z.string(),
  }),
});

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

export interface RequestOptions<T> {
  /** Validates the `data` field of a successful response. */
  schema: z.ZodType<T>;
  method?: 'GET' | 'POST' | 'PATCH' | 'DELETE';
  body?: object;
  signal?: AbortSignal;
}

export interface ApiClient {
  request<T>(path: `/${string}`, options: RequestOptions<T>): Promise<T>;
}

/**
 * Transport foundation. It never retries. Authentication and token refresh are
 * added in Stage 04.
 */
export function createApiClient(baseUrl: string, fetchImpl?: typeof fetch): ApiClient {
  return {
    async request(path, { schema, method = 'GET', body, signal }) {
      const init: RequestInit = { method, headers: { Accept: 'application/json' } };
      if (body !== undefined) {
        init.headers = { Accept: 'application/json', 'Content-Type': 'application/json' };
        init.body = JSON.stringify(body);
      }
      if (signal) init.signal = signal;

      let response: Response;
      try {
        response = await (fetchImpl ?? fetch)(`${baseUrl}${path}`, init);
      } catch (error) {
        // Cancellation is not a failure; let the caller see the original abort.
        if (signal?.aborted) throw error;
        throw new ApiError(0, 'NETWORK_ERROR', 'The server could not be reached.');
      }

      const payload: unknown = await response.json().catch((error: unknown) => {
        if (signal?.aborted) throw error;
        return undefined;
      });

      if (response.ok) {
        const envelope = successEnvelopeSchema.safeParse(payload);
        if (envelope.success) {
          const data = schema.safeParse(envelope.data.data);
          if (data.success) return data.data;
        }
      } else {
        const failure = errorEnvelopeSchema.safeParse(payload);
        if (failure.success) {
          const { code, message, requestId } = failure.data.error;
          throw new ApiError(response.status, code, message, requestId);
        }
      }

      throw new ApiError(
        response.status,
        'INVALID_RESPONSE',
        'The server returned an unexpected response.',
      );
    },
  };
}
