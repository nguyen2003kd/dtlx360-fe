import { lazy, Suspense } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import AuthGuard from '@/auth/AuthGuard';
import GuestGuard from '@/auth/GuestGuard';
import { Loading } from '@/components/shared/Feedback';
import ErrorPage from '@/pages/errors/ErrorPage';

const LoginPage = lazy(() => import('@/pages/auth/LoginPage'));
const DashboardPage = lazy(() => import('@/pages/dashboard/DashboardPage'));
const AdminLayout = lazy(() => import('@/components/layout/AdminLayout'));
const TrainingPreview = lazy(() => import('@/components/features/training/TrainingPreview'));
const PracticePage = lazy(() => import('@/components/features/practice/PracticePage'));

export function AppRoutes() {
  return (
    <BrowserRouter>
      <Suspense fallback={<Loading />}>
        <Routes>
          <Route element={<GuestGuard />}><Route path="/login" element={<LoginPage />} /></Route>
          <Route path="/preview" element={<Navigate to="/preview/overview" replace />} />
          <Route path="/preview/:page" element={<TrainingPreview />} />
          <Route path="/" element={<PracticePage />} />
          <Route path="/practice" element={<Navigate to="/" replace />} />
          <Route element={<AuthGuard />}><Route path="/admin" element={<AdminLayout />}><Route index element={<DashboardPage />} /></Route></Route>
          <Route path="/403" element={<ErrorPage code={403} />} />
          <Route path="/500" element={<ErrorPage code={500} />} />
          <Route path="*" element={<ErrorPage code={404} />} />
        </Routes>
      </Suspense>
    </BrowserRouter>
  );
}