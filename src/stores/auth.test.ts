import { beforeEach, describe, expect, it } from 'vitest';
import { useAuthStore } from './auth';
describe('auth store', () => {
  beforeEach(() => useAuthStore.getState().resetStore());
  it('starts unauthenticated', () => expect(useAuthStore.getState().session).toBeNull());
  it('stores and clears a session', () => {
    useAuthStore
      .getState()
      .setSession({ accessToken: 'test-token', user: { id: '1', name: 'Test' } });
    expect(useAuthStore.getState().session?.user?.id).toBe('1');
    useAuthStore.getState().resetStore();
    expect(useAuthStore.getState().session).toBeNull();
  });
});
