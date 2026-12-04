import { z } from 'zod';
import { ApiError } from './api-error';

export { ApiError };

const successEnvelopeSchema = z.object({ success: z.literal(true), data: z.unknown() });

/** The `pagination` member of a list response (10, section 1.2). */
export const paginationSchema = z.object({
  page: z.number().int().positive(),
  pageSize: z.number().int().positive(),
  totalItems: z.number().int().nonnegative(),
  totalPages: z.number().int().nonnegative(),
});

export type Pagination = z.infer<typeof paginationSchema>;

/** A page of a list: its rows and the server's `pagination`. */
export function pageSchema<T>(item: z.ZodType<T>) {
  return z.object({ data: z.array(item), pagination: paginationSchema });
}

const errorEnvelopeSchema = z.object({
  success: z.literal(false),
  error: z.object({
    code: z.string(),
    message: z.string(),
    requestId: z.string(),
    details: z.array(z.object({ field: z.string(), message: z.string() })).optional(),
  }),
});

export interface RequestOptions<T> {
  /** Validates the `data` field of a successful response. */
  schema: z.ZodType<T>;
  /**
   * When true, `schema` validates the whole success envelope less `success`, so a list
   * keeps its `pagination` (see `pageSchema`). Off by default: callers get `data` only.
   */
  envelope?: boolean;
  method?: 'GET' | 'POST' | 'PATCH' | 'DELETE';
  body?: object;
  signal?: AbortSignal;
  headers?: Readonly<Record<string, string>>;
  /** Left to the browser default (same origin) unless a route needs otherwise. */
  credentials?: RequestCredentials;
  /**
   * Called with the response headers of a successful answer, before it is returned
   * (for example `Idempotent-Replayed`). Never called for a failure.
   */
  onHeaders?: (headers: Headers) => void;
}

export interface ApiClient {
  request<T>(path: `/${string}`, options: RequestOptions<T>): Promise<T>;
}

/**
 * The transport. It never retries and knows nothing about the session: the Bearer token,
 * renewal, and the one retry after it belong to `features/auth`.
 */
export function createApiClient(baseUrl: string, fetchImpl?: typeof fetch): ApiClient {
  return {
    async request(
      path,
      {
        schema,
        envelope: whole = false,
        method = 'GET',
        body,
        signal,
        headers,
        credentials,
        onHeaders,
      },
    ) {
      const sent: Record<string, string> = { Accept: 'application/json' };
      const init: RequestInit = { method, headers: sent };
      if (body !== undefined) {
        sent['Content-Type'] = 'application/json';
        init.body = JSON.stringify(body);
      }
      Object.assign(sent, headers);
      if (signal) init.signal = signal;
      if (credentials) init.credentials = credentials;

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
          const data = schema.safeParse(whole ? payload : envelope.data.data);
          if (data.success) {
            onHeaders?.(response.headers);
            return data.data;
          }
        }
      } else {
        const failure = errorEnvelopeSchema.safeParse(payload);
        if (failure.success) {
          const { code, message, requestId, details } = failure.data.error;
          throw new ApiError(response.status, code, message, requestId, details);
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
