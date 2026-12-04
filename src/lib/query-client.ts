import { QueryClient } from '@tanstack/react-query';
import { isBusinessApiQuery, queryRetryDelay, shouldRetryQuery } from './query-policy';

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 60_000,
      gcTime: 5 * 60_000,
      refetchOnWindowFocus: false,
      refetchOnReconnect: true,
      retry: shouldRetryQuery,
      retryDelay: queryRetryDelay,
    },
    mutations: { retry: false },
  },
});

// A write can affect related lists, quota, alerts and dashboards in other modules.
// Only real API queries are invalidated; inactive queries become stale without refetching.
export function invalidateBusinessQueries(client = queryClient): Promise<void> {
  return client.invalidateQueries({
    predicate: (query) => isBusinessApiQuery(query.queryKey),
    refetchType: 'active',
  });
}
