import axios from 'axios';
import { appConfig } from '@/configs/base';
import { ApiError } from '@/lib/api-error';
import type { TokenPairResponse } from '@/api/models';
import { getStoredSession, saveTokens, type StoredSession } from './session';

/**
 * Single-flight refresh — the backend rotates the refresh token on
 * every call and revokes the whole session when a rotated token is
 * reused. Therefore:
 *  - at most one refresh request runs per tab (`inflight` dedupe);
 *  - `navigator.locks` serialises rotation across tabs; inside the
 *    critical section the latest stored token is re-read so a tab
 *    that lost the race adopts the rotated pair instead of posting
 *    its stale one;
 *  - without `navigator.locks` the stored token is re-checked both
 *    before posting and before persisting the response — a fresher
 *    pair written mid-flight is adopted rather than clobbered;
 *  - the refresh call goes through the bare axios default (not
 *    `apiClient`) so it can never trigger the 401 interceptor or a
 *    nested refresh.
 */

const REFRESH_LOCK = 'dtlx360.refresh';

let inflight: Promise<StoredSession> | null = null;

function postRefresh(sentToken: string): Promise<StoredSession> {
  return axios
    .post<TokenPairResponse>(
      `${appConfig.apiBaseUrl}/api/v1/auth/refresh`,
      { refresh_token: sentToken },
      { timeout: appConfig.apiTimeout },
    )
    .then((res) => {
      const latest = getStoredSession();
      if (latest && latest.refreshToken !== sentToken) return latest;
      // Session was cleared while the request was in flight (logout or
      // a different tab signed in elsewhere) — never resurrect it.
      if (!latest) throw new ApiError({ status: 401, code: 'UNAUTHORIZED', message: 'No session' });
      const session = saveTokens(res.data?.data ?? {});
      if (!session) throw new ApiError({ code: 'UNKNOWN', message: 'Invalid refresh response' });
      return session;
    });
}

interface LockLike {
  request: <T>(name: string, callback: () => Promise<T>) => Promise<T>;
}

function withCrossTabLock<T>(fn: () => Promise<T>): Promise<T> {
  const locks = (navigator as { locks?: LockLike }).locks;
  if (locks?.request) return locks.request(REFRESH_LOCK, fn);
  return fn();
}

export function refreshSession(): Promise<StoredSession> {
  if (!inflight) {
    const snapshot = getStoredSession();
    if (!snapshot) {
      return Promise.reject(
        new ApiError({ status: 401, code: 'UNAUTHORIZED', message: 'No session' }),
      );
    }
    inflight = withCrossTabLock(async () => {
      const latest = getStoredSession();
      if (!latest) throw new ApiError({ status: 401, code: 'UNAUTHORIZED', message: 'No session' });
      if (latest.refreshToken !== snapshot.refreshToken) return latest;
      return postRefresh(latest.refreshToken);
    }).finally(() => {
      inflight = null;
    });
  }
  return inflight;
}
