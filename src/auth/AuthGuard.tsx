import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { Loading } from '@/components/shared/Feedback';
import { useAuthStore } from '@/stores/auth';
import { appRoutes } from '@/configs/app-routes';

export default function AuthGuard() {
  const status = useAuthStore((state) => state.status);
  const location = useLocation();
  if (status === 'initializing') return <Loading label="Đang khôi phục phiên..." />;
  return status === 'authenticated' ? (
    <Outlet />
  ) : (
    <Navigate to={appRoutes.login} replace state={{ from: location.pathname + location.search }} />
  );
}
