import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { Loading } from '@/components/shared/Feedback';
import { useAuthStore } from '@/stores/auth';
import { adminReturnPath, appRoutes } from '@/configs/app-routes';

export default function GuestGuard() {
  const status = useAuthStore((state) => state.status);
  const user = useAuthStore((state) => state.user);
  const location = useLocation();
  if (status === 'initializing') return <Loading label="Đang khôi phục phiên..." />;
  if (status !== 'authenticated' || !user) return <Outlet />;
  if (user.must_change_pwd) return <Navigate to={appRoutes.changePassword} replace />;
  return <Navigate to={adminReturnPath(location.state?.from)} replace />;
}
