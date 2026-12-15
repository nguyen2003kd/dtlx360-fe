export const appConfig = {
  name: 'DTLX360',
  logoUrl: import.meta.env.BASE_URL + 'practice/v16j/img/logo-t51.jpg',
  // Backend origin only — endpoints carry their own /api/v1 prefix.
  apiBaseUrl: (import.meta.env.VITE_API_BASE_URL || '').replace(/\/+$/, ''),
  apiTimeout: 30_000,
  // Keep the learning portal available in source, but opt in to exposing it publicly.
  publicLearning: ['1', 'true', 'yes'].includes(
    (import.meta.env.VITE_PUBLIC_LEARNING_ENABLED || '').toLowerCase().trim(),
  ),
  // Public, data-free admin preview route (/admin/demo).
  adminDemo: ['1', 'true', 'yes'].includes(
    (import.meta.env.VITE_ADMIN_DEMO || '').toLowerCase().trim(),
  ),
} as const;