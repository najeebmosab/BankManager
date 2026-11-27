import { useQuery, useQueryClient } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ApiError } from '@/lib/api-client';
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

  it('retry a query once, except after a client error', () => {
    expect(shouldRetryQuery(0, new ApiError(0, 'NETWORK_ERROR', 'offline'))).toBe(true);
    expect(shouldRetryQuery(0, new ApiError(500, 'INTERNAL_ERROR', 'failed'))).toBe(true);
    expect(shouldRetryQuery(1, new ApiError(500, 'INTERNAL_ERROR', 'failed'))).toBe(false);
    expect(shouldRetryQuery(0, new ApiError(403, 'FORBIDDEN', 'denied'))).toBe(false);
  });
});
