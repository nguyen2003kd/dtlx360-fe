import { fetchCurrentUser } from '@/api/auth';
import { toApiError } from '@/lib/api-error';
import { queryClient } from '@/lib/query-client';
import { useAuthStore } from '@/stores/auth';
import { terminateSession } from './lifecycle';
import { refreshSession } from './refresh';
import { accessTokenExpiring, getStoredSession, SESSION_STORAGE_KEY } from './session';

let inflight: Promise<void> | null = null;
let storageListenerBound = false;

/**
 * Restore the session once at app start: adopt the stored snapshot
 * immediately (fast paint), then verify against `GET /auth/me`.
 * Deduped so React StrictMode double-mounts cannot fire two refreshes
 * — the backend revokes sessions on refresh-token reuse.
 */
export function bootstrapAuth(): Promise<void> {
  if (!inflight) {
    inflight = restore().finally(() => {
      inflight = null;
    });
    bindStorageSync();
  }
  return inflight;
}

async function restore() {
  const store = useAuthStore.getState();
  const stored = getStoredSession();
  if (!stored) {
    store.setUnauthenticated();
    return;
  }
  if (stored.user) store.setAuthenticated(stored.user);
  try {
    if (accessTokenExpiring(stored)) await refreshSession();
    const user = await fetchCurrentUser();
    if (user.is_active === false) {
      terminateSession('account_disabled');
      return;
    }
    useAuthStore.getState().setAuthenticated(user);
  } catch (error) {
    const apiError = toApiError(error);
    if (apiError.status === 401) {
      terminateSession('expired');
    } else if (!useAuthStore.getState().user) {
      // API unreachable and no snapshot to render — keep stored
      // tokens so the next reload can retry the restore.
      useAuthStore.getState().setUnauthenticated('server_unavailable');
    }
    // else: keep the snapshot session; later API calls surface errors.
  }
}

/** Cross-tab sync: logout/login in one tab propagates to the others.
 * Token rotation needs no handling — tokens are read per request. */
function bindStorageSync() {
  if (storageListenerBound || typeof window === 'undefined') return;
  storageListenerBound = true;
  window.addEventListener('storage', (event) => {
    if (event.key !== SESSION_STORAGE_KEY) return;
    const status = useAuthStore.getState().status;
    if (!event.newValue && status === 'authenticated') {
      queryClient.clear();
      useAuthStore.getState().setUnauthenticated('logged_out');
    } else if (event.newValue && status === 'unauthenticated') {
      useAuthStore.getState().setUnauthenticated();
      inflight = null;
      void bootstrapAuth();
    }
  });
}
