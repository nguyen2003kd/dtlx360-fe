import { create } from 'zustand';
import type { User } from '@/api/models';
import { resolvePermissions } from '@/auth/permissions';

export type AuthStatus = 'initializing' | 'authenticated' | 'unauthenticated';
export type SessionEndReason =
  'logged_out' | 'expired' | 'password_changed' | 'account_disabled' | 'server_unavailable';

interface AuthState {
  status: AuthStatus;
  user: User | null;
  /** Effective permissions (role baseline ∪ extra_permissions) — UI only. */
  permissions: ReadonlySet<string>;
  sessionEndReason: SessionEndReason | null;
  setAuthenticated: (user: User) => void;
  setUnauthenticated: (reason?: SessionEndReason) => void;
  /** Raised when an API call hits 403 PASSWORD_CHANGE_REQUIRED mid-session. */
  markPasswordChangeRequired: () => void;
}

export const useAuthStore = create<AuthState>((set) => ({
  status: 'initializing',
  user: null,
  permissions: new Set<string>(),
  sessionEndReason: null,
  setAuthenticated: (user) =>
    set({
      status: 'authenticated',
      user,
      permissions: resolvePermissions(user.role, user.extra_permissions),
      sessionEndReason: null,
    }),
  setUnauthenticated: (reason?: SessionEndReason) =>
    set({
      status: 'unauthenticated',
      user: null,
      permissions: new Set<string>(),
      sessionEndReason: reason ?? null,
    }),
  markPasswordChangeRequired: () =>
    set((state) => (state.user ? { user: { ...state.user, must_change_pwd: true } } : state)),
}));
