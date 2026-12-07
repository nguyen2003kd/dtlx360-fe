import { useMutation, useQuery } from '@tanstack/react-query';
import { toast } from 'sonner';
import { changePassword, getCurrentUser, login, logout } from '@/api/auth';
import { getGetCurrentUserQueryKey } from '@/api/endpoints/auth/auth';
import { clearSession } from '@/lib/axios';
import { publishSessionEvent } from '@/lib/session-events';
import { useAuthStore } from '@/stores/auth';
import { queryClient } from '@/lib/query-client';

export function useCurrentUser() {
  const session = useAuthStore((state) => state.session);
  const version = useAuthStore((state) => state.sessionVersion);
  return useQuery({
    queryKey: [...getGetCurrentUserQueryKey(), version],
    enabled: !!session,
    queryFn: async ({ signal }) => {
      const profile = await getCurrentUser(signal);
      if (
        !useAuthStore.getState().updateProfile(version, profile.user, profile.mustChangePassword)
      ) {
        throw new Error('Phiên đăng nhập đã thay đổi hoặc thông tin tài khoản không khớp.');
      }
      return profile;
    },
    staleTime: 30_000,
    refetchOnWindowFocus: true,
    refetchInterval: 60_000,
    refetchOnMount: 'always',
  });
}

export function useLogin() {
  return useMutation({
    mutationFn: login,
    gcTime: 0,
    onSuccess: (session) => {
      queryClient.clear();
      useAuthStore.getState().setSession(session);
      publishSessionEvent('login', session.user?.id);
    },
  });
}

export function useChangePassword() {
  return useMutation({
    gcTime: 0,
    mutationFn: async (input: Parameters<typeof changePassword>[0]) => {
      const { sessionVersion, session } = useAuthStore.getState();
      await changePassword(input);
      if (useAuthStore.getState().sessionVersion === sessionVersion) {
        publishSessionEvent('logout', session?.user?.id);
        clearSession(sessionVersion, 'password_changed');
      }
    },
    onSuccess: () => toast.success('Đã đổi mật khẩu. Vui lòng đăng nhập lại.'),
  });
}

export function useLogout() {
  const mutation = useMutation({
    mutationFn: async () => {
      const { session, sessionVersion } = useAuthStore.getState();
      try {
        if (session) await logout();
      } catch {
        toast.warning('Không xác nhận được đăng xuất trên máy chủ. Đã xóa phiên trên thiết bị.');
      } finally {
        if (useAuthStore.getState().sessionVersion === sessionVersion) {
          publishSessionEvent('logout', session?.user?.id);
          clearSession(sessionVersion, 'logged_out');
        }
      }
    },
  });
  return () => {
    if (!mutation.isPending) mutation.mutate();
  };
}