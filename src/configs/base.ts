export const appConfig = {
  name: 'DTLX360',
  apiBaseUrl: import.meta.env.VITE_API_BASE_URL || '/api',
  loginPath: import.meta.env.VITE_AUTH_LOGIN_PATH?.trim() || '',
} as const;
