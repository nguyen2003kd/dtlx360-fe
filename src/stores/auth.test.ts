import { beforeEach, describe, expect, it } from 'vitest';
import { useAuthStore } from './auth';
import type { User } from '@/api/models';

const director: User = {
  id: 'u-1',
  username: 'director',
  full_name: 'Giam doc',
  role: 'DIRECTOR',
  extra_permissions: ['data:import', 'not-a-perm'],
  is_active: true,
  must_change_pwd: false,
};

describe('auth store', () => {
  beforeEach(() => useAuthStore.getState().setUnauthenticated());

  it('starts unauthenticated after reset', () => {
    expect(useAuthStore.getState().status).toBe('unauthenticated');
    expect(useAuthStore.getState().user).toBeNull();
  });

  it('stores the user and resolves effective permissions', () => {
    useAuthStore.getState().setAuthenticated(director);
    const { status, user, permissions } = useAuthStore.getState();
    expect(status).toBe('authenticated');
    expect(user?.id).toBe('u-1');
    expect(permissions.has('course:manage')).toBe(true); // role baseline
    expect(permissions.has('data:import')).toBe(true); // extra, valid code
    expect(permissions.has('not-a-perm')).toBe(false); // unknown code ignored
    expect(permissions.has('user:manage')).toBe(false); // not in role baseline
  });

  it('marks password change required without dropping the session', () => {
    useAuthStore.getState().setAuthenticated({ ...director });
    useAuthStore.getState().markPasswordChangeRequired();
    expect(useAuthStore.getState().user?.must_change_pwd).toBe(true);
    expect(useAuthStore.getState().status).toBe('authenticated');
  });

  it('clears the session and keeps the end reason', () => {
    useAuthStore.getState().setAuthenticated({ ...director });
    useAuthStore.getState().setUnauthenticated('expired');
    const { status, user, permissions, sessionEndReason } = useAuthStore.getState();
    expect(status).toBe('unauthenticated');
    expect(user).toBeNull();
    expect(permissions.size).toBe(0);
    expect(sessionEndReason).toBe('expired');
  });
});
