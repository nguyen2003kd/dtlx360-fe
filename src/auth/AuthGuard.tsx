import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuthStore } from '@/stores/auth';
import { appRoutes } from '@/configs/app-routes';
export default function AuthGuard() {
  const session = useAuthStore((state) => state.session);
  const location = useLocation();
  return session ? (
    <Outlet />
  ) : (
    <Navigate to={appRoutes.login} replace state={{ from: location.pathname + location.search }} />
  );
}
