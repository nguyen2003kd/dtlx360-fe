import { useAuthStore } from '@/stores/auth';
import type { UserRole } from '@/api/models';

export function usePermissions() {
  const permissions = useAuthStore((s) => s.permissions);
  const user = useAuthStore((s) => s.session?.user);
  return {
    permissions,
    role: user?.role as UserRole | undefined,
    has: (perm: string) => permissions.has(perm),
    hasAny: (perms: readonly string[]) => perms.some((p) => permissions.has(p)),
    hasAll: (perms: readonly string[]) => perms.every((p) => permissions.has(p)),
  };
}