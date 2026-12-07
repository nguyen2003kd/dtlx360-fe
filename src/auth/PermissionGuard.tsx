import type { ReactNode } from 'react';
import { Navigate, Outlet, useMatch } from 'react-router-dom';
import { useAuthStore } from '@/stores/auth';
import { adminPagePath, appRoutes } from '@/configs/app-routes';
import { canAccessPage, defaultAdminPage } from './permissions';

export default function PermissionGuard() {
  const page = useMatch('/admin/:page')?.params.page;
  const user = useAuthStore((state) => state.session?.user);
  if (!page) {
    const target = defaultAdminPage(user);
    return target === 'overview' ? <Outlet /> : <Navigate to={adminPagePath(target)} replace />;
  }
  return canAccessPage(user, page) ? <Outlet /> : <Navigate to={appRoutes.forbidden} replace />;
}

export function Can({ permission, children }: { permission: string; children: ReactNode }) {
  const allowed = useAuthStore((s) => s.permissions.has(permission));
  return allowed ? <>{children}</> : null;
}
