const demoMode = import.meta.env.DEV && (
  import.meta.env.VITE_ENABLE_ADMIN_DEMO === 'true' ||
  ['1', 'true', 'yes'].includes((import.meta.env.VITE_ADMIN_DEMO || '').toLowerCase().trim())
);

export const appConfig = {
  name: 'DTLX360',
  logoUrl: import.meta.env.BASE_URL + 'practice/v16j/img/logo-t51.jpg',
  apiBaseUrl: (import.meta.env.VITE_API_BASE_URL?.trim() ||
    (import.meta.env.DEV ? 'http://127.0.0.1:4000' : '/')).replace(/\/+$/, '') || '/',
  apiTimeout: 30_000,
  adminDemo: demoMode,
  loginPath: import.meta.env.VITE_AUTH_LOGIN_PATH?.trim() || '/api/v1/auth/login',
} as const;
