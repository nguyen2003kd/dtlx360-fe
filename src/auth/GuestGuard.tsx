import { Navigate, Outlet } from 'react-router-dom';
import { useAuthStore } from '@/stores/auth';
import { appRoutes } from '@/configs/app-routes';
export default function GuestGuard() {
  const session = useAuthStore((state) => state.session);
  return session ? <Navigate to={appRoutes.admin} replace /> : <Outlet />;
}