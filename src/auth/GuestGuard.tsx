import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuthStore } from '@/stores/auth';
import { adminReturnPath } from '@/configs/app-routes';
export default function GuestGuard() {
  const session = useAuthStore((state) => state.session);
  const location = useLocation();
  return session ? <Navigate to={adminReturnPath(location.state?.from)} replace /> : <Outlet />;
}
