/** Builds the one session of this tab and connects it to the query cache. */
import type { QueryClient } from '@tanstack/react-query';
import {
  createSessionController,
  type SessionController,
} from '@/features/auth/session-controller';
import { createTabCoordinator, type TabCoordinator } from '@/features/auth/tab-coordination';
import { createApiClient } from '@/lib/api-client';

/** Drops every cached query and mutation, running ones included. */
export function clearUserCaches(queryClient: QueryClient): void {
  void queryClient.cancelQueries();
  queryClient.clear();
}

export function createAppSession(
  apiBaseUrl: string,
  queryClient: QueryClient,
  tabs: TabCoordinator = createTabCoordinator(),
): SessionController {
  return createSessionController({
    transport: createApiClient(apiBaseUrl),
    tabs,
    onUserBoundary: () => {
      clearUserCaches(queryClient);
    },
  });
}
