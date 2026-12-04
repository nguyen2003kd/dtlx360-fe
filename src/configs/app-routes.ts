export const appRoutes = {
  home: '/',
  admin: '/admin',
  login: '/admin/login',
  demo: '/admin/demo',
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
    ['login', 'demo'].includes(page.toLowerCase()) ||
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
      pathname !== appRoutes.demo)
  )
    return value;
  return appRoutes.admin;
}
