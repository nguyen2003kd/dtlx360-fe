import { beforeEach, describe, expect, it } from 'vitest';
import { useAuthStore } from '@/stores/auth';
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

describe('profile synchronization', () => {
  beforeEach(() => useAuthStore.getState().resetStore());

  it('preserves rotated tokens while updating current account permissions', () => {
    const store = useAuthStore.getState();
    store.setSession({
      accessToken: 'access',
      refreshToken: 'refresh',
      user: { id: '1', name: 'Old' },
    });
    const version = useAuthStore.getState().sessionVersion;
    expect(
      store.updateProfile(version, { id: '1', name: 'Updated', role: 'ACCOUNTANT' }, true),
    ).toBe(true);
    expect(useAuthStore.getState().session).toMatchObject({
      accessToken: 'access',
      refreshToken: 'refresh',
      mustChangePassword: true,
      user: { name: 'Updated', role: 'ACCOUNTANT' },
    });
  });

  it('rejects mismatched account identities and late responses from old sessions', () => {
    const store = useAuthStore.getState();
    store.setSession({ accessToken: 'access', user: { id: '1', name: 'First' } });
    const version = useAuthStore.getState().sessionVersion;
    expect(store.updateProfile(version, { id: '2', name: 'Other' }, false)).toBe(false);
    store.setSession({ accessToken: 'other', user: { id: '1', name: 'New session' } });
    expect(store.updateProfile(version, { id: '1', name: 'Old response' }, false)).toBe(false);
    expect(useAuthStore.getState().session?.user?.name).toBe('New session');
  });
});
