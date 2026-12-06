/** API-48 and API-49. The settings are in the query cache only, never in storage. */
import { type QueryClient, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useApiClient } from '@/features/auth/session-context';
import { type Settings, settingsSchema } from './settings-model';

export const settingsKeys = { all: ['settings'] as const };

export function useSettings(options: { enabled?: boolean } = {}) {
  const api = useApiClient();
  return useQuery({
    queryKey: settingsKeys.all,
    queryFn: ({ signal }) => api.request('/settings', { schema: settingsSchema, signal }),
    enabled: options.enabled ?? true,
    // The bank name changes rarely; the shell and the page share one answer.
    staleTime: 60_000,
  });
}

export function useUpdateSettings() {
  const api = useApiClient();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (bankName: string) =>
      api.request('/settings', { schema: settingsSchema, method: 'PATCH', body: { bankName } }),
    onSuccess: (settings: Settings) => {
      queryClient.setQueryData(settingsKeys.all, settings);
    },
  });
}

export function refreshSettings(queryClient: QueryClient): Promise<void> {
  return queryClient.invalidateQueries({ queryKey: settingsKeys.all });
}
