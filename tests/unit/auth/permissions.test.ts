import { describe, expect, it } from 'vitest';
import { backendRolePermissions } from '@/auth/backend-permissions';
import {
  canAccessPage,
  canWriteEntity,
  defaultAdminPage,
  resolvePermissions,
} from '@/auth/permissions';
import type { AuthUser } from '@/types/auth';

const account = (role: string, extraPermissions: string[] = []): AuthUser => ({
  id: 'fixture-id',
  name: 'Test Account',
  role,
  extraPermissions,
});

describe('backend-derived UI permission policy', () => {
  it('contains all 12 backend roles, without granting all rights to SYSTEM_ADMIN', () => {
    expect(Object.keys(backendRolePermissions)).toHaveLength(12);
    const admin = account('SYSTEM_ADMIN');
    expect(canAccessPage(admin, 'accounts')).toBe(true);
    expect(canWriteEntity(admin, 'accounts')).toBe(true);
    expect(canAccessPage(admin, 'students')).toBe(false);
  });

  it('uses known extra grants and ignores unknown codes', () => {
    const user = account('ADMIN_STAFF', ['student:manage', 'enrollment:write', 'made:up']);
    expect(canWriteEntity(user, 'students')).toBe(true);
    expect(resolvePermissions(user).has('made:up')).toBe(false);
  });

  it('keeps readonly roles from generic record edits', () => {
    const director = account('DIRECTOR');
    expect(canAccessPage(director, 'students')).toBe(true);
    expect(canWriteEntity(director, 'students')).toBe(false);
    expect(canWriteEntity(director, 'courses')).toBe(true);
    expect(canWriteEntity(account('ACCOUNTANT'), 'students')).toBe(false);
  });

  it('fails closed for unknown routes, roles and anonymous users', () => {
    expect(canAccessPage(undefined, 'accounts')).toBe(false);
    expect(canAccessPage(account('UNKNOWN'), 'overview')).toBe(false);
    expect(canAccessPage(account('DIRECTOR'), 'unknown')).toBe(false);
    expect(canAccessPage(account('DIRECTOR'), 'constructor')).toBe(false);
    expect(canWriteEntity(account('DIRECTOR'), 'constructor')).toBe(false);
  });

  it('limits aggregate-only and scoped roles until real scoped views exist', () => {
    expect(canAccessPage(account('OWNER', ['student:read', 'student:manage']), 'students')).toBe(
      false,
    );
    expect(canAccessPage(account('OWNER'), 'overview')).toBe(true);
    for (const role of ['INVESTOR', 'TEACHER', 'STUDENT']) {
      const user = account(role, ['dashboard:read', 'user:manage']);
      expect(defaultAdminPage(user)).toBe('profile');
      expect(canAccessPage(user, 'accounts')).toBe(false);
      expect(canAccessPage(user, 'profile')).toBe(true);
    }
  });

  it('chooses an allowed default page for accounts without dashboard access', () => {
    const user = account('ACCOUNTANT');
    expect(defaultAdminPage(user)).not.toBe('overview');
    expect(canAccessPage(user, defaultAdminPage(user))).toBe(true);
  });
});
