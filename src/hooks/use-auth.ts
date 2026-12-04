import { useMutation } from '@tanstack/react-query';
import { login } from '@/api/auth';
import { useAuthStore } from '@/stores/auth';
import { queryClient } from '@/lib/query-client';
export function useLogin() {
  return useMutation({
    mutationFn: login,
    onSuccess: (session) => {
      queryClient.clear();
      useAuthStore.getState().setSession(session);
    },
  });
}
export function useLogout() {
  return () => {
    useAuthStore.getState().resetStore();
    queryClient.clear();
  };
}
