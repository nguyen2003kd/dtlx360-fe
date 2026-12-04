import { useEffect } from 'react';
import { AppProviders } from '@/components/providers/AppProviders';
import { AppRoutes } from '@/routes';
import { bootstrapAuth } from '@/auth/bootstrap';
export default function App() {
  useEffect(() => {
    void bootstrapAuth();
  }, []);
  return (
    <AppProviders>
      <AppRoutes />
    </AppProviders>
  );
}
