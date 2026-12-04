import { create } from 'zustand';
import type { AuthSession } from '@/types/auth';
interface AuthState {
  session: AuthSession | null;
  setSession: (session: AuthSession) => void;
  resetStore: () => void;
}
// Keep credentials in memory until the backend session/refresh contract is agreed.
export const useAuthStore = create<AuthState>((set) => ({
  session: null,
  setSession: (session) => set({ session }),
  resetStore: () => set({ session: null }),
}));
