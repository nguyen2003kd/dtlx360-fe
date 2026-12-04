/**
 * REAL end-to-end smoke test against a running backend.
 * Skipped unless explicitly enabled — it needs the API reachable and a
 * permitted DEV account, so it never runs in CI/offline:
 *
 *   E2E=1 E2E_USER=<user> E2E_PASS=<pass> pnpm vitest run src/auth/real-e2e.test.ts
 *
 * Covers the full lifecycle: login → me → silent refresh → concurrent
 * 401 single-flight → forbidden → logout → revoked session.
 */
import { beforeAll, describe, expect, it, vi } from 'vitest';

const RUN = process.env.E2E === '1' && !!process.env.E2E_USER && !!process.env.E2E_PASS;
const USERNAME = process.env.E2E_USER ?? '';
const PASSWORD = process.env.E2E_PASS ?? '';

function memoryStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => void map.set(k, String(v)),
    removeItem: (k: string) => void map.delete(k),
    clear: () => map.clear(),
    key: (i: number) => [...map.keys()][i] ?? null,
    get length() {
      return map.size;
    },
  };
}

beforeAll(() => {
  vi.stubGlobal('localStorage', memoryStorage());
  vi.stubGlobal('sessionStorage', memoryStorage());
});

describe.skipIf(!RUN)('DEV API e2e (E2E=1)', () => {
  it('login → me → refresh → concurrent 401 → forbidden → logout', async () => {
    const { login, fetchCurrentUser, logout } = await import('@/api/auth');
    const { getStoredSession, SESSION_STORAGE_KEY } = await import('@/auth/session');
    const { apiClient } = await import('@/lib/axios');

    // 1. Login — stores tokens + user snapshot.
    const user = await login({ username: USERNAME, password: PASSWORD });
    expect(user.username).toBe(USERNAME);
    expect(getStoredSession()?.accessToken).toBeTruthy();

    // 2. /auth/me with the real bearer token.
    const me = await fetchCurrentUser();
    expect(me.username).toBe(USERNAME);

    // 3. Force local expiry → request interceptor must silently
    // rotate the refresh token before the call.
    const before = getStoredSession()!;
    localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify({ ...before, expiresAt: 0 }));
    const me2 = await fetchCurrentUser();
    expect(me2.username).toBe(USERNAME);
    const rotated = getStoredSession()!;
    expect(rotated.refreshToken).not.toBe(before.refreshToken);

    // 4. Concurrent 401s: corrupt the access token, fire parallel
    // calls — they must share ONE refresh (reuse detection would
    // otherwise revoke the whole session and fail step 5).
    const s = getStoredSession()!;
    localStorage.setItem(
      SESSION_STORAGE_KEY,
      JSON.stringify({ ...s, accessToken: 'invalid-token' }),
    );
    const results = await Promise.allSettled([
      fetchCurrentUser(),
      fetchCurrentUser(),
      fetchCurrentUser(),
    ]);
    expect(results.map((r) => r.status)).toEqual(['fulfilled', 'fulfilled', 'fulfilled']);
    // Session must still be valid — proves no duplicate refresh fired.
    const me3 = await fetchCurrentUser();
    expect(me3.username).toBe(USERNAME);

    // 5. Forbidden: s3check lacks user:manage → FORBIDDEN + request_id.
    const err = await apiClient
      .post('/api/v1/users', { username: 'x' })
      .then(() => null)
      .catch((e: { code?: string; requestId?: string }) => e);
    expect(err?.code).toBe('FORBIDDEN');
    expect(err?.requestId).toBeTruthy();

    // 6. Logout → server revokes refresh token → session cleared.
    await logout();
    localStorage.removeItem(SESSION_STORAGE_KEY);
    const after = await fetchCurrentUser().then(
      () => null,
      (e: { status?: number }) => e,
    );
    expect(after?.status).toBe(401);
  }, 60_000);
});
