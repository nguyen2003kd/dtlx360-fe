/**
 * Danh sách trang gọi API thật (phase-2 integration).
 *
 * [BUG-02] Trong Demo Mode tập này PHẢI rỗng — không trang nào được
 * chạm API kể cả khi trình duyệt đang giữ phiên đăng nhập thật.
 * Tách ra module thuần để unit-test được quy tắc đó.
 */
export const REAL_PAGE_IDS: readonly string[] = [
  'alerts',
  'settings',
  'accounts',
  'investors',
  'vehicles',
  'teachers',
  'courses',
  'allocation',
  'students',
  'report1',
  'workflow',
  'cabins',
  'dat',
  'graduation',
  'graduation-sessions',
  'graduation-results',
  'report2',
  'certificates',
  'exams',
  'candidates',
  'overview',
  'finance',
  'submissions',
  'expenses',
  'transactions',
  'reconcile',
  'finance-alerts',
  'yard-bookings',
  'documents',
  'regulations',
  'evaluations',
  'quality',
  'my-center',
  'my-group',
  'my-teaching',
  'my-learning',
  // BC-07 §3 — feature completion.
  'inspections',
  'violations',
  'audit',
  // V4 Operational Flow extensions
  'vouchers',
  'payroll',
  'budgets',
  'finance-reports',
  'data-hub',
];

const EMPTY: ReadonlySet<string> = new Set();

export function realPages(demoMode: boolean): ReadonlySet<string> {
  return demoMode ? EMPTY : new Set(REAL_PAGE_IDS);
}
