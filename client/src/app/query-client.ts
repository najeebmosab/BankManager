import { MutationCache, QueryCache, QueryClient } from '@tanstack/react-query';
import { ApiError } from '@/lib/api-error';
import { reportUnexpectedError } from '@/lib/error-reporting';

/** The server understood the request and refused it. */
const isRefusal = (error: unknown) =>
  error instanceof ApiError && error.status >= 400 && error.status < 500;

/** Retries once, and only when a repeat could succeed. */
export function shouldRetryQuery(failureCount: number, error: Error): boolean {
  if (isRefusal(error)) return false;
  return failureCount < 1;
}

/** A response without the API envelope is a contract or configuration fault. */
const isUnreadable = (error: unknown) =>
  error instanceof ApiError && error.code === 'INVALID_RESPONSE';

/** A refusal is an expected answer that the caller handles, not an unexpected error. */
function report(source: 'query' | 'mutation', error: unknown) {
  if (!isRefusal(error) || isUnreadable(error)) reportUnexpectedError(source, error);
}

export function createQueryClient(): QueryClient {
  return new QueryClient({
    // The query key and the variables can hold personal data and are never reported.
    queryCache: new QueryCache({
      onError: (error) => {
        report('query', error);
      },
    }),
    mutationCache: new MutationCache({
      onError: (error) => {
        report('mutation', error);
      },
    }),
    defaultOptions: {
      queries: { retry: shouldRetryQuery, staleTime: 30_000 },
      // Mutations are never retried automatically (financial safety).
      mutations: { retry: false },
    },
  });
}
