/**
 * Opt-in DEV API smoke test. Requires an authorized test account.
 * Run only against a dedicated development backend with E2E=1.
 * Credentials are supplied externally; never commit them.
 */
import { describe, expect, it } from 'vitest';
import { login, getCurrentUser, logout } from '@/api/auth';
import { apiClient, clearSession } from '@/lib/axios';
import { toApiError } from '@/lib/api-error';
import { useAuthStore } from '@/stores/auth';

const enabled = process.env.E2E === '1' && !!process.env.E2E_USER && !!process.env.E2E_PASS;
describe.skipIf(!enabled)('DEV API auth lifecycle', () => {
  it('logs in, verifies profile, rotates, handles concurrent 401 and logs out', async () => {
    const store = useAuthStore.getState();
    const session = await login({ username: process.env.E2E_USER!, password: process.env.E2E_PASS! });
    store.setSession(session);
    const version = useAuthStore.getState().sessionVersion;
    try {
      expect(session.user?.username).toBe(process.env.E2E_USER);
      expect((await getCurrentUser()).user.id).toBe(session.user?.id);
      const before = useAuthStore.getState().session!;
      expect(before.refreshToken).toBeTruthy();
      expect(store.rotateTokens(version, { accessToken: before.accessToken, refreshToken: before.refreshToken!, expiresAt: 0 })).toBe(true);
      expect((await getCurrentUser()).user.id).toBe(session.user?.id);
      const rotated = useAuthStore.getState().session!;
      expect(rotated.refreshToken).not.toBe(before.refreshToken);
      expect(store.rotateTokens(version, { accessToken: 'invalid-test-access-token', refreshToken: rotated.refreshToken!, expiresAt: Date.now() + 600_000 })).toBe(true);
      const result = await Promise.allSettled([getCurrentUser(), getCurrentUser(), getCurrentUser()]);
      expect(result.map((r) => r.status)).toEqual(['fulfilled', 'fulfilled', 'fulfilled']);
      expect((await getCurrentUser()).user.id).toBe(session.user?.id);
      // The test account must lack user:manage. The deliberately incomplete
      // request cannot create a valid user even if misconfigured.
      const denied = await apiClient.post('/api/v1/users', { username: 'x' }).then(() => null, toApiError);
      expect(denied?.code).toBe('FORBIDDEN');
      expect(denied?.requestId).toBeTruthy();
      await logout();
      clearSession(version, 'logged_out');
      await expect(getCurrentUser()).rejects.toMatchObject({ status: 401 });
    } finally {
      clearSession(version, 'logged_out');
    }
  }, 60_000);
});
