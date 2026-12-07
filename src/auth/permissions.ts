import { UserRole } from '@/api/models';
import { backendRolePermissions } from './backend-permissions';
import type { AuthUser } from '@/types/auth';

export const KNOWN_PERMISSIONS = new Set<string>(Object.values(backendRolePermissions).flat());

export function resolvePermissions(user?: AuthUser): ReadonlySet<string> {
  if (!user?.role || !Object.hasOwn(backendRolePermissions, user.role)) return new Set();
  const baseline = backendRolePermissions[user.role as keyof typeof backendRolePermissions];
  return new Set([
    ...baseline,
    ...(user.extraPermissions ?? []).filter((p) => KNOWN_PERMISSIONS.has(p)),
  ]);
}

export function hasPermission(
  user: AuthUser | ReadonlySet<string> | undefined,
  ...anyOf: string[]
): boolean {
  const permissions = user instanceof Set ? user : resolvePermissions(user as AuthUser | undefined);
  return anyOf.some((permission) => permissions.has(permission));
}

const pagePermissions: Record<string, readonly string[]> = {
  overview: ['dashboard:read'],
  workflow: ['course:read', 'enrollment:read'],
  alerts: ['alert:read'],
  investors: ['investor:read'],
  vehicles: ['vehicle:read'],
  inspections: ['vehicle:read'],
  teachers: ['instructor:read'],
  allocation: ['quota:read', 'course:read'],
  courses: ['course:read'],
  // Trang render CoursesPage — truy vấn cần course:read (report:read
  // chỉ mở tab báo cáo bên trong, không đủ để tải trang).
  report1: ['course:read'],
  students: ['student:read'],
  submissions: ['finance:read'],
  violations: ['student:read'],
  cabins: ['schedule:read'],
  dat: ['schedule:read'],
  graduation: ['exam:read'],
  'graduation-sessions': ['exam:read'],
  'graduation-results': ['exam:read'],
  report2: ['report:read'],
  certificates: ['exam:read'],
  exams: ['exam:read'],
  candidates: ['exam:read'],
  'yard-bookings': ['finance:read', 'yard:book'],
  finance: ['finance:read', 'dashboard:read'],
  expenses: ['finance:read'],
  transactions: ['finance:read'],
  reconcile: ['finance:read'],
  'finance-alerts': ['alert:read'],
  documents: ['document:read'],
  regulations: ['document:read'],
  evaluations: ['enrollment:write'],
  quality: ['quality:read'],
  'my-group': ['investor:read'],
  'my-teaching': ['schedule:read'],
  'my-learning': ['enrollment:read'],
  accounts: ['user:read', 'user:manage'],
  settings: ['setting:read'],
  audit: ['audit:read'],
};

const portalHome: Readonly<Record<string, string>> = {
  INVESTOR: 'my-group',
  TEACHER: 'my-teaching',
  STUDENT: 'my-learning',
};
const portalRoles: Readonly<Record<string, string>> = {
  'my-group': 'INVESTOR',
  'my-teaching': 'TEACHER',
  'my-learning': 'STUDENT',
};
// Scoped users use only confirmed self-service views. Generic admin CRUD is
// not a substitute for scoped portal authorization; backend remains authoritative.
const scopedPages: Readonly<Record<string, readonly string[]>> = {
  INVESTOR: ['my-group'],
  TEACHER: ['my-teaching', 'documents', 'regulations'],
  STUDENT: ['my-learning', 'documents'],
};
const aggregatePages = new Set(['overview', 'finance', 'quality']);
const allOfPages = new Set(['workflow', 'allocation', 'finance']);
export function canAccessPage(user: AuthUser | undefined, page: string): boolean {
  if (!user?.role || !Object.hasOwn(backendRolePermissions, user.role)) return false;
  if (page === 'profile') return true;
  if (Object.hasOwn(portalRoles, page) && portalRoles[page] !== user.role) return false;
  if (user.role === 'OWNER' && !aggregatePages.has(page)) return false;
  if (Object.hasOwn(scopedPages, user.role)) {
    if (!user.linkedEntityId || !scopedPages[user.role].includes(page)) return false;
  }
  const required = Object.hasOwn(pagePermissions, page) ? pagePermissions[page] : undefined;
  if (!required) return false;
  return allOfPages.has(page)
    ? required.every((p) => hasPermission(user, p))
    : hasPermission(user, ...required);
}
export function defaultAdminPage(user?: AuthUser): string {
  const portal =
    user?.role && Object.hasOwn(portalHome, user.role) ? portalHome[user.role] : undefined;
  if (portal) return canAccessPage(user, portal) ? portal : 'profile';
  return (
    ['overview', ...Object.keys(pagePermissions), 'profile'].find((p) => canAccessPage(user, p)) ??
    'profile'
  );
}
export const ROLE_PERMISSIONS: Readonly<Record<UserRole, readonly string[]>> =
  backendRolePermissions;
