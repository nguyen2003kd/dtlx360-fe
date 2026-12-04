import { useEffect, type ReactNode } from 'react';
import { QueryClientProvider } from '@tanstack/react-query';
import { Toaster } from 'sonner';
import { queryClient } from '@/lib/query-client';
import { clearSession } from '@/lib/axios';
import { subscribeSessionEvents } from '@/lib/session-events';
import { useAuthStore } from '@/stores/auth';
import { ErrorBoundary } from '@/components/shared/ErrorBoundary';

export function AppProviders({ children }: { children: ReactNode }) {
  useEffect(
    () =>
      subscribeSessionEvents((event) => {
        const { session, sessionVersion } = useAuthStore.getState();
        if (session?.user?.id === event.userId) clearSession(sessionVersion);
      }),
    [],
  );
  return (
    <ErrorBoundary>
      <QueryClientProvider client={queryClient}>
        {children}
        <Toaster position="top-right" richColors />
      </QueryClientProvider>
    </ErrorBoundary>
  );
}
