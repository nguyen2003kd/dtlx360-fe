import { create } from 'zustand';
import type { AuthSession, AuthTokens, AuthUser } from '@/types/auth';

interface AuthState {
  session: AuthSession | null;
  sessionVersion: number;
  setSession: (session: AuthSession) => void;
  rotateTokens: (version: number, tokens: AuthTokens) => boolean;
  requirePasswordChange: (version: number) => void;
  updateProfile: (version: number, user: AuthUser, mustChangePassword: boolean) => boolean;
  resetStore: () => void;
}

// Keep credentials in memory. A version identifies a login, not a token rotation.
export const useAuthStore = create<AuthState>((set, get) => ({
  session: null,
  sessionVersion: 0,
  setSession: (session) =>
    set((state) => ({
      session,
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
    set({ session: { ...session, user, mustChangePassword } });
    return true;
  },
  requirePasswordChange: (version) => {
    const { session, sessionVersion } = get();
    if (session && version === sessionVersion && !session.mustChangePassword) {
      set({ session: { ...session, mustChangePassword: true } });
    }
  },
  resetStore: () =>
    set((state) => ({
      session: null,
      sessionVersion: state.sessionVersion + 1,
    })),
}));
