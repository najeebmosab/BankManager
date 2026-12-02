import { useQuery, useQueryClient } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/lib/api-client';
import { REPORT_LABEL } from '@/lib/error-reporting';
import { AppProviders } from './AppProviders';
import { createQueryClient, shouldRetryQuery } from './query-client';

describe('application providers', () => {
  it('supply the configured query client to the tree', async () => {
    const queryClient = createQueryClient();
    function Probe() {
      const isProvided = useQueryClient() === queryClient;
      const { data } = useQuery({ queryKey: ['probe'], queryFn: () => Promise.resolve('ready') });
      return <p>{`${String(isProvided)} ${data ?? 'loading'}`}</p>;
    }

    render(
      <AppProviders queryClient={queryClient}>
        <Probe />
      </AppProviders>,
    );

    expect(await screen.findByText('true ready')).toBeInTheDocument();
    queryClient.clear();
  });

  it('apply the retry policy to queries', () => {
    expect(createQueryClient().getDefaultOptions().queries?.retry).toBe(shouldRetryQuery);
  });

  it('never retry mutations automatically', () => {
    expect(createQueryClient().getDefaultOptions().mutations?.retry).toBe(false);
  });

  describe.each(['query', 'mutation'] as const)('a failed %s', (source) => {
    async function fail(error: ApiError) {
      const written = vi.spyOn(console, 'error').mockImplementation(() => {});
      const queryClient = createQueryClient();
      const reject = () => Promise.reject(error);
      const request =
        source === 'query'
          ? queryClient.query({ queryKey: ['probe'], queryFn: reject, retry: false })
          : queryClient.getMutationCache().build(queryClient, { mutationFn: reject }).execute({});
      await request.catch(() => undefined);
      const calls = [...written.mock.calls];
      written.mockRestore();
      queryClient.clear();
      return calls;
    }

    it.each([400, 409, 499])('is not reported for a refusal with status %i', async (status) => {
      expect(await fail(new ApiError(status, 'NOPE', 'synthetic'))).toStrictEqual([]);
    });

    it.each([0, 500])('is reported with status %i', async (status) => {
      const calls = await fail(new ApiError(status, 'NOPE', 'synthetic'));

      expect(calls).toHaveLength(1);
      expect(calls[0]).toMatchObject([REPORT_LABEL, { source, name: 'ApiError' }]);
    });

    it.each(['CSRF_REJECTED', 'MALFORMED_REQUEST', 'ROUTE_NOT_FOUND'])(
      'is reported for the client defect %s (S4-7)',
      async (code) => {
        expect(await fail(new ApiError(404, code, 'synthetic'))).toHaveLength(1);
      },
    );

    it.each([
      [401, 'UNAUTHENTICATED'],
      [401, 'TOKEN_EXPIRED'],
      [429, 'RATE_LIMITED'],
      [0, 'SESSION_CHANGED'],
    ])('is not reported for the expected outcome %i %s', async (status, code) => {
      expect(await fail(new ApiError(status, code, 'synthetic'))).toStrictEqual([]);
    });

    it('is reported for an unreadable 4xx response', async () => {
      const calls = await fail(new ApiError(404, 'INVALID_RESPONSE', 'synthetic'));

      expect(calls).toHaveLength(1);
      expect(calls[0]).toMatchObject([REPORT_LABEL, { source, status: 404 }]);
    });
  });

  it('retry a query once, except after a client error', () => {
    expect(shouldRetryQuery(0, new ApiError(0, 'NETWORK_ERROR', 'offline'))).toBe(true);
    expect(shouldRetryQuery(0, new ApiError(500, 'INTERNAL_ERROR', 'failed'))).toBe(true);
    expect(shouldRetryQuery(1, new ApiError(500, 'INTERNAL_ERROR', 'failed'))).toBe(false);
    expect(shouldRetryQuery(0, new ApiError(403, 'FORBIDDEN', 'denied'))).toBe(false);
    expect(shouldRetryQuery(0, new ApiError(401, 'SESSION_REVOKED', 'ended'))).toBe(false);
    expect(shouldRetryQuery(0, new ApiError(0, 'SESSION_CHANGED', 'ended'))).toBe(false);
  });
});
