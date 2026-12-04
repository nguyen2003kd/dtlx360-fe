import { Navigate, Outlet } from 'react-router-dom';
import { useAuthStore } from '@/stores/auth';
import { appRoutes } from '@/configs/app-routes';

/**
 * Blocks every business screen while `must_change_pwd` is set — the
 * backend returns 403 PASSWORD_CHANGE_REQUIRED for all endpoints
 * except /auth/me, /auth/logout and /auth/change-password anyway, so
 * this guard cannot be bypassed by entering URLs directly.
 */
export default function MustChangePasswordGuard() {
  const user = useAuthStore((state) => state.user);
  if (user?.must_change_pwd) return <Navigate to={appRoutes.changePassword} replace />;
  return <Outlet />;
}
