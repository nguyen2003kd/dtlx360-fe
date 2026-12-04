export const appConfig = {
  name: 'DTLX360',
  logoUrl: import.meta.env.BASE_URL + 'practice/v16j/img/logo-t51.jpg',
  apiBaseUrl: import.meta.env.VITE_API_BASE_URL || '/api',
  loginPath: import.meta.env.VITE_AUTH_LOGIN_PATH?.trim() || '',
} as const;
