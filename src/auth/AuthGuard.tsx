import { Navigate, Outlet, useLocation, useMatch } from 'react-router-dom';
import { useAuthStore } from '@/stores/auth';
import { appRoutes, protectedRouteDecision } from '@/configs/app-routes';
import { useCurrentUser, useLogout } from '@/hooks/use-auth';
import { Button } from '@/components/ui/button';
import { Loading } from '@/components/shared/Feedback';
import { getErrorMessage } from '@/utils/error';

export default function AuthGuard() {
  const session = useAuthStore((state) => state.session);
  const location = useLocation();
  const profile = useCurrentUser();
  const logout = useLogout();

  const isPasswordPage = !!useMatch(appRoutes.changePassword);
  const decision = protectedRouteDecision(session, isPasswordPage, profile.status);

  if (decision === 'login') {
    return (
      <Navigate
        to={appRoutes.login}
        replace
        state={{ from: location.pathname + location.search }}
      />
    );
  }
  if (decision === 'change-password') {
    return <Navigate to={appRoutes.changePassword} replace />;
  }
  if (decision === 'error') {
    return (
      <main className="grid min-h-screen place-items-center p-6">
        <section className="max-w-md space-y-4 text-center">
          <h1 className="text-xl font-semibold">Không xác minh được tài khoản</h1>
          <p role="alert" className="text-sm text-destructive">
            {getErrorMessage(profile.error)}
          </p>
          <div className="flex justify-center gap-2">
            <Button onClick={() => void profile.refetch()}>Thử lại</Button>
            <Button variant="outline" onClick={logout}>
              Đăng xuất
            </Button>
          </div>
        </section>
      </main>
    );
  }
  if (decision === 'loading') return <Loading label="Đang xác minh tài khoản..." />;
  return <Outlet />;
}
