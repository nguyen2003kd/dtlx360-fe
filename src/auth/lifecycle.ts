import { queryClient } from '@/lib/query-client';
import { useAuthStore, type SessionEndReason } from '@/stores/auth';
import { clearStoredSession } from './session';

/** End the local session: drop stored tokens, cached queries and the
 * auth store. Route guards redirect to the login page. */
export function terminateSession(reason: SessionEndReason) {
  clearStoredSession();
  queryClient.clear();
  useAuthStore.getState().setUnauthenticated(reason);
}
