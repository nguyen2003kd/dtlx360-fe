import { UserRole } from '@/api/models';

/**
 * UI-only mirror of the backend baseline matrix
 * (`internal/shared/permission.go`). Backend enforces every check —
 * this map only drives menu/route visibility.
 * extra_permissions extend the baseline but never exceed it
 * (known codes only, same rule as the backend resolver).
 */
export const ROLE_PERMISSIONS: Record<UserRole, readonly string[]> = {
  [UserRole.SYSTEM_ADMIN]: [
    'user:read',
    'user:manage',
    'setting:read',
    'setting:manage',
    'audit:read',
    'alert:read',
    'quality:read',
    'dashboard:read',
  ],
  [UserRole.OWNER]: ['dashboard:read', 'report:read', 'quality:read'],
  [UserRole.DIRECTOR]: [
    'user:read',
    'setting:read',
    'investor:read',
    'investor:manage',
    'vehicle:read',
    'vehicle:manage',
    'vehicle:inspect',
    'instructor:read',
    'instructor:manage',
    'course:read',
    'course:manage',
    'quota:read',
    'quota:lock',
    'student:read',
    'enrollment:read',
    'schedule:read',
    'exam:read',
    'finance:read',
    'finance:approve',
    'document:read',
    'report:read',
    'report:approve',
    'alert:read',
    'quality:read',
    'dashboard:read',
    'data:export',
  ],
  [UserRole.TRAINING_DIRECTOR]: [
    'instructor:read',
    'vehicle:read',
    'course:read',
    'course:manage',
    'quota:read',
    'student:read',
    'enrollment:read',
    'enrollment:write',
    'schedule:read',
    'schedule:manage',
    'exam:read',
    'exam:manage',
    'document:read',
    'report:read',
    'alert:read',
    'quality:read',
    'dashboard:read',
    'data:export',
  ],
  [UserRole.DOCUMENT_STAFF]: [
    'course:read',
    'student:read',
    'student:manage',
    'enrollment:read',
    'enrollment:write',
    'exam:read',
    'exam:manage',
    'document:read',
    'document:write',
    'report:read',
    'alert:read',
    'data:import',
    'data:export',
  ],
  [UserRole.ACCOUNTANT]: [
    'investor:read',
    'student:read',
    'enrollment:read',
    'exam:read',
    'finance:read',
    'finance:write',
    'document:read',
    'document:write',
    'alert:read',
    'data:export',
  ],
  [UserRole.ADMIN_STAFF]: ['student:read', 'enrollment:read', 'exam:read', 'alert:read'],
  [UserRole.TECHNICIAN]: [
    'vehicle:read',
    'vehicle:manage',
    'vehicle:inspect',
    'instructor:read',
    'schedule:read',
    'document:read',
    'document:write',
    'alert:read',
  ],
  [UserRole.TEACHER_LEADER]: [
    'instructor:read',
    'instructor:manage',
    'schedule:read',
    'schedule:manage',
    'student:read',
    'enrollment:read',
    'exam:read',
    'exam:manage',
    'quality:read',
    'alert:read',
  ],
  [UserRole.INVESTOR]: [
    'vehicle:read',
    'instructor:read',
    'quota:read',
    'student:read',
    'enrollment:read',
    'finance:write',
  ],
  [UserRole.TEACHER]: ['student:read', 'enrollment:read', 'schedule:read', 'document:write'],
  [UserRole.STUDENT]: ['enrollment:read', 'exam:read', 'alert:read'],
};

export const KNOWN_PERMISSIONS: ReadonlySet<string> = new Set(
  Object.values(ROLE_PERMISSIONS).flat(),
);

/** role baseline ∪ extra_permissions (known codes only) — mirrors the
 * backend resolver; used ONLY to hide UI, never for authorization. */
export function resolvePermissions(
  role: UserRole | undefined,
  extra: readonly string[] | undefined,
): ReadonlySet<string> {
  const perms = new Set<string>(role ? ROLE_PERMISSIONS[role] : []);
  for (const p of extra ?? []) if (KNOWN_PERMISSIONS.has(p)) perms.add(p);
  return perms;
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

/**
 * Admin sidebar page → required permission (any-of). Pages left out
 * are visible to every authenticated user. The screens are still
 * mock-backed; the mapping follows the module each page will query.
 */
export const PAGE_PERMISSIONS: Record<string, readonly string[]> = {
  workflow: ['enrollment:read'],
  alerts: ['alert:read'],
  investors: ['investor:read'],
  vehicles: ['vehicle:read'],
  inspections: ['vehicle:read'],
  teachers: ['instructor:read'],
  allocation: ['quota:read'],
  courses: ['course:read'],
  report1: ['report:read'],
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
  'yard-bookings': ['schedule:read'],
  expenses: ['finance:read'],
  documents: ['document:read'],
  regulations: ['setting:read'],
  evaluations: ['quality:read'],
  quality: ['quality:read'],
  accounts: ['user:read'],
  settings: ['setting:read'],
  audit: ['audit:read'],
};

export function hasPermission(perms: ReadonlySet<string>, perm: string): boolean {
  return perms.has(perm);
}

export function hasAnyPermission(perms: ReadonlySet<string>, required: readonly string[]): boolean {
  return required.length === 0 || required.some((p) => perms.has(p));
}

export function canAccessPage(perms: ReadonlySet<string>, page: string): boolean {
  const required = PAGE_PERMISSIONS[page];
  return !required || hasAnyPermission(perms, required);
}
