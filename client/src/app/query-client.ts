import { MutationCache, QueryCache, QueryClient } from '@tanstack/react-query';
import { ApiError, SESSION_CHANGED } from '@/lib/api-error';
import { isUnexpectedFailure, reportUnexpectedError } from '@/lib/error-reporting';

/** Retries once, and only when a repeat could succeed. */
export function shouldRetryQuery(failureCount: number, error: Error): boolean {
  if (error instanceof ApiError) {
    // The server understood the request and refused it, or its session is gone.
    if (error.status >= 400 && error.status < 500) return false;
    if (error.code === SESSION_CHANGED) return false;
  }
  return failureCount < 1;
}

function report(source: 'query' | 'mutation', error: unknown) {
  if (isUnexpectedFailure(error)) reportUnexpectedError(source, error);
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
