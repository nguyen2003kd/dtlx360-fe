import { describe, expect, it } from 'vitest';
import {
  adminPagePath,
  adminReturnPath,
  appRoutes,
  canPreviewAdmin,
  postLoginPath,
  protectedRouteDecision,
} from '@/configs/app-routes';
import { pageTitle, robotsDirective } from '@/lib/seo';

describe('admin route policy', () => {
  it('uses the admin login and canonical overview paths', () => {
    expect(appRoutes.login).toBe('/admin/login');
    expect(adminPagePath()).toBe('/admin');
    expect(adminPagePath('overview')).toBe('/admin');
    expect(adminPagePath('students')).toBe('/admin/students');
  });
  it('allows isolated demo only while the login API is not configured', () => {
    expect(canPreviewAdmin('')).toBe(true);
    expect(canPreviewAdmin('  ')).toBe(true);
    expect(canPreviewAdmin('/api/auth/login')).toBe(false);
    expect(adminPagePath('overview', true)).toBe('/admin/demo');
    expect(adminPagePath('students', true)).toBe('/admin/demo/students');
    expect(adminReturnPath('/admin/demo')).toBe('/admin');
    expect(robotsDirective('/admin/demo', true)).toBe('noindex, nofollow');
  });
  it('preserves valid admin return paths and query strings', () => {
    expect(adminReturnPath('/admin')).toBe('/admin');
    expect(adminReturnPath('/admin/students?search=test')).toBe('/admin/students?search=test');
  });
  it.each([
    undefined,
    null,
    '/',
    '/login',
    '/admin/login',
    '/admin/login?next=x',
    '//example.com',
    'https://example.com',
    '/admin/../login',
    '/admin/%2e%2e',
    '/admin\\evil',
    '/admin/LOGIN',
  ])('rejects unsafe return path %s', (value) => {
    expect(adminReturnPath(value)).toBe('/admin');
  });
  it('excludes the admin login from public indexing', () => {
    expect(pageTitle('/admin/login')).toContain('Đăng nhập');
    expect(robotsDirective('/admin/login', true)).toBe('noindex, nofollow');
  });
});

describe('post-login navigation', () => {
  const session = {
    accessToken: 'fixture-token',
    user: { id: 'admin-id', name: 'Administrator', role: 'SYSTEM_ADMIN' },
    mustChangePassword: false,
  };

  it.each([undefined, '/admin/students', '/admin/profile', 'https://example.com'])(
    'lands SYSTEM_ADMIN on /admin regardless of the previous path (%s)',
    (path) => {
      expect(postLoginPath(session, path)).toBe('/admin');
    },
  );

  it('requires password change before entering admin, including SYSTEM_ADMIN', () => {
    expect(postLoginPath({ ...session, mustChangePassword: true })).toBe('/admin/change-password');
  });

  it('preserves the safe return path for other roles', () => {
    const other = { ...session, user: { ...session.user, role: 'DIRECTOR' } };
    expect(postLoginPath(other, '/admin/courses')).toBe('/admin/courses');
    expect(postLoginPath(other, 'https://example.com')).toBe('/admin');
  });
});

describe('mandatory password-change route gate', () => {
  const session = {
    accessToken: 'fixture-token',
    user: { id: 'fixture-user', name: 'Administrator', role: 'SYSTEM_ADMIN' },
    mustChangePassword: true,
  };
  it.each(['pending', 'error', 'success'] as const)(
    'restricts first-login sessions to the password form even when profile is %s',
    (status) => {
      expect(protectedRouteDecision(session, false, status)).toBe('change-password');
      expect(protectedRouteDecision(session, true, status)).toBe('allow');
    },
  );
  it('never permits an anonymous session to enter the password form', () => {
    expect(protectedRouteDecision(null, true, 'success')).toBe('login');
  });
  it('still requires server profile verification for unrestricted admin sessions', () => {
    const normal = { ...session, mustChangePassword: false };
    expect(protectedRouteDecision(normal, false, 'pending')).toBe('loading');
    expect(protectedRouteDecision(normal, false, 'error')).toBe('error');
    expect(protectedRouteDecision(normal, false, 'success')).toBe('allow');
  });
});
