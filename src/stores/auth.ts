import { create } from 'zustand';
import type { AuthSession, AuthTokens, AuthUser } from '@/types/auth';

import { resolvePermissions } from '@/auth/permissions';

export type SessionEndReason = 'logged_out' | 'expired' | 'password_changed' | 'account_disabled' | 'server_unavailable';

interface AuthState {
  permissions: ReadonlySet<string>;
  sessionEndReason: SessionEndReason | null;
  session: AuthSession | null;
  sessionVersion: number;
  setSession: (session: AuthSession) => void;
  rotateTokens: (version: number, tokens: AuthTokens) => boolean;
  requirePasswordChange: (version: number) => void;
  updateProfile: (version: number, user: AuthUser, mustChangePassword: boolean) => boolean;
  resetStore: (reason?: SessionEndReason) => void;
}

// Keep credentials in memory. A version identifies a login, not a token rotation.
export const useAuthStore = create<AuthState>((set, get) => ({
  session: null,
  permissions: new Set<string>(),
  sessionEndReason: null,
  sessionVersion: 0,
  setSession: (session) =>
    set((state) => ({
      session,
      permissions: resolvePermissions(session.user),
      sessionEndReason: null,
      sessionVersion: state.sessionVersion + 1,
    })),
  rotateTokens: (version, tokens) => {
    const { session, sessionVersion } = get();
    if (!session || version !== sessionVersion) return false;
    set({ session: { ...session, ...tokens } });
    return true;
  },
  updateProfile: (version, user, mustChangePassword) => {
    const { session, sessionVersion } = get();
    if (!session || sessionVersion !== version || session.user?.id !== user.id) return false;
    set({ session: { ...session, user, mustChangePassword }, permissions: resolvePermissions(user) });
    return true;
  },
  requirePasswordChange: (version) => {
    const { session, sessionVersion } = get();
    if (session && version === sessionVersion && !session.mustChangePassword) {
      set({ session: { ...session, mustChangePassword: true } });
    }
  },
  resetStore: (reason) =>
    set((state) => ({
      session: null,
      permissions: new Set<string>(),
      sessionEndReason: reason ?? null,
      sessionVersion: state.sessionVersion + 1,
    })),
}));
