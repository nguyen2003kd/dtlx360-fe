import type { ReactNode } from 'react';
import { Navigate } from 'react-router-dom';
import { useAuthStore } from '@/stores/auth';
import { hasAnyPermission } from '@/auth/permissions';
import { appRoutes } from '@/configs/app-routes';

/**
 * Route-level permission gate. Frontend guards only hide UI — the
 * backend enforces authorization on every endpoint.
 */
export function PermissionGuard({
  permissions,
  children,
}: {
  /** Access granted when the user holds at least one of these codes. */
  permissions: readonly string[];
  children?: ReactNode;
}) {
  const held = useAuthStore((state) => state.permissions);
  if (!hasAnyPermission(held, permissions)) return <Navigate to={appRoutes.forbidden} replace />;
  return children ? <>{children}</> : null;
}

/** Hide a single action/element unless the permission is held. */
export function Can({ permission, children }: { permission: string; children: ReactNode }) {
  const held = useAuthStore((state) => state.permissions);
  return held.has(permission) ? <>{children}</> : null;
}
