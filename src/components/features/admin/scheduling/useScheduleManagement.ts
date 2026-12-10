import { useAuthStore } from '@/stores/auth';

export function useScheduleManagement() {
  const permissions = useAuthStore((s) => s.permissions);
  const role = useAuthStore((s) => s.user?.role);
  return !!role && !['INVESTOR', 'TEACHER', 'STUDENT', 'OWNER'].includes(role) &&
    permissions.has('schedule:manage');
}
