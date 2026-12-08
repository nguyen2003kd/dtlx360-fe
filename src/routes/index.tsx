import { lazy, Suspense } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useParams } from 'react-router-dom';
import AuthGuard from '@/auth/AuthGuard';
import GuestGuard from '@/auth/GuestGuard';
import MustChangePasswordGuard from '@/auth/MustChangePasswordGuard';
import { Loading } from '@/components/shared/Feedback';
import ErrorPage from '@/pages/errors/ErrorPage';
import { RouteSeo } from '@/components/shared/RouteSeo';
import { appConfig } from '@/configs/base';
import { adminPagePath, appRoutes, canPreviewAdmin } from '@/configs/app-routes';

const LoginPage = lazy(() => import('@/pages/auth/LoginPage'));
const ChangePasswordPage = lazy(() => import('@/pages/auth/ChangePasswordPage'));
const TrainingAdmin = lazy(() => import('@/components/features/training/TrainingPreview'));
// Keep the preview bundle out of production and never mount live auth/API pages here.
const RolePreviewCenter = import.meta.env.DEV
  ? lazy(() => import('@/components/features/role-preview/RolePreviewCenter'))
  : null;
const ComponentShowcase = import.meta.env.DEV
  ? lazy(() => import('@/components/features/role-preview/ComponentShowcase'))
  : null;
const PracticePage = lazy(() => import('@/components/features/practice/PracticePage'));

function LegacyAdminRedirect() {
  const { page } = useParams();
  return <Navigate to={adminPagePath(page)} replace />;
}

export function AppRoutes() {
  return (
    <BrowserRouter>
      <RouteSeo />
      <Suspense fallback={<Loading />}>
        <Routes>
          <Route path="/login" element={<Navigate to={appRoutes.login} replace />} />
          <Route path="/preview" element={<LegacyAdminRedirect />} />
          <Route path="/preview/:page" element={<LegacyAdminRedirect />} />
          <Route element={<GuestGuard />}>
            <Route path={appRoutes.login} element={<LoginPage />} />
          </Route>
          <Route
            path="/admin/demo/:page?"
            element={
              canPreviewAdmin(!!appConfig.apiBaseUrl, appConfig.adminDemo) ? (
                <TrainingAdmin demoMode />
              ) : (
                <Navigate to={appRoutes.admin} replace />
              )
            }
          />
          <Route
            path="/admin/role-preview/:role?/:page?"
            element={RolePreviewCenter ? <RolePreviewCenter /> : <ErrorPage code={404} />}
          />
          <Route
            path={appRoutes.componentShowcase}
            element={ComponentShowcase ? <ComponentShowcase /> : <ErrorPage code={404} />}
          />
          <Route element={<AuthGuard />}>
            <Route path={appRoutes.changePassword} element={<ChangePasswordPage />} />
            <Route element={<MustChangePasswordGuard />}>
              <Route path="/admin" element={<TrainingAdmin />} />
              <Route path="/admin/:page" element={<TrainingAdmin />} />
            </Route>
          </Route>
          <Route path="/" element={<PracticePage />} />
          <Route path="/practice" element={<Navigate to="/" replace />} />
          <Route path="/403" element={<ErrorPage code={403} />} />
          <Route path="/500" element={<ErrorPage code={500} />} />
          <Route path="*" element={<ErrorPage code={404} />} />
        </Routes>
      </Suspense>
    </BrowserRouter>
  );
}
