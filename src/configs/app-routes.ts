import type { AuthSession } from '@/types/auth';

export const appRoutes = {
  home: '/',
  admin: '/admin',
  login: '/admin/login',
  demo: '/admin/demo',
  changePassword: '/admin/change-password',
  forbidden: '/403',
} as const;

// Keep post-login redirects within the admin area.
export function canPreviewAdmin(loginPath: string) {
  return !loginPath.trim();
}
export function adminPagePath(page?: string, demoMode = false) {
  const root = demoMode ? appRoutes.demo : appRoutes.admin;
  if (
    !page ||
    page === 'overview' ||
    ['login', 'demo', 'change-password'].includes(page.toLowerCase()) ||
    !/^[a-z][a-z0-9-]*$/.test(page)
  )
    return root;
  return root + '/' + page;
}
export function adminReturnPath(value: unknown): string {
  if (typeof value !== 'string') return appRoutes.admin;
  const [pathname] = value.split('?');
  if (
    pathname === appRoutes.admin ||
    (/^\/admin\/[a-z][a-z0-9-]*$/.test(pathname) &&
      pathname !== appRoutes.login &&
      pathname !== appRoutes.demo &&
      pathname !== appRoutes.changePassword)
  )
    return value;
  return appRoutes.admin;
}

/** The guest guard owns post-login navigation; the protected guard verifies the session. */
export function postLoginPath(session: AuthSession, requestedPath?: unknown): string {
  if (session.mustChangePassword) return appRoutes.changePassword;
  if (session.user?.role === 'SYSTEM_ADMIN') return appRoutes.admin;
  return adminReturnPath(requestedPath);
}

/** A first-login session may access only the password form before profile verification. */
export function protectedRouteDecision(
  session: AuthSession | null,
  isPasswordPage: boolean,
  profileStatus: 'pending' | 'error' | 'success',
): 'login' | 'change-password' | 'loading' | 'error' | 'allow' {
  if (!session) return 'login';
  if (session.mustChangePassword) return isPasswordPage ? 'allow' : 'change-password';
  if (profileStatus === 'error') return 'error';
  return profileStatus === 'success' ? 'allow' : 'loading';
}