export function hasAnyPermission(perms: ReadonlySet<string>, required: readonly string[]): boolean {
  return required.some((p) => perms.has(p));
}
// Generic mock record writes are deliberately narrower than BE operation-level permissions.
// Do not use this table for authorizing real API requests.
const entityWrites: Record<string, { page: string; allOf: string[] }> = {
  investors: { page: 'investors', allOf: ['investor:manage'] },
  vehicles: { page: 'vehicles', allOf: ['vehicle:manage'] },
  inspections: { page: 'inspections', allOf: ['vehicle:inspect', 'vehicle:manage'] },
  teachers: { page: 'teachers', allOf: ['instructor:manage'] },
  courses: { page: 'courses', allOf: ['course:manage'] },
  students: { page: 'students', allOf: ['student:manage', 'enrollment:write'] },
  cabins: { page: 'cabins', allOf: ['schedule:manage'] },
  dat: { page: 'dat', allOf: ['schedule:manage'] },
  exams: { page: 'exams', allOf: ['exam:manage'] },
  graduationSessions: { page: 'graduation-sessions', allOf: ['exam:manage'] },
  graduationResults: { page: 'graduation-results', allOf: ['exam:manage'] },
  yardBookings: { page: 'yard-bookings', allOf: ['schedule:manage'] },
  candidates: { page: 'candidates', allOf: ['exam:manage', 'finance:write'] },
  certificates: { page: 'certificates', allOf: ['exam:manage'] },
  accounts: { page: 'accounts', allOf: ['user:manage'] },
  documents: { page: 'documents', allOf: ['document:write'] },
};

export function canWriteEntity(user: AuthUser | undefined, entity: string): boolean {
  const policy = Object.hasOwn(entityWrites, entity) ? entityWrites[entity] : undefined;
  return (
    !!policy &&
    canAccessPage(user, policy.page) &&
    policy.allOf.every((permission) => hasPermission(user, permission))
  );
}

export const ROLE_LABELS: Record<UserRole, string> = {
  [UserRole.SYSTEM_ADMIN]: 'Quản trị hệ thống',
  [UserRole.OWNER]: 'Chủ sở hữu trung tâm',
  [UserRole.DIRECTOR]: 'Giám đốc trung tâm',
  [UserRole.TRAINING_DIRECTOR]: 'Phó Giám đốc đào tạo',
  [UserRole.DOCUMENT_STAFF]: 'Bộ phận hồ sơ',
  [UserRole.ACCOUNTANT]: 'Kế toán – CSKH',
  [UserRole.ADMIN_STAFF]: 'Hỗ trợ hành chính',
  [UserRole.TECHNICIAN]: 'Kỹ thuật – quản lý xe',
  [UserRole.TEACHER_LEADER]: 'Tổ trưởng giáo viên',
  [UserRole.INVESTOR]: 'Nhà đầu tư',
  [UserRole.TEACHER]: 'Giáo viên',
  [UserRole.STUDENT]: 'Học viên',
};
