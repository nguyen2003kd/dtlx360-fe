import { AppProviders } from '@/components/providers/AppProviders';
import { AppRoutes } from '@/routes';
export default function App() {
  return (
    <AppProviders>
      <AppRoutes />
    </AppProviders>
  );
}
