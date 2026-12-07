import { useMutation } from '@tanstack/react-query';
import {
  changePassword as apiChangePassword,
  login as apiLogin,
  logout as apiLogout,
} from '@/api/auth';
import type { ChangePasswordRequest, LoginRequest } from '@/api/models';
import { queryClient } from '@/lib/query-client';
import { useAuthStore } from '@/stores/auth';
import { clearStoredSession } from '@/auth/session';

export function useLogin() {
  return useMutation({
    mutationFn: (input: LoginRequest) => apiLogin(input),
    onSuccess: (user) => {
      queryClient.clear();
      useAuthStore.getState().setAuthenticated(user);
    },
  });
}

export function useLogout() {
  return async () => {
    try {
      await apiLogout();
    } catch {
      // Best-effort: the refresh token is revoked server-side when it
      // succeeds; a network/401 failure still ends the local session.
    } finally {
      clearStoredSession();
      queryClient.clear();
      useAuthStore.getState().setUnauthenticated('logged_out');
    }
  };
}

export function useChangePassword() {
  return useMutation({
    mutationFn: (input: ChangePasswordRequest) => apiChangePassword(input),
    onSuccess: () => {
      // The backend revokes the refresh token on password change —
      // end the local session and force re-login per contract §4.
      clearStoredSession();
      queryClient.clear();
      useAuthStore.getState().setUnauthenticated('password_changed');
    },
  });
}
