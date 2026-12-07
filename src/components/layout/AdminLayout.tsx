import { LayoutDashboard, LogOut, UserRound } from 'lucide-react';
import { Outlet } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { useLogout } from '@/hooks/use-auth';
import { ROLE_LABELS } from '@/auth/permissions';
import { useAuthStore } from '@/stores/auth';
import { AdminShell } from './AdminShell';
const groups = [
  {
    title: 'Điều hành',
    items: [{ id: 'overview', label: 'Tổng quan', to: '/admin', icon: LayoutDashboard }],
  },
];
export default function AdminLayout() {
  const logout = useLogout();
  const user = useAuthStore((s) => s.session?.user);
  return (
    <AdminShell
      home="/admin"
      group="Điều hành"
      title="Tổng quan"
      groups={groups}
      actions={
        <>
          <span className="hidden items-center gap-2 text-xs text-slate-600 sm:flex">
            <UserRound size={16} />
            {user?.name || user?.username || 'Tài khoản'}
            {user?.role ? ` · ${ROLE_LABELS[user.role as keyof typeof ROLE_LABELS]}` : ''}
          </span>
          <Button variant="outline" onClick={logout} aria-label="Đăng xuất">
            <LogOut size={16} />
            <span className="hidden sm:inline">Đăng xuất</span>
          </Button>
        </>
      }
    >
      <Outlet />
    </AdminShell>
  );
}